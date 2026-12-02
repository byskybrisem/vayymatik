"""Native Full HD A/B fixture. Run separately in the base and candidate worktrees."""
import copy
import json
import os
import resource
import shutil
import subprocess
import sys
import time
from pathlib import Path

from vayy.paths import ROOT, ENGINE, CACHE
from vayy.assets import ensure_public
from vayy.studio import prepare

out=Path(os.environ.get("VAYY_BENCH_DIR",ROOT/"build/performance")).resolve()
out.mkdir(exist_ok=True,parents=True)
candidate="--candidate" in sys.argv
checkpoints="--checkpoints" in sys.argv
brand=json.loads((ROOT/"brand/brand.json").read_text())
ensure_public()
cur=ENGINE/"public/current"
cur.mkdir(exist_ok=True)
rows=[]
def timed(label, fn):
    before=os.times()
    tick=time.monotonic()
    value=fn()
    rows.append(dict(stage=label,seconds=time.monotonic()-tick,cpu_seconds=sum(os.times()[:4])-sum(before[:4]),
                     rss_kib=resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss))
    (out/"timings.json").write_text(json.dumps(rows,indent=2))
    return value

orientations = [('portrait', 1080, 1920), ('landscape', 1920, 1080)]
if checkpoints:
    orientations = [orientations[1 if "--landscape" in sys.argv else 0]]
for orientation,w,h in orientations:
    # Isolate short samples with identical native output, geometry, samples, camera and animation.
    mech=dict(id="rotor",type="cinematic",dur=4,props=dict(template="rotor-section",samples=8,teeth=24))
    mech["from"]=0
    actor_frames = 26 if checkpoints else 14
    frame_count = 4 + actor_frames
    person=dict(id="person",type="world3d",dur=actor_frames,props=dict(
        camera=dict(keys=[dict(t=0,pos=[1,1.5,4],target=[0,.9,0]),dict(t=actor_frames-1,pos=[.5,1.35,3.7],target=[0,.95,0])]),
        lights=[dict(type="hemi",intensity=2),dict(type="dir",intensity=2,pos=[2,4,3])],
        objects=[dict(kind="character",pose="stand",idle=1)]))
    person["from"]=4
    t=dict(topic="performance-test",width=w,height=h,durationInFrames=frame_count,fps=30,
           brand={k:brand[k] for k in ("colors","name","safe","captions","watermark")},
           scenes=[mech,person],audioSrc=None,disclaimer=[],foreignWords=[],captions=[])
    t["brand"]["captions"]=dict(t["brand"]["captions"],centerY=h*.7)
    t["captions"]=[{"from":6,"to":15,"words":[{"text":"TEST","from":6,"to":15,"style":"accent"}]}]
    timed(orientation+"-blender",lambda:prepare(t,cur))
    raw=out/(orientation+"-picture.mp4")
    cmd=["node","render.mjs","--out",str(raw),"--concurrency","2","--preset","fast","--crf","18"]
    if checkpoints:
        from vayy.studio.checkpoint import render_chunks
        from vayy.studio.session import Session
        with Session(out) as session:
            timed(orientation+"-three",lambda:session.plates(t,cur,2))
            (cur/"timeline.json").write_text(json.dumps(t))
            for phase in ("cold", "warm"):
                timed(orientation+"-composite-"+phase,
                      lambda:render_chunks(cmd,t,out/"checkpoints",raw,chunk_size=15,runner=session.run))
    elif candidate:
        from vayy.studio.session import Session
        with Session(out) as session:
            warm=copy.deepcopy(t)
            timed(orientation+"-three",lambda:session.plates(t,cur,2))
            warm["captions"][0]["words"][0]["text"]="YENİ"
            timed(orientation+"-caption-cache-hit",lambda:session.plates(warm,cur,2))
            assert warm["scenes"][1]["props"]["src"]==t["scenes"][1]["props"]["src"]
            (cur/"timeline.json").write_text(json.dumps(t))
            timed(orientation+"-composite",lambda:session.run(cmd))
    else:
        (cur/"timeline.json").write_text(json.dumps(t))
        timed(orientation+"-composite-with-three",lambda:subprocess.run(cmd,cwd=ENGINE,check=True))
    final=out/(orientation+".mp4")
    # Deterministic benchmark cue starts with the TEST caption at frame 6.
    timed(orientation+"-mux",lambda:subprocess.run(["ffmpeg","-y","-v","error","-i",str(raw),"-f","lavfi","-i",
        "sine=frequency=660:sample_rate=48000:duration=0.3","-af","adelay=200,apad","-c:v","copy","-ac","2","-c:a","aac","-t",str(frame_count / 30),"-movflags","+faststart",str(final)],check=True))
    if candidate or checkpoints:
        from vayy.studio.delivery import validate
        timed(orientation+"-qa",lambda:validate(final,w>h,frame_count))
    if not checkpoints:
        raw.unlink()
print(json.dumps(rows))
