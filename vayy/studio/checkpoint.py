"""Persist validated, muted Remotion chunks; partial files never become checkpoints."""
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

from ..paths import ENGINE
from .clip_cache import digest_file, publish, read_json, verify, write_json
from .performance import stage


def fingerprint(command, media):
    digest = hashlib.sha256(json.dumps(command).encode())
    for folder in ("src", "public"):
        for path in sorted((ENGINE / folder).rglob("*")):
            if path.is_file():
                if path.parent == ENGINE/"public/current" and path.name in {"mix.wav","timeline.json"}:
                    continue  # renderMedia is always muted
                if path.parent == ENGINE/"public/current" and path.suffix==".mp4":
                    media["current/" + path.name] = digest_file(path)
                    continue
                digest.update(str(path.relative_to(ENGINE)).encode())
                with path.open("rb") as stream:
                    digest.update(hashlib.file_digest(stream, "sha256").digest())
    for name in ("package-lock.json", "render.mjs", "lib.mjs"):
        digest.update((ENGINE / name).read_bytes())
    return digest.hexdigest()


def render_chunks(command, timeline, directory, output, chunk_size=120, runner=None):
    media = {}
    folder = directory / fingerprint(command, media)
    folder.mkdir(parents=True, exist_ok=True)
    total = timeline["durationInFrames"]
    if total < 1 or chunk_size < 1:
        raise ValueError("Kare sayısı ve checkpoint boyutu pozitif olmalı")
    spec = dict(size=[timeline["width"], timeline["height"]], fps=timeline["fps"], frames=total)
    log_index = command.index("--log") + 1 if "--log" in command else None
    logs = []
    chunks = []
    signatures = []
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        work = Path(temp)
        for first in range(0, total, chunk_size):
            count = min(chunk_size, total - first)
            last = first + count
            view = {k: v for k, v in timeline.items() if k not in ("audioSrc", "scenes", "captions", "disclaimer")}
            view["scenes"] = [s for s in timeline.get("scenes", []) if s["from"] < last and s["from"] + s["dur"] > first]
            for k in ("captions", "disclaimer"):
                view[k] = [v for v in timeline.get(k, []) if v["from"] < last and v["to"] > first]
            props = json.dumps(view, sort_keys=True)
            relevant = {k: v for k, v in media.items() if k in props}
            key = hashlib.sha256((props + json.dumps(relevant, sort_keys=True)).encode()).hexdigest()
            clip = folder / f"{first:08d}-{count}-{key}.mp4"
            clip_spec = dict(spec, frames=count)
            log = clip.with_suffix(".log.json")
            entries = read_json(log) if log_index is not None else []
            try:
                if not isinstance(entries, list):
                    raise ValueError("Checkpoint render logu eksik veya bozuk")
                signature = verify(clip, clip_spec)
            except (OSError, subprocess.CalledProcessError, ValueError, IndexError, KeyError):
                part = work / clip.name
                cmd = command.copy()
                cmd[cmd.index("--out") + 1] = str(part)
                if log_index is not None:
                    cmd[log_index] = str(part.with_suffix(".log.json"))
                cmd += ["--frames", f"{first}-{last - 1}"]
                with stage(directory.parent, "remotion-chunk", first=first, frames=count):
                    if runner:
                        runner(cmd)
                    else:
                        subprocess.run(cmd, cwd=ENGINE, check=True)
                    signature = verify(part, clip_spec)
                    if log_index is not None:
                        entries = read_json(Path(cmd[log_index]))
                        if not isinstance(entries, list):
                            raise ValueError("Render geçerli bir log üretmedi")
                        Path(cmd[log_index]).replace(log)
                    publish(part, clip)
            logs.extend(entries)
            chunks.append(clip)
            signatures.append([clip.name, signature])

        receipt_path = output.with_suffix(".chunks.json")
        receipt = read_json(receipt_path)
        reused = False
        if isinstance(receipt, dict) and receipt.get("chunks") == signatures:
            try:
                reused = verify(output, spec) == receipt.get("sha256")
            except (OSError, ValueError, KeyError, IndexError, subprocess.CalledProcessError):
                pass
        if not reused:
            listing = work / "clips.txt"
            listing.write_text("".join(f"file '../{p.name}'\n" for p in chunks))
            joined = work / "joined.mp4"
            with stage(directory.parent, "ffmpeg-chunk-join", frames=total):
                subprocess.run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
                                "-c", "copy", str(joined)], check=True)
                signature = verify(joined, spec)
                publish(joined, output)
                write_json(receipt_path, dict(chunks=signatures, sha256=signature))
        if log_index is not None and read_json(Path(command[log_index])) != logs:
            write_json(Path(command[log_index]), logs)
