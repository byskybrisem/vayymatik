"""Full-video layout-QA benchmark: legacy renderStill loop vs batched renderFrames, same samples.

Builds a production-scale fixture (1080x1920, 30 FPS, 1581 frames, 13 native-plate scenes with
transitions, captions and disclaimers, a few deliberately overflowing caption words) and checks that
the new audit samples the identical 527 frames and reports identical findings.
Usage: python3 tests/qa_full_benchmark.py [--skip-legacy] [--out result.json]
"""
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from vayy.paths import ENGINE, ENGINE_PUBLIC

W, H, FPS = 1080, 1920, 30
DURS = [187, 170, 150, 148, 148, 132, 121, 111, 99, 90, 83, 71, 71]
TRANS = ["fade", "whip", "zoom", "flash", "glitch", "blur", "whip", "fade", "zoom", "glitch", "flash", "blur"]
N = sum(DURS)
OUT = Path(sys.argv[sys.argv.index("--out")+1]) if "--out" in sys.argv else Path("qa-benchmark.json")
current = ENGINE_PUBLIC/"current"


def build_fixture():
    scenes, start = [], 0
    for i, d in enumerate(DURS):
        name = f"plate{i}.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                        f"testsrc2=size={W}x{H}:rate={FPS}:duration={d/FPS:.4f},hue=h={i*28}", "-vf", "format=yuv420p",
                        "-c:v", "libx264", "-crf", "12", str(current/name)], check=True)
        scene = dict(id=f"s{i}", type="cartoon", dur=d, props=dict(src=f"current/{name}", plateTitles=[]))
        scene["from"] = start
        if i:
            scene["transitionIn"] = dict(type=TRANS[i-1], dur=14, dir="left")
        scenes.append(scene)
        start += d
    pages = []
    for k, a in enumerate(range(6, N-30, 36)):
        long_word = "OLAĞANÜSTÜLEŞTİRİCİLERİNDENMİŞSİNİZCESİNE" if k % 11 == 5 else "ALTYAZI"
        words = [dict(text=long_word, style="accent", **{"from": a, "to": a+14}), dict(text="TESTİ", style="plain", **{"from": a+14, "to": a+28})]
        pages.append(dict(words=words, **{"from": a, "to": a+30}))
    return dict(topic="qa-fixture", fps=FPS, width=W, height=H, durationInFrames=N,
                brand=dict(watermark=dict(text="VAYYMATİK", show=True)), audioSrc=None, scenes=scenes,
                captions=pages, foreignWords=[], disclaimer=[dict(text="Temsili", **{"from": 10, "to": 200})])


def run(args, label):
    t = time.time()
    subprocess.run(["node", *args], cwd=ENGINE, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return round(time.time()-t, 1)


def findings(path):
    audit = json.loads(Path(path).read_text())
    rows = sorted(json.dumps(json.loads(l["text"].split("[OVERFLOW] ", 1)[1]), sort_keys=True) for l in audit["logs"])
    return audit["frames_checked"], rows


def main():
    backup = None
    if current.exists():
        backup = current.with_name("current.bak-benchmark")
        shutil.rmtree(backup, ignore_errors=True)
        current.rename(backup)
    work = (Path(__file__).resolve().parents[1]/"build"/"qa-benchmark")
    work.mkdir(parents=True, exist_ok=True)
    try:
        current.mkdir(parents=True)
        (current/"timeline.json").write_text(json.dumps(build_fixture()))
        result = dict(frames=N, size=f"{W}x{H}", cpus=len(os.sched_getaffinity(0)))
        new = work/"new.json"
        result["batched_concurrency2_s"] = run(["audit.mjs", "--step", "3", "--concurrency", "2", "--out", str(new)], "new2")
        c4 = work/"new4.json"
        result["batched_concurrency4_s"] = run(["audit.mjs", "--step", "3", "--concurrency", "4", "--out", str(c4)], "new4")
        shards = []
        t = time.time()
        procs = []
        for i in range(2):
            out = work/f"shard{i}.json"
            shards.append(str(out))
            procs.append(subprocess.Popen(["node", "audit.mjs", "--step", "3", "--concurrency", "2", "--shard", f"{i}/2",
                                           "--identity", "bench", "--out", str(out)], cwd=ENGINE,
                                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        assert all(p.wait() == 0 for p in procs)
        merged = work/"merged.json"
        subprocess.run(["node", "audit.mjs", "--merge", ",".join(shards), "--out", str(merged)], cwd=ENGINE, check=True, stdout=subprocess.DEVNULL)
        result["two_shard_processes_s"] = round(time.time()-t, 1)
        base = findings(new)
        assert base[0] == 527 == -(-N//3), base[0]
        for other in (c4, merged):
            assert findings(other) == base, f"{other} differs from batched baseline"
        if "--skip-legacy" not in sys.argv:
            legacy = work/"legacy.json"
            result["legacy_serial_s"] = run(["tests/audit-legacy.mjs", "--step", "3", "--out", str(legacy)], "legacy")
            old = findings(legacy)
            assert old == base, f"legacy and batched audit differ: {old[0]} vs {base[0]} frames, {len(old[1])} vs {len(base[1])} findings"
            result["speedup_vs_legacy_c2"] = round(result["legacy_serial_s"]/result["batched_concurrency2_s"], 2)
            result["speedup_vs_legacy_c4"] = round(result["legacy_serial_s"]/result["batched_concurrency4_s"], 2)
        result.update(frames_checked=base[0], findings=len(base[1]), identical_findings=True)
        OUT.write_text(json.dumps(result, indent=1))
        print(json.dumps(result))
    finally:
        shutil.rmtree(current, ignore_errors=True)
        if backup:
            backup.rename(current)


main()
