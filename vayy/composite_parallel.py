"""Distributed final composite: full timeline per worker, exact ranges, verified join.

Only a trusted provisioned pool may run production. Never lower quality or skip QA.
"""
from __future__ import annotations
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from .paths import ENGINE, ENGINE_PUBLIC, build_dir
from .joinutil import concat_exact
from .studio import check_clip
from .studio.checkpoint import fingerprint, window_key
from .studio.performance import render_attempts, slots
from .cartoon_parallel import safe_topic

def ranges(total, workers):
    if type(total) is not int or total < 1 or type(workers) is not int or not 1 <= workers <= 20:
        raise ValueError("Invalid frame count or worker limit")
    n = min(total, workers)
    base, extra = divmod(total, n)
    first = 0
    result = []
    for idx in range(n):
        count = base + int(idx < extra)
        result.append(dict(idx=idx, first=first, last=first+count-1))
        first += count
    return result

def spec(timeline, frames):
    return dict(size=[timeline["width"], timeline["height"]], fps=timeline["fps"], frames=frames)

def settings(crf, preset):
    # Pixel-relevant render flags only (see studio.checkpoint.VOLATILE); render.mjs/lib.mjs, the
    # engine sources, lock file and public assets are hashed by checkpoint.fingerprint.
    return ["node", "render.mjs", "--crf", str(crf), "--preset", preset]


def identities(timeline, rngs, crf, preset):
    """Code/settings fingerprint plus one content key per frame range.

    A range key covers only what can change its pixels: the scenes, captions, disclaimers and
    plate files overlapping the range, brand and global timeline fields, and its absolute frame
    numbers (grain, springs and transitions are frame-driven). Audio is muted in these renders, so
    audio-only edits never invalidate a range, and an edit invalidates only the ranges it touches."""
    media = {}
    code = fingerprint(settings(crf, preset), media)
    keys = {r["idx"]: window_key(timeline, r["first"], r["last"]+1, media) for r in rngs}
    return code, keys


def affected(old, new):
    """Indices of ranges in `new` whose content key is absent from `old` (same frame bounds)."""
    if old is None or old.get("fingerprint") != new["fingerprint"]:
        return [r["idx"] for r in new["ranges"]]
    before = {(r["first"], r["last"], old["keys"][str(r["idx"])]) for r in old["ranges"]}
    return [r["idx"] for r in new["ranges"] if (r["first"], r["last"], new["keys"][str(r["idx"])]) not in before]


def plan_path(topic):
    return build_dir(safe_topic(topic))/"composite-plan.json"


def plan(topic, workers):
    from .build import load_topic
    _, brand = load_topic(topic)
    timeline = json.loads((ENGINE_PUBLIC/"current/timeline.json").read_text())
    if timeline["topic"] != topic or not all(s["type"] == "cartoon" and s["props"].get("src") for s in timeline["scenes"]):
        raise ValueError("Expected prepared native cartoon timeline")
    if timeline["fps"] != 30 or (timeline["width"],timeline["height"]) not in {(1080,1920),(1920,1080)}:
        raise ValueError("Expected native full HD, 30 FPS")
    rngs = ranges(timeline["durationInFrames"], workers)
    crf, preset = brand["render"]["crf"], brand["render"].get("preset", "slow")
    code, keys = identities(timeline, rngs, crf, preset)
    data = dict(topic=topic, fingerprint=code, keys={str(i): k for i, k in keys.items()}, ranges=rngs,
                total=timeline["durationInFrames"], width=timeline["width"], height=timeline["height"],
                fps=timeline["fps"], crf=crf, preset=preset)
    old = None
    try:
        old = json.loads(plan_path(topic).read_text())
        if old.get("topic") != topic:
            old = None
    except (OSError, ValueError):
        pass
    data["affected"] = affected(old, data)
    plan_path(topic).write_text(json.dumps(data, sort_keys=True))
    return data


def read_plan(topic):
    p = json.loads(plan_path(topic).read_text())
    if p["topic"] != topic or p["ranges"] != ranges(p["total"], len(p["ranges"])):
        raise ValueError("Composite input or frame coverage mismatch")
    timeline = json.loads((ENGINE_PUBLIC/"current/timeline.json").read_text())
    if timeline["durationInFrames"] != p["total"]:
        raise ValueError("Composite input or frame coverage mismatch")
    code, keys = identities(timeline, p["ranges"], p["crf"], p["preset"])
    if code != p["fingerprint"] or {str(i): k for i, k in keys.items()} != p["keys"]:
        raise ValueError("Composite input or frame coverage mismatch")
    return p


def _browser():
    # Mirrors engine/lib.mjs findBrowser so the cache is bound to the executable that renders.
    explicit = os.environ.get("REMOTION_BROWSER")
    if explicit and Path(explicit).is_file():
        return explicit
    base = Path("/opt/pw-browsers")
    if base.is_dir():
        found = sorted(base.glob("chromium_headless_shell*/chrome-headless-shell-linux64/chrome-headless-shell"), reverse=True)
        if found:
            return str(found[0])
    return None  # Remotion-managed browser: pinned by package-lock.json (already fingerprinted)


def runtime_identity():
    parts = [platform.system(), platform.machine()]
    for command in (["ffmpeg", "-version"], ["node", "--version"]):
        parts.append(subprocess.check_output(command, text=True).splitlines()[0])
    browser = _browser()
    parts.append(subprocess.check_output([browser, "--version"], text=True).strip() if browser else "remotion-managed")
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()


def cache_dir(p, runtime=None):
    root = Path(os.environ.get("VAYY_COMPOSITE_CACHE", str(Path.home()/".cache/vayymatik/composite")))
    folder = root/(runtime or runtime_identity())[:24]/p["fingerprint"][:32]
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def cache_name(p, r):
    return f"{r['first']:08d}-{r['last']-r['first']+1}-{p['keys'][str(r['idx'])]}.mp4"


def filename(r):
    return f"{r['idx']:03d}-{r['first']:08d}-{r['last']:08d}.mp4"

def render(topic, idx):
    return render_range(read_plan(topic), idx)


def render_range(p, idx):
    r = next(x for x in p["ranges"] if x["idx"]==idx)
    name = filename(r)
    count = r["last"]-r["first"]+1
    out = Path("composite-out")
    out.mkdir(exist_ok=True)
    cache = cache_dir(p)
    stored = cache/cache_name(p, r)

    def validate(clip):
        check_clip(clip, spec(p, count))

    def emit(clip, log):
        shutil.copy2(clip, out/name)
        shutil.copy2(log, (out/name).with_suffix(".json"))

    # Reuse only a validated range with the identical content key, settings, engine and runtime.
    try:
        validate(stored)
        if not isinstance(json.loads(stored.with_suffix(".json").read_text()), list):
            raise ValueError("Invalid checkpoint log")
        emit(stored, stored.with_suffix(".json"))
        print(f"[composite] range {idx} frames {r['first']}-{r['last']}: verified cache hit", flush=True)
        return
    except (OSError, ValueError, KeyError, IndexError, subprocess.CalledProcessError):
        pass
    print(f"[composite] range {idx} frames {r['first']}-{r['last']}: rendering", flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        clip = Path(tmp)/name
        log = clip.with_suffix(".json")
        # Tab count never changes pixels (--concurrency is excluded from every identity). A failed or
        # invalid attempt is retried in a fresh process (fresh browser) with half the tabs.
        tabs, attempts = slots(4), render_attempts()
        for attempt in range(1, attempts+1):
            try:
                clip.unlink(missing_ok=True)
                subprocess.run(["node","render.mjs","--out",str(clip),"--log",str(log),
                                "--frames",f"{r['first']}-{r['last']}","--concurrency",str(tabs),
                                "--crf",str(p["crf"]),"--preset",p["preset"]],cwd=ENGINE,check=True)
                validate(clip)
                if not isinstance(json.loads(log.read_text()),list): raise ValueError("Invalid render log")
                break
            except (OSError, ValueError, KeyError, IndexError, subprocess.CalledProcessError) as error:
                if attempt == attempts:
                    raise
                print(f"[composite] range {idx} attempt {attempt}/{attempts} failed ({error}); "
                      f"retrying with {max(1, tabs//2)} tab(s)", flush=True)
                tabs = max(1, tabs//2)
        emit(clip, log)
        # Atomic publication: concurrent writers on a shared cache can only race to identical content.
        with tempfile.TemporaryDirectory(dir=cache) as d:
            candidate = Path(d)/stored.name
            shutil.copy2(clip, candidate)
            shutil.copy2(log, candidate.with_suffix(".json"))
            os.replace(candidate.with_suffix(".json"), stored.with_suffix(".json"))
            os.replace(candidate, stored)

def join(p, artifacts, output, log_path):
    if p["ranges"] != ranges(p["total"],len(p["ranges"])):
        raise ValueError("Invalid coverage")
    expected = {filename(r):r for r in p["ranges"]}
    found = {}
    for path in Path(artifacts).rglob("*.mp4"):
        if path.name in found: raise ValueError("Duplicate compositor shard")
        found[path.name]=path
    if set(expected)!=set(found): raise ValueError("Missing or unexpected compositor shard")
    output = Path(output)
    output.parent.mkdir(parents=True,exist_ok=True)
    logs = []
    clips = []
    for r in p["ranges"]:
        clip = found[filename(r)]
        count = r["last"]-r["first"]+1
        check_clip(clip,spec(p,count))
        part_logs = json.loads(clip.with_suffix(".json").read_text())
        if not isinstance(part_logs,list): raise ValueError("Invalid shard log")
        logs.extend(part_logs)
        clips.append((clip,count))
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        raw = Path(tmp)/"joined.mp4"
        # Stream copy, exact frame-grid timestamps, decoded hashes equal to the ranges' (joinutil).
        concat_exact(clips,raw,p["fps"])
        check_clip(raw,spec(p,p["total"]))
        raw.replace(output)
    Path(log_path).write_text(json.dumps(logs))

def finish(topic, artifacts):
    from .build import finalize_picture
    from .deliver import deliver
    from .qa import run_qa
    p = read_plan(topic)
    b = build_dir(topic)
    join(p,artifacts,b/"video_noaudio.mp4",b/"render_log.json")
    finalize_picture(topic)
    deliver(topic, thumbnail=False)
    return 0 if run_qa(topic) else 2

def main():
    action, topic, *args = sys.argv[1:]
    safe_topic(topic)
    if action=="prepare":
        from .build import build
        build(topic,render=False,prepare_composite=True)
        p=plan(topic,int(args[0]))
        print("COMPOSITE_AFFECTED="+json.dumps(p["affected"]))
        print("COMPOSITE_MATRIX="+json.dumps({"include":[{"idx":r["idx"]} for r in p["ranges"]]}))
    elif action=="render":
        render(topic,int(args[0]))
    elif action=="finish":
        return finish(topic,args[0])
    else:
        raise ValueError("Unknown composite command")
    return 0

if __name__=="__main__":
    sys.exit(main())
