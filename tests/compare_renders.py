"""A/B frame-aligned appearance, motion and audio timing checks."""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

before,after=map(Path,sys.argv[1:3])
report={}
checkpoints = "--checkpoints" in sys.argv[3:]
orientations = ["portrait", "landscape"]
if checkpoints:
    orientations = ["landscape" if "--landscape" in sys.argv[3:] else "portrait"]
for name in orientations:
    a,b=(p/(name+".mp4") for p in [before,after])
    cmp=subprocess.run(["ffmpeg","-i",str(a),"-i",str(b),"-lavfi","ssim","-f","null","-"],
                       capture_output=True,text=True,check=True)
    ssim=float(re.findall(r"All:([\d.]+)",cmp.stderr)[-1])
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(b),"-vf","scale=180:320,format=gray",
                                 "-f","rawvideo","-an","-"])
    frames=np.frombuffer(raw,np.uint8).reshape(-1,320,180).astype("int16")
    motion=np.abs(np.diff(frames,axis=0)).mean(axis=(1,2))
    audio=subprocess.check_output(["ffmpeg","-v","error","-i",str(b),"-vn","-ac","1","-ar","48000","-f","f32le","-"])
    signal=np.frombuffer(audio,np.float32)
    cue=float(np.flatnonzero(abs(signal)>.02)[0]/48000)
    report[name]=dict(ssim=ssim,frame_differences=motion.tolist(),cue_seconds=cue,caption_start=6/30)
    (after/"comparison.json").write_text(json.dumps(report,indent=2))
    assert len(frames)==(30 if checkpoints else 18) and min(motion)>0 and ssim>=.98 and abs(cue-6/30)<1/30,report[name]
