"""Character motion library: gait with planted feet, sit/lie, gaze, breathing, blinks, gestures.

All coordinates are armature-local (the rig never moves); times are seconds, FPS 30 (frame = round(t*30)+1)."""
import math
import random

import bpy
from mathutils import Vector

from humanoid import Character

FPS = 30
HIP_DROP = 0.0
FOLEY = []     # (time seconds, sfx type) collected while keying; rendered as baked events


def fr(t):
    return int(round(t * FPS)) + 1


def lerp(a, b, u):
    return a + (b - a) * u


def smooth(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def _interp_all(ob, mode="BEZIER"):
    ad = ob.animation_data
    if not ad or not ad.action:
        return
    for fc in ad.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = mode
            kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"


class Rigger:
    """Wraps a Character with time-based keyframing helpers."""

    def __init__(self, ch: Character, seed=1):
        self.c = ch
        self.rng = random.Random(seed)
        self.hip_rest = ch.P["hipL"].z
        self.ank_rest = ch.P["ankleL"].z
        self.pelvis_rest = ch.P["pelvis"].z
        self.leg = (ch.P["hipL"] - ch.P["kneeL"]).length + (ch.P["kneeL"] - ch.P["ankleL"]).length
        self.foot = {"L": ch.P["ankleL"].copy(), "R": ch.P["ankleR"].copy()}      # last keyed ankle position
        self.pel = Vector((0, 0, self.pelvis_rest))                                   # last keyed pelvis position
        self.traj = {}
        self.yaw = 0.0
        self.pitch = 0.0
        self.roll = 0.0

    # ------------------------------------------------------------------ primitives
    def pelvis(self, t, pos=None, yaw=None, pitch=None, roll=None):
        c = self.c
        if pos is not None:
            self.pel = Vector(pos)
        if yaw is not None:
            self.yaw = yaw
        if pitch is not None:
            self.pitch = pitch
        if roll is not None:
            self.roll = roll
        c.key("pelvis", fr(t), loc=self.pel - Vector((0, 0, 0)) - c.restpos["pelvis"], rot=(self.pitch, self.roll, self.yaw))

    def foot_ik(self, side, t, pos, yaw=0.0, pitch=0.0):
        c = self.c
        self.foot[side] = Vector(pos)
        self.traj.setdefault(side, []).append((t, Vector(pos)))
        c.key("ik_foot" + side, fr(t), loc=Vector(pos) - c.restpos["ik_foot" + side], rot=(pitch, 0, yaw))

    def hand_ik(self, side, t, pos, rot=(0, 0, 0)):
        c = self.c
        c.key("ik_hand" + side, fr(t), loc=Vector(pos) - c.restpos["ik_hand" + side], rot=rot)

    def pole(self, bone, t, pos):
        c = self.c
        c.key(bone, fr(t), loc=Vector(pos) - c.restpos[bone])

    def rot(self, bone, t, euler):
        self.c.key(bone, fr(t), rot=euler)

    def wrist_rest(self, side):
        """Relaxed hand position: hands hang close to the thighs (not the wide A-pose of the bind skeleton)."""
        w = self.c.P["wrist" + side]
        sg = 1 if side == "L" else -1
        return Vector((sg * 0.255 * (abs(w.x) / 0.445 if w.x else 1.0), -0.035, w.z + 0.055))

    def foot_at(self, side, t):
        tr = sorted(self.traj.get(side, []), key=lambda x: x[0])
        if not tr:
            return self.foot[side]
        if t <= tr[0][0]:
            return tr[0][1]
        for (ta, pa), (tb, pb) in zip(tr, tr[1:]):
            if ta <= t <= tb:
                u = (t - ta) / max(tb - ta, 1e-6)
                return pa.lerp(pb, smooth(u) * 0.3 + u * 0.7)
        return tr[-1][1]

    def reach_height(self, t, xy, yaw, margin=0.965):
        """Max pelvis z so both legs can reach their planted/swinging feet at time t."""
        zmax = 9.0
        for sd, sg in (("L", 1), ("R", -1)):
            lat = Vector((0.100 * sg * math.cos(yaw), 0.100 * sg * math.sin(yaw), 0))
            hip = Vector((xy[0], xy[1], 0)) + lat
            f = self.foot_at(sd, t)
            hz = (Vector((hip.x, hip.y, 0)) - Vector((f.x, f.y, 0))).length
            zmax = min(zmax, f.z + math.sqrt(max(0.0, (margin * self.leg) ** 2 - hz ** 2)))
        return zmax + (self.pelvis_rest - self.hip_rest)

    def hold_feet(self, t):
        for s in "LR":
            self.foot_ik(s, t, self.foot[s], self.yaw, 0.0)

    # ------------------------------------------------------------------ gaze
    def look(self, t, target, head=0.65, neck=0.3, chest=0.05, eyes=True):
        c = self.c
        hp = Vector((0, 0, c.P["head"].z + 0.06)) + Vector((self.pel.x, self.pel.y, self.pel.z - self.pelvis_rest))
        d = Vector(target) - hp
        yaw = math.atan2(d.x, -d.y) - self.yaw
        yaw = (yaw + math.pi) % (2 * math.pi) - math.pi
        pitch = math.atan2(-d.z, math.hypot(d.x, d.y))
        yaw = max(-1.15, min(1.15, yaw))
        pitch = max(-0.65, min(0.6, pitch))
        self.c.key("head", fr(t), rot=(pitch * head, 0, yaw * head))
        self.c.key("neck", fr(t), rot=(pitch * neck, 0, yaw * neck))
        self.c.key("chest", fr(t), rot=(pitch * 0.0, 0, yaw * chest))
        g = c.gaze
        g.location = c.rig.matrix_world @ Vector(target)
        g.keyframe_insert("location", frame=fr(t))

    # ------------------------------------------------------------------ idle layers
    def breathing(self, t0, t1, amp=1.0, period=3.4, shake=0.0):
        t = t0
        k = 0
        while t <= t1 + 1e-6:
            ph = k % 2
            self.c.key("chest", fr(t), rot=(-0.030 * amp * (1 - ph) + 0.022 * amp * ph, 0, 0))
            self.c.key("spine", fr(t), rot=(0.012 * amp * (1 - ph) - 0.008 * amp * ph, 0, 0))
            self.c.key("claviL", fr(t), loc=(0, 0, 0.006 * amp * (1 - ph))) if False else None
            t += period / 2
            k += 1

    def blinks(self, t0, t1, rate=3.0, seed=None, **face):
        """Natural blinks every ~rate seconds (jittered). Other face params are held in `face`."""
        r = random.Random(seed if seed is not None else self.rng.random())
        t = t0 + r.uniform(0.2, rate)
        out = []
        while t < t1:
            out.append(t)
            t += rate * r.uniform(0.6, 1.4)
        return out

    def micro(self, bone, t0, t1, amp, period=1.6, axis=2, seed=0):
        r = random.Random(seed)
        t = t0
        while t <= t1:
            e = [0.0, 0.0, 0.0]
            e[axis] = r.uniform(-amp, amp)
            e[(axis + 1) % 3] = r.uniform(-amp, amp) * 0.6
            self.c.key(bone, fr(t), rot=tuple(e))
            t += period * r.uniform(0.7, 1.3)

    def tremble(self, side, t0, t1, base, amp=0.012, rate=0.07, rot=(0, 0, 0), seed=0):
        """Shaking hand: high-frequency target jitter around `base` (armature space)."""
        r = random.Random(seed)
        t = t0
        base = Vector(base)
        while t <= t1:
            j = Vector((r.uniform(-amp, amp), r.uniform(-amp, amp) * 0.7, r.uniform(-amp, amp)))
            self.hand_ik(side, t, base + j, rot)
            t += rate

    # ------------------------------------------------------------------ gait
    def _path_pt(self, pts, s):
        acc = 0.0
        for a, b in zip(pts, pts[1:]):
            d = (b - a).length
            if acc + d >= s or b is pts[-1]:
                u = min(1.0, (s - acc) / max(d, 1e-6))
                return a.lerp(b, u), (b - a).normalized()
            acc += d
        return pts[-1], (pts[-1] - pts[-2]).normalized()

    def walk(self, pts, t0, speed=1.25, step=0.62, run=False, arms=True, flight=0.0, first="L", lean=0.0, arm_hold=None, ease_in=0.3):
        """Walk/run along polyline pts (armature XY), starting at t0.  Returns end time.
        Feet are planted exactly at computed step positions; pelvis height is limited so IK always reaches."""
        pts = [Vector((p[0], p[1], 0)) for p in pts]
        total = sum((b - a).length for a, b in zip(pts, pts[1:]))
        c = self.c
        dur = total / speed
        t_step = step / speed
        swing = (0.62 if run else 0.42) * t_step * 2 / 2
        side = first
        other = {"L": "R", "R": "L"}
        # step events: (t_land, foot, pos, yaw)
        events = []
        k = 0
        s = step * 0.5
        lat = 0.095
        while s < total:
            p, d = self._path_pt(pts, min(s + step * 0.5, total))
            nx = Vector((-d.y, d.x, 0))                       # left of travel direction
            sgn = 1 if side == "L" else -1
            pos = p + nx * lat * sgn * -1
            tl = t0 + s / speed
            yaw = math.atan2(d.x, -d.y)
            events.append((tl, side, Vector((pos.x, pos.y, self.ank_rest)), yaw))
            side = other[side]
            s += step
        # closing: bring both feet together beside the final pelvis position
        pe, de = self._path_pt(pts, total)
        nxe = Vector((-de.y, de.x, 0))
        for i, sd_ in enumerate((side, other[side])):
            sgn = 1 if sd_ == "L" else -1
            posf = pe + nxe * lat * sgn * -1
            events.append((t0 + total / speed + 0.18 + i * 0.28, sd_, Vector((posf.x, posf.y, self.ank_rest)), math.atan2(de.x, -de.y)))
        dur = max(dur, events[-1][0] - t0)
        # initial/last feet
        p0, d0 = self._path_pt(pts, 0.0)
        yaw0 = math.atan2(d0.x, -d0.y)
        # start: both feet planted at the start (resting positions rotated to heading)
        for sd in "LR":
            self.foot_ik(sd, t0 - 0.001, self.foot[sd], self.yaw, 0.0)
        last = {"L": self.foot["L"].copy(), "R": self.foot["R"].copy()}
        last_t = {"L": t0, "R": t0}
        for (tl, sd, pos, yaw) in events:
            ts = max(t0, tl - swing)                           # swing starts
            if ts < last_t[sd] + 0.05:
                ts = last_t[sd] + 0.05
            lift = 0.075 if not run else 0.16
            a, b = last[sd], pos
            n = 5
            for i in range(1, n):
                u = i / n
                pz = self.ank_rest + lift * math.sin(math.pi * u) ** 1.2
                pp = a.lerp(b, smooth(u) * 0.2 + u * 0.8)
                pitch = -0.35 * math.sin(math.pi * min(1, u * 1.2)) + 0.25 * (1 - u) * (1 if run else 0)
                self.foot_ik(sd, ts + (tl - ts) * u, Vector((pp.x, pp.y, pz)), yaw, pitch)
            self.foot_ik(sd, tl, pos, yaw, 0.0)
            FOLEY.append((tl, "footstep"))
            last[sd] = pos
            last_t[sd] = tl
        # pelvis follows path with sway / bob while respecting reach
        tt = t0
        tend = t0 + dur
        step_t = 1 / 15
        base_h = self.pelvis_rest - (0.035 if not run else 0.07)
        while tt <= tend + 1e-6:
            sd_ = (tt - t0) * speed
            e = smooth(min(1.0, (tt - t0) / max(ease_in, 1e-3)))
            p, d = self._path_pt(pts, min(sd_, total))
            nx = Vector((-d.y, d.x, 0))
            ph = ((tt - t0) / (2 * t_step)) * 2 * math.pi + (0 if first == "L" else math.pi)
            sway = 0.022 * math.sin(ph) * (0.6 if run else 1.0) * e
            bob = (0.018 if not run else 0.045) * math.cos(2 * ph) * e
            hx = Vector((p.x, p.y, 0)) + nx * (-sway)
            yaw_p = math.atan2(d.x, -d.y)
            h = min(base_h + bob, self.reach_height(tt, (hx.x, hx.y), yaw_p))
            self.pel = Vector((hx.x, hx.y, h))
            self.pelvis(tt, pos=self.pel, yaw=yaw_p, pitch=lean * e + (0.05 if run else 0.0))
            tt += step_t
        # arm swing (targets are rotated into the heading frame and follow the pelvis)
        if arms:
            for sd, sgn in (("L", 1), ("R", -1)):
                t = t0
                while t <= tend + 1e-6:
                    ph = ((t - t0) / (2 * t_step)) * 2 * math.pi + (math.pi if sd == "L" else 0) + (0 if first == "L" else math.pi)
                    amp = 0.13 if not run else 0.30
                    wr = self.wrist_rest(sd) if arm_hold is None else Vector(arm_hold[sd])
                    e = smooth((t - t0) / ease_in)
                    off = Vector((0.0, -amp * math.sin(ph) * e, 0.0))
                    if run:
                        wr = wr + Vector((-0.02 * sgn, -0.12, 0.28))
                    sd_ = max(0.0, min(total, (t - t0) * speed))
                    p, d = self._path_pt(pts, sd_)
                    yw = math.atan2(d.x, -d.y)
                    v = wr + off
                    rv = Vector((v.x * math.cos(yw) - v.y * math.sin(yw), v.x * math.sin(yw) + v.y * math.cos(yw), v.z))
                    self.hand_ik(sd, t, Vector((p.x, p.y, 0)) + rv, (0, 0, yw))
                    t += step_t
        return tend

    def _follow(self, t, pts, t0, speed, total):
        s = max(0.0, min(total, (t - t0) * speed))
        p, d = self._path_pt(pts, s)
        return Vector((p.x, p.y, 0))


def _pelvis_mat(self, t, pos, mat, prev_euler=None):
    """Key the pelvis with a full rotation matrix (3x3 or Matrix)."""
    c = self.c
    self.pel = Vector(pos)
    e = mat.to_euler("XYZ", prev_euler) if prev_euler is not None else mat.to_euler("XYZ")
    c.key("pelvis", fr(t), loc=self.pel - c.restpos["pelvis"], rot=(e.x, e.y, e.z))
    return e


def _curl(self, side, t, amount, thumb=0.4, spread=0.0):
    """Close/open the hand. amount 0 = relaxed straight, 1 = fist."""
    sg = 1 if side == "L" else -1
    for i in range(4):
        for j, k in enumerate((0.75, 0.95, 0.6)):
            self.c.key(f"f{i}{j}{side}", fr(t), rot=(0, sg * amount * k * (1.0 if i != 3 else 0.9), 0))
    for j, k in enumerate((0.35, 0.5, 0.5)):
        self.c.key(f"t{j}{side}", fr(t), rot=(0, sg * thumb * amount * k * 1.6, 0))


Rigger.pelvis_matrix = _pelvis_mat
Rigger.curl = _curl
