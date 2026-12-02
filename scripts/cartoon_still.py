"""Preview stills of one cartoon scene entry (authoring aid; production uses vayy.cartoon.prepare)."""
import json, subprocess, sys
from pathlib import Path
from vayy import cartoon
from vayy.paths import TOPICS

topic, entry, dur = sys.argv[1], sys.argv[2], int(sys.argv[3])
frames = [int(x) for x in sys.argv[4].split(",")]
scale = sys.argv[5] if len(sys.argv) > 5 else "0.5"
out = Path(sys.argv[6] if len(sys.argv) > 6 else "build/stills"); out.mkdir(parents=True, exist_ok=True)
studio = cartoon.setup()
cartoon._stage_source(studio, TOPICS / topic / "cartoon")
(studio / "src/vayy-root.tsx").write_text(
    "import React from 'react';\nimport {Composition} from 'remotion';\n"
    "import Scene from './videos/vayy-topic/" + entry.removesuffix(".tsx") + "';\n"
    "export const Root: React.FC = () => <Composition id=\"VayyCartoon\" component={Scene} width={1080} height={1920} fps={30} "
    "durationInFrames={" + str(dur) + "} defaultProps={{data: {}}} />;\n")
(studio / "src/vayy-entry.ts").write_text("import {registerRoot} from 'remotion';\nimport {Root} from './vayy-root';\nregisterRoot(Root);\n")
for f in frames:
    dest = (out / f"{entry.removesuffix('.tsx')}_{f}.png").resolve()
    r = subprocess.run(["npx", "--no-install", "remotion", "still", "src/vayy-entry.ts", "VayyCartoon", str(dest), f"--frame={f}",
                        "--gl=swangle", f"--scale={scale}", "--timeout=180000"], cwd=studio, capture_output=True, text=True)
    print(dest if r.returncode == 0 else r.stdout[-1500:] + r.stderr[-2500:])
