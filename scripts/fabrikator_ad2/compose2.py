"""FABRİKATÖR reklamı v2 kompozit: beyaz stüdyo + 3B iPhone kareleri + gerçek arayüz kartları + sayaç + altyazı + marka.

  python3 compose2.py START END OUT_DIR [PHONE_DIR] [WORKERS]
t = kare / 30. Var olan kareler atlanır (kesilirse devam).
"""
import sys, os, math
from pathlib import Path
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(HERE.parent / "fabrikator_ad"))
import choreo                                  # noqa: E402
from timeline import LINES                     # noqa: E402

FPS, W, H = 30, 1080, 1920
ROOT = Path("/home/user/vayymatik/.cache/fabrikator-reklam/v2")
FONTS = Path("/home/user/FABRIKATOR/assets/fonts")
ICON = Path("/home/user/FABRIKATOR/assets/icon.png")
NAVY = (11, 18, 32)
ORANGE = (247, 150, 30)
T_BRAND = 22.4


def font(name, size): return ImageFont.truetype(str(FONTS / name), size)
def clamp(x, a=0.0, b=1.0): return min(b, max(a, x))
def smooth(x): x = clamp(x); return x * x * (3 - 2 * x)
def out_expo(x): x = clamp(x); return 1 - 2 ** (-10 * x) if x < 1 else 1.0
def in_cubic(x): x = clamp(x); return x ** 3
def out_back(x, s=1.55): x = clamp(x) - 1; return 1 + (s + 1) * x ** 3 + s * x ** 2


# ------------------------------------------------------------------ arka plan
_BG = {}
def background(t):
    p = choreo.pose(min(t, choreo.T_OUT))
    cx = W / 2 + p["fx"] * W * 0.18; cy = H * 0.47 - p["fy"] * H * 0.10
    key = (round(cx / 6), round(cy / 6))
    if key not in _BG:
        if len(_BG) > 40: _BG.clear()
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.sqrt(((x - cx) / (W * 0.80)) ** 2 + ((y - cy) / (H * 0.62)) ** 2)
        k = np.clip(r, 0, 1) ** 1.35
        c0 = np.array([248, 249, 251], np.float32); c1 = np.array([214, 220, 230], np.float32)
        _BG[key] = c0[None, None] * (1 - k[..., None]) + c1[None, None] * k[..., None]
    return _BG[key].copy()


# ------------------------------------------------------------------ yardımcılar
def to_img(a): return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def over(base, layer):
    """base: float32 HxWx3, layer: RGBA PIL (tam boyut). Yerinde."""
    a = np.asarray(layer, np.float32)
    al = a[..., 3:4] / 255.0
    base[:] = base * (1 - al) + a[..., :3] * al


def paste_rgba(canvas_np, sprite, x, y):
    """sprite RGBA PIL'i (x,y sol-üst) kanvas dizisine alfa bileşimle yapıştır (kenar kırpmalı)."""
    sw, sh = sprite.size
    x0, y0 = int(round(x)), int(round(y))
    cx0, cy0 = max(0, x0), max(0, y0); cx1, cy1 = min(W, x0 + sw), min(H, y0 + sh)
    if cx1 <= cx0 or cy1 <= cy0: return
    sub = np.asarray(sprite.crop((cx0 - x0, cy0 - y0, cx1 - x0, cy1 - y0)), np.float32)
    al = sub[..., 3:4] / 255.0
    canvas_np[cy0:cy1, cx0:cx1] = canvas_np[cy0:cy1, cx0:cx1] * (1 - al) + sub[..., :3] * al


_IMG = {}
def card_img(name):
    if name not in _IMG: _IMG[name] = Image.open(ROOT / "cards" / f"{name}.png").convert("RGBA")
    return _IMG[name]


def shadowed(sprite, blur=26, off=(0, 20), alpha=0.30):
    pad = blur * 3
    w, h = sprite.size
    sh = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    a = sprite.getchannel("A").point(lambda v: int(v * alpha))
    sh.paste(Image.new("RGBA", (w, h), (26, 34, 54, 255)), (pad + off[0], pad + off[1]), a)
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    sh.alpha_composite(sprite, (pad, pad))
    return sh, pad


# ------------------------------------------------------------------ kartlar
# her kart: ad, giriş, çıkış, giriş stili, çıkış stili, merkez (x,y), genişlik, açı, katman ('arka'/'ön'), bulanıklık
CARDS = [
 dict(img="personel", t0=5.00, t1=6.55, ein="sag",  eout="sag",  pos=(W - 175, 900),  w=460, rot=-4, layer="on"),
 dict(img="alindi",   t0=5.55, t1=6.70, ein="pop",  eout="fade", pos=(190, 1150),     w=420, rot=3,  layer="on"),
 dict(img="uretim",   t0=6.80, t1=8.10, ein="ust",  eout="ust",  pos=(W // 2, 470),   w=820, rot=0,  layer="on"),
 dict(img="hammadde", t0=7.90, t1=9.55, ein="alt",  eout="alt",  pos=(W // 2, 1060),  w=900, rot=-3, layer="on"),
 dict(img="order",    t0=12.85, t1=15.10, ein="sol", eout="sol", pos=(190, 880),      w=520, rot=3,  layer="on"),
 dict(img="kabul",    t0=13.55, t1=15.00, ein="pop", eout="fade", pos=(W - 150, 1230), w=440, rot=-3, layer="on"),
 dict(img="pazarlik", t0=15.00, t1=16.40, ein="pop", eout="fade", pos=(180, 1280),    w=440, rot=3,  layer="on"),
 dict(img="teslim",   t0=16.50, t1=18.40, ein="alt", eout="alt", pos=(W // 2, 1290),  w=820, rot=0,  layer="on"),
 dict(img="satis",    t0=16.80, t1=18.40, ein="alt", eout="alt", pos=(W // 2, 1425),  w=820, rot=0,  layer="on"),
 dict(img="magaza",   t0=19.60, t1=21.80, ein="sag", eout="sag", pos=(W - 235, 1010), w=430, rot=-3, layer="on"),
]


def card_state(c, t):
    """(x, y, scale, alpha, rot) — giriş/çıkış stilleri; ayrıca yüzer hareket."""
    x, y = c["pos"]; sc = 1.0; al = 1.0; rot = c["rot"]
    d_in, d_out = 0.55, 0.45
    ti = (t - c["t0"]) / d_in; to = (t - (c["t1"] - d_out)) / d_out
    if t < c["t0"] or t > c["t1"]: return None
    bob = math.sin((t - c["t0"]) * 2.1) * 7
    y += bob
    s = c["ein"]; e = out_expo(ti) if ti < 1 else 1.0
    if ti < 1:
        if s == "sag": x += (1 - e) * (W * 0.75)
        elif s == "sol": x -= (1 - e) * (W * 0.75)
        elif s == "ust": y -= (1 - e) * 700; al = clamp(ti * 3)
        elif s == "alt": y += (1 - e) * 1100; al = clamp(ti * 3)
        elif s == "pop": sc = 0.55 + 0.45 * out_back(ti); al = clamp(ti * 4)
    if to > 0:
        o = c["eout"]; q = in_cubic(to)
        if o == "sag": x += q * W * 0.75
        elif o == "sol": x -= q * W * 0.75
        elif o == "ust": y -= q * 700; al = 1 - clamp(to * 1.5)
        elif o == "alt": y += q * 1100; al = 1 - clamp(to * 1.5)
        elif o == "fade": al = 1 - smooth(to); sc = 1 + 0.08 * smooth(to)
    return x, y, sc, al, rot


def draw_card(canvas, c, t, shutter=0.5):
    st = card_state(c, t)
    if st is None: return
    x, y, sc, al, rot = st
    # hareket bulanıklığı: alt zamanlarda konum farkı
    x2, y2 = (card_state(c, t - shutter / FPS) or st)[:2]
    x3, y3 = (card_state(c, t + shutter / FPS) or st)[:2]
    speed = math.hypot(x3 - x2, y3 - y2)
    base = card_img(c["img"])
    w = int(c["w"] * sc); h = int(base.height * w / base.width)
    spr = base.resize((max(8, w), max(8, h)), Image.LANCZOS)
    if abs(rot) > 0.01: spr = spr.rotate(rot, Image.BICUBIC, expand=True)
    spr, pad = shadowed(spr)
    if al < 1:
        a = spr.getchannel("A").point(lambda v: int(v * al)); spr.putalpha(a)
    K = 1 if speed < 10 else min(9, int(speed / 14) + 3)
    if K == 1:
        paste_rgba(canvas, spr, x - spr.width / 2, y - spr.height / 2)
        return
    acc = np.zeros_like(canvas); cnt = 0
    for k in range(K):
        u = k / (K - 1)
        xx = x2 + (x3 - x2) * u; yy = y2 + (y3 - y2) * u
        tmp = canvas.copy(); paste_rgba(tmp, spr, xx - spr.width / 2, yy - spr.height / 2)
        acc += tmp; cnt += 1
    canvas[:] = acc / cnt


# ------------------------------------------------------------------ KASA sayaç hapı (oyun arayüz biçiminde)
def money_text(v): return "₺" + f"{int(round(v)):,}".replace(",", ".")
_PILL_FONT = font("BarlowCondensed-Bold.ttf", 76)
def kasa_value(t):
    if t < 16.9: return 129050
    return 129050 + (134385 - 129050) * smooth((t - 16.9) / 1.1)
def kasa_pill(t):
    T0, T1 = 16.55, 19.40
    if not (T0 <= t <= T1): return None
    a = smooth((t - T0) / 0.3) * (1 - smooth((t - (T1 - 0.3)) / 0.3))
    sc = 0.8 + 0.2 * out_back((t - T0) / 0.45)
    w, h = 470, 128
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=34, fill=(17, 22, 34, 255), outline=(52, 64, 90, 255), width=3)
    # yeşil banknot simgesi
    d.rounded_rectangle((28, 34, 100, 94), radius=14, fill=(24, 58, 44, 255), outline=(60, 190, 120, 255), width=3)
    d.rounded_rectangle((44, 50, 84, 78), radius=6, outline=(60, 190, 120, 255), width=3); d.ellipse((57, 55, 71, 73), fill=(60, 190, 120, 255))
    txt = money_text(kasa_value(t))
    d.text((124, 22), txt, font=_PILL_FONT, fill=(238, 242, 250, 255))
    spr = im.resize((int(w * sc), int(h * sc)), Image.LANCZOS)
    spr, pad = shadowed(spr)
    if a < 1: spr.putalpha(spr.getchannel("A").point(lambda v: int(v * a)))
    return spr, (W // 2 + 160, 1760 + (1 - smooth((t - T0) / 0.35)) * 60)


# ------------------------------------------------------------------ altyazı
CAPS = {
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
            b = start + (ch[i + 1][0] if i + 1 < len(ch) else dur + 0.12)
            out.append((a, b, txt))
    return out
CHUNKS = caption_chunks()
_CF = font("BarlowCondensed-SemiBold.ttf", 68)
def wrap(txt, maxw=960):
    words = txt.split(); lines = []; cur = ""
    d = ImageDraw.Draw(Image.new("RGB", (4, 4)))
    for wd in words:
        t2 = (cur + " " + wd).strip()
        if d.textlength(t2, font=_CF) <= maxw or not cur: cur = t2
        else: lines.append(cur); cur = wd
    lines.append(cur)
    if len(lines) > 2:  # dengeli iki satır
        k = len(words) // 2; lines = [" ".join(words[:k]), " ".join(words[k:])]
    return lines
_CAP = {}
def caption_sprite(txt):
    if txt in _CAP: return _CAP[txt]
    lines = wrap(txt); d0 = ImageDraw.Draw(Image.new("RGB", (4, 4)))
    tw = max(d0.textlength(l, font=_CF) for l in lines); lh = 78
    pw, ph = int(tw + 76), int(lh * len(lines) + 44)
    im = Image.new("RGBA", (pw, ph), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, pw - 1, ph - 1), radius=26, fill=(255, 255, 255, 255))
    for i, l in enumerate(lines):
        lw = d.textlength(l, font=_CF)
        d.text(((pw - lw) / 2, 18 + i * lh - 4), l, font=_CF, fill=(14, 16, 22, 255))
    sp, pad = shadowed(im, blur=22, off=(0, 12), alpha=0.22)
    _CAP[txt] = (sp, pad, im.size)
    return _CAP[txt]
def draw_caption(canvas, t):
    for a, b, txt in CHUNKS:
        if a - 0.02 <= t < b:
            u = (t - a) / 0.16; o = 1 - smooth((t - (b - 0.08)) / 0.08)
            sp, pad, (pw, ph) = caption_sprite(txt)
            sc = 0.94 + 0.06 * out_back(u, 1.2); al = clamp(u * 2) * o
            w = int(sp.width * sc); h = int(sp.height * sc)
            spr = sp.resize((w, h), Image.LANCZOS)
            if al < 1: spr.putalpha(spr.getchannel("A").point(lambda v: int(v * al)))
            paste_rgba(canvas, spr, W / 2 - w / 2, 150 - (h - ph * sc) / 2 - 10)
            return


# ------------------------------------------------------------------ marka kapanışı
def icon_rounded(size):
    ic = Image.open(ICON).convert("RGB").resize((size, size), Image.LANCZOS).convert("RGBA")
    S = 3; m = Image.new("L", (size * S, size * S), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size * S - 1, size * S - 1), radius=int(size * S * 0.2237), fill=255)
    ic.putalpha(m.resize((size, size), Image.LANCZOS)); return ic
_ICON = {}
def draw_brand(canvas, t):
    tr = t - T_BRAND
    if tr < 0: return
    cx, cy = W / 2, 760
    # sıcak ışık halkası
    g = np.zeros((H, W), np.float32)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    rr = np.sqrt((x - cx) ** 2 + (y - cy) ** 2)
    glow = np.exp(-(rr / 520.0) ** 2) * 0.55 * smooth(tr / 0.5)
    canvas[:] = canvas * (1 - glow[..., None] * 0.5) + np.array([255, 190, 110], np.float32) * glow[..., None] * 0.5
    # çarpma halkası
    ring = clamp(tr / 0.9)
    if 0 < tr < 0.9:
        rad = 120 + 760 * out_expo(ring)
        band = np.exp(-((rr - rad) / 26.0) ** 2) * (1 - ring) * 0.6
        canvas[:] = canvas * (1 - band[..., None]) + np.array([255, 160, 50], np.float32) * band[..., None]
    isz = 560
    if isz not in _ICON: _ICON[isz] = icon_rounded(isz)
    s = 0.35 + 0.65 * out_back(tr / 0.6, 1.9) if tr < 0.6 else 1.0
    al = smooth(tr / 0.2)
    sw = max(8, int(isz * s)); ic = _ICON[isz].resize((sw, sw), Image.LANCZOS)
    fl = math.sin(tr * 1.4) * 8 if tr > 0.6 else 0
    ic2, pad = shadowed(ic, blur=34, off=(0, 28), alpha=0.35)
    if al < 1: ic2.putalpha(ic2.getchannel("A").point(lambda v: int(v * al)))
    paste_rgba(canvas, ic2, cx - ic2.width / 2, cy - ic2.height / 2 + fl)
    # FABRİKATÖR harf harf
    ft = font("BarlowCondensed-ExtraBold.ttf", 214); txt = "FABRİKATÖR"; track = 10
    d0 = ImageDraw.Draw(Image.new("RGB", (4, 4)))
    widths = [d0.textlength(c, font=ft) + track for c in txt]; tw = sum(widths) - track
    if tw > W - 170:
        k = (W - 170) / tw; ft = font("BarlowCondensed-ExtraBold.ttf", int(214 * k)); track = int(10 * k)
        widths = [d0.textlength(c, font=ft) + track for c in txt]; tw = sum(widths) - track
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ld = ImageDraw.Draw(lay)
    x = (W - tw) / 2; ty = 1130
    for i, c in enumerate(txt):
        a = smooth((tr - (0.45 + i * 0.045)) / 0.22)
        if a > 0:
            ld.text((x, ty + (1 - a) * 40), c, font=ft, fill=(*NAVY, int(255 * a)))
        x += widths[i]
    la = smooth((tr - 1.0) / 0.4)
    if la > 0: ld.rounded_rectangle(((W - tw) / 2, ty + 218, (W - tw) / 2 + tw * la, ty + 228), radius=5, fill=(*ORANGE, 255))
    sa = smooth((tr - 1.4) / 0.35)
    if sa > 0:
        sub = font("Barlow-SemiBold.ttf", 54); label = "OYUN YAYINDA"
        sw_ = sum(ld.textlength(c, font=sub) + 9 for c in label) - 9
        xx = (W - sw_) / 2
        for c in label:
            ld.text((xx, ty + 256 + (1 - sa) * 18), c, font=sub, fill=(*ORANGE, int(255 * sa))); xx += ld.textlength(c, font=sub) + 9
    # CTA düğmesi
    bt = 2.05
    if tr >= bt:
        ba = out_back((tr - bt) / 0.45)
        bw, bh = 700, 132; sc = max(0.2, ba)
        bx0, by0 = W / 2 - bw * sc / 2, 1690 - bh * sc / 2
        ld.rounded_rectangle((bx0, by0, bx0 + bw * sc, by0 + bh * sc), radius=int(bh * .5 * sc), fill=(*NAVY, 255))
        bf = font("Barlow-Bold.ttf", int(54 * sc)); label = "App Store'dan indir"
        lw = ld.textlength(label, font=bf)
        ax = W / 2 - lw / 2 + 34 * sc; ay = 1690 - 33 * sc
        ld.text((ax, ay), label, font=bf, fill=(255, 255, 255, 255))
        ar = 17 * sc; axc = ax - 50 * sc; ayc = 1690
        ld.polygon([(axc - ar, ayc - ar * .2), (axc + ar, ayc - ar * .2), (axc, ayc + ar * .9)], fill=(*ORANGE, 255))
        ld.rectangle((axc - ar * .3, ayc - ar * 1.15, axc + ar * .3, ayc - ar * .1), fill=(*ORANGE, 255))
        ld.rounded_rectangle((axc - ar * 1.2, ayc + ar * 1.1, axc + ar * 1.2, ayc + ar * 1.4), radius=3, fill=(*ORANGE, 255))
    over(canvas, lay)


# ------------------------------------------------------------------ ana kare
PHONE_DIR = ROOT / "phone"
def render(f, phone_dir=None):
    t = f / FPS
    canvas = background(t)
    for c in CARDS:
        if c["layer"] == "arka": draw_card(canvas, c, t)
    pd = Path(phone_dir) if phone_dir else PHONE_DIR
    pp = pd / ("p_%04d.png" % f)
    if t < choreo.T_OUT and pp.exists():
        ph = Image.open(pp).convert("RGBA")
        if ph.size != (W, H): ph = ph.resize((W, H), Image.LANCZOS)
        # yumuşak ortam gölgesi
        a = ph.getchannel("A")
        sh = a.filter(ImageFilter.GaussianBlur(46)).point(lambda v: int(v * 0.17))
        shl = Image.new("RGBA", (W, H), (30, 40, 62, 0)); shl.putalpha(sh)
        shl = Image.eval(shl, lambda v: v) if False else shl
        off = Image.new("RGBA", (W, H), (0, 0, 0, 0)); off.paste(shl, (0, 38))
        over(canvas, off)
        over(canvas, ph)
    for c in CARDS:
        if c["layer"] == "on": draw_card(canvas, c, t)
    kp = kasa_pill(t)
    if kp is not None:
        spr, (kx, ky) = kp; paste_rgba(canvas, spr, kx - spr.width / 2, ky - spr.height / 2)
    draw_brand(canvas, t)
    if t < T_BRAND + 2.6 or True: draw_caption(canvas, t)
    # vinyet + ince tane
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    v = 1 - 0.05 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) ** 1.2
    canvas *= v[..., None]
    rng = np.random.default_rng(f)
    canvas += rng.normal(0, 1.1, (H, W, 1)).astype(np.float32)
    return to_img(canvas)


def _work(args):
    f, outd, pdir = args
    dst = Path(outd) / ("f_%04d.png" % f)
    if dst.exists() and dst.stat().st_size > 1000: return f
    img = render(f, pdir)
    tmp = str(dst) + ".tmp.png"; img.save(tmp, compress_level=3); os.replace(tmp, dst)
    return f


if __name__ == "__main__":
    s, e, outd = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    pdir = sys.argv[4] if len(sys.argv) > 4 else None
    wk = int(sys.argv[5]) if len(sys.argv) > 5 else 3
    os.makedirs(outd, exist_ok=True)
    with Pool(wk) as p:
        for i, f in enumerate(p.imap_unordered(_work, [(f, outd, pdir) for f in range(s, e + 1)], chunksize=4)):
            if i % 60 == 0: print("kare", f, flush=True)
