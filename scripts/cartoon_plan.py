"""Balanced, non-overlapping split of a topic's cartoon scenes over N independent runners (longest-processing-time first)."""
import json, sys
from vayy.paths import build_dir, TOPICS

topic, n = sys.argv[1], int(sys.argv[2])
tl = json.loads((build_dir(topic) / "timeline.json").read_text())
scenes = sorted(((s["id"], s["dur"]) for s in tl["scenes"] if s["type"] == "cartoon"), key=lambda x: -x[1])
loads = [[0, []] for _ in range(n)]
for sid, dur in scenes:
    slot = min(loads, key=lambda l: l[0]); slot[0] += dur; slot[1].append(sid)
order = [s["id"] for s in tl["scenes"]]
plan = dict(topic=topic, fps=tl["fps"], size=[tl["width"], tl["height"]], total_frames=sum(d for _, d in scenes),
            frames={sid: d for sid, d in scenes},
            runners=[dict(idx=i, frames=l[0], scenes=sorted(l[1], key=order.index)) for i, l in enumerate(loads)])
(TOPICS / topic / "render_plan.json").write_text(json.dumps(plan, indent=1))
print(json.dumps(plan["runners"]))
