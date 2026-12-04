"""Oyuncu adını (başlıktaki kullanıcı adı) ekran karelerinde nötr 'Sanayici' ile değiştirir.
Başlık, şablon eşlemesiyle bulunur; yalnız eşleşen karelere dokunulur. Yazma atomiktir."""
import os, re, sys, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont
D = "/home/user/vayymatik/.cache/fabrikator-reklam/screen/"
BOX = (130, 176, 296, 233)          # ad metni + pay (etiket çerçevesi 234. satırda başlar)
FONT = ImageFont.truetype("/home/user/FABRIKATOR/assets/fonts/BarlowCondensed-Bold.ttf", 44)
BG = (10, 13, 18)
tmpl = np.asarray(Image.open(D + "s_0300.jpg").convert("RGB").crop(BOX)).astype(int)
MIN_FRAME = int(sys.argv[1]) if len(sys.argv) > 1 else 0
done = []
for f in sorted(glob.glob(D + "s_*.jpg")):
    n = int(re.search(r"s_(\d+)", f).group(1))
    if n < MIN_FRAME:
        continue
    im = Image.open(f).convert("RGB")
    a = np.asarray(im.crop(BOX)).astype(int)
    if np.abs(a - tmpl).mean() > 5.0:
        continue
    d = ImageDraw.Draw(im)
    d.rectangle(BOX, fill=BG)
    d.text((148, 180), "Sanayici", font=FONT, fill=(232, 236, 244))
    tmp = f + ".tmp.jpg"
    im.save(tmp, quality=95, subsampling=0)
    os.replace(tmp, f)
    done.append(n)
print(len(done), "kare boyandı", (min(done), max(done)) if done else "")
