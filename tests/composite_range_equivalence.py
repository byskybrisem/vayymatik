"""Real Remotion check: ranges rendered separately and joined == one sequential render.

Fixture: native-plate (cartoon) timeline with every transition type, captions, disclaimers and the
global grain/vignette, cut mid-transition. Verifies frame order and pixel equivalence (PSNR),
frame counts, cache reuse/invalidation and rejection of missing or duplicated ranges.
Usage: python3 tests/composite_range_equivalence.py [WxH] (default 270x480; 1080x1920 for full size)
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from unittest import mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from vayy import composite_parallel as cp
from vayy.paths import ENGINE, ENGINE_PUBLIC

W, H = map(int, (sys.argv[1] if len(sys.argv) > 1 else "270x480").split("x"))
N, FPS, RANGES = 120, 30, 5
SCENES = [("a", 0, "fade"), ("b", 30, "whip"), ("c", 60, "glitch"), ("d", 90, "flash")]


def plate(path, seed):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                    f"testsrc2=size={W}x{H}:rate={FPS}:duration=1,hue=h={seed*70}", "-vf", "format=yuv420p",
                    "-c:v", "libx264", "-crf", "12", str(path)], check=True)


def brand():
    k = H/1920  # DEFAULT_BRAND geometry scaled so captions, disclaimer and watermark are on canvas
    return dict(safe=dict(top=250*k, bottom=520*k, left=80*k, right=150*k),
                captions=dict(centerY=1235*k, maxWidth=800*k, fontSize=76*k, uppercase=True),
                watermark=dict(text="VAYYMATİK", show=True))


def timeline(plates):
    scenes = []
    for i, (sid, start, tr) in enumerate(SCENES):
        scene = dict(id=sid, type="cartoon", dur=30, props=dict(src=f"current/{plates[i]}", plateTitles=[]))
        scene["from"] = start
        if i:
            scene["transitionIn"] = dict(type=tr, dur=20, dir="left")
        scenes.append(scene)
    word = lambda a, t: dict(text=t, style="accent" if a % 2 else "plain", **{"from": a, "to": a+8})
    captions = [dict(words=[word(a, "ALTYAZI"), word(a+8, "TESTİ")], **{"from": a, "to": a+16}) for a in range(4, 110, 20)]
    return dict(topic="fixture", fps=FPS, width=W, height=H, durationInFrames=N,
                brand=brand(), audioSrc=None, scenes=scenes, captions=captions, foreignWords=[],
                disclaimer=[dict(text="Temsili", **{"from": 5, "to": 70})])


def decode(path):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)  # uint8: 1080x1920x120 frames must fit in RAM


def packets(path):
    out = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:v:0", "-c", "copy",
                                   "-bsf:v", "h264_mp4toannexb,filter_units=pass_types=1|5", "-f", "framecrc", "-"], text=True)
    return [tuple(x.strip() for x in l.split(",")[4:6]) for l in out.splitlines() if l and not l.startswith("#")]  # (size, crc)


def psnr(a, b):
    mse = np.array([np.mean((x.astype(np.float32)-y.astype(np.float32))**2) for x, y in zip(a, b)])
    return 10*np.log10(255**2/np.maximum(mse, 1e-9))


def main():
    current = ENGINE_PUBLIC/"current"
    backup = None
    if current.exists():
        backup = current.with_name("current.bak-equivalence")
        shutil.rmtree(backup, ignore_errors=True)
        current.rename(backup)
    work = Path(tempfile.mkdtemp(prefix="composite-eq-"))
    old_env = {k: os.environ.get(k) for k in ("VAYY_COMPOSITE_CACHE",)}
    os.environ["VAYY_COMPOSITE_CACHE"] = str(work/"cache")
    cwd = Path.cwd()
    try:
        current.mkdir(parents=True)
        names = []
        for i in range(len(SCENES)):
            names.append(f"plate{i}.mp4")
            plate(current/names[-1], i)
        tl = timeline(names)
        (current/"timeline.json").write_text(json.dumps(tl))
        crf, preset = 12, "slow"
        rngs = cp.ranges(N, RANGES)
        assert any(r["first"] in range(30, 50) or r["first"] in range(60, 80) or r["first"] in range(90, 110) for r in rngs)

        t = time.time()
        full = work/"full.mp4"
        subprocess.run(["node", "render.mjs", "--out", str(full), "--log", str(work/"full.json"), "--concurrency", "2",
                        "--crf", str(crf), "--preset", preset], cwd=ENGINE, check=True, stdout=subprocess.DEVNULL)
        t_full = time.time()-t

        ref = work/"reference.mp4"   # near-lossless render of the same frames = ground truth
        subprocess.run(["node", "render.mjs", "--out", str(ref), "--log", str(work/"ref.json"), "--concurrency", "2",
                        "--crf", "1", "--preset", "ultrafast", "--maxrate", "800M", "--bufsize", "1600M"],
                       cwd=ENGINE, check=True, stdout=subprocess.DEVNULL)

        code, keys = cp.identities(tl, rngs, crf, preset)
        p = dict(topic="fixture", fingerprint=code, keys={str(i): k for i, k in keys.items()}, ranges=rngs, total=N,
                 width=W, height=H, fps=FPS, crf=crf, preset=preset)
        parts = work/"parts"
        parts.mkdir()
        os.chdir(work)
        calls = []
        real_run = subprocess.run
        def counting(cmd, *a, **k):
            if cmd and cmd[0] == "node" and "render.mjs" in cmd:
                calls.append(cmd[cmd.index("--frames")+1])
            return real_run(cmd, *a, **k)
        t = time.time()
        with mock.patch.object(cp.subprocess, "run", counting):
            for r in rngs:
                cp.render_range(p, r["idx"])
        t_parts = time.time()-t
        assert len(calls) == RANGES, calls
        for f in (work/"composite-out").iterdir():
            shutil.copy2(f, parts/f.name)
        joined = work/"joined.mp4"
        cp.join(p, parts, joined, work/"joined.json")

        # Stream copy proof: every coded slice (NAL 1/5) in the joined file is byte-identical to the shard's,
        # in order (only in-band parameter sets are re-signalled at joints by the MP4 muxer).
        expected_packets = [pk for r in rngs for pk in packets(parts/cp.filename(r))]
        got = packets(joined)
        assert got == expected_packets and len(got) == N, f"join re-encoded or reordered: {len(got)} vs {len(expected_packets)}; first diff {next((i for i,(x,y) in enumerate(zip(got,expected_packets)) if x!=y), None)}"
        a, b = decode(full), decode(joined)
        assert a.shape == b.shape == (N, H, W, 3), (a.shape, b.shape)
        aligned = psnr(a, b)
        shifted = psnr(a[1:], b[:-1])
        truth = decode(ref)
        q_full, q_join = psnr(truth, a), psnr(truth, b)
        # Non-inferiority against ground truth: the joined video is as faithful as the sequential encode.
        assert q_join.mean() >= q_full.mean() - 0.5, (q_join.mean(), q_full.mean())
        assert q_join.min() >= q_full.min() - 1.5, (q_join.min(), q_full.min(), int(q_join.argmin()))
        assert aligned.min() > 30, f"min PSNR {aligned.min():.1f} at frame {int(aligned.argmin())}"
        assert (aligned[1:] > shifted).all(), "frame order or timing is off by one"
        for r in rngs[1:]:  # seam frames: previous and next frame of the joint
            i = r["first"]
            assert aligned[i-1] > 38 and aligned[i] > 38

        # Cache: identical rerun renders nothing; a one-caption edit renders only the touched range.
        calls.clear()
        shutil.rmtree(work/"composite-out")
        with mock.patch.object(cp.subprocess, "run", counting):
            for r in rngs:
                cp.render_range(p, r["idx"])
        assert calls == [], f"unexpected re-render: {calls}"

        tl2 = json.loads(json.dumps(tl))
        tl2["captions"][-1]["words"][0]["text"] = "DEĞİŞTİ"   # last page only
        (current/"timeline.json").write_text(json.dumps(tl2))
        code2, keys2 = cp.identities(tl2, rngs, crf, preset)
        p2 = dict(p, fingerprint=code2, keys={str(i): k for i, k in keys2.items()})
        touched = [r["idx"] for r in rngs if p["keys"][str(r["idx"])] != p2["keys"][str(r["idx"])]]
        page = tl["captions"][-1]
        expected = [r["idx"] for r in rngs if r["first"] < page["to"] and r["last"] >= page["from"]]
        assert touched == expected and 0 < len(touched) < RANGES, (touched, expected)
        shutil.rmtree(work/"composite-out", ignore_errors=True)
        with mock.patch.object(cp.subprocess, "run", counting):
            for r in rngs:
                cp.render_range(p2, r["idx"])
        assert len(calls) == len(touched), (calls, touched)
        parts2 = work/"parts2"
        shutil.copytree(work/"composite-out", parts2)
        joined2 = work/"joined2.mp4"
        cp.join(p2, parts2, joined2, work/"joined2.json")
        c = decode(joined2)
        untouched = [i for i in range(N) if not any(r["first"] <= i <= r["last"] for r in rngs if r["idx"] in touched)]
        assert (psnr(b[untouched], c[untouched]) > 60).all(), "untouched ranges changed"
        assert psnr(b, c).min() < 60, "edit did not change any frame"

        # Failure paths.
        for victim in ("missing", "duplicate"):
            bad = work/victim
            shutil.copytree(parts, bad)
            first = sorted(bad.glob("*.mp4"))[0]
            if victim == "missing":
                first.unlink()
            else:
                (bad/"x").mkdir()
                shutil.copy2(first, bad/"x"/first.name)
            try:
                cp.join(p, bad, work/f"{victim}.mp4", work/f"{victim}.json")
            except ValueError:
                pass
            else:
                raise AssertionError(f"{victim} range accepted")
        print(json.dumps(dict(ok=True, size=f"{W}x{H}", frames=N, ranges=RANGES, min_psnr_db=round(float(aligned.min()), 1),
                              vs_truth_db=dict(sequential_mean=round(float(q_full.mean()), 2), joined_mean=round(float(q_join.mean()), 2), sequential_min=round(float(q_full.min()), 2), joined_min=round(float(q_join.min()), 2)),
                              full_s=round(t_full, 1), ranges_serial_s=round(t_parts, 1), reused_after_edit=RANGES-len(touched))))
    finally:
        os.chdir(cwd)
        shutil.rmtree(current, ignore_errors=True)
        if backup:
            backup.rename(current)
        shutil.rmtree(work, ignore_errors=True)
        for k, v in old_env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


main()
