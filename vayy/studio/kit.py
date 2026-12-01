"""Environment kit for story scenes: procedural, original geometry and materials (no external assets)."""
import math
import random

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

from humanoid import material, _principled


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mesh_obj(name, bm, mat=None, smooth=True, loc=(0, 0, 0), rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    link(ob)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if mat is not None:
        me.materials.append(mat)
    ob.location = loc
    ob.rotation_euler = rot
    return ob


def noise_mat(name, color, rough=0.8, scale=6.0, bump=0.3, detail=8.0, color2=None, vor=False, strength=0.5):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = material(name, color, rough)
    nt = m.node_tree
    b = _principled(nt)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = detail
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    bm = nt.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = bump
    bm.inputs["Distance"].default_value = 0.05
    nt.links.new(nz.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], b.inputs["Normal"])
    if color2:
        mix = nt.nodes.new("ShaderNodeMixRGB")
        mix.inputs["Color1"].default_value = (*color[:3], 1)
        mix.inputs["Color2"].default_value = (*color2[:3], 1)
        nz2 = nt.nodes.new("ShaderNodeTexNoise")
        nz2.inputs["Scale"].default_value = scale * 0.37
        nz2.inputs["Detail"].default_value = 3
        nt.links.new(tc.outputs["Object"], nz2.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeMath")
        ramp.operation = "MULTIPLY"
        ramp.inputs[1].default_value = 1.6 * strength
        nt.links.new(nz2.outputs["Fac"], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], mix.inputs["Fac"])
        nt.links.new(mix.outputs["Color"], b.inputs["Base Color"])
    return m


def emissive(name, color, strength):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = _principled(m.node_tree)
    b.inputs["Base Color"].default_value = (*color[:3], 1)
    b.inputs["Emission Color"].default_value = (*color[:3], 1)
    b.inputs["Emission Strength"].default_value = strength
    return m


def box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = mesh_obj(name, bm, mat, smooth=False, loc=loc, rot=rot)
    if bevel:
        md = ob.modifiers.new("Bevel", "BEVEL")
        md.width = bevel
        md.segments = 2
    return ob


def cyl(name, r0, r1, h, loc, mat, rot=(0, 0, 0), seg=20, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, segments=seg, radius1=r0, radius2=r1, depth=h)
    return mesh_obj(name, bm, mat, smooth=smooth, loc=loc, rot=rot)


def ground(size, mat, loc=(0, 0, 0), sub=0):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=2, y_segments=2, size=size / 2)
    ob = mesh_obj("ground", bm, mat, smooth=True, loc=loc)
    return ob


def stone(name, loc, rot_z, h, w, mat, text=None, tilt=0.0, seed=1, text_mat=None, kind="arch"):
    rng = random.Random(seed)
    bm = bmesh.new()
    d = 0.09
    if kind == "arch":
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            v.co = Vector((v.co.x * w, v.co.y * d, (v.co.z + 0.5) * (h - w * 0.5)))
        segs = 18
        top = []
        for i in range(segs + 1):
            a = math.pi * i / segs
            top.append((math.cos(a) * w / 2, math.sin(a) * w / 2 + (h - w * 0.5)))
        verts_f, verts_b = [], []
        for x, z in top:
            verts_f.append(bm.verts.new((x, -d / 2, z)))
            verts_b.append(bm.verts.new((x, d / 2, z)))
        for i in range(segs):
            bm.faces.new((verts_f[i], verts_f[i + 1], verts_b[i + 1], verts_b[i]))
        bm.faces.new(verts_f)
        bm.faces.new(list(reversed(verts_b)))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:   # cross-free slab
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            v.co = Vector((v.co.x * w, v.co.y * d, (v.co.z + 0.5) * h))
    ob = mesh_obj(name, bm, mat, smooth=False, loc=loc, rot=(tilt, rng.uniform(-0.04, 0.04), rot_z))
    md = ob.modifiers.new("Bevel", "BEVEL")
    md.width = 0.012
    md.segments = 2
    dsp = ob.modifiers.new("Disp", "DISPLACE")
    tex = bpy.data.textures.new(name + "_t", "CLOUDS")
    tex.noise_scale = 0.12
    dsp.texture = tex
    dsp.strength = 0.012
    sub = ob.modifiers.new("Sub", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 2
    out = [ob]
    if text:
        for i, (line, size, z) in enumerate(text):
            cu = bpy.data.curves.new(f"{name}_txt{i}", "FONT")
            cu.body = line
            cu.size = size
            cu.extrude = 0.004
            cu.align_x = "CENTER"
            cu.bevel_depth = 0.0008
            to = bpy.data.objects.new(f"{name}_txt{i}", cu)
            link(to)
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(to.evaluated_get(dg))
            bpy.data.objects.remove(to)
            bpy.data.curves.remove(cu)
            t2 = bpy.data.objects.new(f"{name}_t{i}", me)
            link(t2)
            me.materials.append(text_mat or mat)
            t2.rotation_euler = (math.pi / 2, 0, 0)
            t2.location = (0, -d / 2 - 0.002, z)
            t2.parent = ob
            out.append(t2)
    return out


def tree(name, loc, h, mat, seed=1, leaves=False):
    rng = random.Random(seed)
    objs = []

    def branch(p0, d, length, r, depth):
        d = d.normalized()
        p1 = p0 + d * length
        c = cyl(f"{name}_b", r, r * 0.62, length, (p0 + p1) / 2, mat, seg=7)
        c.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        objs.append(c)
        if depth <= 0:
            return
        n = 2 if depth > 1 else rng.choice([1, 2])
        for _ in range(n):
            nd = d + Vector((rng.uniform(-0.8, 0.8), rng.uniform(-0.8, 0.8), rng.uniform(0.0, 0.5)))
            branch(p1, nd, length * rng.uniform(0.62, 0.8), r * 0.62, depth - 1)

    branch(Vector(loc), Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 1)), h * 0.34, h * 0.022, 4)
    return objs


def house(name, loc, w, d, h, rot_z, wall, roof, lit, seed=1, win_mat=None, floors=2):
    rng = random.Random(seed)
    objs = []
    objs.append(box(name + "_wall", (w, d, h), (0, 0, h / 2), wall, bevel=0.02))
    # gable roof prism
    bm = bmesh.new()
    rh = w * 0.34
    pts = [(-w / 2 - 0.25, -d / 2 - 0.3, h), (w / 2 + 0.25, -d / 2 - 0.3, h), (0, -d / 2 - 0.3, h + rh)]
    pts2 = [(x, d / 2 + 0.3, z) for x, _, z in pts]
    v0 = [bm.verts.new(p) for p in pts]
    v1 = [bm.verts.new(p) for p in pts2]
    bm.faces.new(v0)
    bm.faces.new(list(reversed(v1)))
    for i in range(3):
        j = (i + 1) % 3
        bm.faces.new((v0[i], v0[j], v1[j], v1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    objs.append(mesh_obj(name + "_roof", bm, roof, smooth=False))
    # windows (front, -Y side)
    ww, wh = 0.55, 0.8
    cols = max(2, int(w // 1.5))
    for f in range(floors):
        z = 0.55 + f * (h / floors) + h / floors * 0.15
        for i in range(cols):
            x = -w / 2 + (i + 0.5) * w / cols
            on = lit and rng.random() < 0.6
            mat = (win_mat if on else None) or noise_mat("win_dark", (0.01, 0.012, 0.016), 0.2)
            if on:
                mat = emissive(f"win_{name}_{f}_{i}", (1.0, 0.65 + rng.uniform(-0.1, 0.1), 0.3), 5 + rng.uniform(0, 3))
            objs.append(box(f"{name}_win", (ww, 0.06, wh), (x, -d / 2 - 0.01, z + wh / 2), mat))
            objs.append(box(f"{name}_wfr", (ww + 0.12, 0.05, 0.06), (x, -d / 2 - 0.035, z + wh + 0.03), noise_mat("trim", (0.12, 0.1, 0.08), 0.9)))
    for ob in objs:
        ob.parent = None
    root = bpy.data.objects.new(name, None)
    link(root)
    for ob in objs:
        ob.parent = root
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    return root


def candle(name, loc, h=0.12, r=0.011, flame_mat=None, light_energy=40.0, seed=1, color=(1.0, 0.62, 0.3), with_light=True, fps=30, frames=300, gutter=1.0):
    wax = noise_mat("wax", (0.82, 0.74, 0.55), 0.55, scale=40, bump=0.1)
    c = cyl(name + "_wax", r, r * 0.95, h, (loc[0], loc[1], loc[2] + h / 2), wax, seg=14)
    fm = flame_mat or emissive("flame", color, 30.0)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=10, radius=1.0)
    for v in bm.verts:
        z = v.co.z
        taper = 0.5 + 0.5 * (1 - (z + 1) / 2)
        v.co = Vector((v.co.x * 0.0075 * (1 - 0.35 * max(0, z)), v.co.y * 0.0075 * (1 - 0.35 * max(0, z)), (z + 1) * 0.019))
    fl = mesh_obj(name + "_flame", bm, fm, loc=(loc[0], loc[1], loc[2] + h + 0.002))
    rng = random.Random(seed)
    for f in range(1, frames + 1, 3):
        s = 1.0 + rng.uniform(-0.12, 0.14)
        fl.scale = (s * (1 + rng.uniform(-0.05, 0.05)), s * (1 + rng.uniform(-0.05, 0.05)), s * 1.08)
        fl.rotation_euler = (rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), 0)
        fl.keyframe_insert("scale", frame=f)
        fl.keyframe_insert("rotation_euler", frame=f)
    out = [c, fl]
    if with_light:
        bpy.ops.object.light_add(type="POINT", location=(loc[0], loc[1], loc[2] + h + 0.02))
        L = bpy.context.object
        L.name = name + "_light"
        L.data.shadow_soft_size = 0.012
        L.data.color = color
        base = light_energy
        for f in range(1, frames + 1, 2):
            L.data.energy = base * (1 + rng.uniform(-0.16, 0.16)) * gutter
            L.data.keyframe_insert("energy", frame=f)
        out.append(L)
    return out


def curtain(name, loc, w, h, mat, folds=7, side=1):
    bm = bmesh.new()
    nx, nz = 40, 8
    rows = []
    for j in range(nz + 1):
        row = []
        for i in range(nx + 1):
            x = side * w * i / nx
            y = 0.04 * math.sin(i / nx * math.pi * folds) * (0.6 + 0.4 * j / nz)
            z = h * (1 - j / nz)
            row.append(bm.verts.new((x, y, z - h)))
        rows.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    ob = mesh_obj(name, bm, mat, smooth=True, loc=loc)
    ob.modifiers.new("Sol", "SOLIDIFY").thickness = 0.01
    return ob


def bed(name, loc, rot_z, mats, length=2.0, width=1.0):
    """Frame + mattress + pillow + blanket (blanket is a draped subdivided slab). Returns dict of parts."""
    parts = {}
    frame = noise_mat("bedwood", (0.07, 0.04, 0.025), 0.55, scale=14, bump=0.2)
    parts["frame"] = box(name + "_frame", (length + 0.1, width + 0.1, 0.28), (0, 0, 0.30), frame, bevel=0.015)
    parts["head"] = box(name + "_headboard", (0.07, width + 0.1, 0.95), (-length / 2 - 0.02, 0, 0.62), frame, bevel=0.02)
    parts["foot"] = box(name + "_footboard", (0.06, width + 0.1, 0.5), (length / 2 + 0.02, 0, 0.45), frame, bevel=0.02)
    mt = box(name + "_mattress", (length, width, 0.20), (0, 0, 0.54), mats["sheet"], bevel=0.05)
    parts["mattress"] = mt
    sub = mt.modifiers.new("Sub", "SUBSURF"); sub.levels = 1; sub.render_levels = 2
    pl = box(name + "_pillow", (0.52, 0.42, 0.14), (-length / 2 + 0.38, 0, 0.68), mats["pillow"], bevel=0.06)
    s2 = pl.modifiers.new("Sub", "SUBSURF"); s2.levels = 2; s2.render_levels = 2
    parts["pillow"] = pl
    for ob in parts.values():
        pass
    return parts


def blanket(name, loc, size, mat, seed=3):
    bm = bmesh.new()
    nx, ny = 36, 22
    rng = random.Random(seed)
    rows = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            x = (i / nx - 0.5) * size[0]
            y = (j / ny - 0.5) * size[1]
            sag = -0.16 * max(0.0, (abs(y) / (size[1] / 2)) ** 3)
            wr = 0.012 * math.sin(i * 0.9 + j * 0.4 + seed) + 0.01 * math.sin(i * 0.33 - j * 0.7)
            row.append(bm.verts.new((x, y, sag + wr)))
        rows.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    ob = mesh_obj(name, bm, mat, smooth=True, loc=loc)
    ob.modifiers.new("Sol", "SOLIDIFY").thickness = 0.03
    return ob


def photo(name, size, loc, tex_path, rot=(0, 0, 0), border=0.03):
    """Old photograph: card with a printed image plane; edges worn."""
    w, h = size
    card_m = noise_mat(name + "_card", (0.62, 0.55, 0.42), 0.85, scale=60, bump=0.4)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * (w + border * 2), v.co.y * 0.0035, v.co.z * (h + border * 2)))
    card = mesh_obj(name + "_card", bm, card_m, smooth=False, loc=loc, rot=rot)
    md = card.modifiers.new("Bevel", "BEVEL"); md.width = 0.0012; md.segments = 1
    pm = bpy.data.materials.new(name + "_print")
    pm.use_nodes = True
    nt = pm.node_tree
    b = _principled(nt)
    img = bpy.data.images.load(tex_path)
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = img
    tx.interpolation = "Cubic"
    nt.links.new(tx.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.35
    if "Specular IOR Level" in b.inputs:
        b.inputs["Specular IOR Level"].default_value = 0.6
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    for v in bm.verts:
        v.co = Vector((v.co.x * 2 * w, 0.0, v.co.y * 2 * h))
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = ((l.vert.co.x / w + 1) / 2, (l.vert.co.z / h + 1) / 2)
    pr = mesh_obj(name + "_print", bm, pm, smooth=False, loc=(0, -0.0021, 0))
    pr.rotation_euler = (math.pi / 2 * 0, 0, 0)
    pr.parent = card
    return card, pr
