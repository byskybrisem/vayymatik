"""Beyaz stüdyoda iPhone 14 Pro (CC-BY, mister dude / Sketchfab) sahnesi. Blender içinde çalışır.
Kullanım: blender -b --python phone_scene.py -- <çıkış_klasörü> <f0> <f1> <genişlik> <yükseklik> <örnek>
Poz kareden choreo.py ile gelir; ekran dokusu screen_seq/ klasöründeki görüntü dizisidir."""
import bpy, sys, os, math, mathutils
sys.path.insert(0, os.path.dirname(__file__))
import choreo

A = sys.argv[sys.argv.index("--") + 1:]
OUT, F0, F1, RW, RH, SAMPLES = A[0], int(A[1]), int(A[2]), int(A[3]), int(A[4]), int(A[5])
STEP = int(A[6]) if len(A) > 6 else 1
ROOT = "/home/user/vayymatik/.cache/fabrikator-reklam/v2/"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=ROOT + "assets/iphone/gltf/scene.gltf")
ph = [o for o in bpy.data.objects if o.type == 'MESH'][0]
sc = bpy.context.scene

# --- gövde malzemesi: Apple logosu silinmiş dokular
mat = ph.data.materials[0]
mat.use_nodes = True
nt = mat.node_tree
for n in list(nt.nodes): nt.nodes.remove(n)
def tex(path, cs):
    n = nt.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(path); n.image.colorspace_settings.name = cs; return n
bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled"); out = nt.nodes.new("ShaderNodeOutputMaterial")
tb = tex(ROOT + "assets/iphone/tex/base.png", "sRGB"); tm = tex(ROOT + "assets/iphone/tex/mr.png", "Non-Color"); tn = tex(ROOT + "assets/iphone/tex/nrm.png", "Non-Color")
sp = nt.nodes.new("ShaderNodeSeparateColor"); nm = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(tb.outputs["Color"], bsdf.inputs["Base Color"])
nt.links.new(tm.outputs["Color"], sp.inputs["Color"])
nt.links.new(sp.outputs["Green"], bsdf.inputs["Roughness"]); nt.links.new(sp.outputs["Blue"], bsdf.inputs["Metallic"])
nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

# --- ekran yüzleri: UV penceresindeki yüzler ayrı malzemeye
me = ph.data; uv = me.uv_layers.active.data
scr = bpy.data.materials.new("Screen"); me.materials.append(scr); sidx = len(me.materials) - 1
sel = []
for p in me.polygons:
    u = sum(uv[l].uv.x for l in p.loop_indices) / p.loop_total
    v = 1 - sum(uv[l].uv.y for l in p.loop_indices) / p.loop_total
    if 0.645 < u < 0.93 and v < 0.62:
        p.material_index = sidx; sel.append(p)
suv = me.uv_layers.new(name="ScreenUV")
X0, X1, Z0, Z1 = -0.037877, 0.037877, -0.082206, 0.082230
M = ph.matrix_world
for p in sel:
    for l in p.loop_indices:
        c = M @ me.vertices[me.loops[l].vertex_index].co
        suv.data[l].uv = ((X1 - c.x) / (X1 - X0), (c.z - Z0) / (Z1 - Z0))
scr.use_nodes = True
st = scr.node_tree
for n in list(st.nodes): st.nodes.remove(n)
uvn = st.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "ScreenUV"
im = st.nodes.new("ShaderNodeTexImage")
seq = ROOT + "screen_seq/"
first = sorted(os.listdir(seq))[0]
im.image = bpy.data.images.load(seq + first); im.image.source = 'SEQUENCE'
im.image.colorspace_settings.name = "sRGB"
im.image_user.frame_duration = len(os.listdir(seq)); im.image_user.frame_start = 1; im.image_user.frame_offset = 1; im.image_user.use_auto_refresh = True
im.interpolation = "Cubic"
sb = st.nodes.new("ShaderNodeBsdfPrincipled"); so = st.nodes.new("ShaderNodeOutputMaterial")
st.links.new(uvn.outputs["UV"], im.inputs["Vector"])
st.links.new(im.outputs["Color"], sb.inputs["Emission Color"])
sb.inputs["Emission Strength"].default_value = 1.0
sb.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1)
sb.inputs["Roughness"].default_value = 0.10
try: sb.inputs["Specular IOR Level"].default_value = float(os.environ.get("SPEC", "0.15"))
except KeyError: pass
try: sb.inputs["Coat Weight"].default_value = 0.0
except KeyError: pass
st.links.new(sb.outputs["BSDF"], so.inputs["Surface"])

# --- pivot + kamera
piv = bpy.data.objects.new("pivot", None); sc.collection.objects.link(piv)
mw = ph.matrix_world.copy()
ph.parent = None
ph.matrix_world = mw
bpy.context.view_layer.update()
bb = [ph.matrix_world @ mathutils.Vector(c) for c in ph.bound_box]
cen = sum(bb, mathutils.Vector()) / 8
ph.location = ph.location - cen   # merkez orijine
bpy.context.view_layer.update()
ph.parent = piv
cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 85; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36
cam.dof.use_dof = True; cam.dof.focus_object = piv; cam.dof.aperture_fstop = 11
co.rotation_euler = (math.radians(90), 0, math.radians(180))  # +Y'den -Y'ye bakar

# --- ışık: yumuşak stüdyo
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes["Background"]; bg.inputs["Color"].default_value = (0.9, 0.93, 0.98, 1); bg.inputs["Strength"].default_value = float(os.environ.get("WK", "0.3"))
def box(name, loc, size, energy, rot):
    l = bpy.data.lights.new(name, "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = size; l.energy = energy
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]; o.visible_camera = False  # yansımada görünür, kamerada değil
K = float(os.environ.get("LK", "0.4"))
box("top", (-0.35, 0.55, 0.55), (0.7, 0.45), 90 * K, (-48, 0, -32))
box("strip", (0.5, 0.45, 0.1), (0.12, 0.9), 70 * K, (-80, 0, 48))
box("fill", (0.0, 0.7, -0.45), (0.9, 0.3), 25 * K, (-110, 0, 0))
box("rimL", (-0.55, -0.3, 0.1), (0.15, 0.8), 160 * K, (90, 0, -60))
box("rimR", (0.55, -0.3, 0.1), (0.15, 0.8), 160 * K, (90, 0, 60))

# --- render
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SAMPLES
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.02
sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 6; sc.cycles.glossy_bounces = 5; sc.cycles.transmission_bounces = 4; sc.cycles.diffuse_bounces = 2
sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = RW, RH, 100
sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"; sc.render.image_settings.compression = 3
sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 0.5
sc.cycles.motion_blur_position = 'CENTER'
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"
sc.render.threads_mode = "AUTO"
sc.frame_start, sc.frame_end = 0, choreo.FRAMES

TEST = os.environ.get("TESTPOSE")   # "yaw,pitch,frac" -> sabit poz (ışık ayarı için)
def pose(f):
    if TEST:
        yaw, pitch, frac = [float(x) for x in TEST.split(",")]
        d = choreo.DIST(frac)
        return dict(x=0, y=0, yaw=yaw, pitch=pitch, roll=0, dist=d, visible=True)
    return choreo.blender_pose(f / choreo.FPS)
def apply(f):
    p = pose(f)
    piv.location = (p["x"], 0, p["y"])      # kadraj düzleminde kayma (m)
    piv.rotation_euler = (math.radians(p["pitch"]), math.radians(p["roll"]), math.radians(p["yaw"]))
    co.location = (0, p["dist"], 0)
# tüm kareler için anahtar: hareket bulanıklığı komşu karelerden hesaplanır
for f in range(max(0, F0 - 2), min(choreo.FRAMES, F1 + 3)):
    apply(f)
    piv.keyframe_insert("location", frame=f); piv.keyframe_insert("rotation_euler", frame=f); co.keyframe_insert("location", frame=f)
os.makedirs(OUT, exist_ok=True)
for f in range(F0, F1 + 1, STEP):
    dst = os.path.join(OUT, "p_%04d.png" % f)
    if os.path.exists(dst) and os.path.getsize(dst) > 1000: continue
    p = pose(f)
    if not p["visible"]: continue
    # hareket bulanıklığı yalnız belirgin hareketli karelerde (yavaş karelerde görsel fark yok, maliyet 2x)
    a_, b_ = choreo.pose((f - 1) / choreo.FPS), choreo.pose((f + 1) / choreo.FPS)
    mv = max(abs(b_["yaw"] - a_["yaw"]) / 2 / 1.2, abs(b_["pitch"] - a_["pitch"]) / 2 / 1.5, abs(b_["fx"] - a_["fx"]) / 2 / 0.004,
             abs(b_["fy"] - a_["fy"]) / 2 / 0.004, abs(b_["frac"] - a_["frac"]) / 2 / 0.006)
    sc.render.use_motion_blur = mv > 1.0
    sc.frame_set(f)
    # yalnız telefonun kapladığı bölgeyi hesapla (hız): kenar sınırı, tuval tam boyutlu kalır
    from bpy_extras.object_utils import world_to_camera_view
    mw = ph.matrix_world
    pts = [world_to_camera_view(sc, co, mw @ mathutils.Vector(c)) for c in ph.bound_box]
    mg = 0.06
    x0 = max(0.0, min(q.x for q in pts) - mg); x1 = min(1.0, max(q.x for q in pts) + mg)
    y0 = max(0.0, min(q.y for q in pts) - mg); y1 = min(1.0, max(q.y for q in pts) + mg)
    sc.render.use_border = True; sc.render.use_crop_to_border = False
    sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = x0, x1, y0, y1
    sc.render.filepath = dst + ".part"
    bpy.ops.render.render(write_still=True)
    os.replace(dst + ".part", dst) if os.path.exists(dst + ".part") else os.replace(dst + ".part.png", dst)
