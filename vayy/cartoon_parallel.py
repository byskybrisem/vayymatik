"""Deterministic native-frame shards for authorized VAYYMATIK render machines.

Usage: python -m vayy.cartoon_parallel plan TOPIC [WORKERS]
       python -m vayy.cartoon_parallel render TOPIC INDEX
       python -m vayy.cartoon_parallel collect TOPIC ARTIFACTS
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from . import cartoon
from .paths import CACHE, TOPICS, build_dir
from .studio import check_clip
from .studio.performance import slots

MAX_WORKERS = 20


def partition(scenes, workers=MAX_WORKERS):
    if type(workers) is not int or not 1 <= workers <= MAX_WORKERS:
        raise ValueError("workers must be between 1 and 20")
    ids = [s["id"] for s in scenes]
    if not ids or len(ids) != len(set(ids)):
        raise ValueError("Scene IDs must be unique and nonempty")
    if any(type(s["dur"]) is not int or s["dur"] < 1 for s in scenes):
        raise ValueError("Scene durations must be positive frame counts")
    total = sum(s["dur"] for s in scenes)
    count = min(workers, total)
    base, extra = divmod(total, count)
    bins = []
    scene_index, first = 0, 0
    for idx in range(count):
        budget = base + int(idx < extra)
        runner = {"idx": idx, "frames": budget, "parts": []}
        remaining = budget
        while remaining:
            s = scenes[scene_index]
            take = min(remaining, s["dur"] - first)
            runner["parts"].append({"scene": s["id"], "first": first, "last": first+take-1})
            remaining -= take
            first += take
            if first == s["dur"]:
                scene_index += 1
                first = 0
        bins.append(runner)
    return bins


def safe_topic(topic):
    if not re.fullmatch(r"[A-Za-z0-9_-]+(?:@wide)?", topic):
        raise ValueError("Invalid topic")
    return topic


def make_plan(topic, workers=MAX_WORKERS):
    safe_topic(topic)
    tl = json.loads((build_dir(topic)/"timeline.json").read_text())
    if any(s["type"] != "cartoon" for s in tl["scenes"]):
        raise ValueError("Only cartoon scenes may use distributed rendering")
    source = TOPICS/topic.removesuffix("@wide")/"cartoon"
    source_hash = cartoon._digest(source)
    gl = os.environ.get("VAYY_CARTOON_GL", "swangle")
    if gl not in {"swangle", "angle", "egl", "vulkan", "swiftshader"}:
        raise ValueError("Invalid rendering backend")
    scenes = {}
    if len({s["id"] for s in tl["scenes"]}) != len(tl["scenes"]):
        raise ValueError("Duplicate scene IDs")
    for s in tl["scenes"]:
        cartoon.scene_entry(source, s["props"]["entry"])
        data, spec, key = cartoon.plate_identity(tl, s, source_hash, gl)
        scenes[s["id"]] = dict(entry=s["props"]["entry"], data=data, spec=spec, key=key)
    return dict(topic=topic, revision=cartoon.REVISION, gl=gl, source_hash=source_hash,
                scenes=scenes, runners=partition(tl["scenes"], workers))


def plan_path(topic):
    return build_dir(safe_topic(topic))/"distributed-plan.json"


def part_name(key, first, last, scene):
    tag = hashlib.sha256(scene.encode()).hexdigest()[:16]
    return f"{key}-{tag}-{first:08d}-{last:08d}.mp4"


def valid_clip(path, spec):
    try:
        if path.is_file():
            check_clip(path, spec)
            return True
    except (ValueError, KeyError, IndexError, subprocess.CalledProcessError):
        pass
    return False


def render(topic, idx):
    plan = json.loads(plan_path(topic).read_text())
    source = TOPICS/topic.removesuffix("@wide")/"cartoon"
    if plan["topic"] != topic or plan["revision"] != cartoon.REVISION or cartoon._digest(source) != plan["source_hash"]:
        raise ValueError("Plan or source revision mismatch")
    if plan["gl"] != os.environ.get("VAYY_CARTOON_GL", "swangle"):
        raise ValueError("Rendering backend mismatch")
    runner = next(r for r in plan["runners"] if r["idx"] == idx)
    # Persistent outside the checkout, on trusted dedicated render hosts.
    cache = Path(os.environ.get("VAYY_CARTOON_SHARD_CACHE", str(Path.home()/".cache/vayymatik/shards")))
    cache.mkdir(parents=True, exist_ok=True)
    out = Path("shards-out")
    out.mkdir(exist_ok=True)
    logs = build_dir(topic)/f"shard-{idx}"
    studio = None
    for p in runner["parts"]:
        s = plan["scenes"][p["scene"]]
        a, b = p["first"], p["last"]
        spec = dict(s["spec"], frames=b-a+1)
        name = part_name(s["key"], a, b, p["scene"])
        clip = cache/name
        if not valid_clip(clip, spec):
            if studio is None:
                studio = cartoon.setup()
                cartoon._stage_source(studio, source)
            with tempfile.TemporaryDirectory(dir=cache) as folder:
                tmp = Path(folder)/name
                cartoon._render_clip(studio, s["entry"], s["data"], s["spec"], tmp,
                                     slots(4), logs/(name+".log"), plan["gl"], (a,b))
                check_clip(tmp, spec)
                tmp.replace(clip)
        shutil.copy2(clip, out/name)


def collect(topic, artifacts):
    plan = json.loads(plan_path(topic).read_text())
    # Require the same canonical plan on the assembler, computed from its own audio timeline.
    fresh = make_plan(topic, len(plan["runners"]))
    for key in ("topic", "revision", "gl", "source_hash", "scenes"):
        if fresh[key] != plan[key]:
            raise ValueError(f"Assembler plan mismatch: {key}")
    found = {}
    for p in Path(artifacts).rglob("*.mp4"):
        if p.name in found:
            raise ValueError(f"Duplicate shard: {p.name}")
        found[p.name] = p
    expected = {}
    for runner in plan["runners"]:
        for p in runner["parts"]:
            s = plan["scenes"][p["scene"]]
            expected.setdefault(p["scene"], []).append((p["first"],p["last"],
                part_name(s["key"],p["first"],p["last"],p["scene"])))
    names = {n for parts in expected.values() for _,_,n in parts}
    if names != set(found):
        raise ValueError(f"Missing or unexpected shards: {names ^ set(found)}")
    dest = CACHE/"cartoon-plates"
    dest.mkdir(parents=True, exist_ok=True)
    for scene, s in plan["scenes"].items():
        parts = sorted(expected[scene])
        next_frame = 0
        for a,b,n in parts:
            if a != next_frame or b < a:
                raise ValueError(f"Gap or overlap: {scene}")
            check_clip(found[n], dict(s["spec"],frames=b-a+1))
            next_frame = b+1
        if next_frame != s["spec"]["frames"]:
            raise ValueError(f"Wrong frame coverage: {scene}")
        clip = dest/(s["key"]+".mp4")
        if valid_clip(clip, s["spec"]):
            continue
        with tempfile.TemporaryDirectory(dir=dest) as folder:
            work = Path(folder)
            # Controlled filenames avoid quoting/escaping arbitrary paths in ffconcat.
            lines = ["ffconcat version 1.0"]
            for i,(a,b,n) in enumerate(parts):
                path = work/f"{i:05d}.mp4"
                shutil.copy2(found[n], path)
                lines.extend([f"file {path.name}", f"duration {(b-a+1)/s['spec']['fps']:.9f}"])
            listing = work/"list.txt"
            listing.write_text("\n".join(lines)+"\n")
            tmp = work/"joined.mp4"
            subprocess.run(["ffmpeg","-v","error","-f","concat","-safe","1","-i",str(listing),
                            "-map","0:v:0","-c","copy","-video_track_timescale","90000",
                            "-movflags","+faststart",str(tmp)],check=True)
            check_clip(tmp,s["spec"])
            tmp.replace(clip)


def main():
    action, topic, *args = sys.argv[1:]
    safe_topic(topic)
    if action == "plan":
        plan = make_plan(topic, int(args[0]) if args else MAX_WORKERS)
        plan_path(topic).write_text(json.dumps(plan, ensure_ascii=False, indent=2))
        print(json.dumps({"include":[{"idx":r["idx"]} for r in plan["runners"]]}))
    elif action == "render":
        render(topic,int(args[0]))
    elif action == "collect":
        collect(topic,args[0])
    else:
        raise ValueError("Unknown command")


if __name__ == "__main__":
    main()
