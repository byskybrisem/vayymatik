"""Gerçek kayıt karelerinden yuvarlak köşeli arayüz kartları (RGBA)."""
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw
REC = "/home/user/vayymatik/.cache/rec/rec1.mp4"
OUT = Path("/home/user/vayymatik/.cache/fabrikator-reklam/cards"); OUT.mkdir(parents=True, exist_ok=True)
CARDS = {  # ad: (kayıt sn, x, y, w, h, köşe)
    "order": (28.5, 48, 1380, 1224, 520, 46),
    "accept": (28.5, 99, 2112, 549, 138, 34),
    "credit": (50.5, 70, 500, 1180, 400, 46),
}
for name, (t, x, y, w, h, r) in CARDS.items():
    fr = OUT / f"_{name}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", REC, "-frames:v", "1", str(fr)], check=True)
    im = Image.open(fr).convert("RGB").crop((x, y, x + w, y + h))
    S = 3  # kenar yumuşatma
    m = Image.new("L", (w * S, h * S), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * S - 1, h * S - 1), radius=r * S, fill=255)
    m = m.resize((w, h), Image.LANCZOS)
    im = im.convert("RGBA"); im.putalpha(m)
    im.save(OUT / f"{name}.png"); fr.unlink()
    print(name, im.size)
