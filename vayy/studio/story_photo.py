"""Builds the 1896 photograph texture: Blender renders period figures (the centre one is the protagonist's own head),
Pillow ages it (sepia, soft focus, vignette, grain, scratches, handwritten year)."""
import hashlib
import random
import shutil
import subprocess
from pathlib import Path

from ..paths import CACHE

STUDIO = Path(__file__).parent
FONTS = ["/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf"]


def _age(src: Path, dst: Path, year="1896"):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
    im = Image.open(src).convert("L")
    im = ImageOps.autocontrast(im, cutoff=1)
    im = im.filter(ImageFilter.GaussianBlur(1.1))
    a = np.asarray(im, dtype=np.float32) / 255.0
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    a = a * (1.0 - 0.45 * np.clip(r - 0.35, 0, 1) ** 1.5)
    rng = np.random.default_rng(1896)
    a += rng.normal(0, 0.045, a.shape)
    a = 0.12 + 0.76 * np.clip(a, 0, 1)
    rgb = np.stack([a * 1.04 + 0.05, a * 0.93 + 0.03, a * 0.74 + 0.0], axis=-1)
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype("uint8"))
    d = ImageDraw.Draw(img)
    rnd = random.Random(7)
    for _ in range(26):
        x = rnd.randrange(w)
        y0 = rnd.randrange(h)
        d.line([(x, y0), (x + rnd.randint(-6, 6), y0 + rnd.randint(40, 260))], fill=(215, 200, 170), width=1)
    for _ in range(60):
        x, y = rnd.randrange(w), rnd.randrange(h)
        d.ellipse([x, y, x + rnd.randint(1, 4), y + rnd.randint(1, 4)], fill=(60, 45, 30))
    font = next((ImageFont.truetype(f, int(h * 0.075)) for f in FONTS if Path(f).exists()), ImageFont.load_default())
    d.text((w * 0.60, h * 0.905), year, fill=(40, 28, 18), font=font)
    img.save(dst)


def photo_texture(blender: str, topic_seed=7) -> Path:
    out = CACHE / "story"
    out.mkdir(parents=True, exist_ok=True)
    srcs = b"".join((STUDIO / n).read_bytes() for n in ("story_jobs.py", "humanoid.py", "kit.py", "story.py", "story_photo.py"))
    key = hashlib.sha256(srcs).hexdigest()[:20]
    final = out / f"photo-{key}.png"
    if final.exists():
        return final
    tmp = out / f"photo-{key}-raw"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir()
    import json
    job = dict(story="photo", frames=1, fps=30, size=[1100, 1440], samples=96, seed=topic_seed, prefix=str(tmp / "frame"))
    subprocess.run([blender, "-t", "4", "-b", "--factory-startup", "--python-exit-code", "1", "--python", str(STUDIO / "blender_scene.py"), "--",
                    json.dumps(dict(job, template="story-scene"))], check=True, stdout=subprocess.DEVNULL)
    raw = next(tmp.glob("frame*.png"))
    _age(raw, final)
    return final
