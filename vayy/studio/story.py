"""Story-scene infrastructure: render setup, fog compositing, camera direction, expression timeline, presets."""
import math
import random

import bpy
from mathutils import Vector, Euler

from humanoid import Character
from anim import Rigger, fr, smooth, FPS


# ------------------------------------------------------------------------------ render setup
def setup_render(scene, job, exposure=0.0, world=((0.02, 0.03, 0.05), 0.15), fog=((0.32, 0.38, 0.46), 0.6, 26.0), glare=0.7,
                 look="Medium High Contrast", samples=None, clamp=6.0):
    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.device = "CPU"
    cy.samples = samples or job["samples"]
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.04
    cy.adaptive_min_samples = 4
    cy.use_denoising = True
    cy.denoiser = "OPENIMAGEDENOISE"
    cy.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    cy.denoising_prefilter = "FAST"
    cy.max_bounces = 3
    cy.diffuse_bounces = 1
    cy.glossy_bounces = 1
    cy.transmission_bounces = 1
    cy.volume_bounces = 0
    cy.sample_clamp_indirect = 3.0
    cy.seed = job["seed"]
    cy.use_light_tree = True
    scene.render.use_persistent_data = True
    scene.render.resolution_x, scene.render.resolution_y = job["size"]
    scene.render.resolution_percentage = 100
    scene.render.fps = job["fps"]
    scene.frame_start = 1
    scene.frame_end = job["frames"]
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = look
    except TypeError:
        pass
    scene.view_settings.exposure = exposure
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (*world[0], 1)
    bg.inputs[1].default_value = world[1]
    scene.world = w
    scene.view_layers[0].use_pass_mist = True
    w.mist_settings.start = 0.0
    w.mist_settings.depth = fog[2]
    w.mist_settings.falloff = "QUADRATIC"
    scene.use_nodes = True
    nt = scene.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    rl = nt.nodes.new("CompositorNodeRLayers")
    mix = nt.nodes.new("CompositorNodeMixRGB")
    mix.blend_type = "MIX"
    mix.inputs[2].default_value = (*fog[0], 1)
    mul = nt.nodes.new("CompositorNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = fog[1]
    mul.use_clamp = True
    nt.links.new(rl.outputs["Mist"], mul.inputs[0])
    nt.links.new(mul.outputs[0], mix.inputs[0])
    nt.links.new(rl.outputs["Image"], mix.inputs[1])
    last = mix.outputs[0]
    if glare:
        gl = nt.nodes.new("CompositorNodeGlare")
        gl.glare_type = "FOG_GLOW"
        gl.quality = "MEDIUM"
        gl.threshold = 1.2
        gl.mix = -0.7 + (glare - 0.7) * 0.5
        gl.size = 7
        nt.links.new(last, gl.inputs[0])
        last = gl.outputs[0]
    comp = nt.nodes.new("CompositorNodeComposite")
    nt.links.new(last, comp.inputs[0])
    return scene


def sun(direction_to, energy, color, size=0.05):
    bpy.ops.object.light_add(type="SUN")
    s = bpy.context.object
    s.data.energy = energy
    s.data.color = color
    s.data.angle = size
    s.rotation_euler = Vector(direction_to).to_track_quat("-Z", "Y").to_euler()
    return s


def area(loc, aim, energy, size, color=(1, 1, 1), shape="SQUARE"):
    bpy.ops.object.light_add(type="AREA", location=loc)
    L = bpy.context.object
    L.data.energy = energy
    L.data.size = size
    L.data.color = color
    L.data.shape = shape
    L.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return L


def point(loc, energy, color=(1, 0.7, 0.4), radius=0.05):
    bpy.ops.object.light_add(type="POINT", location=loc)
    L = bpy.context.object
    L.data.energy = energy
    L.data.color = color
    L.data.shadow_soft_size = radius
    return L


def key_light(L, keys, attr="energy"):
    for t, v in keys:
        setattr(L.data, attr, v)
        L.data.keyframe_insert(attr, frame=fr(t))


# ------------------------------------------------------------------------------ cameras
class Director:
    def __init__(self, scene):
        self.scene = scene
        self.cams = []

    def shot(self, name, t0, pos, aim, lens=40.0, fstop=None, focus=None, shake=0.0, linear=False, roll=0.0):
        """pos/aim: list of (t, (x,y,z)); lens: float or list of (t, mm); focus: aim-like list for the focus distance target."""
        sc = self.scene
        cam_d = bpy.data.cameras.new(name)
        cam = bpy.data.objects.new(name, cam_d)
        sc.collection.objects.link(cam)
        tgt = bpy.data.objects.new(name + "_aim", None)
        sc.collection.objects.link(tgt)
        for t, p in pos:
            cam.location = p
            cam.keyframe_insert("location", frame=fr(t))
        for t, p in aim:
            tgt.location = p
            tgt.keyframe_insert("location", frame=fr(t))
        c = cam.constraints.new("TRACK_TO")
        c.target = tgt
        c.track_axis = "TRACK_NEGATIVE_Z"
        c.up_axis = "UP_Y"
        if isinstance(lens, (int, float)):
            cam_d.lens = lens
        else:
            for t, l in lens:
                cam_d.lens = l
                cam_d.keyframe_insert("lens", frame=fr(t))
        cam_d.sensor_width = 36
        cam_d.clip_start = 0.05
        cam_d.clip_end = 200
        if fstop:
            cam_d.dof.use_dof = True
            cam_d.dof.aperture_fstop = fstop
            fo = bpy.data.objects.new(name + "_focus", None)
            sc.collection.objects.link(fo)
            for t, p in (focus or aim):
                fo.location = p
                fo.keyframe_insert("location", frame=fr(t))
            cam_d.dof.focus_object = fo
            _interp(fo, "BEZIER")
        _interp(cam, "LINEAR" if linear else "BEZIER")
        _interp(tgt, "LINEAR" if linear else "BEZIER")
        if shake:
            ad = cam.animation_data
            for fc in ad.action.fcurves:
                m = fc.modifiers.new("NOISE")
                m.scale = 11.0 + 4 * fc.array_index
                m.strength = shake
                m.phase = 3.7 * fc.array_index + len(self.cams)
                m.depth = 1
        mk = sc.timeline_markers.new(name, frame=fr(t0))
        mk.camera = cam
        self.cams.append(cam)
        if sc.camera is None:
            sc.camera = cam
        return cam


def _interp(ob, mode):
    ad = ob.animation_data
    if not ad or not ad.action:
        return
    for fc in ad.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = mode
            if mode == "BEZIER":
                kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"


# ------------------------------------------------------------------------------ expression timeline
EXPR_KEYS = ["blink", "lids", "jaw", "smile", "pucker", "wide", "brow", "browin", "brow_down", "lipu", "cheek", "asym"]

EXPR = {
    "neutral": {},
    "worry": dict(browin=0.9, brow=0.25, lids=0.25, smile=-0.35, cheek=-0.2),
    "fear": dict(browin=1.0, brow=0.9, lids=0.95, smile=-0.5, jaw=0.35, wide=0.4),
    "shock": dict(browin=0.5, brow=1.0, lids=1.0, jaw=0.75, smile=-0.1),
    "sad": dict(browin=1.0, brow=0.1, lids=-0.25, smile=-0.8, cheek=-0.3),
    "dread": dict(browin=0.7, brow_down=0.1, lids=0.35, smile=-0.55, jaw=0.08),
    "stare": dict(brow_down=0.45, lids=0.4, smile=-0.25),
    "tired": dict(lids=-0.5, brow=-0.1, smile=-0.2),
    "resolve": dict(brow_down=0.55, lids=-0.15, smile=-0.15),
    "asleep": dict(blink=1.0, lids=-0.4, smile=-0.1),
    "relief": dict(smile=0.3, lids=-0.2, browin=0.4),
    "grim": dict(brow_down=0.65, smile=-0.6, lids=-0.1, lipu=0.2),
}


class Face:
    def __init__(self, ch, seed=1):
        self.ch = ch
        self.ex = [(0.0, {})]
        self.blinks = []
        self.speech = {}
        self.rng = random.Random(seed)

    def expr(self, t, name="neutral", **over):
        p = dict(EXPR.get(name, {}))
        p.update(over)
        self.ex.append((t, p))
        return self

    def at(self, t):
        ex = sorted(self.ex, key=lambda e: e[0])
        if t <= ex[0][0]:
            base = ex[0][1]
            return {k: base.get(k, 0.0) for k in EXPR_KEYS}
        for (ta, pa), (tb, pb) in zip(ex, ex[1:]):
            if ta <= t <= tb:
                u = smooth((t - ta) / max(tb - ta, 1e-6))
                return {k: pa.get(k, 0.0) * (1 - u) + pb.get(k, 0.0) * u for k in EXPR_KEYS}
        last = ex[-1][1]
        return {k: last.get(k, 0.0) for k in EXPR_KEYS}

    def blink_at(self, t):
        v = 0.0
        for tb in self.blinks:
            if tb - 0.07 <= t < tb:
                v = max(v, (t - (tb - 0.07)) / 0.07)
            elif tb <= t < tb + 0.04:
                v = 1.0
            elif tb + 0.04 <= t < tb + 0.16:
                v = max(v, 1 - (t - tb - 0.04) / 0.12)
        return v

    def auto_blinks(self, t0, t1, rate=3.4):
        t = t0 + self.rng.uniform(0.3, rate)
        while t < t1:
            self.blinks.append(t)
            t += rate * self.rng.uniform(0.55, 1.5)

    def speak(self, t0, curve):
        for i, (o, w, r) in enumerate(curve):
            self.speech[fr(t0 + i / FPS)] = (o, w, r)

    def finalize(self, t_end, step=0.5):
        frames = {fr(t) for t, _ in self.ex}
        for tb in self.blinks:
            frames.update(fr(tb + k) for k in (-0.07, -0.035, 0.0, 0.04, 0.10, 0.16))
        frames.update(self.speech.keys())
        t = 0.0
        while t < t_end:
            frames.add(fr(t))
            t += step
        frames.add(fr(t_end))
        for f in sorted(frames):
            tt = (f - 1) / FPS
            p = self.at(tt)
            p["blink"] = max(0.0, min(1.0, max(p.get("blink", 0.0), self.blink_at(tt))))
            if f in self.speech:
                o, w, r = self.speech[f]
                p["jaw"] = max(p["jaw"], 0.9 * o)
                p["wide"] += 0.7 * w
                p["pucker"] += 0.8 * r
                p["lipu"] += 0.35 * o
            self.ch.set_face(f, **p)


# ------------------------------------------------------------------------------ rig setup helpers
def rest_pose(R, t=0.0, pelvis_pos=None, yaw=0.0):
    """Key the baseline: pelvis, planted feet, relaxed arms, pole targets."""
    c = R.c
    R.pelvis(t, pos=pelvis_pos if pelvis_pos is not None else (0, 0, R.pelvis_rest), yaw=yaw)
    R.hold_feet(t)
    for s in "LR":
        R.hand_ik(s, t, R.wrist_rest(s))
        sg = 1 if s == "L" else -1
        R.pole("pole_elbow" + s, t, c.P["elbow" + s] + Vector((0.15 * sg, 0.25, -0.6)))
        R.pole("pole_knee" + s, t, c.P["knee" + s] + Vector((0.02 * sg, -0.55, 0.0)))


def lookw(R, t, world_pt, **kw):
    """Look at a WORLD point (converted into armature space)."""
    p = R.c.rig.matrix_world.inverted() @ Vector(world_pt)
    R.look(t, p, **kw)


def head_world(ch):
    return ch.rig.matrix_world @ (Vector((0, 0, ch.P["head"].z + 0.08)))


def lipsync_curve(job, name):
    """job['lip'][name] = {'t0': frame, 'v': [[open, wide, round], ...]} -> (t0 seconds, curve)."""
    d = job.get("lip", {}).get(name)
    if not d:
        return None
    return d["t0"] / FPS, [tuple(x) for x in d["v"]]


def cue(job, name, default=0.0):
    c = job.get("cues", {})
    return c[name] / FPS if name in c else default


def render(scene, job, events):
    import json
    from pathlib import Path
    import anim
    events = list(events) + [{"frame": max(0, min(job["frames"] - 1, fr(t) - 1)), "type": k} for t, k in anim.FOLEY if 0 <= fr(t) - 1 < job["frames"]]
    Path(job["prefix"]).with_suffix(".json").write_text(json.dumps(events))
    scene.frame_set(1)
    if job.get("step"):
        scene.frame_step = int(job["step"])
    if job.get("range"):
        scene.frame_start, scene.frame_end = job["range"]
    scene.render.filepath = job["prefix"]
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    bpy.ops.render.render(animation=True)
