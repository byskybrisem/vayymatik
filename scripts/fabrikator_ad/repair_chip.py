"""redact_name.py'nin ilk sürümü şirket etiketinin üst çerçevesini (234-236. satır) sildi.
Çerçeve satırlarını boyanmamış x=300 sütunundan kopyalayarak geri çizer (yalnız boyanmış karelere)."""
import os, re, glob
import numpy as np
from PIL import Image
D = "/home/user/vayymatik/.cache/fabrikator-reklam/screen/"
NAME = (136, 178, 296, 232)
tm = np.asarray(Image.open(D + "s_0300.jpg").convert("RGB").crop(NAME)).astype(int)
fixed = []
for f in sorted(glob.glob(D + "s_*.jpg")):
    n = int(re.search(r"s_(\d+)", f).group(1))
    im = Image.open(f).convert("RGB")
    if np.abs(np.asarray(im.crop(NAME)).astype(int) - tm).mean() > 4.0:
        continue
    a = np.asarray(im).copy()
    if a[235, 200].sum() > 120:      # çerçeve zaten var
        continue
    for y in range(232, 237):
        a[y, 158:296] = a[y, 300]
    Image.fromarray(a).save(f + ".tmp.jpg", quality=95, subsampling=0)
    os.replace(f + ".tmp.jpg", f); fixed.append(n)
print(len(fixed), "kare onarıldı", (min(fixed), max(fixed)) if fixed else "")
