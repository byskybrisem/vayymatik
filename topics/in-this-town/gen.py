"""In This Town — Episode 01: topic.json üretici (tek kaynak). Çalıştır: python3 topics/in-this-town/gen.py"""
import json
from pathlib import Path

LINES = [
    ("hook", "In this town, looking in the {mirror} after {midnight} is {forbidden}."),
    ("why", "Nobody ever told me {why}."),
    ("tap", "One night, I woke up to a strange {tapping} sound coming from the bathroom."),
    ("clock", "It was {12:01 AM}."),
    ("smile", "When I looked in the mirror, my {reflection} {smiled}."),
    ("notsmile", "But I wasn't {smiling}."),
    ("back1", "I stepped {back}."),
    ("back2", "My reflection didn't {move}."),
    ("wrote", "Then it wrote three words on the {mirror}."),
    ("dont", "{DON'T LOOK BEHIND.}"),
    ("sudden", "Suddenly, I heard my own {voice} behind me."),
    ("morning", "The next morning, my mother couldn't {see} or {hear} me."),
    ("realize", "That's when I {realized}..."),
    ("reflection", "I was the {reflection}."),
    ("thatswhy", "And that's {why}..."),
]

HERO = {"skin": "#e8c4a0", "hair": "#2a1a12", "suit": "#6a7fa0", "shirt": "#6a7fa0", "tie": "#6a7fa0", "pants": "#2c3340", "shoes": "#cfd3da", "beard": False}
REFL = {**HERO, "skin": "#cfdde6", "suit": "#5d7a99", "shirt": "#5d7a99", "tie": "#5d7a99"}
SIL = {"skin": "#030305", "hair": "#030305", "suit": "#030305", "shirt": "#030305", "tie": "#030305", "pants": "#030305", "shoes": "#030305", "beard": False}
MOM = {"skin": "#e0b894", "hair": "#6b3b2a", "suit": "#b05a70", "shirt": "#b05a70", "tie": "#b05a70", "pants": "#5a4a6a", "shoes": "#222222", "beard": False}

COLD = "#6f93d8"
DUST = {"kind": "dust", "count": 140, "size": [10, 5, 16], "pos": [0, 2.2, -4], "color": "#9db8e0", "opacity": 0.35, "scale": 0.03}


def cam(keys, shake=0.004, ease="cine"):
    return {"keys": [{"t": t, "pos": p, "target": tg, "fov": f} for (t, p, tg, f) in keys], "ease": ease, "shake": shake}


def fog(color="#070a12", near=3, far=34):
    return {"color": color, "near": near, "far": far}


def L(*lights):
    return list(lights)


def amb(i=0.7, c="#27324e"):
    return {"type": "ambient", "color": c, "intensity": i}


def dirl(pos, target, i, c=COLD, shadow=False):
    d = {"type": "dir", "color": c, "pos": pos, "target": target, "intensity": i}
    if shadow:
        d.update({"castShadow": True, "shadowSize": 5})
    return d


def pt(pos, i, c="#ffcf8a", flicker=0.0, dist=9, decay=1.6):
    return {"type": "point", "color": c, "pos": pos, "intensity": i, "distance": dist, "decay": decay, "flicker": flicker}


def sp(pos, target, i, c="#fff", angle=0.9, shadow=False):
    d = {"type": "spot", "color": c, "pos": pos, "target": target, "intensity": i, "angle": angle, "penumbra": 0.6}
    if shadow:
        d["castShadow"] = True
    return d


def ch(outfit, pos, rot=(0, 0, 0), pose="stand", expr="neutral", **kw):
    o = {"kind": "character", "pos": list(pos), "rot": list(rot) if not isinstance(rot, list) else rot, "pose": pose, "expr": expr, "outfit": outfit, "idle": 1}
    o.update(kw)
    return o


def k(t, v):
    return {"t": t, "v": v}


def scene(sid, start, trans, props, note="", ttype="cut", dur=0.0):
    return {"id": sid, "type": "world3d", "start": start, "transition": {"type": ttype, "dur": dur}, "note": note, "props": props}


def stage(bg="#04060c", exp=1.0, shadows=False):
    return {"bg": bg, "exposure": exp, "shadows": shadows, "scale": 1}


GRADE = {"saturate": 0.85, "contrast": 1.14}

# ---------------- ortak yerleşim ----------------
BATH_OBJ = lambda glass=0.16, door=0: {"kind": "bathroom", "glass": glass, "door": door}
MIRROR_Z = -1.5
REAL = lambda pose="stand", expr="neutral", x=0.0, z=-0.45, rot=None, **kw: ch(HERO, (x, 0, z), (0, 3.14159, 0), pose, expr, **kw)
REFLECTION = lambda pose="stand", expr="creepySmile", x=0.0, z=-2.55, **kw: ch(REFL, (x, 0, z), (0, 0, 0), pose, expr, **kw)
BATH_LIGHTS = lambda flick=0.25: L(amb(1.5, "#4a6478"), pt([0, 2.45, 0.2], 9, "#cfe6ff", flick, 8, 1.4), pt([0, 1.9, -3.2], 5, "#6fd0d8", 0.1, 6, 1.6))

scenes = []
S = scenes.append

# S1 — sisli kasaba, ilk kareden hareket
S(scene("town", "@start", None, {
    "stage": stage("#05070d", 1.5), "fog": fog("#1e2f4d", 12, 70),
    "camera": cam([(0, [0.4, 1.7, 6.5], [1.4, 2.2, -14], 54), (1.0, [0.2, 1.65, 2.5], [1.8, 2.3, -14], 52), (2.0, [0.1, 1.6, -1.8], [2.4, 2.6, -14], 50)], 0.012, "linear"),
    "lights": L(amb(2.4, "#3c5280"), dirl([-6, 12, 2], [0, 0, -12], 2.6, "#9fc0f0"), pt([3.0, 2.6, -5.2], 7, "#ffb347", 0.35, 8, 1.8)),
    "objects": [{"kind": "townNight", "seed": 7, "heroGlow": [k(0, 1), k(0.5, 0.2), k(0.7, 1), k(1.4, 0.4), k(1.6, 1)]}, DUST],
    "grade": GRADE}, "Sisli kasaba, hareketli açılış"))

S(scene("house", "@hook.start+1.9", None, {
    "stage": stage("#05070d", 1.5), "fog": fog("#1e2f4d", 10, 60),
    "camera": cam([(0, [-1.4, 2.0, 2.0], [4.2, 2.6, -8], 46), (1.2, [0.2, 2.2, 0.2], [4.0, 2.8, -8], 42), (2.4, [1.4, 2.4, -2.4], [3.4, 2.9, -7.6], 36)], 0.008, "linear"),
    "lights": L(amb(2.3, "#3c5280"), dirl([-6, 12, 2], [0, 0, -12], 2.4, "#9fc0f0"), pt([3.0, 2.6, -5.4], 8, "#ffb347", 0.4, 8, 1.8)),
    "objects": [{"kind": "townNight", "seed": 7, "heroGlow": [k(0, 1), k(1.0, 0.3), k(1.15, 1), k(2.0, 0.5)]}, DUST],
    "grade": GRADE}, "Karanlık ev, tek ışıklı pencere"))

S(scene("sign", "@why.start+0.45", None, {
    "stage": stage("#04060b"), "fog": fog("#1e2f4d", 8, 50),
    "camera": cam([(0, [0.8, 2.3, -0.8], [3.0, 2.7, -5.8], 42), (1.6, [1.8, 2.5, -2.6], [3.0, 2.7, -5.8], 34)], 0.006, "inOut"),
    "lights": L(amb(1.2, "#2e3d60"), pt([3.2, 2.6, -5.6], 10, "#ffb347", 0.5, 7, 1.6), dirl([-4, 8, 4], [3, 2, -6], 1.6, "#9fc0f0")),
    "objects": [{"kind": "townNight", "seed": 7, "heroGlow": [k(0, 1), k(0.7, 0.2), k(0.9, 1)]}, DUST],
    "grade": GRADE}, "Pencereye yaklaşım"))

# S2 — gece tıklama sesiyle uyanır
BED = lambda rotkeys, pose, expr: [
    {"kind": "bedroom"},
    ch(HERO, (-0.7, 0.8, -0.1), rot=rotkeys, pose=pose, expr=expr),
    {"kind": "group", "pos": [1.2, 0.72, -1.82], "children": [{"kind": "digitalClock", "text": [k(0, "12:00 AM")], "size": 1.0}]},
]
BED_LIGHTS = L(amb(1.5, "#2a3858"), dirl([5, 3.4, 1.5], [-0.7, 0.5, -1.0], 2.8, "#9fbcff"), pt([1.2, 1.1, -1.5], 1.4, "#ff3b22", 0.15, 3, 2))
S(scene("bed", "@tap.start-0.05", None, {
    "stage": stage("#030409"), "fog": fog("#05060b", 6, 20),
    "camera": cam([(0, [2.6, 2.0, 1.8], [-0.7, 0.9, -1.2], 46), (2.2, [1.9, 1.8, 1.2], [-0.7, 1.0, -1.2], 40), (3.0, [1.2, 1.7, 0.7], [-0.7, 1.1, -1.1], 34)], 0.006, "inOut"),
    "lights": BED_LIGHTS,
    "objects": BED([-1.5708, 0, 0], [k(0, "lie"), k(2.0, "lie"), k(3.1, "bedUp")], [k(0, "sleep"), k(2.1, "sleep"), k(2.5, "surprised")]),
    "grade": GRADE}, "Ana karakter yatakta uyur; tıklama sesiyle uyanır"))

S(scene("wake", "@tap.start+3.2", None, {
    "stage": stage("#030409"), "fog": fog("#05060b", 6, 20),
    "camera": cam([(0, [1.0, 1.7, 2.0], [-0.7, 1.15, -0.7], 36), (1.4, [0.5, 1.6, 1.4], [-0.7, 1.2, -0.8], 32)], 0.005, "inOut"),
    "lights": BED_LIGHTS,
    "objects": BED([-1.5708, 0, 0], "bedUp", [k(0, "scared"), k(1.0, "surprised")]),
    "grade": GRADE}, "Uyanış, yakın plan"))

# S3 — saat 12:01 AM, banyoya yürür
S(scene("clock", "@clock.start-0.05", None, {
    "stage": stage("#030409"), "fog": fog("#05060b", 4, 14),
    "camera": cam([(0, [1.2, 1.05, 0.6], [1.2, 0.76, -1.82], 30), (1.0, [1.2, 0.92, 0.1], [1.2, 0.76, -1.82], 26)], 0.002, "inOut"),
    "lights": L(amb(0.35, "#1c2640"), pt([1.2, 0.95, -1.4], 2.2, "#ff3b22", 0.1, 3, 2)),
    "objects": [{"kind": "bedroom"}, {"kind": "group", "pos": [1.2, 0.72, -1.82], "children": [{"kind": "digitalClock", "text": [k(0, "12:00 AM"), k(0.45, "12:01 AM")], "size": 1.0}]}],
    "grade": GRADE}, "Dijital saat 12:00 -> 12:01 AM"))

S(scene("walk", "@clock.start+0.95", None, {
    "stage": stage("#030409"), "fog": fog("#05060b", 5, 16),
    "camera": cam([(0, [0.25, 1.55, 3.6], [0, 1.4, -3], 40), (1.5, [0.2, 1.5, 1.0], [0, 1.35, -3.6], 38)], 0.008, "linear"),
    "lights": L(amb(0.55, "#232c46"), pt([0, 2.4, -3.4], 5, "#cfe6ff", 0.5, 8, 1.4), pt([0, 2.2, 2.0], 1.6, "#ffcf8a", 0.2, 6, 2)),
    "objects": [{"kind": "hallway", "len": 8}, ch(HERO, (0, 0, 1.4), (0, 3.14159, 0), "stand", "scared", walk={"from": 0, "to": 60, "speed": 1.6, "stride": 1.0}) | {"pos": [{"t": 0, "v": [0, 0, 1.4]}, {"t": 1.5, "v": [0, 0, -1.2]}]}],
    "grade": GRADE}, "Banyoya yürür", ))

# S4 — yansıma bağımsız gülümser
S(scene("mirror", "@smile.start+0.2", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 6, 18),
    "camera": cam([(0, [0.9, 1.7, 1.2], [0, 1.65, -2.2], 40), (1.6, [0.45, 1.7, 0.55], [0, 1.65, -2.2], 36)], 0.006, "inOut"),
    "lights": BATH_LIGHTS(0.35),
    "objects": [BATH_OBJ(0.16), REAL("stand", [k(0, "neutral"), k(1.4, "focused")], rot=[0, 3.14159, 0]), REFLECTION("stand", [k(0, "neutral"), k(1.5, "creepySmile")], z=-2.55)],
    "grade": GRADE}, "Banyo aynası, omuz üstü"))

S(scene("smileclose", "@smile.word:reflection", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 6, 18),
    "camera": cam([(0, [0.35, 1.62, -0.7], [0, 1.58, -2.55], 34), (1.2, [0.15, 1.6, -1.05], [0, 1.58, -2.55], 22)], 0.004, "inOut"),
    "lights": BATH_LIGHTS(0.35),
    "objects": [BATH_OBJ(0.18), REAL("stand", "scared", x=0.45, z=-0.45), REFLECTION("stand", [k(0, "neutral"), k(0.35, "creepySmile")], z=-2.55)],
    "grade": GRADE}, "Yansıma gülümser", ))

S(scene("notsmile", "@notsmile.start", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 6, 18),
    "camera": cam([(0, [0.0, 1.55, 1.9], [0, 1.5, -0.45], 26), (1.3, [0.0, 1.55, 1.5], [0, 1.5, -0.45], 22)], 0.006, "inOut"),
    "lights": BATH_LIGHTS(0.4),
    "objects": [BATH_OBJ(0.16), ch(HERO, (0, 0, -0.45), (0, 0, 0), "stand", [k(0, "surprised"), k(0.8, "scared")])],
    "grade": GRADE}, "Gerçek karakter gülümsemiyor"))

# S5 — geri çekilir, yansıma kıpırdamaz
S(scene("back", "@back1.start", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 6, 18),
    "camera": cam([(0, [1.5, 1.7, 1.9], [0, 1.45, -1.6], 44), (1.4, [1.4, 1.65, 2.3], [0, 1.45, -1.6], 46)], 0.006, "linear"),
    "lights": BATH_LIGHTS(0.4),
    "objects": [BATH_OBJ(0.16), ch(HERO, [k(0, [0, 0, -0.45]), k(0.5, [0, 0, -0.45]), k(1.1, [0, 0, 0.55])], [0, 3.14159, 0], [k(0, "stand"), k(0.3, "cower")], "scared"), REFLECTION("stand", "creepySmile", z=-2.55)],
    "grade": GRADE}, "Geri çekilir"))

S(scene("frozen", "@back2.start", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 5, 18),
    "camera": cam([(0, [0.35, 1.65, 0.8], [0, 1.62, -2.55], 30), (1.8, [0.1, 1.62, -0.2], [0, 1.6, -2.55], 22)], 0.003, "inOut"),
    "lights": BATH_LIGHTS(0.3),
    "objects": [BATH_OBJ(0.16), ch(HERO, (0.55, 0, 0.4), (0, 3.14159, 0), "cower", "scared"), REFLECTION("stand", "creepySmile", z=-2.55)],
    "grade": GRADE}, "Yansıma kıpırdamaz"))

# S6/S7 — yansıma aynaya yazar
S(scene("write", "@wrote.start", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 5, 18),
    "camera": cam([(0, [0.5, 1.72, 2.4], [0, 1.25, -1.6], 40), (2.0, [0.0, 1.72, 1.8], [0, 1.25, -1.5], 36)], 0.004, "inOut"),
    "lights": BATH_LIGHTS(0.4),
    "objects": [BATH_OBJ(0.2), ch(HERO, (0.7, 0, 0.1), (0, 3.14159, 0), "cower", "scared"),
                REFLECTION([k(0, "stand"), k(0.5, "writeGlass")], "creepySmile", z=-1.62),
                {"kind": "group", "pos": [0, 1.72, -1.47], "children": [{"kind": "mirrorText", "w": 1.15, "h": 0.98, "progress": [k(0.4, 0), k(2.4, 0.55)]}]}],
    "grade": GRADE}, "Yansıma aynaya yazar"))

S(scene("dont", "@dont.start-0.05", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 5, 18),
    "camera": cam([(0, [0.0, 1.72, 2.2], [0, 1.25, -1.5], 38), (2.0, [0.0, 1.72, 1.6], [0, 1.25, -1.5], 34)], 0.004, "inOut"),
    "lights": BATH_LIGHTS(0.45),
    "objects": [BATH_OBJ(0.24), REFLECTION("writeGlass", "creepySmile", z=-1.62),
                {"kind": "group", "pos": [0, 1.72, -1.47], "children": [{"kind": "mirrorText", "w": 1.15, "h": 0.98, "progress": [k(0, 0.55), k(0.9, 1)]}]}],
    "grade": GRADE}, "DON'T LOOK BEHIND"))

# S8 — arkada silüet
S(scene("sil1", "@sudden.start-0.05", None, {
    "stage": stage("#030508"), "fog": fog("#05080c", 4, 14),
    "camera": cam([(0, [0.9, 1.65, 1.0], [0, 1.55, -2.6], 44), (1.5, [0.6, 1.62, 0.7], [0, 1.55, -2.8], 40)], 0.006, "inOut"),
    "lights": BATH_LIGHTS(0.7),
    "objects": [BATH_OBJ(0.2), ch(HERO, (0.0, 0, -0.45), (0, 3.14159, 0), "stand", "scared"), REFLECTION("stand", "scared", z=-2.55),
                ch(SIL, (0.35, 0, -3.5), (0, 0, 0), "stand", "neutral", show={"from": 0.5, "dur": 4, "in": "rise", "dist": 0.0}, scale=[1.1, 1.1, 1.1], children=None) | {"children": [{"kind": "glowEyes", "y": 1.56}]}],
    "grade": GRADE}, "Aynada arkada silüet"))

S(scene("sil2", "@sudden.start+1.4", None, {
    "stage": stage("#030508", 1.25), "fog": fog("#04060a", 3, 14),
    "camera": cam([(0, [0.0, 1.55, -3.3], [0, 1.5, 0.5], 32), (1.6, [0.0, 1.55, -2.7], [0, 1.5, 0.6], 26)], 0.008, "inOut"),
    "lights": L(amb(1.0, "#2a3850"), pt([0, 2.3, 0.2], [k(0, 7), k(0.3, 0.6), k(0.5, 7), k(0.9, 0.5), k(1.2, 6), k(1.5, 0.2)], "#cfe6ff", 0.6, 7, 1.4), pt([0, 1.8, -2.4], 1.2, "#9fc0d8", 0.1, 5, 1.6)),
    "objects": [BATH_OBJ(0.1) | {"front": True},
                ch(HERO, (0, 0, -0.45), (0, 3.14159, 0), "stand", "scared"),
                ch(SIL, [k(0, [0.0, 0, 1.45]), k(1.5, [0.0, 0, 1.0])], (0, 3.14159, 0), "stand", "neutral", scale=[1.15, 1.15, 1.15]) | {"children": [{"kind": "glowEyes", "y": 1.56}]}],
    "grade": GRADE}, "Gerçek karakterin arkasında siluet"))

# S9 — sabah, annesi göremez
ROOM_LIGHTS = L(amb(1.4, "#9aa8b8"), dirl([4, 6, 4], [0, 0, 0], 2.0, "#e8f0ff"), pt([0, 2.6, 1], 2.5, "#fff3dd", 0, 10, 1.6))
S(scene("morning", "@morning.start-0.05", None, {
    "stage": stage("#202830", 1.1), "fog": fog("#8d9aa8", 8, 30),
    "camera": cam([(0, [0.0, 1.6, 3.2], [0.0, 1.2, -1.0], 44), (1.8, [0.4, 1.5, 2.6], [0.0, 1.2, -1.0], 40)], 0.006, "inOut"),
    "lights": ROOM_LIGHTS,
    "objects": [{"kind": "room", "w": 6, "d": 6, "h": 3, "wall": "#8a8f98", "floor": "#6a5a4a"}, {"kind": "desk", "pos": [-1.9, 0, -1.8]},
                ch(HERO | {}, (0, 0, -0.6), (0, 0, 0), "plead", "scared") | {"outfit": {**HERO, "skin": "#c8d8e4"}},
                ch(MOM, [k(0, [2.4, 0, -0.4]), k(1.8, [-0.6, 0, -0.4])], (0, -1.5708, 0), "stand", "neutral", walk={"from": 0, "to": 60, "speed": 1.7, "stride": 1.0})],
    "grade": {"saturate": 0.7, "contrast": 1.05}}, "Sabah: annesi yanından geçer"))

S(scene("pass", "@morning.start+1.75", None, {
    "stage": stage("#202830", 1.1), "fog": fog("#8d9aa8", 6, 24),
    "camera": cam([(0, [0.7, 1.55, 2.4], [0.0, 1.45, -0.4], 36), (1.6, [0.35, 1.55, 1.9], [0.0, 1.5, -0.4], 32)], 0.004, "inOut"),
    "lights": ROOM_LIGHTS,
    "objects": [{"kind": "room", "w": 6, "d": 6, "h": 3, "wall": "#8a8f98", "floor": "#6a5a4a"},
                ch(HERO, (0, 0, -0.4), (0, 0, 0), "plead", [k(0, "scared"), k(1.0, "surprised")]) | {"outfit": {**HERO, "skin": "#c8d8e4"}},
                ch(MOM, [k(0, [-1.2, 0, 0.55]), k(1.6, [1.6, 0, 0.55])], (0, 1.5708, 0), "stand", "neutral", walk={"from": 0, "to": 60, "speed": 1.7, "stride": 1.0})],
    "grade": {"saturate": 0.7, "contrast": 1.05}}, "Anne bakmadan geçer"))

# S10 — geri çekilme, aynanın içinde hapsolmuş
S(scene("realize", "@realize.start-0.05", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 6, 20),
    "camera": cam([(0, [0.0, 1.6, 0.1], [0, 1.58, -1.7], 26), (0.9, [0.0, 1.6, 0.2], [0, 1.58, -1.7], 24), (1.8, [0.0, 1.65, 1.8], [0, 1.6, -1.7], 38)], 0.004, "inOut"),
    "lights": BATH_LIGHTS(0.3),
    "objects": [BATH_OBJ(0.3), REFLECTION([k(0, "stand"), k(0.8, "palmGlass")], [k(0, "scared"), k(0.8, "surprised")], z=-1.7) | {"outfit": {**REFL, "skin": "#c8d8e4"}}],
    "grade": GRADE}, "Yakın plan -> geri çekilme"))

S(scene("pullback", "@reflection.start-0.05", None, {
    "stage": stage("#04070b", 1.25), "fog": fog("#06090e", 6, 22),
    "camera": cam([(0, [0.0, 1.65, 1.8], [0, 1.6, -1.7], 38), (1.8, [0.0, 1.8, 3.8], [0, 1.4, -1.7], 48)], 0.004, "inOut"),
    "lights": BATH_LIGHTS(0.5),
    "objects": [BATH_OBJ(0.3), REFLECTION("palmGlass", "scared", z=-1.7) | {"outfit": {**REFL, "skin": "#c8d8e4"}}],
    "grade": GRADE}, "Kamera geri çekilir: ayna içinde hapsolmuş"))

# S11 — açılışa kesintisiz geçiş
S(scene("loop", "@thatswhy.start-0.05", None, {
    "stage": stage("#05070d", 1.5), "fog": fog("#1e2f4d", 12, 70),
    "camera": cam([(0, [0.4, 1.7, 6.5], [1.4, 2.2, -14], 54), (1.0, [0.2, 1.65, 2.5], [1.8, 2.3, -14], 52), (2.0, [0.1, 1.6, -1.8], [2.4, 2.6, -14], 50)], 0.012, "linear"),
    "lights": L(amb(2.4, "#3c5280"), dirl([-6, 12, 2], [0, 0, -12], 2.6, "#9fc0f0"), pt([3.0, 2.6, -5.2], 7, "#ffb347", 0.35, 8, 1.8)),
    "objects": [{"kind": "townNight", "seed": 7, "heroGlow": [k(0, 1), k(0.5, 0.2), k(0.7, 1), k(1.4, 0.4), k(1.6, 1)]}, DUST],
    "grade": GRADE}, "Kasabaya geri dönüş: açılışla aynı kare"))

# geçişler
TR = {"house": ("whip", 0.2), "sign": ("blur", 0.2), "bed": ("fade", 0.35), "wake": ("cut", 0), "clock": ("flash", 0.15), "walk": ("cut", 0),
      "mirror": ("fade", 0.3), "smileclose": ("zoom", 0.2), "notsmile": ("cut", 0), "back": ("flash", 0.12), "frozen": ("cut", 0),
      "write": ("blur", 0.25), "dont": ("zoom", 0.2), "sil1": ("flash", 0.15), "sil2": ("cut", 0), "morning": ("fade", 0.4),
      "pass": ("cut", 0), "realize": ("blur", 0.3), "pullback": ("cut", 0), "loop": ("fade", 0.45)}
for s in scenes:
    t = TR.get(s["id"])
    if t:
        s["transition"] = {"type": t[0], "dur": t[1]}

SFX = [
    {"type": "drone", "at": "@start", "dur": 3.0, "gain": -16},
    {"type": "whisper", "at": "@start+0.3", "dur": 2.0, "gain": -24},
    {"type": "light", "at": "@hook.start+1.6", "gain": -14},
    {"type": "whisper", "at": "@why.start+0.6", "dur": 2.0, "gain": -22},
    {"type": "knock", "at": "@tap.start+0.2", "gain": -8},
    {"type": "knock", "at": "@tap.start+0.75", "gain": -8},
    {"type": "knock", "at": "@tap.start+1.3", "gain": -7},
    {"type": "knock", "at": "@tap.start+1.9", "gain": -7},
    {"type": "heartbeat", "at": "@tap.start+2.6", "gain": -12},
    {"type": "tick", "at": "@clock.start+0.0", "gain": -10},
    {"type": "tick", "at": "@clock.start+0.45", "gain": -4},
    {"type": "impact", "at": "@clock.start+0.45", "gain": -18},
    {"type": "footstep", "at": "@clock.start+1.05", "gain": -9},
    {"type": "footstep", "at": "@clock.start+1.4", "gain": -9},
    {"type": "footstep", "at": "@clock.start+1.75", "gain": -9},
    {"type": "creak", "at": "@clock.start+1.7", "dur": 1.4, "gain": -10},
    {"type": "whisper", "at": "@smile.start+1.0", "dur": 2.0, "gain": -20},
    {"type": "impact", "at": "@smile.word:reflection", "gain": -16},
    {"type": "heartbeat", "at": "@notsmile.start", "gain": -10},
    {"type": "footstep", "at": "@back1.start+0.5", "gain": -8},
    {"type": "footstep", "at": "@back1.start+0.8", "gain": -8},
    {"type": "tile_impact", "at": "@back1.start+1.1", "gain": -6},
    {"type": "drone", "at": "@back2.start", "dur": 3.0, "gain": -16},
    {"type": "knock", "at": "@wrote.start+0.6", "gain": -9},
    {"type": "whisper", "at": "@wrote.start+0.9", "dur": 2.0, "gain": -21},
    {"type": "tick", "at": "@wrote.start+1.1", "gain": -12},
    {"type": "tick", "at": "@wrote.start+1.6", "gain": -12},
    {"type": "tick", "at": "@wrote.start+2.1", "gain": -12},
    {"type": "riser", "at": "@dont.start-0.9", "dur": 1.0, "gain": -16},
    {"type": "impact", "at": "@dont.start", "gain": -9},
    {"type": "whisper", "at": "@sudden.start+0.1", "dur": 2.0, "gain": -17},
    {"type": "static", "at": "@sudden.start+0.55", "dur": 0.4, "gain": -22},
    {"type": "light", "at": "@sudden.start+1.5", "gain": -9},
    {"type": "static", "at": "@sudden.start+1.8", "dur": 0.4, "gain": -20},
    {"type": "impact", "at": "@sudden.start+2.6", "gain": -10},
    {"type": "tick", "at": "@morning.start+0.4", "gain": -14},
    {"type": "footstep", "at": "@morning.start+0.6", "gain": -12},
    {"type": "footstep", "at": "@morning.start+1.0", "gain": -12},
    {"type": "footstep", "at": "@morning.start+1.5", "gain": -12},
    {"type": "footstep", "at": "@morning.start+1.9", "gain": -12},
    {"type": "heartbeat", "at": "@morning.start+2.0", "gain": -10},
    {"type": "drone", "at": "@realize.start-0.1", "dur": 3.0, "gain": -15},
    {"type": "thump", "at": "@realize.start+0.9", "gain": -8},
    {"type": "thump", "at": "@realize.start+1.35", "gain": -6},
    {"type": "thump", "at": "@reflection.start+0.4", "gain": -7},
    {"type": "whoosh", "at": "@reflection.start+0.3", "gain": -14},
    {"type": "whisper", "at": "@thatswhy.start-0.2", "dur": 2.0, "gain": -18},
    {"type": "riser", "at": "@thatswhy.start-0.2", "dur": 1.3, "gain": -18},
]

MUSIC = {
    "style": "story", "bpm": 64, "seed": 31,
    "sections": {"hook": "@start", "origin": "@why.start", "rise": "@tap.start", "drive": "@smile.start", "break": "@back2.start",
                 "climax": "@dont.start", "resolve": "@morning.start", "end": "@end"},
    "hits": [{"at": "@start", "kind": "impact"}, {"at": "@dont.start", "kind": "braam"}, {"at": "@sudden.start+2.6", "kind": "boom"}],
    "risers": [{"to": "@dont.start", "dur": 1.2}, {"to": "@thatswhy.start", "dur": 1.0}],
}

topic = {
    "id": "in-this-town",
    "output_name": "In_This_Town_Episode_01",
    "language": "en",
    "watermark": False,
    "qa": {"duration_range": [35, 45], "require_asr": True},
    "voice": {"provider": "external", "name": "ElevenLabs · Furkan - Bilingual Turkish Narrator (Dzgub2SzfGvifooR4JMV)", "lead_in": 0.12, "tail": 0.55, "onset_db": -30},
    "lines": [{"id": i, "text": t, "pause_after": 0.72 if i != "thatswhy" else 0.0} for i, t in LINES],
    "scenes": scenes,
    "disclaimers": [],
    "music": MUSIC,
    "sfx": SFX,
    "metadata": {
        "title": "In This Town, Looking In The Mirror After Midnight Is Forbidden 🪞 (Episode 01)",
        "title_alternatives": ["Don't Look Behind You... In This Town 😨", "My Reflection Smiled. I Didn't. | In This Town Ep. 1", "The Mirror Rule Nobody Explains | In This Town"],
        "description": [
            "In this town, looking in the mirror after midnight is forbidden. Nobody ever told me why... until the night I woke up at 12:01 AM.",
            "",
            "Episode 01 of an original first-person psychological horror series. Stylized 3D animation, no gore.",
            "",
            "Watch to the very end: the last line connects back to the first. 🔁",
            "",
            "👇 Comment: would you have looked behind you?",
            "",
            "Original fiction. Narration: ElevenLabs. Animation, music and sound design: VAYYMATIK.",
        ],
        "hashtags": ["#InThisTown", "#Shorts", "#Horror", "#ScaryStory", "#MirrorHorror", "#PsychologicalHorror", "#Creepy", "#3DAnimation", "#HorrorStory", "#Episode1"],
        "tags": ["in this town", "scary story", "mirror horror", "psychological horror", "horror shorts", "creepy story", "3d horror animation", "midnight mirror", "reflection horror", "horror series", "dont look behind"],
        "tiktok": "In this town, looking in the mirror after midnight is forbidden… Ep. 1 🪞😨 Watch till the last word. Would you have looked behind you? #InThisTown #horrortok #scarystory #mirror #creepy #fyp #horrorstory #psychologicalhorror",
    },
    "sources": [],
    "assets_credits": ["Original stylized 3D scenes, procedural music and SFX (VAYYMATIK)", "Narration: ElevenLabs (Furkan voice)"],
}
Path(__file__).with_name("topic.json").write_text(json.dumps(topic, ensure_ascii=False, indent=1), encoding="utf-8")
print("ok", len(scenes), "scenes", len(SFX), "sfx")
