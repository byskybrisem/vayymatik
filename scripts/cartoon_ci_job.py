"""One CI runner: render only its assigned cartoon scenes through the production adapter (vayy.cartoon.prepare),
verify every plate, and copy them to an artifact folder. Valid cached plates are never rendered again."""
import json, shutil, sys
from pathlib import Path
from vayy import cartoon
from vayy.paths import build_dir, TOPICS, CACHE

topic, idx = sys.argv[1], int(sys.argv[2])
plan = json.loads((TOPICS / topic / "render_plan.json").read_text())
mine = next(r for r in plan["runners"] if r["idx"] == idx)
tl = json.loads((build_dir(topic) / "timeline.json").read_text())
scenes = [s for s in tl["scenes"] if s["id"] in mine["scenes"]]
assert [s["id"] for s in scenes] == mine["scenes"], "scene set mismatch"
for s in scenes:
    assert s["dur"] == plan["frames"][s["id"]], f"frame count drift for {s['id']}: {s['dur']} != {plan['frames'][s['id']]}"
sub = dict(width=tl["width"], height=tl["height"], fps=tl["fps"], scenes=scenes)
assert (sub["width"], sub["height"], sub["fps"]) == (1080, 1920, 30)
out = Path("plates-out") / f"runner-{idx}"; out.mkdir(parents=True, exist_ok=True)
work = Path("build") / "ci-current"; logs = build_dir(topic) / f"runner-{idx}"
cartoon.prepare(sub, work, TOPICS / topic / "cartoon", 4, logs, render_missing=True)
manifest = []
for s in scenes:
    src = work / Path(s["props"]["src"]).name
    shutil.copy2(src, out / src.name)
    manifest.append(dict(scene=s["id"], file=src.name, frames=s["dur"]))
(out / "manifest.json").write_text(json.dumps(manifest, indent=1))
print("runner", idx, "OK", manifest)
