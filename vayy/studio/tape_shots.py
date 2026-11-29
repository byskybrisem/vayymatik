"""Six scripted Cycles shots of the tape-measure hook (see tape.py). Times are seconds from shot start."""
import math

import bpy
from mathutils import Vector

import tape
from tape import (BT, LIFT, T, TL, W, Cam, Mats, Rig, empty, lerp, slab, smooth, smoother, softbox, studio_lights,
                  world)

HOME = dict(loc=(-2.4, -8.2, 3.7), tgt=(1.25, 0, .2), lens=100, fstop=2.6, roll=0.)   # shot 1 first frame == shot 6 last frame


def setup_render(scene, job):
    scene.cycles.samples = job["samples"]
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .025
    scene.cycles.use_denoising = job.get("dn", True)
    if scene.cycles.use_denoising:
        try:
            scene.cycles.denoiser = "OPENIMAGEDENOISE"
        except TypeError:
            # Some distribution builds ship Cycles without any denoiser.
            scene.cycles.use_denoising = False
            scene.cycles.samples = max(64, scene.cycles.samples)
            print("VAYY: OIDN unavailable; using", scene.cycles.samples, "native samples")
        else:
            for attr,value in (("denoising_quality","BALANCED"),("denoising_input_passes","RGB_ALBEDO_NORMAL"),
                               ("denoising_prefilter","FAST")):
                if hasattr(scene.cycles,attr):
                    setattr(scene.cycles,attr,value)
    scene.cycles.max_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 2
    scene.cycles.sample_clamp_indirect = 8
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -.85
    scene.unit_settings.system, scene.unit_settings.scale_length = "METRIC", .01
    scene.render.use_motion_blur = bool(job.get("mb", 0))
    scene.render.motion_blur_shutter = .35


def segs_value(segs, sec, start):
    """Piece-wise eased value; segs = [(t0, t1, v1)], starting from `start`."""
    value = start
    for t0, t1, v1 in segs:
        if sec >= t1:
            value = v1
        elif sec > t0:
            value = lerp(value, v1, smoother((sec - t0) / (t1 - t0)))
            break
        else:
            break
    return value


def animate_d(rig, scene, fps, segs, start, events, click=True, slide=True):
    """Hook travel d in [-T, 0] with scripted segments; click/slide events at the stops."""
    for frame in range(1, scene.frame_end + 1):
        rig.set(frame, d=segs_value(segs, (frame - 1) / fps, start))
    for t0, t1, _ in segs:
        f0, f1 = round(t0 * fps), round(t1 * fps)
        if f1 < scene.frame_end:
            if slide:
                events.append({"frame": f0, "type": "metal_slide"})
            if click:
                events.append({"frame": f1, "type": "metal_click"})


def lights_and_world(scene, key=1.):
    world(scene)
    studio_lights(key)


def graphite_floor(mats, z=-9):
    slab("Studio floor", -80, 80, -80, 80, z - 1, z, mats.slate, .02)


def ledge(mats, x0=2.7):
    return slab("Graphite ledge", x0, x0 + 70, -18, 18, -9, 0, mats.slate, .06)


def hero_camera(cam, frames, fps, extra=None):
    h = HOME
    keys = [(0, h["loc"], h["tgt"], h["lens"], h["fstop"], h["roll"])]
    keys += extra or []
    return keys


def build(scene, job):
    fps, frames = job["fps"], job["frames"]
    shot = job["shot"]
    mats = Mats()
    events = []
    cam = Cam(scene, fps, job)
    setup_render(scene, job)
    lights_and_world(scene)
    {1: shot1, 2: shot2, 3: shot3, 4: shot4, 5: shot5, 6: shot6}[shot](scene, job, mats, cam, events)
    return events


# ------------------------------------------------------------------ shot 1
def shot1(scene, job, mats, cam, events):
    """0-5 s. Extreme macro, hook shuffles at once, slow push and rack focus."""
    fps = job["fps"]
    rig = Rig(mats, "Tape", 12.)
    graphite_floor(mats, -14)
    segs = [(.10, .27, 0.), (.62, .80, -T), (1.12, 1.29, 0.), (1.55, 1.73, -T),
            (2.30, 3.05, 0.), (3.60, 4.35, -T)]
    animate_d(rig, scene, fps, segs, -T, events)
    h = HOME
    cam.path([(0, h["loc"], h["tgt"], h["lens"], h["fstop"], h["roll"]),
              (job["frames"] / fps, (-1.2, -6.9, 3.5), (1.05, 0, .25), 85, 2.0, 0.)])


class Clock:
    """Maps real frames to a reference choreography length (seconds), so a shot can be stretched to its narration slot."""

    def __init__(self, job, ref):
        self.fps, self.frames, self.ref = job["fps"], job["frames"], ref
        self.k = ref / (job["frames"] / job["fps"])

    def t(self, frame):
        return (frame - 1) / self.fps * self.k

    def fr(self, ref_t):
        return round(ref_t / self.k * self.fps)

    def keys(self, items):
        return [(tt / self.k, loc, tgt, lens, fs, roll) for tt, loc, tgt, lens, fs, roll in items]

    def events(self, events, items):
        for ref_t, kind in items:
            frame = self.fr(ref_t)
            if 0 <= frame < self.frames:
                events.append({"frame": frame, "type": kind})

    def run(self, scene, fn):
        for frame in range(1, scene.frame_end + 1):
            fn(frame, self.t(frame))


# ------------------------------------------------------------------ shot 2
def shot2(scene, job, mats, cam, events):
    """Exploded technical view: hook drops away, rivets rise, slots show, parts reassemble and slide."""
    ck = Clock(job, 6.7)
    rig = Rig(mats, "Tape", 12.)
    rig.zero_plane(mats)
    rig.gap_marker(mats)
    graphite_floor(mats, -14)

    def tick(frame, sec):
        k = segs_value([(.25, 1.5, 1.), (3.6, 4.7, 0.)], sec, 0.)
        d = segs_value([(4.7, 5.5, 0.), (5.9, 6.5, -T)], sec, -T)
        rig.pose(frame, d=d, k=k)
        rig.set_gap(frame, d if k < .02 else 0.)
    ck.run(scene, tick)
    ck.events(events, [(.25, "metal_slide"), (4.75, "metal_click"), (4.7, "metal_slide"), (5.5, "metal_click"),
                       (5.9, "metal_slide"), (6.5, "metal_click")])
    cam.path(ck.keys([
        (0, (-1.2, -6.9, 3.5), (1.05, 0, .25), 85, 2.0, 0.),
        (1.1, (-5.5, -9.5, 2.8), (-.6, 0, -1.2), 70, 3.2, 0.),
        (2.4, (-5.0, -6.0, -5.0), (.2, 0, -2.4), 65, 3.5, 0.),
        (3.8, (-.5, -5.5, 7.5), (.4, 0, -.6), 70, 3.8, 0.),
        (5.0, (-1.0, -6.4, 3.3), (1.0, 0, .2), 90, 2.6, 0.),
        (6.7, (-1.9, -7.2, 3.4), (1.2, 0, .2), 100, 2.6, 0.)]))


# ------------------------------------------------------------------ shot 3
def shot3(scene, job, mats, cam, events):
    """Outside measurement: hook over a board end, blade slides in slow motion, hook travels out."""
    ck = Clock(job, 8.0)
    rig = Rig(mats, "Tape", 26.)
    rig.zero_plane(mats)
    rig.gap_marker(mats)
    slab("Board", 0, 48, -9, 9, -3.2, 0, mats.wood, .05)
    graphite_floor(mats, -16)

    def tick(frame, sec):
        z = segs_value([(.2, 1.1, 0.)], sec, 3.2)           # lowered onto the board
        s = segs_value([(2.0, 6.2, 0.)], sec, -T)            # blade drawn along, the bar holds the end face
        d = -T * smooth(segs_value([(2.0, 6.2, 1.)], sec, 0.))
        rig.pose(frame, d=d, s=s, z=z)
        rig.set_gap(frame, d)
    ck.run(scene, tick)
    ck.events(events, [(1.1, "metal_click"), (2.0, "metal_slide"), (6.2, "metal_click")])
    cam.path(ck.keys([
        (0, (-9, -20, 13), (4.5, 0, 0), 50, 5.6, 0.),
        (1.8, (-4.2, -10.5, 5.2), (1.4, 0, 0), 70, 3.6, 0.),
        (3.8, (-2.2, -7.2, 2.3), (.8, 0, .2), 100, 2.6, 0.),
        (6.4, (-1.6, -6.0, 1.5), (.1, 0, .3), 110, 2.4, 0.),
        (8.0, (-4.4, -8.6, 3.4), (1.6, 0, .25), 90, 2.6, 0.)]))


# ------------------------------------------------------------------ shot 4
def shot4(scene, job, mats, cam, events):
    """Wall measurement: tape pushed to the wall, bar stays on the wall, blade slides toward it."""
    ck = Clock(job, 9.0)
    rig = Rig(mats, "Tape", 26.)
    rig.zero_plane(mats)
    rig.gap_marker(mats)
    slab("Wall", -48, 0, -20, 20, -16, 22, mats.plaster, .03)
    slab("Support block", 3.4, 60, -9, 9, -3.2, 0, mats.wood, .05)
    graphite_floor(mats, -16)

    def tick(frame, sec):
        s = segs_value([(.4, 2.4, T), (3.1, 7.3, 0.)], sec, 5.0)
        d = -min(T, max(0., s))                               # the bar stays on the wall plane
        rig.pose(frame, d=d, s=s)
        rig.set_gap(frame, d)
    ck.run(scene, tick)
    ck.events(events, [(2.4, "metal_click"), (3.1, "metal_slide"), (7.3, "metal_click")])
    cam.path(ck.keys([
        (0, (6, -18, 10), (2, 0, 0), 52, 5.6, 0.),
        (2.3, (2.3, -9.0, 3.6), (.6, 0, .1), 80, 3.0, 0.),
        (4.6, (1.9, -6.4, 2.0), (.3, 0, .15), 105, 2.4, 0.),
        (7.6, (3.2, -6.0, 1.4), (.0, 0, .3), 115, 2.4, 0.),
        (9.0, (4.8, -8.5, 3.0), (1.0, 0, .2), 90, 2.6, 0.)]))


# ------------------------------------------------------------------ shot 5
def shot5(scene, job, mats, cam, events):
    """Fixed hook (left) vs sliding hook (right): board end first, then wall. Only the sliding hook keeps zero true."""
    ck = Clock(job, 6.4)
    fixed = Rig(mats, "Fixed hook tape", 16., y=-2.55)
    slide = Rig(mats, "Sliding hook tape", 16., y=2.55)
    for r in (fixed, slide):
        r.zero_plane(mats)
        r.gap_marker(mats)
    board = slab("Board", 0, 40, -8, 8, -3.2, 0, mats.wood, .05)
    wall = slab("Wall", -48, 0, -20, 20, -16, 22, mats.plaster, .03)
    slab("Support block", 3.4, 60, -9, 9, -3.2, 0, mats.wood, .05)
    graphite_floor(mats, -16)
    err = slab("Error bracket", 0, 1, -W / 2, W / 2, -.25, .2, mats.red, 0)
    err.location = (0, -2.55, BT + LIFT + .6)
    ok = slab("Match marker", -.014, .014, 1.2, 3.9, -1.8, 1.0, mats.green, 0)

    def tick(frame, sec):
        swap = smooth((sec - 1.9) / .8)                       # board sinks, wall slides in
        board.location.z = -30 * swap
        wall.location.x = -40 * (1 - swap)
        for obj in (board, wall):
            obj.keyframe_insert("location", frame=frame)
        lift = segs_value([(1.5, 1.9, 5.), (2.9, 3.3, 0.)], sec, 0.)      # rigs hop clear of the board end
        far = segs_value([(1.9, 2.6, T + 4.0)], sec, 0.)
        # phase 1: outside. Sliding hook starts pushed in (s = -T) and ends pulled out; fixed hook is already pulled out.
        out1 = smooth((sec - .2) / 1.1)
        # phase 2: inside. Both approach the wall; the fixed hook stops at contact, the sliding hook keeps going.
        approach = smooth((sec - 3.3) / 1.0)
        push = smooth((sec - 4.4) / 1.3)
        if sec < 1.9:
            s_fixed, s_slide, d_slide = 0., -T * (1 - out1), -T * out1
        else:
            base = (T + 4.0) * far / (T + 4.0) if far else 0.
            s_fixed = far + (T - (T + 4.0)) * approach
            s_slide = far + (T - (T + 4.0)) * approach + (0 - T) * push
            d_slide = -min(T, max(0., s_slide))
        d_fixed = -T
        fixed.pose(frame, d=d_fixed, s=s_fixed, z=lift)
        slide.pose(frame, d=d_slide, s=s_slide, z=lift)
        fixed.set_gap(frame, d_fixed)
        slide.set_gap(frame, d_slide)
        err.scale.x = T * smooth((sec - 4.9) / .4)
        ok.hide_render = sec < 5.9
        for path in ("scale",):
            err.keyframe_insert(path, frame=frame)
        ok.keyframe_insert("hide_render", frame=frame)
    ck.run(scene, tick)
    ck.events(events, [(1.3, "metal_click"), (4.4, "metal_click"), (5.7, "metal_click")])
    cam.path(ck.keys([
        (0, (4, -10, 15), (3, 0, 0), 50, 5.6, 0.),
        (1.3, (1.6, -5.2, 9.5), (.8, 0, 0), 62, 3.6, 0.),
        (3.3, (2.4, -5.6, 9.8), (2.6, 0, 0), 62, 3.6, 0.),
        (5.3, (1.9, -4.6, 8.0), (.7, 0, .3), 68, 3.4, 0.),
        (6.4, (3.0, -5.5, 8.6), (1.4, 0, .3), 60, 3.6, 0.)]))


# ------------------------------------------------------------------ shot 6
def shot6(scene, job, mats, cam, events):
    """Reassembly and return to the opening macro; last frame equals shot 1 frame 0."""
    ck = Clock(job, 6.7)
    rig = Rig(mats, "Tape", 12.)
    graphite_floor(mats, -14)

    def tick(frame, sec):
        k = segs_value([(.2, 2.6, 0.)], sec, 1.)
        d = segs_value([(2.9, 3.6, 0.), (4.1, 4.9, -T)], sec, -T * .5)
        rig.pose(frame, d=d, k=k)
    ck.run(scene, tick)
    ck.events(events, [(2.62, "metal_click"), (2.9, "metal_slide"), (3.6, "metal_click"), (4.1, "metal_slide"),
                       (4.9, "metal_click")])
    h = HOME
    cam.path(ck.keys([
        (0, (-5.0, -9.0, 2.6), (-.4, 0, -1.2), 65, 3.4, 0.),
        (2.8, (-3.8, -8.4, 3.3), (.6, 0, 0), 85, 2.8, 0.),
        (5.6, h["loc"], h["tgt"], h["lens"], h["fstop"], h["roll"]),
        (6.7, h["loc"], h["tgt"], h["lens"], h["fstop"], h["roll"])]))
