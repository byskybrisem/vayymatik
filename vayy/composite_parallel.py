"""Distributed final composite: full timeline per worker, exact ranges, verified join.

Only a trusted provisioned pool may run production. Never lower quality or skip QA.
"""
from __future__ import annotations
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from .paths import ENGINE, ENGINE_PUBLIC, build_dir
from .studio import check_clip
from .studio.performance import slots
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

def digest_inputs():
    # Conservative identity: every visual input, source, dependency lock and render script.
    # Includes audio/timeline to avoid stale results across edits. No unsafe partial reuse.
    h = hashlib.sha256()
    for folder in ("src", "public"):
        for p in sorted((ENGINE/folder).rglob("*")):
            if p.is_file():
                h.update(str(p.relative_to(ENGINE)).encode()+b"\0")
                with p.open("rb") as f:
                    h.update(hashlib.file_digest(f,"sha256").digest())
    for name in ("package-lock.json","render.mjs","lib.mjs"):
        h.update((ENGINE/name).read_bytes())
    return h.hexdigest()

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
    data = dict(topic=topic, digest=digest_inputs(), ranges=ranges(timeline["durationInFrames"],workers),
                total=timeline["durationInFrames"], width=timeline["width"], height=timeline["height"],
                fps=timeline["fps"], crf=brand["render"]["crf"], preset=brand["render"].get("preset","slow"))
    plan_path(topic).write_text(json.dumps(data,sort_keys=True))
    return data

def read_plan(topic):
    p = json.loads(plan_path(topic).read_text())
    if p["topic"] != topic or p["ranges"] != ranges(p["total"],len(p["ranges"])) or p["digest"] != digest_inputs():
        raise ValueError("Composite input or frame coverage mismatch")
    return p

def filename(r):
    return f"{r['idx']:03d}-{r['first']:08d}-{r['last']:08d}.mp4"

def render(topic, idx):
    p = read_plan(topic)
    r = next(x for x in p["ranges"] if x["idx"]==idx)
    name = filename(r)
    count = r["last"]-r["first"]+1
    out = Path("composite-out")
    out.mkdir(exist_ok=True)
    # Cache only identical complete input/render settings on the selected trusted worker.
    # Bind browser/encoder versions when an explicit browser is configured; otherwise avoid persistent cache.
    browser = os.environ.get("REMOTION_BROWSER")
    cache = None
    if browser and Path(browser).is_file():
        identity = hashlib.sha256(json.dumps([p["digest"],p["crf"],p["preset"],
            subprocess.check_output([browser,"--version"],text=True),
            subprocess.check_output(["ffmpeg","-version"],text=True)],sort_keys=True).encode()).hexdigest()
        cache = Path(os.environ.get("VAYY_COMPOSITE_CACHE",str(Path.home()/".cache/vayymatik/composite")))/identity
        cache.mkdir(parents=True,exist_ok=True)
    def validate(clip):
        check_clip(clip,spec(p,count))
    if cache:
        old = cache/name
        try:
            validate(old)
            logs = json.loads(old.with_suffix(".json").read_text())
            if not isinstance(logs,list): raise ValueError("Invalid checkpoint log")
            shutil.copy2(old,out/name)
            shutil.copy2(old.with_suffix(".json"),(out/name).with_suffix(".json"))
            return
        except (OSError,ValueError,KeyError,IndexError,subprocess.CalledProcessError):
            pass
    with tempfile.TemporaryDirectory() as tmp:
        clip = Path(tmp)/name
        log = clip.with_suffix(".json")
        subprocess.run(["node","render.mjs","--out",str(clip),"--log",str(log),
                        "--frames",f"{r['first']}-{r['last']}","--concurrency",str(slots(4)),
                        "--crf",str(p["crf"]),"--preset",p["preset"]],cwd=ENGINE,check=True)
        validate(clip)
        if not isinstance(json.loads(log.read_text()),list): raise ValueError("Invalid render log")
        shutil.copy2(clip,out/name)
        shutil.copy2(log,(out/name).with_suffix(".json"))
        if cache:
            with tempfile.TemporaryDirectory(dir=cache) as d:
                candidate = Path(d)/name
                shutil.copy2(clip,candidate)
                shutil.copy2(log,candidate.with_suffix(".json"))
                candidate.with_suffix(".json").replace((cache/name).with_suffix(".json"))
                candidate.replace(cache/name)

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
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        work = Path(tmp)
        listing = work/"clips.txt"
        lines = ["ffconcat version 1.0"]
        for i,r in enumerate(p["ranges"]):
            clip = found[filename(r)]
            count = r["last"]-r["first"]+1
            check_clip(clip,spec(p,count))
            part_logs = json.loads(clip.with_suffix(".json").read_text())
            if not isinstance(part_logs,list): raise ValueError("Invalid shard log")
            logs.extend(part_logs)
            name = f"{i:03d}.mp4"
            shutil.copy2(clip,work/name)
            lines.extend([f"file {name}",f"duration {count/p['fps']:.9f}"])
        listing.write_text("\n".join(lines)+"\n")
        raw = work/"joined.mp4"
        subprocess.run(["ffmpeg","-v","error","-f","concat","-safe","1","-i",str(listing),
                        "-map","0:v:0","-c","copy","-video_track_timescale","90000",
                        "-movflags","+faststart",str(raw)],check=True)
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
