"""Pass A: markasız PBR telefon, stüdyo, animasyon. Blender 4.2 (bpy) ile çalışır.

Kullanım:
  blender -b --python blender_phone.py -- OUT_DIR START END [SAMPLES] [RESX RESY]
Birim: 1 BU = 1 cm. Telefon dünya Z ekseni yukarı, ekran -Y'ye (kameraya) bakar.
Ekran dokusu: .cache/fabrikator-reklam/screen/s_%04d.jpg (kare numarası = sahne karesi).
"""
import sys, math, bmesh, bpy
from mathutils import Vector

sys.path.insert(0, "/home/user/vayymatik/scripts/fabrikator_ad")
from timeline import FPS, SEGMENTS  # noqa: E402

argv = [a for a in sys.argv[sys.argv.index("--") + 1:] if not a.startswith("--")]
OUT = argv[0]
F0, F1 = int(argv[1]), int(argv[2])
SAMPLES = int(argv[3]) if len(argv) > 3 else 64
RESX = int(argv[4]) if len(argv) > 4 else 1280
RESY = int(argv[5]) if len(argv) > 5 else 720
SCREEN_DIR = "/home/user/vayymatik/.cache/fabrikator-reklam/screen/"

PW, PH, PT = 7.76, 16.3, 0.83   # gövde
PR = 1.25                        # plan köşe yarıçapı
DW, DH, DR = 7.30, 15.86, 1.02   # ekran (doku oranı 1080x2346)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = FPS


def rrect(w, h, r, seg=14):
    pts = []
    for cx, cy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def mesh_from_poly(name, pts, z, extrude=0.0, uv=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, y in pts]
    f = bm.faces.new(vs)
    if extrude:
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        vv = [v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=vv, vec=(0, 0, extrude))
    if uv:
        uvl = bm.loops.layers.uv.new("UV")
        for fc in bm.faces:
            for lp in fc.loops:
                x, y = lp.vert.co.x, lp.vert.co.y
                lp[uvl].uv = (x / uv[0] + 0.5, y / uv[1] + 0.5)
    bm.normal_update()
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


def mat(name, base=(0.8, 0.8, 0.8, 1), metal=0.0, rough=0.5, coat=0.0, emission=None, estr=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = base
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    if emission is not None:
        b.inputs["Emission Color"].default_value = emission
        b.inputs["Emission Strength"].default_value = estr
    return m


root = bpy.data.objects.new("phone_anim", None); sc.collection.objects.link(root)
tilt = bpy.data.objects.new("phone_root", None); sc.collection.objects.link(tilt)
tilt.parent = root; tilt.rotation_euler = (math.radians(90), 0, 0)

ti = mat("titanium", (0.46, 0.45, 0.43, 1), metal=1.0, rough=0.32)
glass_black = mat("bezel", (0.004, 0.004, 0.005, 1), rough=0.03, coat=1.0)
backglass = mat("back", (0.09, 0.09, 0.1, 1), rough=0.38, coat=0.3)
lensm = mat("lens", (0.0, 0.0, 0.0, 1), rough=0.02, coat=1.0)

body = mesh_from_poly("body", rrect(PW, PH, PR), -PT / 2, PT)
bev = body.modifiers.new("bev", "BEVEL"); bev.width = 0.2; bev.segments = 6; bev.limit_method = "ANGLE"
body.data.materials.append(ti)
body.parent = tilt
bpy.context.view_layer.objects.active = body
for p in body.data.polygons: p.use_smooth = True

front = mesh_from_poly("bezel", rrect(PW - 0.12, PH - 0.12, PR - 0.06), PT / 2 + 0.004)
front.data.materials.append(glass_black); front.parent = tilt

# Ekran: görüntü dizisi, emisyon + hafif cam yansıması.
screen = mesh_from_poly("screen", rrect(DW, DH, DR), PT / 2 + 0.008, uv=(DW, DH))
sm = bpy.data.materials.new("screen"); sm.use_nodes = True
nt = sm.node_tree; b = nt.nodes["Principled BSDF"]
img = bpy.data.images.load(SCREEN_DIR + "s_%04d.jpg" % round(SEGMENTS[0][0] * FPS))
img.source = "SEQUENCE"
tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
tex.image_user.frame_start = round(SEGMENTS[0][0] * FPS)
tex.image_user.frame_duration = round((SEGMENTS[-1][1] - SEGMENTS[0][0]) * FPS)
tex.image_user.frame_offset = round(SEGMENTS[0][0] * FPS) - 1  # dosya no = kare no
tex.image_user.use_cyclic = False
tex.image_user.use_auto_refresh = True
tex.interpolation = "Cubic"
img.colorspace_settings.name = "sRGB"
nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
b.inputs["Base Color"].default_value = (0, 0, 0, 1)
b.inputs["Emission Strength"].default_value = 1.15
b.inputs["Roughness"].default_value = 0.06
b.inputs["Coat Weight"].default_value = 0.0
b.inputs["Specular IOR Level"].default_value = 0.12
screen.data.materials.append(sm); screen.parent = tilt

# Arka cam + kamera çıkıntısı (markasız, genel).
back = mesh_from_poly("backglass", rrect(PW - 0.12, PH - 0.12, PR - 0.06), -PT / 2 - 0.004)
back.data.materials.append(backglass); back.parent = tilt
bump = mesh_from_poly("bump", rrect(3.7, 3.7, 0.95, 10), -PT / 2 - 0.004, -0.16)
bump.location = (-PW / 2 + 2.35, PH / 2 - 2.35, 0)
bump.data.materials.append(backglass); bump.parent = tilt
for i, (lx, ly) in enumerate(((-0.82, 0.82), (-0.82, -0.82), (0.82, 0.0))):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.62, depth=0.18, location=(0, 0, 0))
    c = bpy.context.object; c.parent = bump
    c.location = (lx, ly, -0.28)
    c.data.materials.append(lensm)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.64, minor_radius=0.07, location=(0, 0, 0))
    t = bpy.context.object; t.parent = bump; t.location = (lx, ly, -0.36)
    t.data.materials.append(ti)
    for pl in (c, t):
        for p in pl.data.polygons: p.use_smooth = True
# Yan düğmeler.
for (sx, y, hh) in ((1, 3.0, 2.2), (-1, 3.4, 1.4), (-1, 1.2, 1.4), (-1, 5.0, 0.0)):
    if hh == 0: continue
    bpy.ops.mesh.primitive_cube_add(size=1, location=(sx * (PW / 2 + 0.03), y, 0))
    bt = bpy.context.object; bt.scale = (0.1, hh, 0.35); bt.parent = tilt
    bt.data.materials.append(ti)

# Stüdyo: beyaz-mavi gradyan dünya, yer, ışıklar.
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
wn = w.node_tree.nodes; wl = w.node_tree.links
bg = wn["Background"]
tc = wn.new("ShaderNodeTexCoord"); gr = wn.new("ShaderNodeTexGradient"); cr = wn.new("ShaderNodeValToRGB")
mp = wn.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value = (math.radians(90), 0, 0)
wl.new(tc.outputs["Generated"], mp.inputs["Vector"])
wl.new(mp.outputs["Vector"], gr.inputs["Vector"]); wl.new(gr.outputs["Fac"], cr.inputs["Fac"]); wl.new(cr.outputs["Color"], bg.inputs["Color"])
cr.color_ramp.elements[0].color = (0.40, 0.58, 0.95, 1); cr.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1)
bg.inputs["Strength"].default_value = 1.1

bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, -11.5))
floor = bpy.context.object
floor.data.materials.append(mat("floor", (0.92, 0.94, 0.98, 1), rough=0.28, coat=0.0))


def area(name, loc, size, energy, color=(1, 1, 1)):
    bpy.ops.object.light_add(type="AREA", location=loc)
    l = bpy.context.object; l.name = name
    l.data.size = size; l.data.energy = energy; l.data.color = color
    d = Vector((0, 0, 0)) - Vector(loc)
    l.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return l


area("key", (-45, -60, 55), 55, 90000)
area("rim", (60, -30, 30), 35, 40000, (0.75, 0.85, 1.0))
area("top", (0, -20, 90), 70, 30000)


# Uçan arayüz kartları (gerçek oyun kayıt kırpmaları).
CARD_DIR = "/home/user/vayymatik/.cache/fabrikator-reklam/cards/"


def card(name, w, loc, rot, t_in, t_out):
    im = bpy.data.images.load(CARD_DIR + name + ".png")
    h = w * im.size[1] / im.size[0]
    bpy.ops.mesh.primitive_plane_add(size=1)
    c = bpy.context.object; c.name = "card_" + name
    c.scale = (w, h, 1)
    c.rotation_euler = (math.radians(90), 0, 0)
    m = bpy.data.materials.new("card_" + name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = im; tx.interpolation = "Cubic"
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Strength"].default_value = 1.05
    tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mx = nt.nodes.new("ShaderNodeMixShader")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tx.outputs["Color"], em.inputs["Color"]); nt.links.new(tx.outputs["Alpha"], mx.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], mx.inputs[1]); nt.links.new(em.outputs["Emission"], mx.inputs[2])
    nt.links.new(mx.outputs["Shader"], out.inputs["Surface"])
    c.data.materials.append(m)
    f_in, f_out = round(t_in * FPS), round(t_out * FPS)
    pop = [(f_in - 1, 0.001), (f_in + 8, 1.12), (f_in + 14, 1.0), (f_out - 2, 1.0), (f_out + 8, 0.001)]
    for k, (ff, s) in enumerate(pop):
        c.scale = (w * s, h * s, 1)
        c.keyframe_insert("scale", frame=ff)
    for ff, dz, ry in ((f_in, 0.0, rot[1]), ((f_in + f_out) // 2, 0.45, rot[1] + 4), (f_out, 0.0, rot[1])):
        c.location = (loc[0], loc[1], loc[2] + dz)
        c.rotation_euler = (math.radians(90), math.radians(rot[2]), math.radians(ry))
        c.keyframe_insert("location", frame=ff); c.keyframe_insert("rotation_euler", frame=ff)
    return c


card("order", 9.6, (7.4, -5.0, 2.4), (0, -14, 2), 12.95, 17.15)
card("accept", 5.4, (6.4, -7.0, -2.6), (0, -12, -2), 14.05, 17.15)
card("credit", 8.4, (-7.6, -5.0, 1.6), (0, 14, -2), 18.35, 21.2)

# Kamera + hedef.
tgt = bpy.data.objects.new("tgt", None); sc.collection.objects.link(tgt)
bpy.ops.object.camera_add(location=(0, -80, 0))
cam = bpy.context.object; sc.camera = cam
cam.data.lens = 85; cam.data.sensor_width = 36
cons = cam.constraints.new("TRACK_TO"); cons.target = tgt; cons.track_axis = "TRACK_NEGATIVE_Z"; cons.up_axis = "UP_Y"

# Anahtar kareler: (t, x, z, rx, ry, rz, dolly, hedef_x, hedef_z, ölçek)
KEYS = [
    (1.90, 0.0, -24.0, 28, -42, 22, 80, 0, 0, 1.0),
    (2.75, 0.0, 0.0, 6, -16, -3, 80, 0, 0, 1.0),
    (5.00, 1.0, 0.4, 3, 8, 2, 76, 0, 0, 1.0),
    (7.75, 0.0, 0.0, 4, 18, 0, 74, 0, 0, 1.0),
    (8.30, 0.0, 0.0, -7, 0, 0, 46, 0, 3.6, 1.0),
    (12.40, 0.0, 0.0, -4, -10, 0, 50, 0, 3.0, 1.0),
    (12.95, -3.2, 0.0, 4, -26, 5, 78, 0, 0, 1.0),
    (17.30, -2.2, 0.0, 2, 10, -3, 76, 0, 0, 1.0),
    (17.85, 0.0, 0.0, 0, 0, 0, 68, 0, 0, 1.0),
    (20.90, 0.0, 0.0, 0, 8, 0, 64, 0, 0, 1.0),
    (21.55, 0.0, 1.5, 6, 200, -4, 66, 0, 0, 1.0),
    (22.35, 0.0, 6.0, 10, 400, 8, 70, 0, 0, 0.001),
]
for (t, x, z, rx, ry, rz, d, tx, tz, s) in KEYS:
    f = round(t * FPS)
    root.location = (x, 0, z); root.rotation_euler = (math.radians(rx), math.radians(rz), math.radians(ry))
    root.scale = (s, s, s)
    tgt.location = (tx, 0, tz); cam.location = (tx, -d, tz)
    for o in (root, tgt, cam):
        o.keyframe_insert("location", frame=f)
    root.keyframe_insert("rotation_euler", frame=f); root.keyframe_insert("scale", frame=f)
for o in (root, tgt, cam):
    if o.animation_data and o.animation_data.action:
        for fc in o.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"; kp.handle_left_type = "AUTO_CLAMPED"; kp.handle_right_type = "AUTO_CLAMPED"

# Render.
sc.render.engine = "CYCLES"
cy = sc.cycles
cy.device = "CPU"; cy.samples = SAMPLES; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 4; cy.diffuse_bounces = 2; cy.glossy_bounces = 4; cy.transmission_bounces = 2
cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02
cy.sample_clamp_indirect = 6
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = RESX, RESY, 100
sc.view_settings.view_transform = "Standard"
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_depth = "8"
sc.frame_start, sc.frame_end = F0, F1
sc.render.filepath = OUT.rstrip("/") + "/a_"
sc.render.use_overwrite = False   # kesilirse aynı komutla devam
sc.render.use_placeholder = True
if "--still" in sys.argv:
    sc.frame_start = sc.frame_end = F0
bpy.ops.render.render(animation=True)
