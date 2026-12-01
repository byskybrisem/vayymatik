"""Negative delivery fixtures must never acquire publishable status."""
import tempfile
from copy import deepcopy
import subprocess
from pathlib import Path
from vayy.build import _picture_recipe
from vayy.studio.delivery import validate,native_sources

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    for name,size,rate,audio,fast in [('valid','1080x1920',30,True,True),
                                     ('preview','512x910',30,True,True),
                                     ('silent','1080x1920',30,False,True),
                                     ('cadence','1080x1920',24,True,True),
                                     ('tail-moov','1080x1920',30,True,False)]:
        p=root/(name+'.mp4')
        cmd=['ffmpeg','-v','error','-f','lavfi','-i',f'color=s={size}:r={rate}']
        if audio:
            cmd+=['-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-c:a','aac']
        subprocess.run(cmd+['-t','0.2','-c:v','libx264','-preset','ultrafast',
                       '-pix_fmt','yuv420p']+(['-movflags','+faststart'] if fast else [])+[str(p)],check=True)
        try:
            validate(p,False,6)
        except (ValueError,subprocess.CalledProcessError):
            assert name!='valid'
        else:
            assert name=='valid',name
    try:
        native_sources(dict(width=1080,height=1920,fps=30,scenes=[dict(type='cinematic',props={'sourceSize':[512,910]})]),False)
    except ValueError:
        pass
    else:
        raise AssertionError('upscaled source accepted')
    print('PASS: native resolution, audio, CFR and faststart delivery gates')

# Sound-only inputs are independent from caption timing and scene controls.
timeline = dict(audioSrc="old.wav", scenes=[{"props": {}}], captions=[{"from": 3, "to": 9}])
authored = [{"drop": {"height": 1}}]
recipe = _picture_recipe(timeline, authored, {})
audio_only = deepcopy(timeline)
audio_only["audioSrc"] = "new.wav"
assert _picture_recipe(audio_only, authored, {}) == recipe
retimed = deepcopy(timeline)
retimed["captions"][0]["from"] = 4
assert _picture_recipe(retimed, authored, {}) != recipe
assert _picture_recipe(timeline, [{"drop": {"height": 2}}], {}) != recipe
print("PASS: audio-only remux recipe detects changes to the picture")
