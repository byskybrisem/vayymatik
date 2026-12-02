"""Final job: place verified per-runner plates into the cartoon plate cache so `vayy build` reuses them (no re-render)."""
import json, shutil, sys
from pathlib import Path
from vayy.paths import CACHE, TOPICS

topic = sys.argv[1]; src = Path(sys.argv[2])
plan = json.loads((TOPICS / topic / "render_plan.json").read_text())
dest = CACHE / "cartoon-plates"; dest.mkdir(parents=True, exist_ok=True)
seen = set()
for man in sorted(src.glob("**/manifest.json")):
    for m in json.loads(man.read_text()):
        shutil.copy2(man.parent / m["file"], dest / m["file"]); seen.add(m["scene"])
missing = set(plan["frames"]) - seen - set(plan.get("derived", {}))
if missing: sys.exit(f"missing plates: {sorted(missing)}")
print("collected", len(seen), "plates")
