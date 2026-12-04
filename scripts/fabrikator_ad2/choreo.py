"""Telefon koreografisi (saf Python; hem Blender hem kompozitör içe aktarır).
pose(t): kare düzleminde konum (fx: genişlik, fy: yükseklik oranı), açılar (derece), 'frac': telefon boyunun kare yüksekliğine oranı."""
import math
FPS = 30
FRAMES = 816
W, H = 1080, 1920
PH = 0.1644                       # ekran yüksekliği (m); modelin gövdesi biraz daha uzun
DIST = lambda frac: PH * 1.044 / frac * 85 / 36   # 85 mm lens, 36 mm dikey sensör
VIEW_H = lambda dist: dist * 36 / 85
T_OUT = 22.30                     # telefon bu andan sonra kadrajda değil
# (t, fx, fy, frac, yaw, pitch, roll)
KEYS = [
 (0.00, 0.00,-0.04, 0.58, -26, -6, 0),
 (0.60, 0.00,-0.04, 0.62, -12, -4, 0),
 (1.30, 0.00,-0.045,0.66,   0, -3, 0),
 (2.20, 0.03,-0.05, 0.72,  10, -2, 0),
 (3.90, 0.02,-0.06, 0.76,  14, -4, 0),
 (5.50,-0.02,-0.06, 0.78,  -8, -3, 1),
 (7.00, 0.00,-0.06, 0.78,   6, -2, 0),
 (7.55, 0.10,-0.04, 0.62,  60, -6, 4),
 (8.15, 0.42,-0.04, 0.55, 190, -8, 0),
 (8.90, 0.40,-0.05, 0.55, 232, -6,-3),
 (9.35, 0.12,-0.05, 0.70, 330, -3, 0),
 (9.90, 0.00,-0.06, 0.74, 360, -3, 0),
 (10.70,0.00,-0.07, 0.84, 366, -3, 0),
 (11.70,0.00,-0.09, 0.96, 360, -2, 0),
 (12.60,0.00,-0.10, 1.02, 360,  0, 0),
 (13.40,0.01,-0.06, 0.72, 376, -4,-1),
 (14.90,0.00,-0.06, 0.72, 344, -4, 1),
 (16.40,0.00,-0.06, 0.76, 358, -3, 0),
 (17.75,0.00,-0.07, 0.84, 362, -2, 0),
 (19.70,0.00,-0.09, 1.00, 360,  0, 0),
 (20.50,0.00,-0.07, 0.80, 384, -8, 2),
 (21.50,0.00,-0.06, 0.78, 392, -9, 2),
 (21.90,0.00,-0.10, 0.76, 380,-20, 6),
 (22.30,0.00,-1.00, 0.76, 360,-50,10),
]
def _cr(p0, p1, p2, p3, u, t0, t1, t2, t3):
    # merkezî Catmull-Rom (eşit olmayan aralıklar için hız ölçekli Hermite)
    m1 = (p2 - p0) / (t2 - t0) * (t2 - t1) if t2 != t0 else 0
    m2 = (p3 - p1) / (t3 - t1) * (t2 - t1) if t3 != t1 else 0
    u2, u3 = u * u, u * u * u
    return (2*u3 - 3*u2 + 1) * p1 + (u3 - 2*u2 + u) * m1 + (-2*u3 + 3*u2) * p2 + (u3 - u2) * m2
def _mono(v0, v1, v2, v3):
    return v1, v2
def pose(t):
    ks = KEYS
    if t <= ks[0][0]: k = ks[0]; return _mk(k[1:])
    if t >= ks[-1][0]: k = ks[-1]; return _mk(k[1:])
    i = max(j for j in range(len(ks) - 1) if ks[j][0] <= t)
    a, b = ks[i], ks[i + 1]
    u = (t - a[0]) / (b[0] - a[0])
    p0 = ks[max(i - 1, 0)]; p3 = ks[min(i + 2, len(ks) - 1)]
    vals = []
    for c in range(1, 7):
        v = _cr(p0[c], a[c], b[c], p3[c], u, p0[0], a[0], b[0], p3[0])
        lo, hi = min(a[c], b[c]), max(a[c], b[c])
        vals.append(min(max(v, lo - 0.0), hi + 0.0))   # aşma yok (monoton kırpma)
    return _mk(vals)
def _mk(v):
    fx, fy, frac, yaw, pitch, roll = v
    return dict(fx=fx, fy=fy, frac=frac, yaw=yaw, pitch=pitch, roll=roll)
def blender_pose(t):
    p = pose(t)
    dist = DIST(p["frac"]); vh = VIEW_H(dist); vw = vh * W / H
    return dict(x=-p["fx"] * vw, y=p["fy"] * vh, yaw=p["yaw"], pitch=p["pitch"], roll=p["roll"], dist=dist, visible=t < T_OUT)
