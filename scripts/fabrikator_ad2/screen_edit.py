"""Gerçek oyun kaydını anlatıma göre kurgular: kısa planlar, hız ve yaklaşma (punch-in) hareketleri.
Çıktı: v2/screen_seq/q_XXXX.jpg (816 kare, telefon ekranı en-boy oranı 1080x2344, çerçeveli köşeler).
Kullanım: python3 screen_edit.py [plan_indeksleri...]"""
import subprocess, sys, os, shutil, glob, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import choreo
R = "/home/user/vayymatik/.cache/fabrikator-reklam/"
REC = "/home/user/vayymatik/.cache/rec/rec1.mp4"
OUT = R + "v2/screen_seq/"; TMP = R + "v2/_src/"
FPS = 30
CW, CH = 1080, 2344        # model ekran en-boy oranı (0.4607)
BASEW, BASEH = 1080, 2346  # prep_screen çıktısı
# plan: (çıkış_başı, çıkış_sonu, kayıt_başı, hız, (z0,cx0,cy0), (z1,cx1,cy1))
# merkezler ekranın 0-1 koordinatı; z>=1 yaklaşma
SHOTS = [
 (0.00, 2.25, 18.0, 1.00, (1.00,.5,.5), (1.35,.5,.34)),   # 0 hook: koşan fabrika
 (2.25, 4.57, 0.30, 0.80, (1.10,.5,.32), (1.45,.5,.31)),  # 1 kurarsın: boş atölye
 (4.57, 6.29, 2.00, 1.00, (1.00,.5,.5), (1.40,.5,.64)),   # 2 işe alırsın: butona yaklaş
 (6.29, 7.95, 12.90,1.00, (1.25,.5,.80), (1.10,.5,.45)),  # 3 üretimi başlatırsın
 (7.95, 9.45, 8.30, 1.00, (1.20,.5,.52), (1.00,.5,.5)),   # 4a hammadde alındı
 (9.45,10.35, 14.70,1.00, (1.15,.5,.45), (1.00,.5,.5)),   # 4b hat çalışıyor
 (10.35,12.77,15.70,1.10, (1.00,.5,.5), (1.65,.5,.28)),   # 5 banttan akan ürün
 (12.77,14.97,26.40,1.00, (1.00,.5,.5), (1.55,.35,.63)),  # 6 kabul et
 (14.97,16.41,28.40,1.00, (1.45,.62,.80), (1.25,.62,.62)),# 7 pazarlık
 (16.41,17.75,70.00,1.00, (1.20,.5,.22), (1.45,.5,.25)),  # 8 sipariş teslim edildi
 (17.75,19.51,52.60,1.00, (1.35,.5,.62), (1.10,.5,.45)),  # 9 banka
 (19.51,21.60,72.60,1.05, (1.00,.5,.5), (1.30,.5,.45)),   # 10 mağaza
 (21.60,27.20,22.00,1.00, (1.00,.5,.5), (1.00,.5,.5)),    # 11 kapanış
]
def ease(x): x = min(max(x, 0), 1); return x * x * (3 - 2 * x)
def base_frame(i_src, SB):
    return None
def prep(path_png, sb):
    """prep_screen ile aynı: durum çubuğunu temiz olanla değiştir, 1080 genişliğe indir."""
    im = Image.open(path_png).convert("RGB")
    w, h = im.size
    top = 190
    bg = Image.new("RGB", (w, h), (9, 12, 18))
    bg.paste(im.crop((0, top, w, h)), (0, top))
    bg.paste(sb, (0, 0), sb)
    return bg.resize((BASEW, round(h * BASEW / w)), Image.LANCZOS)
FONT = ImageFont.truetype("/home/user/FABRIKATOR/assets/fonts/BarlowCondensed-Bold.ttf", 44)
BOX = (130, 176, 296, 233)
TMPL = np.asarray(Image.open(R + "v2/name_tmpl.png").convert("RGB")).astype(int)
def redact(im):
    a = np.asarray(im.crop(BOX)).astype(int)
    if np.abs(a - TMPL).mean() > 5.0:
        return im
    d = ImageDraw.Draw(im); d.rectangle(BOX, fill=(10, 13, 18)); d.text((148, 180), "Sanayici", font=FONT, fill=(232, 236, 244))
    return im
def bezel_mask():
    S = 3
    inset = 22
    m = Image.new("L", (CW * S, CH * S), 0)
    ImageDraw.Draw(m).rounded_rectangle((inset * S, inset * S, (CW - inset) * S - 1, (CH - inset) * S - 1), radius=118 * S, fill=255)
    return m.resize((CW, CH), Image.LANCZOS)
MASK = bezel_mask()
def render_shot(si):
    o0, o1, r0, sp, za, zb = SHOTS[si]
    n = round((o1 - o0) * FPS)
    f0 = round(o0 * FPS)
    d = TMP + f"{si}/"; shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(r0), "-t", str(n / FPS * sp + 0.6), "-i", REC,
                    "-vf", f"fps={FPS*sp}", "-frames:v", str(n), "-start_number", "0", d + "%04d.png"], check=True)
    sb = Image.open(R + "statusbar.png").convert("RGBA")
    for k in range(n):
        kk = k
        while kk > 0 and not os.path.exists(d + "%04d.png" % kk): kk -= 1
        src = d + "%04d.png" % kk
        im = redact(prep(src, sb))
        e = ease(k / max(n - 1, 1))
        z = za[0] + (zb[0] - za[0]) * e; cx = za[1] + (zb[1] - za[1]) * e; cy = za[2] + (zb[2] - za[2]) * e
        w, h = im.size
        cw, ch = w / z, h / z
        x0 = min(max(cx * w - cw / 2, 0), w - cw); y0 = min(max(cy * h - ch / 2, 0), h - ch)
        crop = im.resize((CW, CH), Image.LANCZOS, box=(x0, y0, x0 + cw, y0 + ch * (CH / (h * CW / w)) / (CH / (h * CW / w)))) if False else im.transform((CW, CH), Image.EXTENT, (x0, y0, x0 + cw, y0 + ch), Image.BICUBIC)
        out = Image.new("RGB", (CW, CH), (0, 0, 0)); out.paste(crop, (0, 0), MASK)
        out.save(OUT + "q_%04d.jpg" % (f0 + k + 1), quality=95, subsampling=0)
    shutil.rmtree(d, ignore_errors=True)
if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    sel = [int(x) for x in sys.argv[1:]] or range(len(SHOTS))
    for si in sel:
        render_shot(si); print("plan", si, "tamam", flush=True)
