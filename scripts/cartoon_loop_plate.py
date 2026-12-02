"""Seamless loop plate, derived from verified real frames: the last 0.4 s is the opening shot's first 12 frames played
backwards, so the final frame equals frame 0 of the video. No new render; uses the production adapter's cache keys."""
import copy, json, subprocess, sys
from pathlib import Path
from vayy import cartoon
from vayy.paths import build_dir, TOPICS

topic = sys.argv[1]
tl = json.loads((build_dir(topic) / "timeline.json").read_text())
by = {s["id"]: s for s in tl["scenes"]}
hook, loop = copy.deepcopy(by["hook"]), copy.deepcopy(by["loop"])
base = dict(width=tl["width"], height=tl["height"], fps=tl["fps"])
src = TOPICS / topic / "cartoon"
work = Path("build") / "loop-current"
cartoon.prepare(dict(base, scenes=[hook]), work, src, 1, build_dir(topic) / "loop", render_missing=False)
if "src" not in hook["props"]:
    sys.exit("hook plate is not in the plate cache")
hook_clip = work / Path(hook["props"]["src"]).name
n = loop["dur"]

def derive(studio, entry, data, spec, dest, concurrency, log, gl):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(hook_clip), "-vf", f"select='lt(n,{n})',reverse",
                    "-frames:v", str(n), "-r", str(spec["fps"]), "-c:v", "libx264", "-crf", "12", "-preset", "slow",
                    "-pix_fmt", "yuv420p", "-an", str(dest)], check=True)

cartoon.setup = lambda: Path(".")
cartoon._stage_source = lambda *a, **k: None
cartoon._render_clip = derive
cartoon.prepare(dict(base, scenes=[loop]), work, src, 1, build_dir(topic) / "loop", render_missing=True)
print("loop plate derived:", loop["props"]["src"])
