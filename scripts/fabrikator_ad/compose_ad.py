"""Kompozit: Pass B plate + editör arayüzü + Pass A telefon kareleri + marka + altyazı -> 1080x1920 kareler.

  python3 compose_ad.py PLATE.png QUAD.json START END OUT_DIR [WORKERS]
START/END dahil kare numaralarıdır (t = kare / 30). Var olan kareler atlanır (kesilirse devam).
"""
import sys, json, math, subprocess
from pathlib import Path
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

sys.path.insert(0, str(Path(__file__).parent))
from timeline import FPS, W, H, LINES, TOTAL  # noqa: E402

ROOT = Path("/home/user/vayymatik/.cache/fabrikator-reklam")
FONTS = Path("/home/user/FABRIKATOR/assets/fonts")
ICON = Path("/home/user/FABRIKATOR/assets/icon.png")
REC = Path("/home/user/vayymatik/.cache/rec/rec1.mp4")
ORANGE = (247, 168, 52)
NAVY = (8, 13, 24)
VW, VH = 1250, 703         # önizleme penceresi
CW, CH = 1807, 1200        # ekran içeriği tuvali
VX, VY = 316, 62
T_BRAND = 22.4
T_END = 24.72              # portre bitiş kartına geçiş başlangıcı


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def ease_out_back(x, s=1.5):
    x = min(1.0, max(0.0, x)) - 1
    return 1 + (s + 1) * x ** 3 + s * x ** 2


# ---------------------------------------------------------------- editör arayüzü
def editor_base():
    im = Image.new("RGB", (CW, CH), (13, 15, 21)); d = ImageDraw.Draw(im)
    fm, fs = font("Barlow-Medium.ttf", 20), font("Barlow-SemiBold.ttf", 19)
    d.rectangle((0, 0, CW, 40), fill=(24, 27, 35))
    x = 18
    for s in ("Dosya", "Düzen", "Kompozisyon", "Katman", "Efekt", "Animasyon", "Görünüm", "Pencere", "Yardım"):
        d.text((x, 9), s, font=fm, fill=(168, 176, 194)); x += int(d.textlength(s, font=fm)) + 30
    d.ellipse((CW - 36, 14, CW - 22, 28), fill=(80, 220, 120))
    # sol panel
    d.rectangle((0, 40, 300, 788), fill=(18, 20, 27)); d.line((300, 40, 300, 788), fill=(34, 38, 48), width=2)
    d.text((18, 54), "PROJE", font=fs, fill=(120, 128, 146))
    pal = [(247, 168, 52), (74, 144, 255), (64, 200, 170), (178, 110, 255), (255, 110, 150), (110, 210, 110), (255, 214, 80)]
    names = ["FABRIKATOR_Logo", "Telefon_Ekran_Kayit", "Fabrika_3D_Sahne", "Kart_Teklif", "Kart_Kredi", "Muzik_Master", "Furkan_Anlatim",
             "Neon_Oda", "Kamera_Rig", "Gecis_Flas", "Yazi_Kutusu", "Bitis_Karti"]
    for i, n in enumerate(names):
        y = 92 + i * 52
        d.rounded_rectangle((14, y, 286, y + 42), radius=8, fill=(24, 27, 36) if i != 1 else (34, 40, 56))
        d.rounded_rectangle((26, y + 11, 46, y + 31), radius=5, fill=pal[i % 7])
        d.text((60, y + 10), n, font=fm, fill=(214, 220, 232))
    # sağ panel
    d.rectangle((1580, 40, CW, 788), fill=(18, 20, 27)); d.line((1580, 40, 1580, 788), fill=(34, 38, 48), width=2)
    d.text((1598, 54), "ÖZELLİKLER", font=fs, fill=(120, 128, 146))
    for i, (lab, v) in enumerate((("Ölçek", .62), ("Konum", .4), ("Dönüş", .75), ("Opaklık", .9), ("Parlama", .55), ("Derinlik", .3), ("Hareket", .68), ("Odak", .45))):
        y = 100 + i * 70
        d.text((1598, y), lab, font=fm, fill=(168, 176, 194))
        d.rounded_rectangle((1598, y + 34, 1790, y + 40), radius=3, fill=(36, 40, 52))
        d.rounded_rectangle((1598, y + 34, 1598 + int(192 * v), y + 40), radius=3, fill=(74, 144, 255))
        d.ellipse((1598 + int(192 * v) - 8, y + 29, 1598 + int(192 * v) + 8, y + 45), fill=(235, 240, 250))
    # önizleme çerçevesi
    d.rectangle((VX - 14, 52, VX + VW + 14, VY + VH + 36), fill=(9, 10, 14))
    d.rectangle((VX - 2, VY - 2, VX + VW + 1, VY + VH + 1), outline=(40, 44, 56), width=2)
    d.text((VX, VY + VH + 8), "Önizleme   %100   Tam çözünürlük   1080×1920   30 fps", font=fm, fill=(120, 128, 146))
    # zaman çizelgesi
    d.rectangle((0, 788, CW, 1126), fill=(16, 18, 24)); d.line((0, 788, CW, 788), fill=(34, 38, 48), width=2)
    d.rectangle((0, 788, 300, 826), fill=(20, 22, 30))
    d.text((18, 797), "Katmanlar", font=fs, fill=(120, 128, 146))
    for k in range(0, 61):
        x = 316 + k * 24
        d.line((x, 810 if k % 5 else 800, x, 826), fill=(60, 66, 80), width=1)
        if k % 5 == 0 and k < 60:
            d.text((x + 4, 794), f"{k // 5}s", font=font("Barlow-Medium.ttf", 14), fill=(110, 118, 136))
    bars = [(0, 60, 0), (2, 52, 1), (8, 22, 2), (14, 18, 3), (24, 20, 4), (0, 60, 5), (2, 58, 6), (0, 14, 0), (6, 50, 1)]
    for i, (a, l, c) in enumerate(bars):
        y = 836 + i * 31
        d.rectangle((0, y - 2, 300, y + 27), fill=(18, 20, 27) if i % 2 else (21, 23, 31))
        d.rounded_rectangle((14, y + 6, 28, y + 20), radius=4, fill=pal[c])
        d.text((40, y + 3), names[(i * 5) % len(names)], font=font("Barlow-Medium.ttf", 17), fill=(190, 198, 214))
        x0 = 316 + a * 24; x1 = min(CW - 30, 316 + (a + l) * 24)
        d.rounded_rectangle((x0, y + 3, x1, y + 24), radius=6, fill=tuple(int(v * .72) for v in pal[c]), outline=pal[c])
    # dock
    d.rounded_rectangle((460, 1138, 1346, 1196), radius=22, fill=(26, 30, 40))
    cols = [(74, 144, 255), (247, 168, 52), (110, 210, 110), (178, 110, 255), (255, 110, 150), (64, 200, 170), (255, 214, 80),
            (90, 120, 255), (255, 140, 70), (120, 220, 200), (230, 90, 120), (150, 160, 255), (90, 200, 120), (250, 200, 90)]
    for i, c in enumerate(cols):
        x = 478 + i * 62
        d.rounded_rectangle((x, 1147, x + 46, 1189), radius=12, fill=c)
    return im


# ---------------------------------------------------------------- marka kartı
def icon_rounded(size):
    ic = Image.open(ICON).convert("RGB").resize((size, size), Image.LANCZOS).convert("RGBA")
    S = 3; m = Image.new("L", (size * S, size * S), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size * S - 1, size * S - 1), radius=int(size * S * 0.2237), fill=255)
    ic.putalpha(m.resize((size, size), Image.LANCZOS)); return ic


_ICONS = {}


def brand_card(w, h, tr, landscape):
    """tr: marka başlangıcından saniye. Koyu lacivert, turuncu parlama, ikon + FABRİKATÖR yazısı + CTA."""
    im = Image.new("RGB", (w, h), NAVY)
    g = Image.new("L", (w, h), 0)
    cx, cy = (w * 0.27, h * 0.5) if landscape else (w * 0.5, h * 0.36)
    r = (h * 0.75) if landscape else (w * 0.95)
    gd = ImageDraw.Draw(g)
    for k in range(24, 0, -1):
        rr = r * k / 24; a = int(95 * (1 - k / 24) ** 1.7 * smooth(tr / 0.8))
        gd.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=a)
    g = g.filter(ImageFilter.GaussianBlur(20))
    glow = Image.new("RGB", (w, h), (255, 150, 40))
    im = Image.composite(glow, im, g)
    d = ImageDraw.Draw(im)
    # ikon
    isz = int((h * 0.5) if landscape else (w * 0.42))
    if isz not in _ICONS:
        _ICONS[isz] = icon_rounded(isz)
    s = 0.55 + 0.45 * ease_out_back(tr / 0.6) if tr < 0.6 else 1.0
    s = max(0.05, s)
    ic = _ICONS[isz].resize((max(2, int(isz * s)), max(2, int(isz * s))), Image.LANCZOS)
    al = smooth(tr / 0.25)
    if al < 1:
        a = ic.getchannel("A").point(lambda v: int(v * al)); ic.putalpha(a)
    px, py = int(cx - ic.width / 2), int(cy - ic.height / 2)
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((px, py + 18, px + ic.width, py + ic.height + 18), radius=int(ic.width * .22), fill=(0, 0, 0, int(140 * al)))
    im.paste(Image.new("RGB", (w, h), (0, 0, 0)), (0, 0), sh.filter(ImageFilter.GaussianBlur(22)).getchannel("A"))
    im.paste(ic, (px, py), ic)
    # FABRİKATÖR harf harf
    fs_ = int((h * 0.2) if landscape else (w * 0.17))
    ft = font("BarlowCondensed-ExtraBold.ttf", fs_)
    txt = "FABRİKATÖR"
    track = int(fs_ * 0.06)
    widths = [d.textlength(c, font=ft) + track for c in txt]
    tw = sum(widths) - track
    tx = (w * 0.47) if landscape else (w - tw) / 2
    if landscape and tx + tw > w - 50:
        k = (w - 50 - tx) / tw
        fs_ = int(fs_ * k); ft = font("BarlowCondensed-ExtraBold.ttf", fs_); track = int(fs_ * 0.06)
        widths = [d.textlength(c, font=ft) + track for c in txt]; tw = sum(widths) - track
    ty = (h * 0.30) if landscape else (h * 0.60)
    x = tx
    for i, c in enumerate(txt):
        t0 = 0.25 + i * 0.045
        a = smooth((tr - t0) / 0.25)
        if a > 0:
            lay = Image.new("RGBA", (w, h), (0, 0, 0, 0)); ld = ImageDraw.Draw(lay)
            ld.text((x, ty + (1 - a) * 28), c, font=ft, fill=(255, 255, 255, int(255 * a)))
            im.paste(lay, (0, 0), lay)
        x += widths[i]
    # alt çizgi turuncu
    la = smooth((tr - 0.7) / 0.35)
    if la > 0:
        d.rounded_rectangle((tx, ty + fs_ * 1.12, tx + tw * la, ty + fs_ * 1.12 + max(4, fs_ // 22)), radius=3, fill=ORANGE)
    # Oyun yayında
    sub = font("Barlow-SemiBold.ttf", int(fs_ * 0.30))
    sa = smooth((tr - 1.3) / 0.3)
    if sa > 0:
        lay = Image.new("RGBA", (w, h), (0, 0, 0, 0)); ld = ImageDraw.Draw(lay)
        label = "OYUN YAYINDA"
        sw = ld.textlength(label, font=sub) + len(label) * 3
        sx = tx if landscape else (w - sw) / 2
        xx = sx
        for c in label:
            ld.text((xx, ty + fs_ * 1.3 + (1 - sa) * 14), c, font=sub, fill=(255, 190, 90, int(255 * sa))); xx += ld.textlength(c, font=sub) + 3
        im.paste(lay, (0, 0), lay)
    # CTA düğmesi
    bt = 2.42
    ba = ease_out_back((tr - bt) / 0.4)
    if tr >= bt:
        bw, bh = (int(w * 0.30), int(h * 0.105)) if landscape else (int(w * 0.72), int(h * 0.068))
        bx = int(tx) if landscape else (w - bw) // 2
        by = int(ty + fs_ * (2.0 if landscape else 2.05))
        sc = max(0.2, ba)
        lay = Image.new("RGBA", (w, h), (0, 0, 0, 0)); ld = ImageDraw.Draw(lay)
        x0, y0 = bx + bw * (1 - sc) / 2, by + bh * (1 - sc) / 2
        ld.rounded_rectangle((x0, y0, x0 + bw * sc, y0 + bh * sc), radius=int(bh * .5 * sc), fill=(*ORANGE, 255))
        ld.rounded_rectangle((x0, y0, x0 + bw * sc, y0 + bh * sc * .5), radius=int(bh * .5 * sc), fill=(255, 196, 96, 90))
        bf = font("Barlow-Bold.ttf", int(bh * 0.42 * sc))
        label = "App Store'dan indir"
        lw = ld.textlength(label, font=bf)
        ax = x0 + bw * sc / 2 - lw / 2 + bh * sc * 0.28
        ld.text((ax, y0 + bh * sc / 2 - bh * sc * 0.27), label, font=bf, fill=(30, 20, 8, 255))
        # indirme oku (marka yok)
        ar = bh * sc * 0.17; axc = ax - bh * sc * 0.42; ayc = y0 + bh * sc / 2
        ld.polygon([(axc - ar, ayc - ar * .2), (axc + ar, ayc - ar * .2), (axc, ayc + ar * .9)], fill=(30, 20, 8, 255))
        ld.rectangle((axc - ar * .28, ayc - ar * 1.15, axc + ar * .28, ayc - ar * .1), fill=(30, 20, 8, 255))
        ld.rounded_rectangle((axc - ar * 1.15, ayc + ar * 1.1, axc + ar * 1.15, ayc + ar * 1.4), radius=3, fill=(30, 20, 8, 255))
        glow_l = lay.filter(ImageFilter.GaussianBlur(26)); ga = glow_l.getchannel("A").point(lambda v: int(v * .35))
        im.paste(Image.new("RGB", (w, h), ORANGE), (0, 0), ga)
        im.paste(lay, (0, 0), lay)
    return im


# ---------------------------------------------------------------- altyazı
CAPS = {  # satır: [(satıra göre başlangıç sn, metin)]
    "hook": [(0.0, "Cebinde bir fabrika olsa?")],
    "kur": [(0.0, "FABRİKATÖR'de atölyeni kurarsın,"), (2.32, "çalışanlarını işe alırsın,"), (4.04, "üretimi başlatırsın.")],
    "hat": [(0.0, "Hammadde girer, hat çalışır,"), (2.40, "ürünler banttan akıp gider.")],
    "siparis": [(0.0, "Müşteri siparişlerini kabul et,"), (2.20, "fiyatı pazarlık et,"), (3.64, "kârını izle.")],
    "buyu": [(0.0, "Oyun içi bankayla büyü;"), (1.76, "atölyeden koca bir imparatorluk çıkar.")],
    "cta": [(0.0, "FABRİKATÖR."), (1.2, "Oyun yayında.")],
}


def caption_chunks():
    out = []
    for lid, start, dur in LINES:
        ch = CAPS[lid]
        for i, (off, txt) in enumerate(ch):
            a = start + off
            b = start + ch[i + 1][0] if i + 1 < len(ch) else start + dur + 0.28
            out.append((a, b, txt))
    return out


_CHUNKS = caption_chunks()
_CAPCACHE = {}


def caption_layer(txt):
    if txt in _CAPCACHE:
        return _CAPCACHE[txt]
    f = font("Barlow-SemiBold.ttf", 74)
    d0 = ImageDraw.Draw(Image.new("RGB", (4, 4)))
    words, lines, cur = txt.split(), [], ""
    for wd in words:
        t = (cur + " " + wd).strip()
        if d0.textlength(t, font=f) <= 840:
            cur = t
        else:
            lines.append(cur); cur = wd
    lines.append(cur)
    lh = 92
    bw = int(max(d0.textlength(l, font=f) for l in lines)) + 76
    bh = lh * len(lines) + 34
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    x0, y0 = (W - bw) // 2, 250
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((x0, y0 + 10, x0 + bw, y0 + bh + 10), radius=30, fill=(0, 0, 40, 110))
    lay.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    d.rounded_rectangle((x0, y0, x0 + bw, y0 + bh), radius=30, fill=(255, 255, 255, 255))
    for i, l in enumerate(lines):
        lw = d0.textlength(l, font=f)
        d.text(((W - lw) / 2, y0 + 12 + i * lh), l, font=f, fill=(12, 14, 20, 255))
    _CAPCACHE[txt] = (lay, (x0 + bw / 2, y0 + bh / 2))
    return _CAPCACHE[txt]


def apply_caption(frame, t):
    for a, b, txt in _CHUNKS:
        if a - 0.02 <= t < b and t < 24.62:
            lay, (cx, cy) = caption_layer(txt)
            p = smooth((t - a) / 0.16)
            q = 1 - smooth((t - (b - 0.1)) / 0.1) if b - t < 0.1 else 1.0
            s = 0.92 + 0.08 * ease_out_back(p, 1.2) if p < 1 else 1.0
            lay2 = lay
            if s != 1.0:
                lay2 = lay.resize((int(W * s), int(H * s)), Image.LANCZOS)
                canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                canvas.paste(lay2, (int(cx - cx * s), int(cy - cy * s)))
                lay2 = canvas
            al = max(0.0, min(1.0, p * q))
            if al < 1.0:
                lay2 = lay2.copy(); lay2.putalpha(lay2.getchannel("A").point(lambda v: int(v * al)))
            frame = Image.alpha_composite(frame.convert("RGBA"), lay2).convert("RGB")
            break
    return frame


# ---------------------------------------------------------------- önizleme içeriği
def ensure_hook():
    d = ROOT / "hook"; d.mkdir(exist_ok=True)
    if len(list(d.glob("h_*.jpg"))) >= 60:
        return d
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "15.6", "-t", "2.1", "-i", str(REC),
                    "-vf", f"fps={FPS},crop=1320:742:0:520,scale={VW}:{VH}:flags=lanczos", "-frames:v", "63", "-q:v", "2",
                    "-start_number", "1", str(d / "h_%04d.jpg")], check=True)
    return d


def viewport(t, f):
    if t < 1.9:
        n = min(62, max(1, f + 1))
        im = Image.open(ROOT / "hook" / f"h_{n:04d}.jpg").convert("RGB")
        z = 1.0 + 0.10 * (t / 1.9)
        w, h = VW / z, VH / z
        im = im.resize((VW, VH), Image.LANCZOS, box=((VW - w) / 2, (VH - h) / 2, (VW + w) / 2, (VH + h) / 2))
        return im
    if t < T_BRAND:
        fa = min(672, max(57, f))
        im = Image.open(ROOT / "passA" / f"a_{fa:04d}.png").convert("RGB").resize((VW, VH), Image.LANCZOS)
        fl = 1 - (t - 1.9) / 0.22
        if fl > 0:
            im = Image.blend(im, Image.new("RGB", (VW, VH), (255, 255, 255)), min(1, fl) ** 1.5)
        return im
    im = brand_card(VW, VH, t - T_BRAND, True)
    fl = 1 - (t - T_BRAND) / 0.22
    if fl > 0:
        im = Image.blend(im, Image.new("RGB", (VW, VH), (255, 255, 255)), min(1, fl) ** 1.5)
    return im


# ---------------------------------------------------------------- perspektif ve kamera
def homography(src, dst):
    A, b = [], []
    for (x, y), (u, v) in zip(src, dst):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); b.append(v)
    return np.linalg.solve(np.array(A, float), np.array(b, float))


def warp_into(content, quad, expand=1.0):
    """content'i plate uzayındaki dörtgene oturtur; (görüntü, (x0,y0), maske) döndürür."""
    q = np.array(quad, float)
    c = q.mean(0); q = c + (q - c) * expand
    x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int)
    w, h = x1 - x0, y1 - y0
    sw, sh = content.size
    src = [(0, 0), (sw, 0), (sw, sh), (0, sh)]
    dst = [(px - x0, py - y0) for px, py in q]
    co = homography(dst, src)  # çıktı -> kaynak
    out = content.transform((w, h), Image.PERSPECTIVE, tuple(co), resample=Image.BICUBIC)
    S = 3
    m = Image.new("L", (w * S, h * S), 0)
    ImageDraw.Draw(m).polygon([(px * S, py * S) for px, py in dst], fill=255)
    return out, (x0, y0), m.resize((w, h), Image.LANCZOS)


KEYS = [(0.0, 1.00, 0.0, 0.0), (1.9, 1.05, 0.0, -0.01), (2.25, 1.06, 0.0, -0.01), (7.7, 1.02, 0.0, 0.0), (8.35, 1.30, 0.0, -0.02),
        (12.5, 1.24, 0.0, -0.02), (13.05, 1.02, 0.0, 0.0), (17.7, 1.06, 0.0, 0.0), (21.6, 1.08, 0.0, 0.0), (T_BRAND, 1.12, 0.0, 0.0),
        (24.9, 1.55, 0.0, 0.0), (27.2, 1.55, 0.0, 0.0)]


def camera(t, vcenter):
    for i in range(len(KEYS) - 1):
        a, b = KEYS[i], KEYS[i + 1]
        if a[0] <= t <= b[0]:
            s = smooth((t - a[0]) / max(1e-6, b[0] - a[0]))
            z = a[1] + (b[1] - a[1]) * s
            break
    else:
        z = KEYS[-1][1]
    # yaklaşırken pencere merkezi önizleme merkezine kayar
    k = smooth((z - 1.0) / 1.15)
    if t > 21.6:  # marka bölümünde kamera önizleme penceresinin tam ortasına kilitlenir
        m = smooth((t - 21.6) / (T_BRAND - 21.6 + 0.6))
        k = k * (1 - m) + m
    cx = 0.5 + (vcenter[0] - 0.5) * k + math.sin(t * 0.9) * 0.0028 + math.sin(t * 2.3) * 0.0012
    cy = 0.5 + (vcenter[1] - 0.5) * k + math.sin(t * 0.7 + 1) * 0.0022 + math.sin(t * 1.9) * 0.0010
    return z, cx, cy


def vignette_grain(arr, rng):
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.sqrt(((xx - w / 2) / (w * 0.72)) ** 2 + ((yy - h / 2) / (h * 0.7)) ** 2)
    v = 1 - 0.34 * np.clip(r - 0.35, 0, 1) ** 1.6
    arr = arr * v[..., None]
    return arr + rng.normal(0, 1.3, arr.shape)


def bloom(img):
    a = np.asarray(img).astype(np.float32)
    lum = a.max(2)
    mask = np.clip((lum - 190) / 65, 0, 1)
    b = Image.fromarray((a * mask[..., None]).astype(np.uint8)).filter(ImageFilter.GaussianBlur(22))
    return np.clip(a + 0.30 * np.asarray(b).astype(np.float32), 0, 255)


def render(args):
    f, plate_path, quad, outdir, base_path = args
    out = Path(outdir) / f"f_{f:04d}.png"
    if out.exists():
        return f
    t = f / FPS
    plate = Image.open(plate_path).convert("RGB")
    PW_, PH_ = plate.size
    q = [(x * PW_ / quad["res"][0], y * PH_ / quad["res"][1]) for x, y in quad["corners_tl_tr_br_bl"]]
    base = Image.open(base_path).convert("RGB")
    content = base.copy(); d = ImageDraw.Draw(content)
    # çalan kafa
    px = 316 + (t / TOTAL) * (CW - 316 - 40)
    d.line((px, 800, px, 1120), fill=(255, 90, 90), width=3); d.polygon([(px - 8, 800), (px + 8, 800), (px, 814)], fill=(255, 90, 90))
    d.text((18, 1100), f"00:{int(t):02d}:{int((t % 1) * FPS):02d}", font=font("Barlow-SemiBold.ttf", 22), fill=(247, 168, 52))
    content.paste(viewport(t, f), (VX, VY))
    # parlama (ekran ışığı çevreye)
    gsrc = content.copy(); ImageDraw.Draw(gsrc).rectangle((0, 1126, CW, CH), fill=(13, 15, 21))
    small = gsrc.resize((CW // 10, CH // 10), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2))
    glow, (gx, gy), gm = warp_into(small.resize((CW // 2, CH // 2), Image.BICUBIC), q, expand=1.6)
    glow = glow.filter(ImageFilter.GaussianBlur(max(2, PW_ // 120)))
    region = plate.crop((gx, gy, gx + glow.width, gy + glow.height))
    plate2 = plate.copy()
    sc_ = ImageChops.screen(region, Image.eval(glow, lambda v: int(v * 0.45)))
    plate2.paste(sc_, (gx, gy))
    # ekran içeriği + cam yansıması
    warped, (wx, wy), wm = warp_into(content, q)
    refl = plate.crop((wx, wy, wx + warped.width, wy + warped.height))
    comp = ImageChops.screen(warped, Image.eval(refl, lambda v: int(v * 1.1)))
    plate2.paste(comp, (wx, wy), wm)
    qa = np.array(q); u_, v_ = (VX + VW / 2) / CW, (VY + VH / 2) / CH
    top = qa[0] * (1 - u_) + qa[1] * u_; bot = qa[3] * (1 - u_) + qa[2] * u_
    vp = top * (1 - v_) + bot * v_
    vc = (vp[0] / PW_, vp[1] / PH_) if t > 21.6 else ((qa[:, 0].mean()) / PW_, (qa[:, 1].mean()) / PH_)
    vcx = (wx + wm.width * (VX + VW / 2) / CW * 0 + np.array(q)[:, 0].mean()) / 1.0
    z, cx, cy = camera(t, (vc[0], vc[1] - (0.0 if t > 21.6 else 0.02)))
    ww, hh = PW_ / z, PH_ / z
    x0 = cx * PW_ - ww / 2; y0 = cy * PH_ - hh / 2
    x0 = min(max(0, x0), PW_ - ww); y0 = min(max(0, y0), PH_ - hh)
    frame = plate2.resize((W, H), Image.LANCZOS, box=(x0, y0, x0 + ww, y0 + hh))
    # bitiş kartına geçiş
    if t >= T_END:
        # önce laptop sahnesi koyulaşır, sonra portre kart içinden belirir (çift görüntü yok)
        end = brand_card(W, H, t - T_BRAND, False)
        a1 = smooth((t - T_END) / 0.3); a2 = smooth((t - T_END - 0.22) / 0.42)
        frame = Image.blend(frame, Image.new("RGB", (W, H), (12, 11, 12)), a1)
        frame = Image.blend(frame, end, a2)
    arr = bloom(frame)
    arr = vignette_grain(arr, np.random.default_rng(f))
    frame = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    frame = apply_caption(frame, t)
    frame.save(out, compress_level=1)
    return f


if __name__ == "__main__":
    plate, quadp, s, e, outd = sys.argv[1:6]
    workers = int(sys.argv[6]) if len(sys.argv) > 6 else 2
    quad = json.load(open(quadp))
    Path(outd).mkdir(parents=True, exist_ok=True)
    ensure_hook()
    bp = ROOT / "editor_base.png"
    if not bp.exists():
        editor_base().save(bp)
    jobs = [(f, plate, quad, outd, str(bp)) for f in range(int(s), int(e) + 1)]
    with Pool(workers) as p:
        for i, _ in enumerate(p.imap_unordered(render, jobs, chunksize=4)):
            pass
    print("bitti", len(jobs))
