"""Technical integration only: render two original bridge frames, not a production video."""
import tempfile
from pathlib import Path

from vayy import cartoon
from vayy.studio import check_clip
from vayy.studio.delivery import native_sources

with tempfile.TemporaryDirectory() as folder:
    work = Path(folder)
    source = work / "source"
    source.mkdir()
    (source / "Smoke.tsx").write_text(
        "import React from 'react';\n"
        "import {Freeze,useCurrentFrame} from 'remotion';\n"
        "import {BridgeShort} from '../bridge/Bridge';\n"
        "const Smoke: React.FC<{data: Record<string,unknown>}> = () => {\n"
        "const frame=useCurrentFrame(); return <Freeze frame={100+frame}><BridgeShort/></Freeze>;};\n"
        "export default Smoke;\n"
    )
    timeline = dict(width=1080, height=1920, fps=30, scenes=[
        dict(id="smoke", type="cartoon", dur=2, props=dict(entry="Smoke.tsx"))
    ])
    current = work / "current"
    logs = Path("build/cartoon-integration-smoke")
    cartoon.prepare(timeline, current, source, 2, logs)
    native_sources(timeline, False)
    plate = current / Path(timeline["scenes"][0]["props"]["src"]).name
    check_clip(plate, dict(size=[1080,1920], fps=30, frames=2))
    import shutil
    logs.mkdir(parents=True, exist_ok=True)
    shutil.copy2(plate, logs / "smoke.mp4")
    print("PASS: pinned upstream through production adapter, native 2-frame plate")
