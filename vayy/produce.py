"""Single local production command: python3 -m vayy produce <topic>

Preflight (authored cartoon topic, every Furkan narration MP3 present and decodable) -> real capacity ->
the existing build (plates, compositor checkpoints, mux) -> delivery texts -> full QA (incl. the
decoded-frame motion gate) -> build/<topic>/production-report.json. Re-running the same command reuses
every validated plate, plate chunk and compositor checkpoint. Exit code 0 only if QA passed.
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path

from .paths import ENGINE, TOPICS, build_dir, deliver_dir

FURKAN = "Dzgub2SzfGvifooR4JMV"


class PreflightError(RuntimeError):
    pass


def ensure_engine_deps(engine: Path = ENGINE) -> bool:
    """Compositor dependencies must exist before hours of plate rendering, not after: install them
    from the committed lockfile (npm ci) when missing. Returns True if an install was needed."""
    if (engine / "node_modules" / "@remotion" / "renderer" / "package.json").is_file():
        return False
    try:
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=engine, check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    except (OSError, subprocess.CalledProcessError) as error:
        raise PreflightError(f"Motor bağımlılıkları kurulamadı (engine: npm ci): {error}") from error
    return True


def _decodable(path: Path) -> bool:
    try:
        info = json.loads(subprocess.check_output([
            "ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type:format=duration",
            "-of", "json", str(path)], stderr=subprocess.DEVNULL))
        return bool(info.get("streams")) and float(info["format"]["duration"]) > 0
    except (subprocess.CalledProcessError, ValueError, KeyError, TypeError):
        return False


def preflight(topic_id: str) -> dict:
    """Fail before any rendering: authored cartoon scenes and a real, decodable Furkan MP3 per line."""
    from .build import load_topic
    from .cartoon import LEGACY_FIXTURES, validate_topic

    try:
        topic, _ = load_topic(topic_id)
        validate_topic(topic_id, topic)
    except (OSError, ValueError, KeyError) as error:
        raise PreflightError(f"Konu geçersiz: {error}") from error
    name = topic_id.removesuffix("@wide")
    voice = topic["voice"]
    if name not in LEGACY_FIXTURES and (voice.get("provider") != "external" or FURKAN not in voice.get("name", "")):
        raise PreflightError("Furkan ElevenLabs sesi (voice.provider: external) gerekli")
    if not topic.get("lines"):
        raise PreflightError("Anlatım satırı yok")
    missing = []
    for line in topic["lines"]:
        path = TOPICS / name / "voice" / f"{line['id']}.mp3"
        if not (path.is_file() and path.stat().st_size > 0 and _decodable(path)):
            missing.append(line["id"])
    if missing:
        raise PreflightError(f"Eksik/bozuk ses dosyası ({len(missing)}): " + ", ".join(missing)
                             + f" — topics/{name}/voice/<satır-id>.mp3 gerekli; render başlatılmadı")
    installed = ensure_engine_deps()
    return dict(lines=len(topic["lines"]), output_name=topic["output_name"], engine_deps_installed=installed)


def _stage_rows(path: Path, offset: int) -> list[dict]:
    """Stage timing rows (studio.performance.stage) appended during this run."""
    if not path.exists():
        return []
    with path.open("rb") as stream:
        stream.seek(offset)
        text = stream.read().decode("utf-8", errors="replace")
    rows = []
    for line in text.splitlines():
        try:
            rows.append(json.loads(line))
        except ValueError:
            continue
    return rows


def _summarize(rows: list[dict]) -> dict:
    stages = {}
    for row in rows:
        entry = stages.setdefault(row.get("stage", "?"), dict(count=0, seconds=0.0, failed=0, cache_hits=0))
        entry["count"] += 1
        entry["seconds"] = round(entry["seconds"] + float(row.get("seconds") or 0), 3)
        entry["failed"] += int(not row.get("success", False))
        entry["cache_hits"] += int(bool(row.get("hit")))
    return stages


def _sha256(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def produce(topic_id: str, concurrency: int = 4, crf: int | None = None) -> int:
    from .build import build_deliver_qa, load_topic
    from .capacity import assess
    from .cartoon_parallel import safe_topic

    safe_topic(topic_id)
    started = datetime.now(timezone.utc)
    tick = time.monotonic()
    bdir = build_dir(topic_id)
    perf = bdir / "performance.jsonl"
    offset = perf.stat().st_size if perf.exists() else 0
    report = dict(topic=topic_id, started_utc=started.isoformat(timespec="seconds"), status="running")
    qa_ok = False
    try:
        report["preflight"] = preflight(topic_id)
        report["capacity"] = assess(concurrency)
        qa_ok = build_deliver_qa(topic_id, concurrency, crf, qa=True)
        report["status"] = "qa-passed" if qa_ok else "qa-failed"
    except PreflightError as error:
        report["status"] = "preflight-failed"
        report["error"] = str(error)
        print(f"[produce] ÖN KONTROL HATASI: {error}")
    except Exception as error:
        report["status"] = "failed"
        report["error"] = f"{type(error).__name__}: {error}"[:2000]
        raise
    finally:
        rows = _stage_rows(perf, offset)
        tabs = sorted({row["tabs"] for row in rows if isinstance(row.get("tabs"), int)})
        capacity = report.get("capacity", {})
        report.update(
            finished_utc=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            total_seconds=round(time.monotonic() - tick, 1),
            stages=_summarize(rows),
            # Local engine only: one host. A pool size is reported only for a run that used the pool.
            max_concurrent_hosts=1,
            browser_tabs=dict(plates_used=tabs, plates_planned=capacity.get("browser_tabs", {}).get("plates"),
                              compositor=capacity.get("browser_tabs", {}).get("compositor")),
        )
        if report["status"] in {"qa-passed", "qa-failed"}:
            topic, _ = load_topic(topic_id)
            qa_path = deliver_dir(topic_id) / "Video-QA.json"
            try:
                qa = json.loads(qa_path.read_text(encoding="utf-8"))
                report["qa"] = dict(overall_pass=qa["overall_pass"], **qa["summary"])
            except (OSError, ValueError, KeyError) as error:
                report["qa"] = dict(overall_pass=False, error=str(error))
                qa_ok = False
            video = deliver_dir(topic_id) / f"{topic['output_name']}.mp4"
            if video.exists():
                report["output"] = dict(path=str(video), size_bytes=video.stat().st_size, sha256=_sha256(video))
        target = bdir / "production-report.json"
        temporary = target.with_suffix(".tmp")
        temporary.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(target)
    print(f"[produce] {report['status']} · {report['total_seconds']} sn · {bdir / 'production-report.json'}")
    if report["status"] == "preflight-failed":
        return 3
    return 0 if qa_ok and report.get("qa", {}).get("overall_pass") is True else 2
