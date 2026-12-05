"""Gerçek kayıt karelerinden yuvarlak köşeli arayüz kartları (RGBA, 2x)."""
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw
REC = "/home/user/vayymatik/.cache/rec/rec1.mp4"
OUT = Path("/home/user/vayymatik/.cache/fabrikator-reklam/v2/cards"); OUT.mkdir(parents=True, exist_ok=True)
CARDS = {  # ad: (kayıt sn, x, y, w, h, köşe)
    "personel": (3.6, 72, 1296, 1176, 900, 46),
    "alindi":   (3.6, 100, 1760, 1120, 170, 34),
    "hammadde": (9.6, 48, 404, 1224, 480, 46),
    "uretim":   (14.4, 40, 196, 1240, 208, 40),
    "order":    (28.4, 40, 1380, 1240, 556, 46),
    "kabul":    (28.4, 99, 2112, 549, 138, 34),
    "pazarlik": (28.4, 668, 2112, 572, 138, 34),
    "teslim":   (71.0, 40, 200, 1240, 200, 40),
    "satis":    (71.0, 40, 424, 1240, 184, 40),
    "magaza":   (74.6, 672, 1144, 600, 892, 40),
}
for name, (t, x, y, w, h, r) in CARDS.items():
    fr = OUT / f"_{name}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", REC, "-frames:v", "1", str(fr)], check=True)
    im = Image.open(fr).convert("RGB").crop((x, y, x + w, y + h))
    S = 3
    m = Image.new("L", (w * S, h * S), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * S - 1, h * S - 1), radius=r * S, fill=255)
    m = m.resize((w, h), Image.LANCZOS)
    im = im.convert("RGBA"); im.putalpha(m)
    im.save(OUT / f"{name}.png"); fr.unlink()
print("tamam")
