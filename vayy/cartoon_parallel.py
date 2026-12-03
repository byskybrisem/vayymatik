"""Deterministic native-frame shards for authorized VAYYMATIK render machines.

Usage: python -m vayy.cartoon_parallel plan TOPIC [WORKERS]
       python -m vayy.cartoon_parallel render TOPIC INDEX
       python -m vayy.cartoon_parallel collect TOPIC ARTIFACTS
"""
from __future__ import annotations

import bisect
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from . import cartoon
from .paths import CACHE, TOPICS, build_dir
from .joinutil import concat_exact
from .studio import check_clip
from .studio.performance import slots

MAX_WORKERS = 20


def _budgets(scenes, count, total):
    """Frames per runner. Uniform cost keeps the exact even split; otherwise cut at the frame
    boundaries whose cumulative cost is closest to k/count of the total (contiguous ranges)."""
    weights = [float(s.get("cost", 1.0)) for s in scenes]
    if any(not math.isfinite(w) or w <= 0 for w in weights):
        raise ValueError("Scene costs must be positive finite numbers")
    if len(set(weights)) == 1:
        base, extra = divmod(total, count)
        return [base + int(i < extra) for i in range(count)]
    prefix, frames = [0.0], [0]
    for s, w in zip(scenes, weights):
        frames.append(frames[-1] + s["dur"])
        prefix.append(prefix[-1] + w * s["dur"])

    def cum(j):
        i = min(bisect.bisect_right(frames, j) - 1, len(scenes) - 1)
        return prefix[i] + (j - frames[i]) * weights[i]

    cuts = [0]
    for k in range(1, count):
        target = prefix[-1] * k / count
        lo, hi = cuts[-1] + 1, total - (count - k)
        j = bisect.bisect_left(range(total + 1), target, key=cum)
        j = min(max(j, lo), hi)
        if j > lo and abs(cum(j - 1) - target) <= abs(cum(j) - target):
            j -= 1
        cuts.append(j)
    cuts.append(total)
    return [b - a for a, b in zip(cuts, cuts[1:])]


def partition(scenes, workers=MAX_WORKERS):
    """Contiguous, exact frame coverage balanced by estimated cost.

    A scene may carry "cost" (relative render cost per frame, default 1). With equal costs every
    runner gets the same number of frames (+/-1); otherwise each runner's cost is within one frame
    of the ideal share, so slow 3D scenes spread over more runners than cheap ones."""
    if type(workers) is not int or not 1 <= workers <= MAX_WORKERS:
        raise ValueError("workers must be between 1 and 20")
    ids = [s["id"] for s in scenes]
    if not ids or len(ids) != len(set(ids)):
        raise ValueError("Scene IDs must be unique and nonempty")
    if any(type(s["dur"]) is not int or s["dur"] < 1 for s in scenes):
        raise ValueError("Scene durations must be positive frame counts")
    total = sum(s["dur"] for s in scenes)
    count = min(workers, total)
    bins = []
    scene_index, first = 0, 0
    for idx, budget in enumerate(_budgets(scenes, count, total)):
        runner = {"idx": idx, "frames": budget, "cost": 0.0, "parts": []}
        remaining = budget
        while remaining:
            s = scenes[scene_index]
            take = min(remaining, s["dur"] - first)
            runner["parts"].append({"scene": s["id"], "first": first, "last": first+take-1})
            runner["cost"] += take * float(s.get("cost", 1.0))
            remaining -= take
            first += take
            if first == s["dur"]:
                scene_index += 1
                first = 0
        runner["cost"] = round(runner["cost"], 6)
        bins.append(runner)
    return bins


def safe_topic(topic):
    if not re.fullmatch(r"[A-Za-z0-9_-]+(?:@wide)?", topic):
        raise ValueError("Invalid topic")
    return topic


def history_path():
    return Path(os.environ.get("VAYY_COST_HISTORY", str(CACHE/"cartoon-cost.json")))


def load_history():
    try:
        data = json.loads(history_path().read_text())
        return {k: float(v) for k, v in data.items() if float(v) > 0 and math.isfinite(float(v))}
    except (OSError, ValueError, TypeError):
        return {}


def record_history(samples):
    """Merge measured seconds/frame (EMA) so the next plan balances on real cost. Atomic."""
    if not samples:
        return
    history = load_history()
    for key, value in samples.items():
        history[key] = round(0.5*history[key] + 0.5*value, 6) if key in history else round(value, 6)
    path = history_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False, suffix=".tmp") as stream:
        json.dump(history, stream, sort_keys=True)
    os.replace(stream.name, path)


def estimate_costs(topic, scenes):
    """Relative cost per frame: measured history, else the authored props.renderCost hint, else 1."""
    history = load_history()
    name = topic.removesuffix("@wide")
    measured = {s["id"]: history.get(f'{name}/{s["props"]["entry"]}') for s in scenes}
    known = sorted(v for v in measured.values() if v)
    median = known[len(known)//2] if known else None
    result = {}
    for s in scenes:
        hint = s["props"].get("renderCost")
        if hint is not None and (type(hint) not in (int, float) or not math.isfinite(hint) or hint <= 0):
            raise ValueError("props.renderCost must be a positive number")
        value = measured[s["id"]]
        if value is None:
            value = (hint or 1.0) * (median or 1.0)
        result[s["id"]] = round(float(value), 6)
    return result


def make_plan(topic, workers=MAX_WORKERS):
    safe_topic(topic)
    tl = json.loads((build_dir(topic)/"timeline.json").read_text())
    if any(s["type"] != "cartoon" for s in tl["scenes"]):
        raise ValueError("Only cartoon scenes may use distributed rendering")
    source = TOPICS/topic.removesuffix("@wide")/"cartoon"
    gl = os.environ.get("VAYY_CARTOON_GL", "swangle")
    if gl not in {"swangle", "angle", "egl", "vulkan", "swiftshader"}:
        raise ValueError("Invalid rendering backend")
    scenes = {}
    if len({s["id"] for s in tl["scenes"]}) != len(tl["scenes"]):
        raise ValueError("Duplicate scene IDs")
    digests = {}
    for s in tl["scenes"]:
        entry = s["props"]["entry"]
        cartoon.scene_entry(source, entry)
        if entry not in digests:
            digests[entry] = cartoon.scene_digest(source, entry)
        data, spec, key = cartoon.plate_identity(tl, s, digests[entry], gl)
        scenes[s["id"]] = dict(entry=entry, data=data, spec=spec, key=key, source_hash=digests[entry])
    costs = estimate_costs(topic, tl["scenes"])
    for sid, c in costs.items():
        scenes[sid]["cost"] = c
    weighted = [dict(id=s["id"], dur=s["dur"], cost=costs[s["id"]]) for s in tl["scenes"]]
    return dict(topic=topic, revision=cartoon.REVISION, gl=gl, scenes=scenes,
                runners=partition(weighted, workers))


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
    if plan["topic"] != topic or plan["revision"] != cartoon.REVISION:
        raise ValueError("Plan or source revision mismatch")
    if plan["gl"] != os.environ.get("VAYY_CARTOON_GL", "swangle"):
        raise ValueError("Rendering backend mismatch")
    runner = next(r for r in plan["runners"] if r["idx"] == idx)
    # Only this runner's scenes must match the planner's dependency digests.
    for scene in {p["scene"] for p in runner["parts"]}:
        s = plan["scenes"][scene]
        if cartoon.scene_digest(source, s["entry"]) != s["source_hash"]:
            raise ValueError(f"Scene source mismatch: {scene}")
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
            started = time.monotonic()
            with tempfile.TemporaryDirectory(dir=cache) as folder:
                tmp = Path(folder)/name
                cartoon._render_clip(studio, s["entry"], s["data"], s["spec"], tmp,
                                     slots(4), logs/(name+".log"), plan["gl"], (a,b),
                                     validate=lambda clip: check_clip(clip, spec))
                check_clip(tmp, spec)
                tmp.replace(clip)
            # Measured cost travels with the shard artifact; collect() feeds the next plan.
            (out/(name+".cost.json")).write_text(json.dumps(dict(
                key=f'{topic.removesuffix("@wide")}/{s["entry"]}', frames=b-a+1,
                seconds=round(time.monotonic()-started, 3))))
        shutil.copy2(clip, out/name)


def collect(topic, artifacts):
    plan = json.loads(plan_path(topic).read_text())
    # Require the same canonical plan on the assembler, computed from its own audio timeline.
    fresh = make_plan(topic, len(plan["runners"]))
    for key in ("topic", "revision", "gl"):
        if fresh[key] != plan[key]:
            raise ValueError(f"Assembler plan mismatch: {key}")
    # Scene identities (incl. dependency digests) must match; the cost estimate is advisory only.
    identity = lambda scenes: {k: {f: v for f, v in s.items() if f != "cost"} for k, s in scenes.items()}
    if identity(fresh["scenes"]) != identity(plan["scenes"]):
        raise ValueError("Assembler plan mismatch: scenes")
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
    measured = {}
    for c in Path(artifacts).rglob("*.cost.json"):
        try:
            row = json.loads(c.read_text())
            if row["frames"] >= 1 and row["seconds"] > 0:
                total, frames = measured.get(row["key"], (0.0, 0))
                measured[row["key"]] = (total + row["seconds"], frames + row["frames"])
        except (OSError, ValueError, KeyError, TypeError):
            continue
    record_history({k: t/f for k, (t, f) in measured.items()})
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
            tmp = Path(folder)/"joined.mp4"
            # Stream copy, exact frame-grid timestamps, decoded hashes equal to the shards' (joinutil).
            concat_exact([(found[n], b-a+1) for a,b,n in parts], tmp, s["spec"]["fps"])
            check_clip(tmp,s["spec"])
            tmp.replace(clip)
            # Measured cost travels with the shard artifact; collect() feeds the next plan.
            (out/(name+".cost.json")).write_text(json.dumps(dict(
                key=f'{topic.removesuffix("@wide")}/{s["entry"]}', frames=b-a+1,
                seconds=round(time.monotonic()-started, 3))))
        shutil.copy2(clip, out/name)


def collect(topic, artifacts):
    plan = json.loads(plan_path(topic).read_text())
    # Require the same canonical plan on the assembler, computed from its own audio timeline.
    fresh = make_plan(topic, len(plan["runners"]))
    for key in ("topic", "revision", "gl"):
        if fresh[key] != plan[key]:
            raise ValueError(f"Assembler plan mismatch: {key}")
    # Scene identities (incl. dependency digests) must match; the cost estimate is advisory only.
    identity = lambda scenes: {k: {f: v for f, v in s.items() if f != "cost"} for k, s in scenes.items()}
    if identity(fresh["scenes"]) != identity(plan["scenes"]):
        raise ValueError("Assembler plan mismatch: scenes")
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
    measured = {}
    for c in Path(artifacts).rglob("*.cost.json"):
        try:
            row = json.loads(c.read_text())
            if row["frames"] >= 1 and row["seconds"] > 0:
                total, frames = measured.get(row["key"], (0.0, 0))
                measured[row["key"]] = (total + row["seconds"], frames + row["frames"])
        except (OSError, ValueError, KeyError, TypeError):
            continue
    record_history({k: t/f for k, (t, f) in measured.items()})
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
