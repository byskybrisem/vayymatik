"""Pass B: neon mavi odada markasız PBR laptop. Tek yüksek çözünürlüklü plate + ekran köşe koordinatları.

  blender -b --python blender_laptop.py -- OUT.png SAMPLES RESX RESY
Ekran siyah bırakılır; içerik compose_ad.py ile perspektif oturtulur. Birim: cm. Kamera +Y'ye bakar.
"""
import sys, math, json, bmesh, bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

argv = [a for a in sys.argv[sys.argv.index("--") + 1:] if not a.startswith("--")]
OUT, SAMPLES, RESX, RESY = argv[0], int(argv[1]), int(argv[2]), int(argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

BW, BD, BT = 31.3, 22.1, 1.55      # taban
LA = math.radians(76)               # menteşe dönüşü: kapak ~104° açık, arkaya yaslı
LT = 0.42                           # kapak kalınlığı
BEZ = 0.55


def rrect(w, h, r, seg=10):
    pts = []
    for cx, cy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def poly_obj(name, pts, z, extrude=0.0, uv=None):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, y in pts]
    f = bm.faces.new(vs)
    if extrude:
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, extrude))
    if uv:
        l = bm.loops.layers.uv.new("UV")
        for fc in bm.faces:
            for lp in fc.loops:
                lp[l].uv = (lp.vert.co.x / uv[0] + 0.5, lp.vert.co.y / uv[1] + 0.5)
    bm.normal_update(); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    return ob


def mat(name, base, metal=0.0, rough=0.5, coat=0.0, emit=None, es=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = base; b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough; b.inputs["Coat Weight"].default_value = coat
    if emit is not None:
        b.inputs["Emission Color"].default_value = emit; b.inputs["Emission Strength"].default_value = es
    return m


def smooth(o):
    for p in o.data.polygons: p.use_smooth = True


alu = mat("alu", (0.055, 0.058, 0.065, 1), metal=1.0, rough=0.34)
black = mat("black", (0.004, 0.004, 0.005, 1), rough=0.05, coat=1.0)
keym = mat("keys", (0.012, 0.012, 0.014, 1), rough=0.42)
pad = mat("pad", (0.06, 0.062, 0.07, 1), metal=1.0, rough=0.22)

# Taban.
base = poly_obj("base", rrect(BW, BD, 1.1), 0, BT)
base.location = (0, 0, 0); base.data.materials.append(alu)
bm_ = base.modifiers.new("bev", "BEVEL"); bm_.width = 0.16; bm_.segments = 5; bm_.limit_method = "ANGLE"; smooth(base)

# Klavye: tuşlar tek mesh.
me = bpy.data.meshes.new("keys"); bm = bmesh.new()
rows = [(14, 1.9, 1.0), (14, 2.0, 1.15), (14, 2.0, 1.15), (13, 2.05, 1.2), (12, 2.1, 1.2), (8, 2.2, 1.2)]
from mathutils import Matrix
y = BD / 2 - 3.1
for ri, (n, kw, kh) in enumerate(rows):
    ws = [kw * (4.6 if (ri == 5 and i == 3) else 1.0) for i in range(n)]
    tw = sum(ws) + 0.18 * (n - 1)
    x = -tw / 2
    for w_ in ws:
        cx = x + w_ / 2
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((cx, y, BT + 0.06)) @ Matrix.Diagonal((w_, kh * 1.35, 0.3, 1)))
        x += w_ + 0.18
    y -= kh * 1.35 + 0.22
bm.to_mesh(me); bm.free()
keys = bpy.data.objects.new("keys", me); sc.collection.objects.link(keys); keys.data.materials.append(keym)
kb = keys.modifiers.new("bev", "BEVEL"); kb.width = 0.06; kb.segments = 2
# İzleme dörtgeni.
tp = poly_obj("trackpad", rrect(11.6, 7.4, 0.5, 6), BT + 0.01, 0.01)
tp.location = (0, -BD / 2 + 5.4, 0); tp.data.materials.append(pad)

# Kapak: menteşe boş nesnesi.
hinge = bpy.data.objects.new("hinge", None); sc.collection.objects.link(hinge)
hinge.location = (0, BD / 2 - 0.3, BT)
hinge.rotation_euler = (LA - math.radians(0), 0, 0)
LH = 21.6
lid = poly_obj("lid", rrect(BW, LH, 0.9), 0, LT); lid.parent = hinge; lid.location = (0, LH / 2, 0)
lid.data.materials.append(alu)
lb = lid.modifiers.new("bev", "BEVEL"); lb.width = 0.14; lb.segments = 5; lb.limit_method = "ANGLE"; smooth(lid)
bez = poly_obj("bezel", rrect(BW - 0.1, LH - 0.1, 0.8), LT + 0.003); bez.parent = hinge; bez.location = (0, LH / 2, 0)
bez.data.materials.append(black)
SW, SH = BW - 2 * BEZ - 0.1, LH - BEZ - 1.05
scr = poly_obj("screen", rrect(SW, SH, 0.35), LT + 0.006, uv=(SW, SH)); scr.parent = hinge
scr.location = (0, LH / 2 + (BEZ - 1.05) / 2 + 0.0, 0)
scm = mat("screen", (0.0, 0.0, 0.0, 1), rough=0.05, coat=0.5)
scr.data.materials.append(scm)
notch = poly_obj("notch", rrect(4.0, 0.9, 0.35, 6), LT + 0.008); notch.parent = hinge
notch.location = (0, LH / 2 + (BEZ - 1.05) / 2 + SH / 2 - 0.45, 0); notch.data.materials.append(black)

# Masa + arka duvar (neon mavi).
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -0.01))
desk = bpy.context.object; desk.data.materials.append(mat("desk", (0.012, 0.014, 0.03, 1), rough=0.18, coat=0.0))
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 70, 25)); wall = bpy.context.object
wall.scale = (400, 200, 1); wall.rotation_euler = (math.radians(90), 0, 0)
wm = bpy.data.materials.new("wall"); wm.use_nodes = True
nt = wm.node_tree; nt.nodes.clear()
tc = nt.nodes.new("ShaderNodeTexCoord"); sp = nt.nodes.new("ShaderNodeSeparateXYZ")
cr = nt.nodes.new("ShaderNodeValToRGB"); em = nt.nodes.new("ShaderNodeEmission"); out = nt.nodes.new("ShaderNodeOutputMaterial")
cr.color_ramp.elements[0].position = 0.42; cr.color_ramp.elements[0].color = (0.0, 0.01, 0.12, 1)
cr.color_ramp.elements[1].position = 0.95; cr.color_ramp.elements[1].color = (0.03, 0.14, 1.0, 1)
em.inputs["Strength"].default_value = 3.0
nt.links.new(tc.outputs["Generated"], sp.inputs["Vector"])
nt.links.new(sp.outputs["Y"], cr.inputs["Fac"]); nt.links.new(cr.outputs["Color"], em.inputs["Color"])
nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
wall.data.materials.append(wm)

w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.002, 0.004, 0.02, 1)
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0


def area(loc, size, energy, color, target):
    bpy.ops.object.light_add(type="AREA", location=loc)
    l = bpy.context.object; l.data.size = size; l.data.energy = energy; l.data.color = color
    l.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


area((-40, 20, 30), 60, 30000, (0.10, 0.25, 1.0), (0, 0, 8))       # mavi dolgu
area((45, 15, 22), 40, 22000, (0.20, 0.32, 1.0), (0, 0, 6))        # mavi karşı
area((0, -45, 60), 50, 2500, (0.8, 0.85, 1.0), (0, 0, 8))
area((0, 25, 12), 45, 18000, (0.05, 0.2, 1.0), (0, 0, 2))   # klavye/masa mavi parlama         # hafif nötr

# Kamera.
CAM_LOC, CAM_TGT = Vector((-4.5, -35.0, 16.5)), Vector((0.5, 5, 8.6))
bpy.ops.object.camera_add(location=CAM_LOC)
cam = bpy.context.object; sc.camera = cam
cam.data.lens = 50; cam.data.sensor_fit = "HORIZONTAL"; cam.data.sensor_width = 36
cam.rotation_euler = (CAM_TGT - CAM_LOC).to_track_quat("-Z", "Y").to_euler()
cam.data.dof.use_dof = True; cam.data.dof.focus_distance = 52; cam.data.dof.aperture_fstop = 5.6

sc.render.engine = "CYCLES"; cy = sc.cycles
cy.device = "CPU"; cy.samples = SAMPLES; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 6; cy.glossy_bounces = 5; cy.sample_clamp_indirect = 8
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = RESX, RESY, 100
sc.view_settings.view_transform = "Standard"
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_depth = "16" if "--16" in sys.argv else "8"
bpy.context.view_layer.update()

# Ekran köşeleri (normalize, sol-alt orijin → piksel, sol-üst orijin).
corners = []
mw = scr.matrix_world
for (x, y) in ((-SW / 2, SH / 2), (SW / 2, SH / 2), (SW / 2, -SH / 2), (-SW / 2, -SH / 2)):
    v = mw @ Vector((x, y, LT + 0.006))
    c = world_to_camera_view(sc, cam, v)
    corners.append([round(c.x * RESX, 2), round((1 - c.y) * RESY, 2)])
json.dump({"corners_tl_tr_br_bl": corners, "res": [RESX, RESY], "screen_cm": [SW, SH]}, open(OUT.rsplit(".", 1)[0] + "_quad.json", "w"))
bpy.ops.render.render(write_still=True)
