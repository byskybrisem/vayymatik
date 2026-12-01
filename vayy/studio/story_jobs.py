"""Scene builders for 'In This Town: The Age 25 Curse'. Each job_* builds geometry, characters, motion and cameras,
then renders its frame range. Characters are rigged humanoids from humanoid.py (skeleton, IK, face rig, visemes)."""
import math
import random

import bpy
from mathutils import Vector

import humanoid as H
import kit as K
import story as S
from anim import Rigger, fr, smooth, FPS, lerp

STONE = None


def look_presets():
    return {
        "ash": dict(skin=(0.70, 0.50, 0.40), hair="quiff", haircolor=(0.06, 0.035, 0.02), top=(0.11, 0.13, 0.18), pants=(0.07, 0.08, 0.11),
                    shoes=(0.05, 0.04, 0.035), iris=(0.22, 0.15, 0.09), seed=11),
        "marta": dict(skin=(0.72, 0.54, 0.45), fem=1.0, h=0.93, hs=1.07, w=0.97, build=0.98, hair="bun", haircolor=(0.46, 0.44, 0.43),
                      top=(0.14, 0.11, 0.1), pants=(0.1, 0.08, 0.08), shoes=(0.05, 0.04, 0.04), iris=(0.25, 0.2, 0.15),
                      dress=dict(color=(0.16, 0.12, 0.11), top=0.98, hem=0.38, rtop=0.158, rhem=0.26), seed=5),
        "agnes": dict(skin=(0.72, 0.58, 0.5), fem=1.0, h=0.90, hs=1.06, w=0.95, build=0.95, hair="wisp", haircolor=(0.7, 0.7, 0.7), hat="scarf",
                      hatcolor=(0.04, 0.035, 0.04), top=(0.05, 0.045, 0.05), pants=(0.04, 0.035, 0.04), shoes=(0.03, 0.025, 0.025),
                      dress=dict(color=(0.045, 0.04, 0.045), top=0.98, hem=0.30, rtop=0.158, rhem=0.28), iris=(0.3, 0.3, 0.28), seed=7),
    }


def make(name, kind, loc=(0, 0, 0), rot=0.0, scale=1.0, **over):
    spec = dict(look_presets()[kind])
    spec.update(over)
    spec.update(loc=loc, rot=rot, scale=scale)
    ch = H.Character(name, spec)
    R = Rigger(ch, seed=hash(name) & 0xFFFF)
    return ch, R


def crowd_spec(i):
    rng = random.Random(100 + i)
    fem = i % 3 == 1
    skins = [(0.72, 0.52, 0.42), (0.62, 0.43, 0.34), (0.78, 0.6, 0.5), (0.5, 0.34, 0.27), (0.7, 0.55, 0.46)]
    hairs = [(0.05, 0.035, 0.025), (0.2, 0.12, 0.07), (0.45, 0.4, 0.35), (0.6, 0.58, 0.55), (0.3, 0.2, 0.1)]
    cols = [(0.12, 0.1, 0.09), (0.09, 0.1, 0.13), (0.16, 0.12, 0.09), (0.07, 0.09, 0.08), (0.13, 0.13, 0.14), (0.1, 0.07, 0.06)]
    top = rng.choice(cols + [(0.2, 0.06, 0.05)])
    sp = dict(skin=rng.choice(skins), fem=1.0 if fem else 0.0, h=rng.uniform(0.9, 1.04) if not fem else rng.uniform(0.88, 0.97),
              hs=1.08 if fem else 1.1, w=rng.uniform(0.95, 1.05), build=rng.uniform(0.92, 1.12), haircolor=rng.choice(hairs),
              top=top, pants=rng.choice(cols), shoes=(0.04, 0.03, 0.03), subd=1, seed=20 + i, iris=(0.2 + 0.1 * rng.random(), 0.15, 0.1))
    if fem:
        sp["hair"] = rng.choice(["bun", "long", "wisp"])
        sp["dress"] = dict(color=rng.choice(cols), top=0.98, hem=rng.uniform(0.32, 0.5), rtop=0.158, rhem=0.26)
        if rng.random() < 0.5:
            sp["hat"] = "scarf"
            sp["hatcolor"] = rng.choice(cols)
    else:
        sp["hair"] = rng.choice(["short", "quiff", "bald", "short"])
        if rng.random() < 0.55:
            sp["hat"] = rng.choice(["flat", "bowler"])
            sp["hatcolor"] = rng.choice(cols)
    return sp


def lantern(ch, side="L", energy=60.0, seed=2, frames=300):
    """Hand-held lantern constrained to the palm."""
    frame_m = K.noise_mat("lantern_frame", (0.03, 0.025, 0.02), 0.5, scale=40)
    glass = K.emissive("lantern_glow", (1.0, 0.62, 0.28), 14.0)
    parent = bpy.data.objects.new("lantern_root", None)
    K.link(parent)
    body = K.cyl("lantern_body", 0.045, 0.045, 0.16, (0, 0, -0.17), glass, seg=14)
    cap = K.cyl("lantern_cap", 0.055, 0.02, 0.04, (0, 0, -0.07), frame_m, seg=14)
    base = K.cyl("lantern_base", 0.05, 0.05, 0.02, (0, 0, -0.26), frame_m, seg=14)
    ring = K.cyl("lantern_ring", 0.02, 0.02, 0.006, (0, 0, -0.035), frame_m, seg=10)
    for o in (body, cap, base, ring):
        o.parent = parent
    L = S.point((0, 0, -0.17), energy, (1.0, 0.62, 0.3), 0.03)
    L.parent = parent
    rng = random.Random(seed)
    for f in range(1, frames + 1, 2):
        L.data.energy = energy * (1 + rng.uniform(-0.1, 0.1))
        L.data.keyframe_insert("energy", frame=f)
    c = parent.constraints.new("COPY_LOCATION")
    c.target = ch.rig
    c.subtarget = "hand" + side
    c.head_tail = 0.85
    c2 = parent.constraints.new("COPY_ROTATION")
    c2.target = ch.rig
    c2.subtarget = "hand" + side
    return parent


def fog_world(scene, job, **kw):
    return S.setup_render(scene, job, **kw)


# ======================================================================================== A: graveyard
def job_graveyard(scene, job, still=False):
    S.setup_render(scene, job, exposure=0.3, world=((0.05, 0.075, 0.12), 0.9), fog=((0.20, 0.25, 0.32), 0.92, 21.0), glare=0.6)
    T = job["frames"] / FPS
    ground_m = K.noise_mat("gy_ground", (0.025, 0.032, 0.024), 0.95, scale=3.0, bump=0.5, color2=(0.06, 0.05, 0.035))
    K.ground(120, ground_m)
    stone_m = K.noise_mat("gy_stone", (0.20, 0.21, 0.2), 0.9, scale=7.0, bump=0.8, color2=(0.07, 0.1, 0.06), strength=0.5)
    text_m = K.noise_mat("gy_text", (0.07, 0.075, 0.07), 0.9, scale=40, bump=0.2)
    rng = random.Random(4)
    years = [1871, 1874, 1878, 1881, 1885, 1888, 1890, 1893, 1862, 1866, 1869, 1853, 1857, 1859]
    k = 0
    for row_y in [6.0, 4.4, 2.8, 1.2, -0.6, -2.4, -4.2, -6.0, -8.0]:
        for x in (-2.4, -1.35, 1.55, 2.6, 3.9, -3.6):
            if rng.random() < 0.2:
                continue
            x += rng.uniform(-0.25, 0.25)
            y = row_y + rng.uniform(-0.35, 0.35)
            h = rng.uniform(0.8, 1.4)
            w = rng.uniform(0.5, 0.68)
            yr = years[k % len(years)]
            near_text = abs(x) < 3.0 and -3 < y < 7
            txt = [("AGED 25", 0.075, h * 0.52), (str(yr), 0.05, h * 0.36)] if near_text else None
            K.stone(f"stone{k}", (x, y, 0), math.pi + rng.uniform(-0.15, 0.15), h, w, stone_m, text=txt, tilt=rng.uniform(-0.04, 0.05),
                    seed=k, text_mat=text_m)
            k += 1
    # path stones of a distant row + town
    wall = K.noise_mat("house_wall", (0.12, 0.1, 0.09), 0.9, scale=5, bump=0.4, color2=(0.04, 0.035, 0.03))
    roof = K.noise_mat("house_roof", (0.045, 0.04, 0.045), 0.9, scale=9, bump=0.6)
    for i, (x, y, w, d, h, r) in enumerate([(-9, -17, 5.0, 4.2, 4.2, 0.2), (-2.5, -21, 5.5, 4.5, 5.0, -0.05), (5, -18, 5.0, 4.0, 4.6, 0.1),
                                              (11, -24, 6.0, 4.5, 5.2, -0.15), (-14, -25, 5.5, 4.5, 4.5, 0.3), (1, -30, 6.0, 5.0, 6.0, 0.0),
                                              (-6, -33, 5.0, 4.0, 4.6, 0.1), (14, -16, 4.5, 4.0, 4.2, -0.2)]):
        K.house(f"h{i}", (x, y, 0), w, d, h, r, wall, roof, True, seed=i)
    bark = K.noise_mat("bark", (0.03, 0.025, 0.02), 0.9, scale=14, bump=0.6)
    for i, (x, y) in enumerate([(-4.8, 3.5), (5.2, 1.0), (-5.5, -3.0), (4.8, -7.5), (-3.2, 8.0), (6.5, 6.5)]):
        K.tree(f"tree{i}", (x, y, 0), rng.uniform(5.0, 7.0), bark, seed=i + 5)
    # lights: cold moon from behind the town, warm lantern near Agnes
    S.sun((0.35, 0.8, -0.55), 0.55, (0.55, 0.68, 1.0), 0.09)
    S.area((-3, -9, 7), (0, 0, 1), 900, 6, (0.5, 0.6, 1.0))
    # Agnes
    ag, R = make("Agnes", "agnes", loc=(0.35, -1.55, 0), rot=math.pi)
    S.rest_pose(R, 0.0, yaw=0.0)
    lant = lantern(ag, "L", energy=110.0, frames=job["frames"])
    t_up = S.cue(job, "twentyfive", 2.3) if not still else 99.0
    f = S.Face(ag, seed=3)
    f.expr(0.0, "worry", lids=-0.2, smile=-0.4).expr(t_up - 0.2, "worry", lids=-0.1).expr(t_up + 0.35, "stare", brow=0.2, lids=0.6, jaw=0.04)
    f.expr(T, "dread", lids=0.8, jaw=0.12)
    f.auto_blinks(0.4, T)
    # arms: left holds the lantern low in front, right clutches the shawl
    wl = ag.P["wristL"]
    wr = ag.P["wristR"]
    for t, off in ((0.0, Vector((-0.08, -0.18, 0.17))), (t_up, Vector((-0.08, -0.2, 0.2))), (T, Vector((-0.09, -0.26, 0.24)))):
        R.hand_ik("L", t, wl + off, (0.0, 0, 0))
    for t, off in ((0.0, Vector((0.30, -0.15, 0.30))), (T, Vector((0.31, -0.17, 0.32)))):
        R.hand_ik("R", t, wr + off, (0.5, 0, 0))
    R.pole("pole_elbowL", 0, ag.P["elbowL"] + Vector((0.25, 0.4, 0.0)))
    R.pole("pole_elbowR", 0, ag.P["elbowR"] + Vector((-0.25, 0.4, 0.0)))
    R.breathing(0.0, T, amp=1.3, period=3.0)
    R.micro("head", 0.0, T, 0.025, 1.4, 2, seed=2)
    cam_pos = Vector((0.15, 1.35, 1.38))
    # weight shift + slight sway
    for t, x in ((0.0, 0.0), (1.6, 0.012), (3.2, -0.01), (T, 0.0)):
        R.pelvis(t, pos=Vector((x, 0.0, R.pelvis_rest - 0.01)))
    R.look(0.0, Vector((0.0, 0.4, 0.25)), head=0.9, neck=0.5)
    R.look(t_up - 0.15, Vector((0.0, 0.4, 0.25)), head=0.9, neck=0.5)
    S.lookw(R, t_up + 0.45, cam_pos + Vector((0, 0, 0.1)), head=0.85, neck=0.4)
    S.lookw(R, T, cam_pos + Vector((0, 0, 0.1)), head=0.85, neck=0.4)
    f.finalize(T)
    # camera: fast low dolly between the rows, rising to Agnes' face
    D = S.Director(scene)
    face_pt = (0.30, -1.55, 1.50)
    if still:
        D.shot("gy", 0.0, pos=[(0.0, (-0.55, 7.0, 0.38)), (T, (-0.5, 6.5, 0.42))], aim=[(0.0, (0.2, -3.0, 0.9)), (T, (0.2, -3.0, 0.9))],
               lens=26.0, fstop=2.8, focus=[(0.0, (-0.3, 4.6, 0.8))], shake=0.002)
        S.render(scene, job, [])
        return
    D.shot("gy", 0.0,
           pos=[(0.0, (-0.55, 7.0, 0.38)), (T * 0.45, (-0.25, 3.7, 0.62)), (T, (0.15, 1.45, 1.36))],
           aim=[(0.0, (0.2, -3.0, 0.9)), (T * 0.5, (0.3, -1.6, 1.15)), (T, face_pt)],
           lens=[(0.0, 26.0), (T, 44.0)], fstop=2.8, focus=[(0.0, (-0.3, 4.6, 0.8)), (T * 0.55, (0.3, -1.4, 1.4)), (T, face_pt)], shake=0.004)
    S.render(scene, job, [])



# ======================================================================================== rooms
def room(scene, night=True, window_x=1.5):
    """Bedroom shell: floor, three walls (camera side open), window on the -Y wall, door on +X wall. Units: metres."""
    floor_m = K.noise_mat("floor", (0.11, 0.065, 0.04), 0.5, scale=3.0, bump=0.3, color2=(0.05, 0.03, 0.02))
    wall_m = K.noise_mat("wall", (0.30, 0.27, 0.23), 0.95, scale=4.0, bump=0.25, color2=(0.16, 0.14, 0.11))
    trim_m = K.noise_mat("trim2", (0.07, 0.05, 0.035), 0.6, scale=12)
    K.box("floor", (6.0, 5.0, 0.1), (0.4, -0.5, -0.05), floor_m)
    K.box("wallN", (6.0, 0.12, 3.0), (0.4, 2.6, 1.5), wall_m)       # back wall (+Y)
    K.box("wallW", (0.12, 5.0, 3.0), (-1.7, -0.5, 1.5), wall_m)
    K.box("wallE", (0.12, 5.0, 3.0), (3.0, -0.5, 1.5), wall_m)
    # front wall (-Y) with a window opening: pieces around the window
    wy = -2.4
    K.box("wallS_l", (window_x - 0.55 + 1.7, 0.12, 3.0), ((-1.7 + window_x - 0.55) / 2, wy, 1.5), wall_m)
    K.box("wallS_r", (3.0 - (window_x + 0.55), 0.12, 3.0), ((window_x + 0.55 + 3.0) / 2, wy, 1.5), wall_m)
    K.box("wallS_t", (1.1, 0.12, 0.9), (window_x, wy, 2.55), wall_m)
    K.box("wallS_b", (1.1, 0.12, 0.85), (window_x, wy, 0.425), wall_m)
    K.box("ceiling", (6.0, 5.0, 0.1), (0.4, -0.5, 3.05), wall_m)
    for dx in (-0.52, 0.52):
        K.box("wframe", (0.08, 0.14, 1.3), (window_x + dx, wy, 1.5), trim_m)
    K.box("wframeT", (1.1, 0.14, 0.08), (window_x, wy, 2.13), trim_m)
    K.box("wframeB", (1.1, 0.14, 0.08), (window_x, wy, 0.86), trim_m)
    K.box("wframeM", (0.04, 0.12, 1.3), (window_x, wy, 1.5), trim_m)
    return dict(wy=wy, wx=window_x)


# ======================================================================================== B: birthday
def job_birthday(scene, job):
    S.setup_render(scene, job, exposure=-0.3, world=((0.02, 0.03, 0.05), 0.05), fog=((0.1, 0.09, 0.08), 0.0, 20.0), glare=0.9)
    T = job["frames"] / FPS
    room(scene)
    cloth = K.noise_mat("tablecloth", (0.45, 0.42, 0.36), 0.95, scale=40, bump=0.2)
    wood = K.noise_mat("tablewood", (0.1, 0.06, 0.035), 0.5, scale=10, bump=0.2)
    # Ash sits facing +Y; table in front of him (world y = +0.5). Rig rotated by pi: local -Y = world +Y.
    ash, R = make("Ash", "ash", loc=(0.0, 0.0, 0.0), rot=math.pi)
    K.box("table", (1.1, 0.8, 0.05), (0, 0.62, 0.74), cloth, bevel=0.01)
    for dx in (-0.5, 0.5):
        for dy in (0.3, 0.9):
            K.box("tleg", (0.06, 0.06, 0.72), (dx, dy, 0.36), wood)
    K.box("chair_seat", (0.45, 0.45, 0.05), (0.0, -0.06, 0.43), wood, bevel=0.01)
    K.box("chair_back", (0.45, 0.04, 0.5), (0.0, -0.30, 0.70), wood, bevel=0.01)
    K.cyl("cake", 0.13, 0.13, 0.09, (0.0, 0.52, 0.80), K.noise_mat("cake", (0.78, 0.72, 0.62), 0.5, scale=30, bump=0.1), seg=32)
    K.cyl("frosting", 0.14, 0.14, 0.02, (0.0, 0.52, 0.855), K.noise_mat("frost", (0.9, 0.86, 0.8), 0.4, scale=60, bump=0.05), seg=32)
    for i, (dx, dy) in enumerate([(-0.07, 0.0), (0.0, 0.07), (0.07, 0.0), (0.0, -0.07), (0.0, 0.0)]):
        K.candle(f"cd{i}", (dx, 0.52 + dy, 0.865), h=0.07, light_energy=7.0, seed=i, frames=job["frames"])
    K.candle("shelf", (0.9, 1.5, 1.0), h=0.14, light_energy=14.0, seed=9, frames=job["frames"])
    S.area((-2.0, -1.5, 2.2), (0, 0.3, 1.2), 90, 2.5, (0.45, 0.55, 1.0))
    rest = S.rest_pose
    # sit pose (armature-local; forward = -Y)
    py = 0.0
    pelz = 0.43 + 0.025 + 0.10 + (R.pelvis_rest - R.hip_rest)
    rest(R, 0.0, pelvis_pos=Vector((0, py + 0.07, pelz)))
    for s_ in "LR":
        sg = 1 if s_ == "L" else -1
        R.foot_ik(s_, 0.0, Vector((0.10 * sg, -0.34, R.ank_rest)), 0.0, 0.0)
        R.foot_ik(s_, T, Vector((0.10 * sg, -0.34, R.ank_rest)), 0.0, 0.0)
    R.pole("pole_kneeL", 0, ash.P["kneeL"] + Vector((0.0, -0.8, 0.3)))
    R.pole("pole_kneeR", 0, ash.P["kneeR"] + Vector((0.0, -0.8, 0.3)))
    R.pole("pole_elbowL", 0, ash.P["elbowL"] + Vector((0.15, 0.25, -0.6.0)))
    R.pole("pole_elbowR", 0, ash.P["elbowR"] + Vector((-0.15, 0.25, -0.6.0)))
    # hands rest on the table, fingers fidget
    for t in (0.0, 0.6, 1.2, 1.8, T):
        j = random.Random(int(t * 10)).uniform
        R.hand_ik("L", t, Vector((0.10 + 0.01 * j(-1, 1), -0.50 + 0.02 * j(-1, 1), 0.74)), (0.9, 0, 0.2))
        R.hand_ik("R", t, Vector((-0.09 + 0.01 * j(-1, 1), -0.45 + 0.02 * j(-1, 1), 0.74)), (0.9, 0, -0.2))
        R.curl("L", t, 0.3 + 0.1 * j(-1, 1))
        R.curl("R", t, 0.3 + 0.1 * j(-1, 1))
    R.rot("spine", 0.0, (0.07, 0, 0))
    R.rot("spine", T, (0.12, 0, 0))
    R.breathing(0.0, T, amp=1.6, period=2.2)
    candle_pt = Vector((0.0, -0.52, 0.95))                       # armature-local (rig rotated: world +Y -> local -Y)
    cam_w = Vector((0.0, 1.9, 1.15))
    R.look(0.0, candle_pt, head=0.7, neck=0.3)
    R.look(1.0, candle_pt + Vector((0.0, 0.0, 0.0)), head=0.7, neck=0.3)
    S.lookw(R, 1.7, cam_w, head=0.7, neck=0.3)
    S.lookw(R, T, cam_w, head=0.7, neck=0.3)
    f = S.Face(ash, seed=5)
    f.expr(0.0, "worry").expr(1.0, "dread", brow=0.5).expr(T, "fear", jaw=0.1)
    f.blinks += [0.9, 1.9]
    f.finalize(T)
    D = S.Director(scene)
    D.shot("bd", 0.0, pos=[(0.0, (0.55, 2.05, 1.18)), (T, (0.2, 1.25, 1.25))], aim=[(0.0, (0.0, 0.2, 1.1)), (T, (0.0, 0.0, 1.28))],
           lens=[(0.0, 38.0), (T, 56.0)], fstop=2.4, focus=[(0.0, (0, 0.52, 0.9)), (T * 0.6, (0, 0.3, 1.25)), (T, (0, 0.0, 1.28))], shake=0.003)
    S.render(scene, job, [])


# ======================================================================================== C: bedroom (night, dawn, run to window)
def job_bedroom(scene, job):
    S.setup_render(scene, job, exposure=0.5, world=((0.02, 0.03, 0.05), 0.05), fog=((0.1, 0.09, 0.08), 0.0, 20.0), glare=0.8)
    T = job["frames"] / FPS
    rm = room(scene)
    mats = dict(sheet=K.noise_mat("sheet", (0.55, 0.52, 0.46), 0.95, scale=30, bump=0.2), pillow=K.noise_mat("pillow", (0.6, 0.57, 0.5), 0.95, scale=30, bump=0.2))
    K.bed("bed", (0, 0, 0), 0.0, mats)
    blk = K.blanket("blanket", (0.55, 0.0, 0.775), (1.1, 1.15), K.noise_mat("blanket", (0.17, 0.05, 0.05), 0.95, scale=60, bump=0.3, color2=(0.08, 0.03, 0.03)))
    K.box("stand", (0.4, 0.4, 0.55), (-0.85, 0.8, 0.28), K.noise_mat("standw", (0.08, 0.05, 0.03), 0.6, scale=12))
    flame_objs = K.candle("night", (-0.85, 0.8, 0.56), h=0.13, light_energy=22.0, seed=3, frames=job["frames"])
    curtain_m = K.noise_mat("curtain", (0.28, 0.12, 0.1), 0.95, scale=80, bump=0.3)
    wx, wy = rm["wx"], rm["wy"]
    cl = K.curtain("curtL", (wx - 0.65, wy + 0.15, 2.3), 0.7, 1.5, curtain_m, side=1)
    cr = K.curtain("curtR", (wx + 0.65, wy + 0.15, 2.3), 0.7, 1.5, curtain_m, side=-1)
    # window light (outside): night blue -> dawn warm
    win = S.area((wx, wy - 2.0, 1.6), (wx, wy + 1.0, 1.2), 100, 1.6, (0.35, 0.45, 1.0))
    t_dawn = S.cue(job, "dawn", 2.9)
    t_wake = S.cue(job, "woke", 4.0)
    S.key_light(win, [(0.0, 100), (t_dawn, 120), (t_wake - 0.2, 900), (T, 1400)])
    for t, col in ((0.0, (0.35, 0.45, 1.0)), (t_dawn, (0.4, 0.5, 1.0)), (t_wake, (1.0, 0.82, 0.62))):
        win.data.color = col
        win.data.keyframe_insert("color", frame=fr(t))
    S.area((-1.5, -1.5, 2.6), (0, 0, 0.7), 60, 3, (0.4, 0.5, 1.0))
    ash, R = make("Ash", "ash", loc=(0, 0, 0), rot=0.0)
    S.rest_pose(R, 0.0, pelvis_pos=Vector((1.3, -1.7, R.pelvis_rest)))
    # --- walk to the bed edge, turn, sit
    t0 = 0.0
    tw = R.walk([(1.4, -1.7), (0.35, -1.05)], t0, speed=1.0, step=0.5)
    t_sit = tw + 0.15
    sit_z = 0.58 + (R.pelvis_rest - R.hip_rest) + 0.04
    sit_pos = Vector((0.25, -0.66, sit_z))
    # settle both feet beside the bed
    for s_, dx in (("L", 0.1), ("R", -0.1)):
        R.foot_ik(s_, t_sit, Vector((0.25 + dx, -1.0, R.ank_rest)), 0.0, 0.0)
        R.foot_ik(s_, t_sit + 0.9, Vector((0.25 + dx, -1.0, R.ank_rest)), 0.0, 0.0)
    R.pelvis(tw, pos=Vector((0.35, -1.05, R.pelvis_rest - 0.03)), yaw=math.atan2(-0.7, 0.6) * 0 + 1.0)
    R.pelvis(t_sit + 0.5, pos=sit_pos, yaw=0.0)
    for s_ in "LR":
        sg = 1 if s_ == "L" else -1
        R.hand_ik(s_, tw, R.wrist_rest(s_) + Vector((0.35, -1.05, 0)))
        R.hand_ik(s_, t_sit + 0.5, Vector((0.12 * sg + 0.25, -0.88, 0.62)), (0.7, 0, 0))
    R.pole("pole_kneeL", 0, ash.P["kneeL"] + Vector((0, -0.8, 0.2)))
    R.pole("pole_kneeR", 0, ash.P["kneeR"] + Vector((0, -0.8, 0.2)))
    R.pole("pole_elbowL", 0, ash.P["elbowL"] + Vector((0.15, 0.25, -0.6.0)))
    R.pole("pole_elbowR", 0, ash.P["elbowR"] + Vector((-0.15, 0.25, -0.6.0)))
    # --- lie back: head toward -X, face up
    t_lie0 = max(t_sit + 0.7, S.cue(job, "closed", 0.3) + 0.15)
    t_lie1 = t_lie0 + 1.0
    Rl = Matrix_rot()
    from mathutils import Quaternion
    qa, qb = Quaternion(), Rl.to_quaternion()
    prev = None
    for k in range(0, 7):
        u = smooth(k / 6)
        pos = sit_pos.lerp(Vector((-0.12, 0.0, 0.78)), u) + Vector((0, 0, 0.1 * math.sin(math.pi * u)))
        prev = R.pelvis_matrix(t_lie0 + (t_lie1 - t_lie0) * k / 6, pos, qa.slerp(qb, u).to_matrix(), prev)
    for s_, y in (("L", 0.13), ("R", -0.13)):
        R.foot_ik(s_, t_lie0, Vector((0.25 + (0.1 if s_ == "L" else -0.1), -1.0, R.ank_rest)), 0.0, 0.0)
        R.foot_ik(s_, t_lie0 + 0.5, Vector((0.35, y * 1.0 + (-0.35 if False else 0.0), 0.95)), 0.0, 0.0)
        R.foot_ik(s_, t_lie1, Vector((0.62, y, 0.80)), 0.0, 0.0)
        R.foot_ik(s_, T, Vector((0.62, y, 0.80)), 0.0, 0.0)
    R.pole("pole_kneeL", t_lie0, ash.P["kneeL"] + Vector((0, -0.8, 0.2)))
    R.pole("pole_kneeL", t_lie1, Vector((0.3, 0.3, 1.6)))
    R.pole("pole_kneeR", t_lie1, Vector((0.3, -0.3, 1.6)))
    for s_ in "LR":
        sg = 1 if s_ == "L" else -1
        R.hand_ik(s_, t_lie0, Vector((0.12 * sg + 0.25, -0.88, 0.62)), (0.7, 0, 0))
        R.hand_ik(s_, t_lie1, Vector((-0.38, 0.17 * sg, 0.88)), (0.5, 0, 0))
        R.hand_ik(s_, T, Vector((-0.38, 0.17 * sg, 0.88)), (0.5, 0, 0))
    R.pole("pole_elbowL", t_lie1, Vector((-0.4, 0.6, 1.1)))
    R.pole("pole_elbowR", t_lie1, Vector((-0.4, -0.6, 1.1)))
    # --- wake: sit up, run to the window, pull the curtains
    tw0 = t_wake + 0.15
    for k in range(0, 7):
        u = smooth(k / 6)
        pos = Vector((-0.12, 0.0, 0.78)).lerp(sit_pos, u) + Vector((0, 0, 0.12 * math.sin(math.pi * u)))
        prev = R.pelvis_matrix(tw0 + 0.75 * k / 6, pos, qb.slerp(qa, u).to_matrix(), prev)
    for s_, x in (("L", 0.35), ("R", 0.15)):
        R.foot_ik(s_, tw0 - 0.05, Vector((0.62, 0.13 if s_ == "L" else -0.13, 0.80)), 0.0, 0.0)
        R.foot_ik(s_, tw0 + 0.7, Vector((x, -1.0, R.ank_rest)), 0.0, 0.0)
    for s_ in "LR":
        sg = 1 if s_ == "L" else -1
        R.hand_ik(s_, tw0, Vector((-0.38, 0.17 * sg, 0.88)), (0.5, 0, 0))
        R.hand_ik(s_, tw0 + 0.75, Vector((0.12 * sg + 0.25, -0.88, 0.62)), (0.7, 0, 0))
    R.pole("pole_kneeL", tw0 + 0.7, ash.P["kneeL"] + Vector((0, -0.8, 0.2)))
    R.pole("pole_kneeR", tw0 + 0.7, ash.P["kneeR"] + Vector((0, -0.8, 0.2)))
    R.pole("pole_elbowL", tw0 + 0.7, ash.P["elbowL"] + Vector((0.15, 0.25, -0.6.0)))
    R.pole("pole_elbowR", tw0 + 0.7, ash.P["elbowR"] + Vector((-0.15, 0.25, -0.6.0)))
    t_run0 = tw0 + 0.95
    R.yaw = 0.0
    tend = R.walk([(0.25, -0.75), (1.0, -1.3), (1.45, -1.9)], t_run0, speed=2.4, step=0.85, run=True, arms=False)
    t_reach = tend - 0.15
    for s_ in "LR":
        sg = 1 if s_ == "L" else -1
        R.hand_ik(s_, t_run0, Vector((0.25 + 0.12 * sg, -0.88, 0.62)), (0.7, 0, 0))
    R.pelvis(tend + 0.05, yaw=math.pi * 0.0 + 0.0)
    # hands grab the curtain edges, then sweep apart
    for s_, sg in (("L", 1), ("R", -1)):
        R.hand_ik(s_, t_reach - 0.25, Vector((1.45 + 0.1 * sg, -2.0, 1.45)), (1.4, 0, 0))
        R.hand_ik(s_, t_reach, Vector((1.45 + 0.35 * sg, -2.1, 1.55)), (1.4, 0, 0))
        R.hand_ik(s_, min(T, t_reach + 0.5), Vector((1.45 + 0.72 * sg, -2.1, 1.55)), (1.4, 0, 0))
    S.key_light(win, [(T, 1400)])
    for ob, sg in ((cl, 1), (cr, -1)):
        ob.scale = (1, 1, 1)
        ob.keyframe_insert("scale", frame=fr(t_reach - 0.1))
        ob.scale = (0.25, 1, 1)
        ob.keyframe_insert("scale", frame=fr(t_reach + 0.5))
    # candle blown out when he closes his eyes
    t_blow = t_lie1
    for ob in flame_objs:
        if ob.type == "LIGHT":
            ob.data.keyframe_insert("energy", frame=fr(t_blow))
            ob.data.energy = 0
            ob.data.keyframe_insert("energy", frame=fr(t_blow + 0.3))
        elif ob.name.endswith("flame"):
            ob.scale = (1, 1, 1)
            ob.keyframe_insert("scale", frame=fr(t_blow))
            ob.scale = (0.01, 0.01, 0.01)
            ob.keyframe_insert("scale", frame=fr(t_blow + 0.25))
    # face
    f = S.Face(ash, seed=2)
    f.expr(0.0, "tired").expr(t_sit, "worry").expr(t_lie0, "fear", lids=0.4).expr(t_lie1 + 0.5, "asleep").expr(t_wake - 0.1, "asleep")
    f.expr(t_wake + 0.1, "shock", jaw=0.5).expr(t_wake + 0.9, "fear").expr(T, "fear", jaw=0.2)
    f.blinks += [0.5, 1.4]
    f.finalize(T)
    R.breathing(t_sit, t_wake, amp=1.8, period=2.4)
    R.breathing(t_wake, tw0 + 0.7, amp=3.0, period=0.9)
    S.lookw(R, 0.0, (0.0, 0.0, 1.1), head=0.7)
    # cameras (relative seconds)
    D = S.Director(scene)
    c1, c2, c3, c4, c5, c6 = 1.9, 3.0, 4.0, 4.7, 5.35, T
    D.shot("c1", 0.0, pos=[(0.0, (2.5, -2.0, 1.35)), (c1, (2.0, -1.5, 1.25))], aim=[(0.0, (0.5, -0.6, 0.85)), (c1, (0.2, -0.4, 0.9))], lens=34, fstop=4, shake=0.004)
    D.shot("c2", t_lie0 + 0.2, pos=[(t_lie0 + 0.2, (-0.5, -0.95, 1.15)), (c2, (-0.7, -0.7, 1.05))], aim=[(t_lie0 + 0.2, (-0.8, 0.0, 0.85)), (c2, (-0.82, 0.0, 0.85))],
           lens=[(t_lie0 + 0.2, 55), (c2, 70)], fstop=2.4, focus=[(t_lie0 + 0.2, (-0.82, 0.0, 0.85))])
    D.shot("c3", c2, pos=[(c2, (0.6, -1.9, 2.2)), (c3, (0.4, -1.6, 2.1))], aim=[(c2, (-0.3, 0.0, 0.7)), (c3, (-0.3, 0.0, 0.7))], lens=30, fstop=4)
    D.shot("c4", c3, pos=[(c3, (-0.6, -0.8, 1.2)), (c4, (-0.75, -0.55, 1.1))], aim=[(c3, (-0.82, 0.0, 0.85)), (c4, (-0.82, 0.0, 0.85))], lens=[(c3, 60), (c4, 85)], fstop=2.4,
           focus=[(c3, (-0.82, 0.0, 0.85))])
    D.shot("c5", c4, pos=[(c4, (1.5, -1.9, 1.3)), (c5, (1.2, -1.5, 1.3))], aim=[(c4, (-0.1, 0.0, 0.95)), (c5, (0.0, -0.4, 1.05))], lens=34, fstop=4, shake=0.005)
    D.shot("c6", c5, pos=[(c5, (0.55, -0.55, 1.5)), (T, (0.95, -0.9, 1.52))], aim=[(c5, (1.4, -2.1, 1.4)), (T, (1.45, -2.2, 1.5))], lens=32, fstop=5, shake=0.01)
    S.render(scene, job, [])


def Matrix_rot():
    from mathutils import Matrix
    return Matrix(((0, 0, -1), (1, 0, 0), (0, -1, 0)))



def hand_pose(R, ch, kind, t0=0.0, T=10.0):
    z = ch.P["hipL"].z
    pts = {
        "clasp": ((0.045, -0.30, z + 0.06), (-0.045, -0.30, z + 0.06)),
        "chest": ((0.10, -0.20, z + 0.30), (-0.10, -0.22, z + 0.27)),
        "cross": ((-0.12, -0.22, z + 0.22), (0.12, -0.22, z + 0.20)),
        "mouth": ((0.12, -0.14, z + 0.50), (-0.28, -0.0, z - 0.0)),
    }
    if kind not in pts:
        return
    for s_, p in zip("LR", pts[kind]):
        for t in (t0, T):
            R.hand_ik(s_, t, Vector(p), (0.8, 0, 0))
            R.curl(s_, t, 0.35)


def idle_char(R, ch, T, seed, expr="worry", amp=1.0, sway=0.012, t0=0.0):
    S.rest_pose(R, t0)
    rng = random.Random(seed)
    hand_pose(R, ch, rng.choice(["down", "clasp", "chest", "cross", "down"]), t0, T + 1.0)
    t = t0
    while t <= T + 0.5:
        R.pelvis(t, pos=Vector((rng.uniform(-sway, sway), rng.uniform(-sway, sway) * 0.5, R.pelvis_rest - 0.008)))
        t += rng.uniform(1.2, 2.2)
    R.breathing(t0, T, amp=amp * 1.2, period=rng.uniform(2.8, 3.8))
    R.micro("head", t0, T, 0.03, 1.1, 2, seed=seed)
    f = S.Face(ch, seed=seed)
    f.expr(0.0, expr)
    f.auto_blinks(0.2, T, rate=3.0)
    return f


# ======================================================================================== D: the crowd outside the house
def job_crowd(scene, job):
    S.setup_render(scene, job, exposure=0.5, world=((0.16, 0.18, 0.22), 0.9), fog=((0.55, 0.58, 0.62), 0.85, 20.0), glare=0.5)
    T = job["frames"] / FPS
    ground_m = K.noise_mat("cr_ground", (0.05, 0.055, 0.04), 0.95, scale=3.0, bump=0.5, color2=(0.09, 0.075, 0.05))
    K.ground(120, ground_m)
    wall = K.noise_mat("house_wall", (0.12, 0.1, 0.09), 0.9, scale=5, bump=0.4, color2=(0.04, 0.035, 0.03))
    roof = K.noise_mat("house_roof", (0.045, 0.04, 0.045), 0.9, scale=9, bump=0.6)
    for i, (x, y, w, d, h, r) in enumerate([(-9, -18, 5.0, 4.2, 4.2, 0.2), (3, -21, 5.5, 4.5, 5.0, -0.05), (12, -17, 5.0, 4.0, 4.6, 0.1), (-16, -24, 5.5, 4.5, 4.5, 0.3)]):
        K.house(f"h{i}", (x, y, 0), w, d, h, r, wall, roof, False, seed=i)
    bark = K.noise_mat("bark", (0.03, 0.025, 0.02), 0.9, scale=14, bump=0.6)
    for i, (x, y) in enumerate([(-7, -12), (8, -13), (-3.5, -15), (6, -9)]):
        K.tree(f"tree{i}", (x, y, 0), 6.0, bark, seed=i + 5)
    post_m = K.noise_mat("post", (0.06, 0.04, 0.03), 0.7, scale=12)
    for x in (-1.7, 1.7):
        K.box("post", (0.16, 0.16, 2.6), (x, -0.9, 1.3), post_m)
    K.box("rail", (3.6, 0.1, 0.1), (0, -0.9, 1.0), post_m)
    S.sun((0.3, -0.9, -0.5), 0.9, (0.75, 0.8, 0.95), 0.2)
    S.area((0, 1.5, 4), (0, -6, 1), 600, 8, (0.8, 0.85, 1.0))
    rng = random.Random(8)
    t_turn = S.cue(job, "turn", 1.3)
    pos = [(-3.4, -4.6), (-2.3, -5.2), (-1.0, -4.0), (0.4, -5.6), (1.3, -4.3), (2.5, -5.0), (3.4, -4.1), (-4.2, -7.0), (-2.0, -7.6),
           (0.0, -8.1), (2.1, -7.4), (4.0, -7.0), (-0.9, -9.6), (1.6, -9.9)]
    chars = []
    for i, (x, y) in enumerate(pos):
        sp = crowd_spec(i)
        sp.update(loc=(x, y, 0), rot=math.pi + rng.uniform(-0.25, 0.25))
        ch = H.Character(f"c{i}", sp)
        R = Rigger(ch, seed=i + 1)
        f = idle_char(R, ch, T, i + 40, expr=rng.choice(["worry", "dread", "stare", "neutral"]), sway=0.02)
        chars.append((ch, R, f))
    cam_world = Vector((0, -0.6, 1.5))
    for i, (ch, R, f) in enumerate(chars):
        # before: look at neighbours / the ground; at t_turn: look straight at the window (camera)
        g_before = [Vector((rng.uniform(-3, 3), rng.uniform(-3.5, -9), 0.15)), Vector((rng.uniform(-3, 3), -4.5, 1.2))][i % 2]
        S.lookw(R, 0.0, g_before, head=0.8)
        S.lookw(R, 0.6, g_before + Vector((rng.uniform(-0.8, 0.8), 0, 0)), head=0.8)
        tt = t_turn + rng.uniform(0.0, 0.35)
        S.lookw(R, tt - 0.01, g_before, head=0.8)
        S.lookw(R, tt + 0.45, cam_world, head=0.9, neck=0.4)
        S.lookw(R, T, cam_world, head=0.9, neck=0.4)
        f.expr(tt, "stare").expr(T, "dread", lids=0.6)
        if i % 4 == 1:   # whisperers: lips move, hand near the mouth
            sg = 1
            for t in (0.2, 0.7):
                R.hand_ik("L", t, ch.P["wristL"] + Vector((-0.25, -0.12, 0.28)), (1.4, 0, 0))
            R.hand_ik("L", 0.0, R.wrist_rest("L"))
            R.hand_ik("L", T, ch.P["wristL"] + Vector((-0.25, -0.12, 0.28)), (1.4, 0, 0))
            curve = [(0.25 + 0.25 * abs(math.sin(k * 0.9 + i)), 0.1, 0.1) for k in range(int(t_turn * FPS))]
            f.speak(0.1, curve)
        f.finalize(T)
    D = S.Director(scene)
    D.shot("cr", 0.0, pos=[(0.0, (0.0, -0.25, 1.55)), (T, (0.0, -1.6, 1.5))], aim=[(0.0, (0.0, -6.0, 1.3)), (T, (0.0, -6.0, 1.3))], lens=[(0.0, 36), (T, 46)],
           fstop=3.2, focus=[(0.0, (0, -4.6, 1.3)), (T, (0, -5.5, 1.4))], shake=0.004)
    S.render(scene, job, [])


# ======================================================================================== E: porch (photo hand-over, reveal)
PH_W, PH_H = 0.13, 0.17


def photo_pose(t, T0=1.6, T1=2.6, T2=3.2, T3=3.7, T4=7.4, T5=8.2):
    """(location, pitch) of the photograph; the photo is the master — hands derive from it."""
    chest = Vector((0.02, 0.22, 1.10))
    out = Vector((0.0, -0.10, 1.20))
    held = Vector((0.0, -0.27, 1.31))
    low = Vector((0.0, -0.30, 1.05))
    if t < T0:
        return chest, 0.0
    if t < T1:
        return chest.lerp(out, smooth((t - T0) / (T1 - T0))), 0.0
    if t < T2:
        return out, 0.0
    if t < T3:
        return out.lerp(held, smooth((t - T2) / (T3 - T2))), -0.18 * smooth((t - T2) / (T3 - T2))
    if t < T4:
        return held, -0.18
    if t < T5:
        u = smooth((t - T4) / (T5 - T4))
        return held.lerp(low, u), -0.18 * (1 - u)
    return low, 0.0


def job_porch(scene, job):
    S.setup_render(scene, job, exposure=0.4, world=((0.13, 0.15, 0.2), 0.8), fog=((0.5, 0.53, 0.58), 0.8, 18.0), glare=0.5)
    T = job["frames"] / FPS
    ground_m = K.noise_mat("pc_ground", (0.05, 0.055, 0.04), 0.95, scale=3.0, bump=0.5, color2=(0.09, 0.075, 0.05))
    K.ground(120, ground_m)
    wood = K.noise_mat("porchwood", (0.12, 0.07, 0.04), 0.6, scale=9, bump=0.3)
    wall = K.noise_mat("pc_wall", (0.2, 0.17, 0.14), 0.9, scale=5, bump=0.4, color2=(0.08, 0.07, 0.06))
    K.box("porch", (4.0, 3.0, 0.2), (0, 0.9, 0.1), wood)
    K.box("wall", (6.0, 0.2, 3.2), (0, 2.5, 1.6), wall)
    K.box("door", (1.0, 0.1, 2.1), (-0.9, 2.38, 1.05), K.noise_mat("doorw", (0.06, 0.035, 0.02), 0.6, scale=12))
    K.box("doorway", (0.9, 0.04, 2.0), (1.1, 2.38, 1.0), K.emissive("interior", (1.0, 0.55, 0.22), 2.5))
    for x in (-1.9, 1.9):
        K.box("col", (0.18, 0.18, 3.0), (x, -0.4, 1.5), wood)
    S.sun((-0.4, -0.8, -0.5), 0.6, (0.75, 0.8, 1.0), 0.2)
    S.area((0.5, 0.8, 3.2), (0, 0.0, 1.2), 300, 3, (1.0, 0.7, 0.45))
    S.area((-1.5, -2.5, 2.5), (0, 0, 1.3), 160, 3, (0.7, 0.8, 1.0))
    # background crowd, small and foggy
    rng = random.Random(9)
    for i, (x, y) in enumerate([(-2.8, -4.5), (-1.2, -5.5), (1.0, -4.9), (2.6, -5.8), (0.0, -7.2), (-3.5, -7.0)]):
        sp = crowd_spec(30 + i)
        sp.update(loc=(x, y, 0), rot=0.0 + rng.uniform(-0.2, 0.2) + (0.0 if True else math.pi), subd=0)
        ch2 = H.Character(f"bg{i}", sp)
        Rb = Rigger(ch2, seed=70 + i)
        fb = idle_char(Rb, ch2, T, 70 + i, expr="stare", sway=0.01)
        S.lookw(Rb, 0.0, (0.0, 0.5, 1.5), head=0.9)
        fb.finalize(T)
    # photograph
    tex = job.get("photoTex")
    card = pr = None
    if tex:
        card, pr = K.photo("photo", (PH_W, PH_H), (0, 0, 0), tex)
    else:
        card = K.box("photo", (PH_W, 0.004, PH_H), (0, 0, 0), K.noise_mat("phc", (0.5, 0.45, 0.35), 0.8))
    t = 0.0
    while t <= T + 1e-6:
        loc, pitch = photo_pose(t)
        # tremble while Marta holds it
        k = 0.004 if t < 3.2 else 0.0015
        loc = loc + Vector((rng.uniform(-k, k), rng.uniform(-k, k), rng.uniform(-k, k)))
        card.location = loc
        card.rotation_euler = (pitch, 0, 0)
        card.keyframe_insert("location", frame=fr(t))
        card.keyframe_insert("rotation_euler", frame=fr(t))
        t += 1 / 15
    # characters
    marta, RM = make("Marta", "marta", loc=(0, 0.52, 0), rot=0.0)
    ash, RA = make("Ash", "ash", loc=(0, -0.50, 0), rot=math.pi)
    fm = idle_char(RM, marta, T, 3, expr="sad", sway=0.004)
    fa = idle_char(RA, ash, T, 4, expr="worry", sway=0.004)
    # photo-derived hand targets (convert world -> each rig's local)
    def wl(ch, p):
        return ch.rig.matrix_world.inverted() @ Vector(p)

    def grip(R, ch, side, t_a, t_b, corner, rest_after):
        t = t_a
        while t <= t_b + 1e-6:
            loc, pitch = photo_pose(t)
            off = Vector((corner[0], corner[1], corner[2]))
            R.hand_ik(side, t, wl(ch, loc + off), (1.15, 0, 0.0))
            R.curl(side, t, 0.55, thumb=0.8)
            t += 1 / 10
        R.hand_ik(side, t_b + 0.5, rest_after, (0.5, 0, 0))
        R.curl(side, t_b + 0.5, 0.35)

    # Marta: back side (+Y of photo), left hand at left edge etc. (rig is not rotated: local = world offsets)
    grip(RM, marta, "L", 0.0, 3.4, (0.07, 0.035, -0.04), Vector((0.30, 0.25, 0.92)))
    grip(RM, marta, "R", 0.0, 3.4, (-0.07, 0.035, -0.04), Vector((-0.30, 0.25, 0.92)))
    # Ash rig is rotated by pi: his local x/y are world -x/-y. His hands approach the front face.
    for side, cx in (("L", -0.07), ("R", 0.07)):
        pass
    rest_a = {s_: RA.wrist_rest(s_) + Vector((0, 0.05, 0.2)) for s_ in "LR"}
    t_a0 = 2.3
    for side, cx in (("L", -0.065), ("R", 0.065)):
        RA.hand_ik(side, 0.0, RA.wrist_rest(side))
        RA.hand_ik(side, t_a0 - 0.2, RA.wrist_rest(side) + Vector((0.0, -0.1, 0.35)), (0.6, 0, 0))
        t = t_a0
        while t <= 8.3:
            loc, pitch = photo_pose(t)
            RA.hand_ik(side, t, wl(ash, loc + Vector((cx, -0.04, -0.05))), (1.15, 0, 0))
            RA.curl(side, t, 0.5, thumb=0.8)
            t += 1 / 10
        RA.hand_ik(side, 9.0, RA.wrist_rest(side) + Vector((0, -0.05, 0.5)), (0.6, 0, 0))
    RM.pole("pole_elbowL", 0, marta.P["elbowL"] + Vector((0.15, 0.25, -0.6)))
    RM.pole("pole_elbowR", 0, marta.P["elbowR"] + Vector((-0.15, 0.25, -0.6)))
    RA.pole("pole_elbowL", 0, ash.P["elbowL"] + Vector((0.15, 0.25, -0.6)))
    RA.pole("pole_elbowR", 0, ash.P["elbowR"] + Vector((-0.15, 0.25, -0.6)))
    # faces and gaze
    ph_w = lambda t: photo_pose(t)[0]
    ta = {"year": S.cue(job, "year", 3.6), "there": S.cue(job, "there", 7.1), "whisper": S.cue(job, "whisper", 11.0), "curse1": S.cue(job, "curse1", 12.8),
          "curse2": S.cue(job, "curse2", 15.6), "end": S.cue(job, "curse2end", 17.6)}
    S.lookw(RM, 0.0, ph_w(0.0), head=0.8)
    S.lookw(RM, 1.4, ph_w(1.4), head=0.8)
    S.lookw(RM, 2.4, ash.rig.matrix_world @ Vector((0, 0, 1.55)), head=0.8)
    S.lookw(RM, T, ash.rig.matrix_world @ Vector((0, 0, 1.55)), head=0.8)
    mw = marta.rig.matrix_world @ Vector((0, 0, 1.55))
    S.lookw(RA, 0.0, ph_w(0.5), head=0.7)
    S.lookw(RA, 2.0, mw, head=0.8)
    S.lookw(RA, 3.3, ph_w(3.4), head=0.8)
    S.lookw(RA, 3.9, ph_w(4.0) + Vector((0, 0, 0.0)), head=0.8)
    S.lookw(RA, ta["there"] + 0.4, ph_w(7.2) + Vector((0, 0, 0.02)), head=0.8)
    S.lookw(RA, 8.6, mw, head=0.85)
    S.lookw(RA, T, mw, head=0.85)
    fm.expr(1.5, "sad", brow=0.3, lids=0.3).expr(ta["whisper"], "dread", lids=0.4).expr(ta["curse1"] - 0.1, "grim", brow_down=0.1, lids=0.2).expr(T, "sad", browin=1.0)
    fa.expr(2.2, "worry", asym=0.3).expr(ta["year"], "worry", browin=0.6).expr(ta["there"] + 0.2, "shock", jaw=0.2, lids=0.8).expr(8.4, "dread", lids=0.6)
    fa.expr(ta["curse1"] + 0.3, "fear").expr(ta["curse2"] + 0.8, "shock", lids=1.0, jaw=0.35).expr(T - 1.0, "dread", lids=0.5, brow=0.6).expr(T, "dread", lids=0.7, jaw=0.05)
    for key, who in (("curse1", fm), ("curse2", fm)):
        lc = S.lipsync_curve(job, key)
        if lc:
            who.speak(*lc)
    # Marta trembles (jaw) before speaking
    fm.blinks += [2.0, 5.5]
    fm.finalize(T)
    fa.finalize(T)
    # hand tremble for Marta while holding: noise on target (already jittered via photo path)
    RM.micro("head", 0.0, T, 0.03, 0.4, 2, seed=11)
    # --- lean in for the whisper
    RM.rot("spine", ta["whisper"] - 0.4, (0.0, 0, 0))
    RM.rot("spine", ta["whisper"] + 0.5, (0.18, 0, 0))
    RM.rot("spine", T, (0.12, 0, 0))
    e1_, e2_ = 3.5, ta["there"] + 0.5
    for ob in ash.parts:
        if ob is ash.body:
            continue
        for t_, v_ in ((e1_ - 0.05, False), (e1_, True), (e2_, True), (e2_ + 0.03, False)):
            ob.hide_render = v_
            ob.keyframe_insert("hide_render", frame=fr(t_))
        for fc in ob.animation_data.action.fcurves:
            if fc.data_path == "hide_render":
                for kp in fc.keyframe_points:
                    kp.interpolation = "CONSTANT"
    D = S.Director(scene)
    mh = (0.0, 0.52, 1.5)
    ah = (0.0, -0.50, 1.55)
    e1, e2, e3, e4, e5, e6 = 3.5, ta["there"] + 0.5, ta["whisper"] - 0.3, ta["curse1"] - 0.3, ta["curse2"] - 0.2, ta["curse2"] + 0.9
    D.shot("e1", 0.0, pos=[(0.0, (1.9, 0.05, 1.35)), (e1, (1.2, 0.0, 1.3))], aim=[(0.0, (0.0, 0.1, 1.2)), (e1, (0.0, -0.05, 1.2))], lens=[(0.0, 38), (e1, 48)], fstop=3.0, shake=0.004)
    D.shot("e2", e1, pos=[(e1, (0.12, -0.80, 1.68)), (ta["year"] + 0.4, (0.04, -0.66, 1.58)), (e2, (0.0, -0.52, 1.50))],
           aim=[(e1, (0.0, -0.27, 1.28)), (ta["year"] + 0.4, (0.0, -0.27, 1.25)), (e2, (0.0, -0.27, 1.33))],
           lens=[(e1, 60), (ta["year"] + 0.4, 90), (e2, 125)], fstop=2.0,
           focus=[(e1, (0.0, -0.27, 1.30)), (ta["year"] + 0.4, (0.0, -0.272, 1.22)), (ta["year"] + 1.4, (0.0, -0.272, 1.22)), (ta["there"], (0.0, -0.273, 1.33))])
    D.shot("e3", e2, pos=[(e2, (0.36, 1.25, 1.62)), (e3, (0.30, 1.0, 1.60))], aim=[(e2, ah), (e3, ah)], lens=[(e2, 70), (e3, 85)], fstop=2.4, focus=[(e2, ah)], shake=0.003)
    D.shot("e4", e3, pos=[(e3, (-0.30, -1.15, 1.58)), (e4, (-0.20, -0.85, 1.56))], aim=[(e3, mh), (e4, mh)], lens=[(e3, 70), (e4, 95)], fstop=2.2, focus=[(e3, mh)], shake=0.003)
    D.shot("e5", e4, pos=[(e4, (0.32, 1.2, 1.62)), (e5, (0.28, 1.0, 1.6))], aim=[(e4, ah), (e5, ah)], lens=[(e4, 85), (e5, 100)], fstop=2.2, focus=[(e4, ah)])
    D.shot("e6", e5, pos=[(e5, (-0.26, -1.0, 1.55)), (e6, (-0.12, -0.72, 1.53))], aim=[(e5, mh), (e6, mh)], lens=[(e5, 90), (e6, 120)], fstop=2.0, focus=[(e5, mh)])
    D.shot("e7", e6, pos=[(e6, (0.30, 0.95, 1.6)), (T, (0.2, 0.7, 1.58))], aim=[(e6, ah), (T, ah)], lens=[(e6, 100), (T, 135)], fstop=2.0, focus=[(e6, ah)], shake=0.002)
    S.render(scene, job, [])


# ======================================================================================== F: the memory
def job_memory(scene, job):
    S.setup_render(scene, job, exposure=0.2, world=((0.05, 0.03, 0.03), 0.4), fog=((0.18, 0.1, 0.08), 0.85, 16.0), glare=1.2)
    T = job["frames"] / FPS
    ground_m = K.noise_mat("mm_ground", (0.03, 0.025, 0.02), 0.95, scale=3.0, bump=0.5)
    K.ground(120, ground_m)
    stone_m = K.noise_mat("mm_stone", (0.14, 0.13, 0.12), 0.9, scale=7.0, bump=0.8)
    for i in range(10):
        a = 2 * math.pi * i / 10
        K.stone(f"ring{i}", (math.sin(a) * 3.3, -math.cos(a) * 3.3, 0), a, 1.1, 0.5, stone_m, seed=i, kind="slab")
    S.sun((0.3, 0.5, -0.6), 0.25, (0.8, 0.45, 0.35), 0.1)
    # period characters
    old = dict(top=(0.05, 0.045, 0.045), pants=(0.04, 0.04, 0.045))
    ash, RA = make("Ash", "ash", loc=(0, 0, 0), rot=0.0, hair="short", top=(0.07, 0.06, 0.055), pants=(0.05, 0.045, 0.04), hat=None,
                   dress=dict(color=(0.07, 0.06, 0.055), top=1.0, hem=0.55, rtop=0.15, rhem=0.22))
    S.rest_pose(RA, 0.0)
    cand = lantern(ash, "L", energy=30.0, frames=job["frames"])
    t_raise = 0.5
    t_flare = S.cue(job, "flare", 0.9)
    for t, off in ((0.0, Vector((-0.10, -0.25, 0.22))), (t_raise, Vector((-0.10, -0.25, 0.22))), (t_raise + 0.5, Vector((-0.12, -0.20, 0.95)))):
        RA.hand_ik("L", t, ash.P["wristL"] + off, (0, 0, 0))
    RA.hand_ik("R", 0.0, RA.wrist_rest("R"))
    RA.pole("pole_elbowL", 0, ash.P["elbowL"] + Vector((0.15, 0.25, -0.6)))
    RA.pole("pole_elbowR", 0, ash.P["elbowR"] + Vector((-0.15, 0.25, -0.6)))
    fa = S.Face(ash, seed=9)
    fa.expr(0.0, "resolve").expr(t_flare, "stare", lids=0.4).expr(1.9, "fear", jaw=0.2).expr(T, "shock", jaw=0.4, lids=1.0)
    fa.auto_blinks(0.3, T, 2.5)
    fa.finalize(T)
    RA.breathing(0.0, T, amp=2.0, period=1.6)
    S.lookw(RA, 0.0, (1.0, -3.0, 1.2), head=0.8)
    S.lookw(RA, t_flare, (0.0, -1.0, 1.9), head=0.8)
    S.lookw(RA, 1.9, (2.0, -2.0, 0.3), head=0.8)
    S.lookw(RA, T, (-2.0, 1.5, 0.3), head=0.85)
    # villagers: bowed, then collapse in turn
    others = []
    N = 8
    for i in range(N):
        a = 2 * math.pi * (i + 0.5) / N
        x, y = math.sin(a) * 2.2, -math.cos(a) * 2.2
        sp = crowd_spec(50 + i)
        sp.update(loc=(x, y, 0), rot=math.atan2(-x, y) + 0.0 if False else math.atan2(-x / 2.2, y / 2.2), subd=1)
        ch = H.Character(f"v{i}", sp)
        R = Rigger(ch, seed=80 + i)
        f = idle_char(R, ch, T, 80 + i, expr="dread", sway=0.01)
        R.look(0.0, Vector((0, -1.0, 0.3)), head=0.9)
        tf = 1.25 + 0.14 * i
        base = Vector((0, 0, R.pelvis_rest))
        R.pelvis(tf - 0.02, pos=base)
        fall_dir = [0.0, 0.25, -0.25][i % 3]
        R.pelvis_matrix(tf + 0.5, Vector((0, 0.3, 0.22)), __import__("mathutils").Euler((1.45, fall_dir, 0), "XYZ").to_matrix())
        R.pelvis_matrix(T + 0.5, Vector((0, 0.3, 0.2)), __import__("mathutils").Euler((1.5, fall_dir, 0), "XYZ").to_matrix())
        for s_ in "LR":
            sg = 1 if s_ == "L" else -1
            R.hand_ik(s_, tf - 0.02, R.wrist_rest(s_))
            R.hand_ik(s_, tf + 0.5, Vector((0.35 * sg, 0.9, 0.06)), (0.3, 0, 0))
        f.expr(tf, "shock", jaw=0.5).expr(tf + 0.5, "asleep")
        f.finalize(T)
        others.append((ch, R))
    # candle flare
    for ob in cand.children:
        if ob.type == "LIGHT":
            ob.data.keyframe_insert("energy", frame=fr(t_raise))
            ob.data.energy = 900.0
            ob.data.keyframe_insert("energy", frame=fr(t_flare + 0.3))
    D = S.Director(scene)
    c1, c2, c3 = 0.9, 1.8, 2.7
    D.shot("m1", 0.0, pos=[(0.0, (0.55, -0.9, 0.85)), (c1, (0.45, -0.8, 1.3))], aim=[(0.0, (-0.1, -0.2, 0.9)), (c1, (-0.1, -0.2, 1.7))], lens=50, fstop=2.0, focus=[(0.0, (-0.1, -0.2, 0.9)), (c1, (-0.12, -0.2, 1.8))], shake=0.006)
    D.shot("m2", c1, pos=[(c1, (4.5, -4.5, 3.8)), (c2, (3.6, -3.5, 3.2))], aim=[(c1, (0, 0, 0.6)), (c2, (0, 0, 0.5))], lens=28, fstop=5.0, shake=0.006)
    D.shot("m3", c2, pos=[(c2, (-2.6, -1.0, 0.35)), (c3, (-1.7, -0.5, 0.4))], aim=[(c2, (0.4, 0.5, 0.5)), (c3, (0.8, 1.2, 0.3))], lens=32, fstop=3.5, focus=[(c2, (0, 0.5, 0.4))], shake=0.01)
    D.shot("m4", c3, pos=[(c3, (0.55, -1.15, 1.7)), (T, (0.3, -0.85, 1.68))], aim=[(c3, (0, 0.0, 1.65)), (T, (0, 0.0, 1.65))], lens=[(c3, 70), (T, 100)], fstop=2.0, focus=[(c3, (0, 0, 1.62))], shake=0.004)
    S.render(scene, job, [])


# ======================================================================================== G: dark face
def job_dark(scene, job):
    S.setup_render(scene, job, exposure=0.0, world=((0.0, 0.0, 0.0), 0.0), fog=((0, 0, 0), 0.0, 20.0), glare=1.0)
    T = job["frames"] / FPS
    ash, R = make("Ash", "ash", loc=(0, 0, 0), rot=0.0)
    S.rest_pose(R, 0.0)
    R.pole("pole_elbowL", 0, ash.P["elbowL"] + Vector((0.15, 0.25, -0.6)))
    R.pole("pole_elbowR", 0, ash.P["elbowR"] + Vector((-0.15, 0.25, -0.6)))
    L = S.point((-0.30, -0.42, 1.30), 14.0, (1.0, 0.55, 0.25), 0.03)
    S.key_light(L, [(0.0, 14.0), (T * 0.7, 12.0), (T, 0.0)])
    S.area((0.5, 0.9, 2.0), (0, 0, 1.6), 25, 1.0, (0.4, 0.5, 1.0))
    f = S.Face(ash, seed=6)
    f.expr(0.0, "dread", lids=0.5).expr(T * 0.5, "grim", lids=0.1).expr(T, "grim", lids=0.1)
    f.auto_blinks(0.3, T, 2.2)
    f.finalize(T)
    R.breathing(0.0, T, amp=1.6, period=1.9)
    R.micro("head", 0.0, T, 0.02, 0.9, 2, seed=3)
    cam = Vector((0.12, -3.5, 1.6))
    R.look(0.0, Vector((-0.4, -0.6, 1.2)), head=0.8)
    S.lookw(R, T * 0.4, Vector((-0.4, -0.6, 1.2)), head=0.8)
    S.lookw(R, T * 0.75, cam, head=0.8)
    S.lookw(R, T, cam, head=0.8)
    D = S.Director(scene)
    D.shot("dk", 0.0, pos=[(0.0, (0.2, -1.25, 1.62)), (T, (0.1, -1.0, 1.6))], aim=[(0.0, (0, 0, 1.58)), (T, (0, 0, 1.58))], lens=[(0.0, 70), (T, 85)], fstop=3.4,
           focus=[(0.0, (0, -0.05, 1.58))], shake=0.002)
    S.render(scene, job, [])


def job_graveyard_end(scene, job):
    job_graveyard(scene, job, still=True)


# ======================================================================================== P: the 1896 photograph (single frame)
def job_photo(scene, job):
    S.setup_render(scene, job, exposure=-0.5, world=((0.55, 0.58, 0.62), 0.45), fog=((0.6, 0.6, 0.6), 0.0, 20.0), glare=0.0)
    wall = K.noise_mat("ph_wall", (0.30, 0.27, 0.22), 0.95, scale=6, bump=0.4)
    K.box("backdrop", (6, 0.1, 4), (0, 1.0, 2.0), wall)
    K.ground(30, K.noise_mat("ph_floor", (0.2, 0.17, 0.12), 0.9, scale=5, bump=0.3))
    S.area((-1.5, -3.0, 3.5), (0, 0, 1.2), 650, 3, (1.0, 0.95, 0.85))
    S.area((2.5, -2.0, 2.2), (0, 0, 1.2), 220, 3, (1.0, 0.95, 0.9))
    # centre figure = the protagonist's exact face (same head parameters), flanked by period villagers
    xs = [-0.95, -0.48, 0.0, 0.48, 0.95]
    kinds = [("v0", 1, 1.0), ("v1", 2, 0.95), ("Ash", 0, 1.0), ("v3", 3, 0.93), ("v4", 4, 1.02)]
    for i, (nm, k, hh) in enumerate(kinds):
        if nm == "Ash":
            ch, R = make("Ash", "ash", loc=(0.0, 0.0, 0), rot=0.0, hair="short", top=(0.07, 0.06, 0.055), pants=(0.05, 0.045, 0.04),
                         dress=dict(color=(0.07, 0.06, 0.055), top=1.0, hem=0.55, rtop=0.15, rhem=0.22))
        else:
            sp = crowd_spec(60 + k)
            sp.update(loc=(xs[i], 0.15 * (i % 2), 0), rot=0.0, subd=2, h=hh)
            if sp.get("fem", 0) < 0.5 and "hat" not in sp:
                sp["hat"] = "bowler"
            ch = H.Character(nm, sp)
            R = Rigger(ch, seed=i)
        S.rest_pose(R, 0.0)
        R.pole("pole_elbowL", 0, ch.P["elbowL"] + Vector((0.15, 0.25, -0.6)))
        R.pole("pole_elbowR", 0, ch.P["elbowR"] + Vector((-0.15, 0.25, -0.6)))
        f = S.Face(ch, seed=i)
        f.expr(0.0, "neutral", smile=-0.2, lids=0.2)
        f.finalize(0.1)
        if nm == "Ash":
            R.look(0.0, Vector((0, -3, 1.6)), head=0.5)
        else:
            R.look(0.0, Vector((0, -3, 1.6)), head=0.5)
    D = S.Director(scene)
    D.shot("ph", 0.0, pos=[(0.0, (0.0, -3.7, 1.12))], aim=[(0.0, (0.0, 0.0, 1.0))], lens=50, fstop=None)
    S.render(scene, job, [])


# ======================================================================================== dispatcher
JOBS = {
    "graveyard": job_graveyard,
    "graveyard_end": job_graveyard_end,
    "birthday": job_birthday,
    "bedroom": job_bedroom,
    "crowd": job_crowd,
    "porch": job_porch,
    "memory": job_memory,
    "dark": job_dark,
    "photo": job_photo,
}


def build(scene, job):
    JOBS[job["story"]](scene, job)
    return []
