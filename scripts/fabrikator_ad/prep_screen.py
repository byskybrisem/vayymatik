import subprocess, sys
from pathlib import Path
from timeline import SEGMENTS, FPS, CROP_TOP
rec = Path("/home/user/vayymatik/.cache/rec/rec1.mp4")
out = Path("/home/user/vayymatik/.cache/fabrikator-reklam/screen")
ONLY = [int(x) for x in sys.argv[1:]]  # yalnız bu segment indeksleri
for si, (a, b, src) in enumerate(SEGMENTS):
    if ONLY and si not in ONLY:
        continue
    f0 = round(a * FPS); n = round((b - a) * FPS)
    vf = (f"[0:v]fps={FPS},crop=1320:{2868-CROP_TOP}:0:{CROP_TOP},pad=1320:2868:0:{CROP_TOP}:color=0x090c12[a];"
          f"[a][1:v]overlay=0:0,scale=1080:-2:flags=lanczos")
    subprocess.run(["ffmpeg","-v","error","-y","-ss",str(src),"-t",str(b-a+0.1),"-i",str(rec),"-i","/home/user/vayymatik/.cache/fabrikator-reklam/statusbar.png",
        "-filter_complex",vf,"-frames:v",str(n),"-q:v","2","-start_number",str(f0),str(out/"s_%04d.jpg")],check=True)
print(len(list(out.glob("s_*.jpg"))), "kare")
