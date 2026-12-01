"""Reusable stylised-human builder for Blender (bpy): skinned body, armature, IK, face rig.

Character facing is -Y, +Z up, character-left is +X.  The armature object never moves; the pelvis bone
and IK/gaze empties (world space) are keyed, so planted feet stay planted by construction.
Bone local axes (roll 0, vertical bones): X = +X, Y = up, Z = -Y (forward).
"""
import math
import random

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

# ----------------------------------------------------------------------------- skeleton data
# Rest pose A-pose, 1.75 m reference body. Positions are for the left (+X) side where mirrored.
def _arm(s, sh, a_up=0.31, a_lo=0.27, ang=0.46, bend=0.10):
    d1 = Vector((math.sin(ang) * s, 0, -math.cos(ang)))
    elbow = sh + d1 * a_up + Vector((0, 0.0, 0))
    d2 = Vector((math.sin(ang * 0.9) * s, -bend, -math.cos(ang * 0.9))).normalized()
    wrist = elbow + d2 * a_lo
    return elbow, wrist, d2


FINGER_SPREAD = [0.034, 0.0115, -0.0115, -0.032]      # lateral offset of knuckles across the palm
FINGER_LEN = [(0.040, 0.026, 0.021), (0.044, 0.029, 0.022), (0.041, 0.027, 0.021), (0.033, 0.021, 0.018)]


def skeleton(h=1.0, w=1.0):
    """Return dict of joint positions (Vector) for the left side keyed with suffix, plus midline."""
    S = lambda x, y, z: Vector((x * w, y, z * h))
    P = {}
    P["pelvis"] = S(0, 0, 0.955)
    P["spine"] = S(0, 0, 1.085)
    P["chest"] = S(0, 0, 1.25)
    P["neck"] = S(0, 0.0, 1.45)
    P["head"] = S(0, 0.0, 1.55)
    P["headtop"] = S(0, 0.0, 1.76)
    P["jaw"] = S(0, 0.035, 1.615)
    P["jawtip"] = S(0, -0.075, 1.575)
    for s, n in ((1, "L"), (-1, "R")):
        P["clav" + n] = S(0.035 * s, 0.0, 1.455)
        sh = S(0.205 * s, 0.0, 1.420)
        P["sh" + n] = sh
        elbow, wrist, d2 = _arm(s, sh)
        P["elbow" + n] = elbow
        P["wrist" + n] = wrist
        P["palm" + n] = wrist + d2 * 0.085
        P["hip" + n] = S(0.100 * s, 0.0, 0.915)
        P["knee" + n] = S(0.104 * s, -0.012, 0.495)
        P["ankle" + n] = S(0.100 * s, 0.012, 0.085)
        P["ball" + n] = S(0.100 * s, -0.125, 0.04)
        P["toe" + n] = S(0.100 * s, -0.200, 0.028)
        P["d2" + n] = d2
    return P


def bones_def(P):
    """List of (name, parent, head, tail)."""
    B = [("root", None, Vector((0, 0, 0)), Vector((0, 0, 0.12))),
         ("pelvis", "root", P["pelvis"], P["spine"]),
         ("spine", "pelvis", P["spine"], P["chest"]),
         ("chest", "spine", P["chest"], P["neck"]),
         ("neck", "chest", P["neck"], P["head"]),
         ("head", "neck", P["head"], P["headtop"]),
         ("jaw", "head", P["jaw"], P["jawtip"])]
    for n in "LR":
        B += [("clav" + n, "chest", P["clav" + n], P["sh" + n]),
              ("uarm" + n, "clav" + n, P["sh" + n], P["elbow" + n]),
              ("farm" + n, "uarm" + n, P["elbow" + n], P["wrist" + n]),
              ("hand" + n, "farm" + n, P["wrist" + n], P["palm" + n]),
              ("thigh" + n, "pelvis", P["hip" + n], P["knee" + n]),
              ("shin" + n, "thigh" + n, P["knee" + n], P["ankle" + n]),
              ("foot" + n, "shin" + n, P["ankle" + n], P["ball" + n]),
              ("toe" + n, "foot" + n, P["ball" + n], P["toe" + n])]
        s = 1 if n == "L" else -1
        d2 = P["d2" + n]
        lat = Vector((math.cos(0.9 * 0.46) * s, 0, math.sin(0.9 * 0.46) * 0)).normalized()
        palm = P["palm" + n]
        for i in range(4):
            base = palm + lat * (FINGER_SPREAD[i] * s)
            pos = base
            parent = "hand" + n
            for j in range(3):
                nxt = pos + d2 * FINGER_LEN[i][j]
                B.append((f"f{i}{j}{n}", parent, pos, nxt))
                parent = f"f{i}{j}{n}"
                pos = nxt
        # thumb: starts near the wrist on the inner (front-medial) side
        tb = P["wrist" + n] + d2 * 0.025 + Vector((-0.022 * s, -0.025, 0))
        pos = tb
        parent = "hand" + n
        td = (d2 + Vector((-0.55 * s, -0.55, 0))).normalized()
        for j, ln in enumerate((0.040, 0.032, 0.026)):
            nxt = pos + td * ln
            B.append((f"t{j}{n}", parent, pos, nxt))
            parent = f"t{j}{n}"
            pos = nxt
    return B


# ----------------------------------------------------------------------------- materials
def _principled(nt):
    return next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")


def material(name, color, rough=0.6, metal=0.0, sss=0.0, sheen=0.0, spec=0.35, emission=None, coat=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = _principled(m.node_tree)
    b.inputs["Base Color"].default_value = (*color[:3], 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for key, val in (("Subsurface Weight", sss), ("Sheen Weight", sheen), ("Specular IOR Level", spec),
                     ("Coat Weight", coat)):
        if key in b.inputs:
            b.inputs[key].default_value = val
    if sss > 0 and "Subsurface Radius" in b.inputs:
        b.inputs["Subsurface Radius"].default_value = (0.9, 0.35, 0.2)
        b.inputs["Subsurface Scale"].default_value = 0.012
    if emission:
        b.inputs["Emission Color"].default_value = (*emission[0][:3], 1)
        b.inputs["Emission Strength"].default_value = emission[1]
    return m


def fabric_material(name, color, rough=0.9, scale=900.0, bump=0.25):
    """Cloth: woven-ish noise bump so surfaces don't read as plastic."""
    m = material(name, color, rough, sheen=0.5)
    nt = m.node_tree
    b = _principled(nt)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = 6
    nz.inputs["Roughness"].default_value = 0.7
    bm = nt.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = bump
    bm.inputs["Distance"].default_value = 0.002
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], b.inputs["Normal"])
    # slight colour variation
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs["Fac"].default_value = 0.35
    mix.inputs["Color1"].default_value = (*color[:3], 1)
    mix.inputs["Color2"].default_value = (1, 1, 1, 1)
    nt.links.new(nz.outputs["Fac"], mix.inputs["Color2"])
    nt.links.new(mix.outputs["Color"], b.inputs["Base Color"])
    return m


def eye_material(name, iris_color):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = _principled(nt)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    def math_(op, a=None, b_=None):
        n = nt.nodes.new("ShaderNodeMath"); n.operation = op
        return n
    ux = math_("SUBTRACT"); nt.links.new(sep.outputs["X"], ux.inputs[0]); ux.inputs[1].default_value = 0.5
    uz = math_("SUBTRACT"); nt.links.new(sep.outputs["Z"], uz.inputs[0]); uz.inputs[1].default_value = 0.5
    sx = math_("POWER"); nt.links.new(ux.outputs[0], sx.inputs[0]); sx.inputs[1].default_value = 2
    sz = math_("POWER"); nt.links.new(uz.outputs[0], sz.inputs[0]); sz.inputs[1].default_value = 2
    ad = math_("ADD"); nt.links.new(sx.outputs[0], ad.inputs[0]); nt.links.new(sz.outputs[0], ad.inputs[1])
    rt = math_("SQRT"); nt.links.new(ad.outputs[0], rt.inputs[0])
    r2 = math_("MULTIPLY"); nt.links.new(rt.outputs[0], r2.inputs[0]); r2.inputs[1].default_value = 2.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.interpolation = "LINEAR"
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.0, 0.0, 0.0, 1)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.78, 0.74, 0.70, 1)
    ic = iris_color
    for pos, col in ((0.17, (0.0, 0.0, 0.0, 1)), (0.21, (ic[0] * 0.9, ic[1] * 0.9, ic[2] * 0.9, 1)),
                     (0.33, (ic[0] * 1.3, ic[1] * 1.3, ic[2] * 1.3, 1)),
                     (0.43, (ic[0] * 0.5, ic[1] * 0.5, ic[2] * 0.5, 1)), (0.47, (0.03, 0.02, 0.015, 1)),
                     (0.51, (0.78, 0.74, 0.70, 1))):
        e = cr.elements.new(pos); e.color = col
    nt.links.new(r2.outputs[0], ramp.inputs["Fac"])
    fr = math_("LESS_THAN"); nt.links.new(sep.outputs["Y"], fr.inputs[0]); fr.inputs[1].default_value = 0.5
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.inputs["Color1"].default_value = (0.78, 0.74, 0.70, 1)
    nt.links.new(fr.outputs[0], mix.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix.inputs["Color2"])
    nt.links.new(mix.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.1
    b.inputs["Coat Weight"].default_value = 1.0
    b.inputs["Coat Roughness"].default_value = 0.02
    return m


# ----------------------------------------------------------------------------- body mesh
def _seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (p - (a + ab * t)).length, t


def skin_graph(P, build=1.0, fem=0.0):
    """Vertices (pos, (rx, ry)) + edges for the skin modifier. build scales torso/limb thickness."""
    V, E = [], []

    def add(pos, r):
        V.append((Vector(pos), r))
        return len(V) - 1

    k = build
    pel = add(P["pelvis"], (0.150 * k + 0.014 * fem, 0.098 * k))
    spi = add(P["spine"], (0.136 * k - 0.010 * fem, 0.092 * k))
    che = add(P["chest"], (0.166 * k - 0.010 * fem, 0.106 * k + 0.006 * fem))
    uch = add(P["neck"] + Vector((0, 0, -0.065)), (0.176 * k - 0.014 * fem, 0.094 * k))
    nb = add(P["neck"], (0.072, 0.072))
    nt_ = add(P["head"] + Vector((0, 0.008, 0.045)), (0.064, 0.066))
    E += [(pel, spi), (spi, che), (che, uch), (uch, nb), (nb, nt_)]
    for n, s in (("L", 1), ("R", -1)):
        cl = add(P["clav" + n] + Vector((0.03 * (1 if n == "L" else -1), 0, -0.035)), (0.060, 0.062))
        E.append((uch, cl))
        sh = add(P["sh" + n], (0.056 * k, 0.056 * k))
        E.append((cl, sh))
        el = add(P["elbow" + n], (0.043 * k, 0.043 * k))
        wr = add(P["wrist" + n], (0.027, 0.020))
        E += [(sh, el), (el, wr)]
        pa = add(P["palm" + n], (0.038, 0.0125))
        E.append((wr, pa))
        d2 = P["d2" + n]
        lat = Vector((s, 0, 0))
        for i in range(4):
            pos = P["palm" + n] + lat * (FINGER_SPREAD[i] * s)
            prev = pa
            for j in range(3):
                pos = pos + d2 * FINGER_LEN[i][j]
                rad = (0.0105, 0.0095) if j == 0 else (0.0095, 0.0088) if j == 1 else (0.0088, 0.008)
                v = add(pos, rad)
                E.append((prev, v))
                prev = v
        tb = P["wrist" + n] + d2 * 0.025 + Vector((-0.022 * s, -0.025, 0))
        td = (d2 + Vector((-0.55 * s, -0.55, 0))).normalized()
        pos = tb
        prev = wr
        for j, ln in enumerate((0.040, 0.032, 0.026)):
            pos = pos + td * ln
            v = add(pos, (0.0125, 0.0115) if j < 2 else (0.011, 0.010))
            E.append((prev, v))
            prev = v
        hp = add(P["hip" + n], (0.076 * k + 0.008 * fem, 0.082 * k + 0.004 * fem))
        kn = add(P["knee" + n], (0.052 * k, 0.056 * k))
        an = add(P["ankle" + n], (0.037, 0.038))
        ba = add(P["ball" + n], (0.046, 0.030))
        to = add(P["toe" + n], (0.042, 0.024))
        E += [(pel, hp), (hp, kn), (kn, an), (an, ba), (ba, to)]
    return V, E


def build_body(name, P, build=1.0, fem=0.0, subd=2):
    V, E = skin_graph(P, build, fem)
    me = bpy.data.meshes.new(name + "_skin")
    me.from_pydata([v[0] for v in V], E, [])
    ob = bpy.data.objects.new(name + "_body", me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    # skin layer
    ob.modifiers.new("Skin", "SKIN")
    sl = me.skin_vertices[0]
    for i, (_, r) in enumerate(V):
        sl.data[i].radius = r
    sl.data[0].use_root = True
    ob.modifiers["Skin"].use_smooth_shade = True
    ob.modifiers["Skin"].branch_smoothing = 0.6
    sub = ob.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = subd
    sub.render_levels = subd
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    new = bpy.data.meshes.new_from_object(ev)
    nob = bpy.data.objects.new(name + "_mesh", new)
    bpy.context.scene.collection.objects.link(nob)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    for p in nob.data.polygons:
        p.use_smooth = True
    return nob


def compute_weights(mesh_ob, bones, sharp=3.0):
    """Distance-based skin weights to bone segments; written as vertex groups named after the bones."""
    me = mesh_ob.data
    names = [b[0] for b in bones if b[0] != "root"]
    segs = {b[0]: (b[2], b[3]) for b in bones}
    for n in names:
        mesh_ob.vertex_groups.new(name=n)
    for v in me.vertices:
        p = v.co
        ds = []
        for n in names:
            a, b = segs[n]
            d, t = _seg_dist(p, a, b)
            # thin finger bones: keep a tighter reach
            ds.append((d, n))
        ds.sort()
        top = ds[:4]
        ws = [(1.0 / (d + 0.006) ** sharp, n) for d, n in top]
        tot = sum(w for w, _ in ws)
        for w, n in ws:
            if w / tot > 0.02:
                mesh_ob.vertex_groups[n].add([v.index], w / tot, "REPLACE")
    return names


def cloth_colors(mesh_ob, bones, cuff=(0.86, 0.95), hem=(0.90, 0.98), waist=0.945, dress=False, neck_open=0.10):
    """Smooth per-vertex clothing masks: R = top, G = trousers/skirt layer, B = shoes. Remainder = skin."""
    me = mesh_ob.data
    vg = {g.index: g.name for g in mesh_ob.vertex_groups}
    seg = {b[0]: (b[2], b[3]) for b in bones}
    attr = me.color_attributes.new("cloth", "FLOAT_COLOR", "POINT")
    sst = lambda x, a, b: _ss(x, a, b)
    for v in me.vertices:
        w = {}
        for g in v.groups:
            w[vg[g.group]] = w.get(vg[g.group], 0) + g.weight
        c = v.co
        top = pants = shoes = 0.0
        r = math.hypot(c.x, c.y)
        for n, wt in w.items():
            if n.startswith(("pelvis", "spine", "chest", "clav")):
                neck = 1.0 - sst(1.46 - c.z + 0.05 * 0, -0.02, 0.0)          # above ~1.46 is neck/skin
                collar = sst(r, neck_open * 0.75, neck_open) if c.z > 1.38 else 1.0
                t_ = wt * (1.0 if c.z < 1.40 else collar * (1.0 if c.z < 1.47 else 0.0))
                if c.z < waist:
                    pants += wt * sst(waist - c.z, 0.0, 0.03)
                    t_ *= 1.0 - sst(waist - c.z, 0.0, 0.03)
                top += t_
            elif n.startswith("uarm"):
                top += wt
            elif n.startswith("farm"):
                a_, b_ = seg[n]
                t = (c - a_).dot(b_ - a_) / (b_ - a_).length_squared
                top += wt * (1.0 - sst(t, *cuff))
            elif n.startswith("thigh"):
                pants += wt
            elif n.startswith("shin"):
                a_, b_ = seg[n]
                t = (c - a_).dot(b_ - a_) / (b_ - a_).length_squared
                pants += wt * (1.0 - sst(t, *hem))
                shoes += wt * sst(t, *hem)
            elif n.startswith(("foot", "toe")):
                shoes += wt
        attr.data[v.index].color = (min(1.0, top), min(1.0, pants), min(1.0, shoes), 1.0)
    return attr


def body_material(name, skin, top, pants, shoes, sss=0.1):
    """One material blending skin / jacket / trousers / shoes by the `cloth` vertex colour."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = _principled(nt)
    at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "cloth"
    sp = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(at.outputs["Color"], sp.inputs["Color"])
    def mix(c1, c2, fac_socket, prev=None):
        mx = nt.nodes.new("ShaderNodeMixRGB")
        if prev is None:
            mx.inputs["Color1"].default_value = (*c1[:3], 1)
        else:
            nt.links.new(prev, mx.inputs["Color1"])
        mx.inputs["Color2"].default_value = (*c2[:3], 1)
        nt.links.new(fac_socket, mx.inputs["Fac"])
        return mx.outputs["Color"]
    col = mix(skin, top, sp.outputs["Red"])
    col = mix(None, pants, sp.outputs["Green"], col)
    col = mix(None, shoes, sp.outputs["Blue"], col)
    # fabric noise multiplies the cloth regions only
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 520; nz.inputs["Detail"].default_value = 5
    nt.links.new(tc.outputs["Generated"], nz.inputs["Vector"])
    bm = nt.nodes.new("ShaderNodeBump"); bm.inputs["Strength"].default_value = 0.12; bm.inputs["Distance"].default_value = 0.002
    nt.links.new(nz.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], b.inputs["Normal"])
    cloth_f = nt.nodes.new("ShaderNodeMath"); cloth_f.operation = "MAXIMUM"
    nt.links.new(sp.outputs["Red"], cloth_f.inputs[0]); nt.links.new(sp.outputs["Green"], cloth_f.inputs[1])
    rough = nt.nodes.new("ShaderNodeMath"); rough.operation = "MULTIPLY_ADD"
    nt.links.new(cloth_f.outputs[0], rough.inputs[0]); rough.inputs[1].default_value = 0.42; rough.inputs[2].default_value = 0.50
    nt.links.new(rough.outputs[0], b.inputs["Roughness"])
    nt.links.new(col, b.inputs["Base Color"])
    for key, val in (("Subsurface Weight", sss), ("Specular IOR Level", 0.3)):
        if key in b.inputs:
            b.inputs[key].default_value = val
    if "Subsurface Radius" in b.inputs:
        b.inputs["Subsurface Radius"].default_value = (0.9, 0.35, 0.2)
        b.inputs["Subsurface Scale"].default_value = 0.012
    return m


# ----------------------------------------------------------------------------- armature
def build_armature(name, bones, loc=(0, 0, 0), rot_z=0.0):
    arm = bpy.data.armatures.new(name + "_arm")
    ob = bpy.data.objects.new(name + "_rig", arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.edit_bones
    for n, parent, head, tail in bones:
        b = eb.new(n)
        b.head, b.tail = head, tail
        b.roll = 0.0
    for n, parent, head, tail in bones:
        if parent:
            eb[n].parent = eb[parent]
            eb[n].use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    ob.location = loc
    ob.rotation_euler = (0, 0, rot_z)
    return ob


# ----------------------------------------------------------------------------- face
def _ss(x, a=0.0, b=1.0):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _g(x, z, cx, cz, sx, sz):
    return math.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2))


AX, AY, AZ = 0.086, 0.096, 0.103          # head ellipsoid half-axes (m) at hs = 1
Z_EYE, Z_MOUTH = 0.004, -0.062


def head_center(P, hs=1.0):
    return Vector((0, 0.0, P["head"].z + 0.052))


def face_landmarks(P, hs=1.0):
    C = head_center(P, hs)
    f = lambda x, y, z: C + Vector((x * hs, y * hs, z * hs))
    return dict(C=C, eyeL=f(0.034, -0.082, Z_EYE), eyeR=f(-0.034, -0.082, Z_EYE),
                browL=f(0.034, -0.090, 0.042), browR=f(-0.034, -0.090, 0.042),
                mouthL=f(0.027, -0.083, Z_MOUTH), mouthR=f(-0.027, -0.083, Z_MOUTH),
                lipU=f(0, -0.095, Z_MOUTH + 0.010), cheekL=f(0.052, -0.070, -0.028), cheekR=f(-0.052, -0.070, -0.028),
                jawhinge=f(0, 0.035, -0.045))


def build_head(name, P, hs=1.0, fem=0.0, nose=1.0, brow=1.0, u=72, v=64):
    """Face mesh in WORLD rest coordinates, with split mouth. Returns (obj, info)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1.0)
    # mouth ring: ring whose (unscaled) z is closest to Z_MOUTH
    zs = sorted({round(vt.co.z, 6) for vt in bm.verts})
    zring = min(zs, key=lambda z0: abs(z0 * AZ - Z_MOUTH))
    z_m = zring * AZ
    gain_jaw = 1.0
    for vt in bm.verts:
        x0, y0, z0 = vt.co
        x, y, z = x0 * AX, y0 * AY, z0 * AZ
        # jaw taper
        taper = 1.0 + 0.04 * math.exp(-((z + 0.02) / 0.035) ** 2) - (0.20 + 0.05 * fem) * _ss(-z, 0.03, 0.103)
        x *= taper
        y *= 1.0 - 0.06 * _ss(-z, 0.03, 0.115)
        front = _ss(-y0, 0.05, 0.55)                # 0 on the back, 1 facing forward
        nx, ny, nz = x0, y0, z0
        d = 0.0
        ax_ = abs(x)
        # features (displacement along the sphere normal) - lateral symmetric via |x|
        d += 0.0065 * brow * (_g(ax_, z, 0.032, 0.040, 0.034, 0.011) + 0.7 * _g(ax_, z, 0.0, 0.036, 0.022, 0.012))
        d += -0.0075 * _g(ax_, z, 0.034, 0.008, 0.019, 0.014)
        d += 0.0075 * nose * _g(ax_, z, 0.0, 0.012, 0.009, 0.027)
        d += 0.0150 * nose * _g(ax_, z, 0.0, -0.030, 0.0105, 0.011)
        d += 0.0055 * nose * _g(ax_, z, 0.0155, -0.036, 0.0075, 0.007)
        d += 0.0042 * _g(ax_, z, 0.054, -0.012, 0.022, 0.020)
        d += -0.0030 * _g(ax_, z, 0.050, -0.052, 0.020, 0.020)
        d += (0.0055 + 0.0015 * fem) * _g(ax_, z, 0.0, z_m + 0.0078, 0.021, 0.0072)
        d += (0.0050 + 0.0015 * fem) * _g(ax_, z, 0.0, z_m - 0.0085, 0.019, 0.0068)
        d += -0.0040 * _g(ax_, z, 0.0, z_m, 0.034, 0.0022)
        d += 0.0075 * _g(ax_, z, 0.0, -0.100, 0.021, 0.016)
        d += 0.0030 * _g(ax_, z, 0.0, 0.075, 0.045, 0.025)
        d *= front
        vt.co = Vector((x + nx * d, y + ny * d, z + nz * d)) * 1.0
    # split the mouth line (front part only)
    ring_edges = [e for e in bm.edges
                  if all(abs(vt.co.z - z_m) < 1e-5 for vt in e.verts)
                  and all(vt.co.y < -0.02 and abs(vt.co.x) < 0.0255 for vt in e.verts)]
    bmesh.ops.split_edges(bm, edges=ring_edges)
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    # scale to head size and move to world
    C = head_center(P, hs)
    for vt in bm.verts:
        vt.co = vt.co * hs + C
    lm = face_landmarks(P, hs)
    z_mw = z_m * hs + C.z
    # which verts belong to the lower lip edge (after split): linked faces below the ring
    below = set()
    for vt in bm.verts:
        if abs(vt.co.z - z_mw) < 1e-5 and vt.co.y < C.y - 0.02 * hs and abs(vt.co.x) < 0.0262 * hs:
            fs = [f for f in vt.link_faces]
            if fs and all(f.calc_center_median().z < z_mw for f in fs):
                below.add(vt.index)
    # lip faces
    lip_faces = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.y < C.y - 0.03 * hs and abs(c.x - C.x) < 0.032 * hs and z_mw - 0.0095 * hs < c.z < z_mw + 0.0098 * hs:
            lip_faces.append(f.index)
    me = bpy.data.meshes.new(name + "_head")
    bm.to_mesh(me)
    attr = me.color_attributes.new("lipmask", "FLOAT_COLOR", "POINT")
    for vt in me.vertices:
        lx = abs(vt.co.x - C.x) / hs
        lz = (vt.co.z - z_mw)
        front_ = vt.co.y < C.y - 0.03 * hs
        lip = math.exp(-(lx / 0.0235) ** 4) * math.exp(-((lz / hs + 0.0003) / 0.0075) ** 2) if front_ else 0.0
        seam = math.exp(-(lx / 0.0265) ** 6) * math.exp(-((lz / hs) / 0.0014) ** 2) if front_ else 0.0
        attr.data[vt.index].color = (lip, seam, 0.0, 1.0)
    ob = bpy.data.objects.new(name + "_head", me)
    bpy.context.scene.collection.objects.link(ob)
    for pgn in me.polygons:
        pgn.use_smooth = True
    return ob, dict(z_m=z_mw, below=below, lip_faces=lip_faces, landmarks=lm, hs=hs, C=C)


FACE_BONES = ["eyeL", "eyeR", "lidUL", "lidUR", "lidLL", "lidLR", "browL", "browR", "browInL", "browInR",
              "mouthL", "mouthR", "lipU", "cheekL", "cheekR"]


def face_bone_defs(lm, hs):
    out = []
    for n in "LR":
        e = lm["eye" + n]
        out.append(("eye" + n, "head", e, e + Vector((0, -0.03 * hs, 0))))
        out.append(("lidU" + n, "head", e, e + Vector((0, 0, 0.02 * hs))))
        out.append(("lidL" + n, "head", e, e + Vector((0, 0, -0.02 * hs))))
        b = lm["brow" + n]
        out.append(("brow" + n, "head", b + Vector((0.012 * hs * (1 if n == "L" else -1), 0, 0)), b + Vector((0.012 * hs * (1 if n == "L" else -1), 0.0, 0.02 * hs))))
        out.append(("browIn" + n, "head", b + Vector((-0.020 * hs * (1 if n == "L" else -1), 0, 0)), b + Vector((-0.020 * hs * (1 if n == "L" else -1), 0.0, 0.02 * hs))))
        m = lm["mouth" + n]
        out.append(("mouth" + n, "head", m, m + Vector((0, 0, 0.015 * hs))))
        c = lm["cheek" + n]
        out.append(("cheek" + n, "head", c, c + Vector((0, 0, 0.015 * hs))))
    l = lm["lipU"]
    out.append(("lipU", "head", l, l + Vector((0, 0, 0.012 * hs))))
    return out


def head_weights(ob, info, bones_names):
    """Write head-mesh vertex groups: head, jaw and the smooth face-bone influences."""
    me = ob.data
    lm, hs, C = info["landmarks"], info["hs"], info["C"]
    z_m = info["z_m"]
    infl = {"eyeL": 0, "eyeR": 0}
    spec = {  # bone: (landmark, radius m, strength)
        "browL": (lm["browL"] + Vector((0.012 * hs, 0, 0)), 0.026 * hs, 1.0), "browR": (lm["browR"] + Vector((-0.012 * hs, 0, 0)), 0.026 * hs, 1.0),
        "browInL": (lm["browL"] + Vector((-0.022 * hs, 0, 0.0)), 0.020 * hs, 1.0), "browInR": (lm["browR"] + Vector((0.022 * hs, 0, 0.0)), 0.020 * hs, 1.0),
        "mouthL": (lm["mouthL"] + Vector((0.004, 0, 0)), 0.024 * hs, 1.0), "mouthR": (lm["mouthR"] + Vector((-0.004, 0, 0)), 0.024 * hs, 1.0),
        "cheekL": (lm["cheekL"], 0.036 * hs, 0.8), "cheekR": (lm["cheekR"], 0.036 * hs, 0.8),
        "lipU": (lm["lipU"] + Vector((0, 0, 0.001)), 0.016 * hs, 1.0),
    }
    for n in ("head", "jaw") + tuple(spec):
        ob.vertex_groups.new(name=n)
    hinge_y = lm["jawhinge"].y
    for v in me.vertices:
        p = v.co
        front = p.y < C.y + 0.02 * hs
        w = {}
        for n, (c, r, k) in spec.items():
            if not front:
                continue
            # upper-face bones must not drag the jaw region and vice-versa
            d = (p - c).length
            wt = k * math.exp(-(d / r) ** 2)
            if n.startswith(("mouth", "lipU")):
                wt *= 1.0
            if wt > 0.02:
                w[n] = wt
        # jaw: below the mouth line, in front of the hinge, fading toward the cranium
        jw = 0.0
        if v.index in info["below"]:
            jw = 1.0
        elif p.z < z_m - 0.0005 * hs:
            jw = _ss(z_m - p.z, 0.0, 0.012 * hs) * _ss(hinge_y - p.y, 0.0, 0.05 * hs) * 1.0
        # lateral fade: cheeks follow the jaw less
        jw *= 1.0 - 0.45 * _ss(abs(p.x - C.x), 0.04 * hs, 0.08 * hs)
        # mouth bones should not fight the jaw weight on the lower lip
        tot_other = sum(w.values())
        if tot_other > 1.0:
            for k_ in w:
                w[k_] /= tot_other
            tot_other = 1.0
        jw = min(jw, 1.0)
        head_w = max(0.0, 1.0 - tot_other * 0.9 - jw)
        ob.vertex_groups["head"].add([v.index], head_w, "REPLACE")
        if jw > 0.001:
            ob.vertex_groups["jaw"].add([v.index], jw, "REPLACE")
        for n, wt in w.items():
            ob.vertex_groups[n].add([v.index], wt * 0.9, "REPLACE")


def _rigid_mesh(name, bm, bone, ob_coll=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.vertex_groups.new(name=bone)
    ob.vertex_groups[bone].add(list(range(len(me.vertices))), 1.0, "REPLACE")
    for pgn in me.polygons:
        pgn.use_smooth = True
    return ob


def build_eyes(name, lm, hs, iris=(0.28, 0.17, 0.09)):
    objs = []
    mat = eye_material("eye_" + name, iris)
    for n in "LR":
        c = lm["eye" + n]
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=0.0148 * hs, calc_uvs=True)
        for vt in bm.verts:
            vt.co = Vector((vt.co.x, -vt.co.z, vt.co.y)) + c   # +Z pole -> -Y (front)
        ob = _rigid_mesh(f"{name}_eye{n}", bm, "eye" + n)
        ob.data.materials.append(mat)
        objs.append(ob)
        # lids: partial spherical shells around the eye
        for part, a0, a1, bone in (("U", 0.0, 68.0, "lidU" + n), ("L", 128.0, 180.0, "lidL" + n)):
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=24, radius=0.0164 * hs)
            keep = []
            for vt in bm.verts:
                ang = math.degrees(math.acos(max(-1, min(1, vt.co.z / (0.0164 * hs)))))
                if not (a0 - 1e-6 <= ang <= a1 + 1e-6):
                    keep.append(vt)
            bmesh.ops.delete(bm, geom=keep, context="VERTS")
            for vt in bm.verts:
                vt.co = vt.co + c
            lid = _rigid_mesh(f"{name}_lid{part}{n}", bm, bone)
            objs.append(lid)
    return objs


def build_brows(name, lm, hs, mat):
    objs = []
    C = lm["C"]
    for n, s in (("L", 1), ("R", -1)):
        b = lm["brow" + n]
        for part, x0, x1, bone in (("out", 0.0, 0.026, "brow" + n), ("in", -0.024, 0.0, "browIn" + n)):
            cu = bpy.data.curves.new(f"{name}_brow{part}{n}", "CURVE")
            cu.dimensions = "3D"
            cu.bevel_depth = 0.0042 * hs
            cu.bevel_resolution = 2
            cu.resolution_u = 4
            sp = cu.splines.new("POLY")
            segs = 7
            sp.points.add(segs)
            for i in range(segs + 1):
                t = x0 + (x1 - x0) * i / segs
                u_ = (t + 0.024) / 0.050
                arch = 0.0055 * math.sin(math.pi * min(1, max(0, u_ * 0.9 + 0.05))) - 0.0035 * u_ * u_
                x = b.x + t * s * hs
                z = b.z + arch * hs
                sq = max(0.05, 1 - (abs(x - C.x) / (AX * hs)) ** 2 - ((z - C.z) / (AZ * hs)) ** 2)
                y = C.y - AY * hs * math.sqrt(sq) - 0.0062 * hs
                sp.points[i].co = (x, y, z, 1.0)
                sp.points[i].radius = 1.0 - 0.45 * (u_ ** 1.6)
            ob = bpy.data.objects.new(f"{name}_brow{part}{n}_c", cu)
            bpy.context.scene.collection.objects.link(ob)
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            bpy.data.objects.remove(ob)
            bpy.data.curves.remove(cu)
            o2 = bpy.data.objects.new(f"{name}_brow{part}{n}", me)
            bpy.context.scene.collection.objects.link(o2)
            o2.vertex_groups.new(name=bone)
            o2.vertex_groups[bone].add(list(range(len(me.vertices))), 1.0, "REPLACE")
            for pg in me.polygons:
                pg.use_smooth = True
            o2.data.materials.append(mat)
            objs.append(o2)
    return objs


def build_mouth(name, lm, hs, info, mat_in, mat_teeth, mat_tongue):
    """Dark cavity, teeth rows (upper: head, lower: jaw) and a tongue."""
    objs = []
    z_m = info["z_m"]
    C = info["C"]
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1.0)
    for vt in bm.verts:
        vt.co = Vector((vt.co.x * 0.027, vt.co.y * 0.024, vt.co.z * 0.016)) * hs + Vector((0, C.y - 0.036 * hs, z_m - 0.002 * hs))
    cav = _rigid_mesh(name + "_mouthin", bm, "head")
    cav.data.materials.append(mat_in)
    objs.append(cav)
    for row, bone, dz, ztip in (("upper", "head", 0.0009, -0.0055), ("lower", "jaw", -0.0009, 0.0045)):
        bm = bmesh.new()
        n = 10
        for i in range(n):
            a = (i - (n - 1) / 2) / ((n - 1) / 2) * 0.62
            x = math.sin(a) * 0.021 * hs
            y = C.y - 0.0665 * hs + (1 - math.cos(a)) * 0.017 * hs
            w = 0.0033 * hs * (1.2 if abs(i - (n - 1) / 2) < 1.6 else 0.9)
            ht = 0.0058 * hs
            zc = z_m + (dz + (0.0 if row == "upper" else 0.0)) * hs
            top = zc if row == "upper" else zc
            bm_ = bmesh.ops.create_cube(bm, size=1.0)
            for vt in bm_["verts"]:
                vt.co = Vector((vt.co.x * w, vt.co.y * 0.0035 * hs, vt.co.z * ht))
                vt.co = Vector((vt.co.x * math.cos(a) - vt.co.y * math.sin(a), vt.co.x * math.sin(a) + vt.co.y * math.cos(a), vt.co.z))
                vt.co += Vector((x, y, zc + (-ht / 2 if row == "upper" else ht / 2)))
        ob = _rigid_mesh(f"{name}_teeth_{row}", bm, bone)
        ob.data.materials.append(mat_teeth)
        objs.append(ob)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1.0)
    for vt in bm.verts:
        vt.co = Vector((vt.co.x * 0.016, vt.co.y * 0.020, vt.co.z * 0.008)) * hs + Vector((0, C.y - 0.040 * hs, z_m - 0.012 * hs))
    tg = _rigid_mesh(name + "_tongue", bm, "jaw")
    tg.data.materials.append(mat_tongue)
    objs.append(tg)
    return objs


def build_ears(name, lm, hs, mat):
    objs = []
    C = lm["C"]
    for n, s in (("L", 1), ("R", -1)):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1.0)
        for vt in bm.verts:
            vt.co = Vector((vt.co.x * 0.006, vt.co.y * 0.018, vt.co.z * 0.028)) * hs + C + Vector((0.076 * s * hs, 0.004 * hs, -0.004 * hs))
        ob = _rigid_mesh(f"{name}_ear{n}", bm, "head")
        ob.data.materials.append(mat)
        objs.append(ob)
    return objs


# ----------------------------------------------------------------------------- assembled character
def _qrot(rest, euler_world):
    """Local pose quaternion for a world-axis euler delta given the bone rest 3x3 (armature space)."""
    R = Euler(euler_world, "XYZ").to_matrix()
    return (rest.inverted() @ R @ rest).to_quaternion()


class Character:
    """Holds the rig and offers world-space posing helpers (all in armature-local coordinates)."""

    def __init__(self, name, spec):
        self.name = name
        self.spec = spec
        sp = dict(h=1.0, w=1.0, build=1.0, fem=0.0, hs=1.1, skin=(0.74, 0.52, 0.42), hair="short", haircolor=(0.05, 0.03, 0.02),
                  top=(0.18, 0.2, 0.26), pants=(0.1, 0.1, 0.12), shoes=(0.04, 0.03, 0.03), iris=(0.28, 0.17, 0.09),
                  nose=1.0, brow=1.0, subd=2, loc=(0, 0, 0), rot=0.0, scale=1.0, dress=None, apron=None, hat=None, coat=None)
        sp.update(spec)
        self.sp = sp
        P = skeleton(sp["h"], sp["w"])
        self.P = P
        lm = face_landmarks(P, sp["hs"])
        self.lm = lm
        bones = bones_def(P) + face_bone_defs(lm, sp["hs"])
        # control bones
        d2 = {n: P["d2" + n] for n in "LR"}
        for n in "LR":
            bones.append(("ik_hand" + n, "root", P["wrist" + n], P["palm" + n]))
            bones.append(("ik_foot" + n, "root", P["ankle" + n], P["ball" + n]))
            s = 1 if n == "L" else -1
            bones.append(("pole_elbow" + n, "root", P["elbow" + n] + Vector((0.12 * s, 0.55, 0.0)), P["elbow" + n] + Vector((0.12 * s, 0.55, 0.05))))
            bones.append(("pole_knee" + n, "root", P["knee" + n] + Vector((0.02 * s, -0.55, 0)), P["knee" + n] + Vector((0.02 * s, -0.55, 0.05))))
        self.bones = bones
        self.body = build_body(name, P, sp["build"], sp["fem"], sp["subd"])
        names = compute_weights(self.body, [b for b in bones if not b[0].startswith(("ik_", "pole_")) and b[0] not in FACE_BONES])
        self.rig = build_armature(name, bones, loc=sp["loc"], rot_z=sp["rot"])
        self.rig.scale = (sp["scale"],) * 3
        self.head, self.hinfo = build_head(name, P, sp["hs"], sp["fem"], sp["nose"], sp["brow"])
        head_weights(self.head, self.hinfo, FACE_BONES)
        self.rest = {b.name: b.matrix_local.to_3x3() for b in self.rig.data.bones}
        self.restpos = {b.name: b.head_local.copy() for b in self.rig.data.bones}
        # materials
        skin = material(f"{name}_skin", sp["skin"], 0.48, sss=0.12, spec=0.4)
        lipc = tuple(min(1, c * 0.75 + (0.12 if i == 0 else 0.02)) for i, c in enumerate(sp["skin"]))
        lipm = material(f"{name}_lip", (lipc[0] * 0.95, lipc[1] * 0.62, lipc[2] * 0.62), 0.38, sss=0.1)
        bodym = body_material(f"{name}_body", sp["skin"], sp["top"], sp["pants"], sp["shoes"])
        self.body.data.materials.append(bodym)
        cloth_colors(self.body, [b for b in bones if not b[0].startswith(("ik_", "pole_")) and b[0] not in FACE_BONES])
        self.head.data.materials.append(self._face_material(skin, lipm))
        pass
        hair_mat = material(f"{name}_hair", sp["haircolor"], 0.42)
        self.hair_mat, self.skin_mat = hair_mat, skin
        parts = [self.body, self.head]
        parts += build_eyes(name, lm, sp["hs"], sp["iris"])
        parts += build_brows(name, lm, sp["hs"], hair_mat)
        parts += build_mouth(name, lm, sp["hs"], self.hinfo,
                             material("mouth_in", (0.06, 0.012, 0.012), 0.7),
                             material("teeth", (0.82, 0.78, 0.7), 0.3),
                             material("tongue", (0.42, 0.12, 0.12), 0.5))
        parts += build_ears(name, lm, sp["hs"], skin)
        parts += build_hair(name, lm, sp["hs"], sp["hair"], hair_mat, seed=sp.get("seed", 3))
        if sp.get("hat"):
            parts += build_hat(name, lm, sp["hs"], sp["hat"], fabric_material(f"{name}_hat", sp.get("hatcolor", (0.08, 0.07, 0.07))))
        for ob in parts:
            if ob.type == "MESH":
                for mat_name in ob.data.materials:
                    pass
        # materials on rigid meshes
        for ob in parts:
            if ob.name.endswith(("lidUL", "lidUR", "lidLL", "lidLR")):
                ob.data.materials.append(skin)
        if sp.get("dress"):
            dz = sp["dress"]
            bl = [b for b in bones if not b[0].startswith(("ik_", "pole_")) and b[0] not in FACE_BONES]
            parts.append(build_skirt(name, P, bl, dz.get("top", 0.97), dz.get("hem", 0.42), dz.get("rtop", 0.155), dz.get("rhem", 0.27),
                                     fabric_material(f"{name}_dress", dz.get("color", (0.15, 0.1, 0.1)), scale=500), seed=sp.get("seed", 3)))
        self.parts = parts
        for ob in parts:
            md = ob.modifiers.new("Armature", "ARMATURE")
            md.object = self.rig
            ob.parent = self.rig
        self.pose = self.rig.pose
        for pb in self.pose.bones:
            pb.rotation_mode = "XYZ"
        self._constraints()

    def _face_material(self, skin, lipm):
        m = skin.copy()
        m.name = self.name + "_face"
        nt = m.node_tree
        b = _principled(nt)
        at = nt.nodes.new("ShaderNodeVertexColor")
        at.layer_name = "lipmask"
        sepc = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(at.outputs["Color"], sepc.inputs["Color"])
        base = tuple(b.inputs["Base Color"].default_value)[:3]
        lipcol = lipm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value
        mix1 = nt.nodes.new("ShaderNodeMixRGB")
        mix1.inputs["Color1"].default_value = (*base, 1)
        mix1.inputs["Color2"].default_value = tuple(lipcol)
        nt.links.new(sepc.outputs["Red"], mix1.inputs["Fac"])
        mix2 = nt.nodes.new("ShaderNodeMixRGB")
        nt.links.new(mix1.outputs["Color"], mix2.inputs["Color1"])
        mix2.inputs["Color2"].default_value = (0.05, 0.015, 0.012, 1)
        nt.links.new(sepc.outputs["Green"], mix2.inputs["Fac"])
        nt.links.new(mix2.outputs["Color"], b.inputs["Base Color"])
        return m

    # -- constraints
    def _constraints(self):
        pb = self.pose.bones
        for n in "LR":
            c = pb["farm" + n].constraints.new("IK")
            c.target = self.rig
            c.subtarget = "ik_hand" + n
            c.pole_target = self.rig
            c.pole_subtarget = "pole_elbow" + n
            c.pole_angle = math.radians(-90 if n == "L" else -90)
            c.chain_count = 2
            c.use_tail = True
            cr = pb["hand" + n].constraints.new("COPY_ROTATION")
            cr.target = self.rig
            cr.subtarget = "ik_hand" + n
            cr.target_space = "WORLD"
            cr.owner_space = "WORLD"
            c = pb["shin" + n].constraints.new("IK")
            c.target = self.rig
            c.subtarget = "ik_foot" + n
            c.pole_target = self.rig
            c.pole_subtarget = "pole_knee" + n
            c.pole_angle = math.radians(-90)
            c.chain_count = 2
            c.use_tail = True
            cr = pb["foot" + n].constraints.new("COPY_ROTATION")
            cr.target = self.rig
            cr.subtarget = "ik_foot" + n
            cr.target_space = "WORLD"
            cr.owner_space = "WORLD"
        # gaze target (world empty) + eye tracking
        self.gaze = bpy.data.objects.new(self.name + "_gaze", None)
        bpy.context.scene.collection.objects.link(self.gaze)
        self.gaze.empty_display_size = 0.05
        self.gaze.location = self.rig.matrix_world @ (self.lm["C"] + Vector((0, -2.0, 0)))
        for n in "LR":
            c = pb["eye" + n].constraints.new("DAMPED_TRACK")
            c.target = self.gaze
            c.track_axis = "TRACK_Y"
            c.influence = 1.0

    # -- pose helpers: world-space deltas in armature space
    def loc(self, bone, vec):
        pb = self.pose.bones[bone]
        pb.location = self.rest[bone].inverted() @ Vector(vec)

    def rot(self, bone, euler):
        pb = self.pose.bones[bone]
        pb.rotation_euler = _qrot(self.rest[bone], euler).to_euler("XYZ")

    def key(self, bone, frame, loc=None, rot=None):
        pb = self.pose.bones[bone]
        if loc is not None:
            self.loc(bone, loc)
            pb.keyframe_insert("location", frame=frame, group=bone)
        if rot is not None:
            self.rot(bone, rot)
            pb.keyframe_insert("rotation_euler", frame=frame, group=bone)

    def target(self, bone, frame, pos):
        """Key an IK control bone so its HEAD sits at armature-space position pos."""
        self.key(bone, frame, loc=Vector(pos) - self.restpos[bone])

    def world(self, p):
        return self.rig.matrix_world @ Vector(p)


# ----------------------------------------------------------------------------- hair & headwear
def _noise(seed, x, y, z):
    return math.sin(x * 61.3 + seed) * math.cos(y * 47.1 - seed * 1.7) * 0.5 + math.sin(z * 53.7 + x * 29.0 + seed * 2.3) * 0.5


def build_hair(name, lm, hs, style, mat, seed=3):
    """Hair as displaced shell(s) rigidly bound to the head bone. style: short|quiff|bun|long|bald|wisp."""
    if style in (None, "bald"):
        return []
    C = lm["C"]
    objs = []
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=56, v_segments=40, radius=1.0)
    drop = []
    for vt in bm.verts:
        x0, y0, z0 = vt.co
        if style == "long":
            thr = 0.50 + 0.12 * (-y0) if y0 < 0 else 0.10 - 1.1 * y0
        elif style == "bun":
            thr = 0.50 + 0.10 * (-y0) if y0 < 0 else 0.20 - 0.55 * y0
        elif style == "wisp":
            thr = 0.60 + 0.10 * (-y0) if y0 < 0 else 0.35 - 0.5 * y0
        else:
            thr = 0.40 + 0.14 * (-y0) if y0 < 0 else 0.10 - 0.70 * y0
        thr += 0.02 * abs(x0) * (1 if y0 < 0 else 0)          # sideburn line
        if z0 < thr:
            drop.append(vt)
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    for vt in bm.verts:
        x0, y0, z0 = vt.co
        k = 1.06 + 0.022 * _noise(seed, x0, y0, z0)
        if style == "quiff":
            k += 0.05 * max(0.0, z0 - 0.45) * (1.0 if y0 < 0.2 else 0.4)
            k += 0.075 * math.exp(-((x0 - 0.1) ** 2 / 0.08 + (y0 + 0.55) ** 2 / 0.07 + (z0 - 0.82) ** 2 / 0.05))
        elif style == "short":
            k += 0.03 * max(0.0, z0 - 0.6)
        elif style == "bun":
            k += 0.012
        co = Vector((x0 * AX * k, y0 * AY * k, z0 * AZ * k))
        if style == "long" and z0 < 0.1 and y0 > -0.1:
            co.z -= (0.12 - z0) * 0.30
            co.x *= 1.06
            co.y *= 1.04
        vt.co = co * hs + C
    objs.append(_rigid_mesh(name + "_hair", bm, "head"))
    objs[0].data.materials.append(mat)
    if style == "bun":
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=1.0)
        for vt in bm.verts:
            vt.co = Vector((vt.co.x * 0.045, vt.co.y * 0.040, vt.co.z * 0.036)) * hs + C + Vector((0, 0.085 * hs, 0.045 * hs))
        b = _rigid_mesh(name + "_bun", bm, "head")
        b.data.materials.append(mat)
        objs.append(b)
    return objs


def build_hat(name, lm, hs, kind, mat):
    C = lm["C"]
    bm = bmesh.new()
    if kind == "flat":                       # flat cap
        bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=14, radius=1.0)
        for vt in list(bm.verts):
            pass
        dr = [v for v in bm.verts if v.co.z < 0.1]
        bmesh.ops.delete(bm, geom=dr, context="VERTS")
        for vt in bm.verts:
            vt.co = Vector((vt.co.x * AX * 1.12, vt.co.y * AY * 1.14 - 0.01 * (1 if vt.co.y < 0 else 0), vt.co.z * 0.060)) * hs + C + Vector((0, -0.002, 0.075 * hs))
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=1.0)
        for vt in bm2.verts:
            vt.co = Vector((vt.co.x * 0.12, vt.co.y * 0.075, vt.co.z * 0.006)) * hs + C + Vector((0, -0.105 * hs, 0.070 * hs))
        bm2.to_mesh(bpy.data.meshes.new("tmp"))
        tmp = bpy.data.meshes.new("brimtmp")
        bm2.to_mesh(tmp); bm2.free()
        bm.from_mesh(tmp)
    elif kind == "bowler":
        bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=1.0)
        dr = [v for v in bm.verts if v.co.z < 0.0]
        bmesh.ops.delete(bm, geom=dr, context="VERTS")
        for vt in bm.verts:
            vt.co = Vector((vt.co.x * 0.088, vt.co.y * 0.102, vt.co.z * 0.075)) * hs + C + Vector((0, 0, 0.060 * hs))
        bmesh.ops.create_cone(bm, segments=32, radius1=0.135 * hs, radius2=0.108 * hs, depth=0.008 * hs, matrix=Matrix.Translation(C + Vector((0, 0, 0.056 * hs))))
    elif kind == "scarf":                    # headscarf: hair-shell style cap with a knot at the chin side
        bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)
        dr = []
        for vt in bm.verts:
            x0, y0, z0 = vt.co
            thr = (0.34 + 0.18 * (-y0)) if y0 < 0 else (-0.35 - 0.55 * y0)
            thr += 0.06 * abs(x0) * (1 if y0 < 0 else 0)
            if z0 < thr:
                dr.append(vt)
        bmesh.ops.delete(bm, geom=dr, context="VERTS")
        for vt in bm.verts:
            x0, y0, z0 = vt.co
            k = 1.115 + 0.02 * math.sin(x0 * 9 + z0 * 7)
            vt.co = Vector((x0 * AX * k, y0 * AY * k + (0.012 if y0 > 0 else 0), z0 * AZ * k)) * hs + C + Vector((0, 0.0, 0.0))
    ob = _rigid_mesh(name + "_hat", bm, "head")
    ob.data.materials.append(mat)
    return [ob]


def _fb(self, name, frame, loc=None, rot=None):
    self.key(name, frame, loc=loc, rot=rot)


def set_face(self, frame, blink=0.0, lids=0.0, jaw=0.0, smile=0.0, pucker=0.0, wide=0.0, brow=0.0, browin=0.0, brow_down=0.0,
             lipu=0.0, cheek=0.0, asym=0.0):
    """Key the whole face for one frame. All parameters roughly -1..1. lids>0 widens, <0 squints; blink 1 = closed."""
    hs = self.sp["hs"]
    for n, s in (("L", 1), ("R", -1)):
        asy = 1.0 + asym * s
        up = 0.85 * blink - 0.28 * lids * (1 - blink)
        lo = -0.42 * blink + 0.0 * lids + (0.18 * -min(0, lids))
        self.key("lidU" + n, frame, rot=(up, 0, 0))
        self.key("lidL" + n, frame, rot=(lo, 0, 0))
        bz = (0.011 * brow - 0.0075 * brow_down) * hs
        self.key("brow" + n, frame, loc=(0, 0, bz * asy + 0.0), rot=(0, 0, 0.30 * s * (-browin * 0.2 + brow_down * 0.5)))
        self.key("browIn" + n, frame, loc=(0, 0, (0.012 * browin + 0.011 * brow - 0.009 * brow_down) * hs * asy))
        self.key("mouth" + n, frame, loc=(s * (0.0065 * smile * 1.0 + 0.0045 * wide - 0.010 * pucker) * hs, -0.006 * pucker * hs - 0.002 * smile * hs,
                                              (0.0075 * smile) * hs * (1.0 if smile >= 0 else 1.0)))
        self.key("cheek" + n, frame, loc=(0, -0.002 * cheek * hs, (0.006 * cheek + 0.004 * smile) * hs))
    self.key("lipU", frame, loc=(0, -0.002 * pucker * hs, 0.004 * lipu * hs + 0.002 * jaw * hs))
    self.key("jaw", frame, rot=(0.30 * jaw, 0, 0))


Character.set_face = set_face


def build_skirt(name, P, bones_list, z_top, z_hem, r_top, r_hem, mat, folds=14, seed=2, open_front=0.0):
    """Skirt / long coat skirt: revolved shell with fold noise, skinned to pelvis & legs."""
    bm = bmesh.new()
    nu, nv = 48, 14
    rows = []
    for j in range(nv + 1):
        t = j / nv
        z = z_top + (z_hem - z_top) * t
        r = r_top + (r_hem - r_top) * (t ** 1.3)
        ring = []
        for i in range(nu):
            a = 2 * math.pi * i / nu
            fold = 1.0 + 0.018 * t * math.sin(a * folds + seed) + 0.01 * t * math.sin(a * 5 + seed * 2)
            rx, ry = r * fold, r * fold * 0.72
            ring.append(bm.verts.new((math.sin(a) * rx, -math.cos(a) * ry + 0.005, z)))
        rows.append(ring)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((rows[j][i], rows[j][(i + 1) % nu], rows[j + 1][(i + 1) % nu], rows[j + 1][i]))
    me = bpy.data.meshes.new(name + "_skirt")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name + "_skirt", me)
    bpy.context.scene.collection.objects.link(ob)
    sol = ob.modifiers.new("Solid", "SOLIDIFY")
    sol.thickness = 0.008
    sol.offset = 0.0
    for pg in me.polygons:
        pg.use_smooth = True
    ob.data.materials.append(mat)
    compute_weights(ob, bones_list, sharp=2.0)
    return ob
