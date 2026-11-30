"""Parametric steel tape-measure hook for headless Cycles (1 Blender unit = 1 cm).

Rig coordinates: x runs along the blade, y across it, z up. The printed zero plane is x = 0.
The hook is an L-shaped stamping: a tab lying under the blade (two oblong slots, two blade-fixed
rivets pass through them) and a bar hanging at the blade end. The sheet thickness is T and the
hook travel is exactly T:  d = 0  pushed in  (bar occupies x in [0, T], outer face on the zero plane)
                           d = -T pulled out (bar occupies x in [-T, 0], inner face on the zero plane)
"""
import math

import bpy
import bmesh
from mathutils import Vector, Quaternion

from mechanical import alloy

W = 2.5          # blade width, 25 mm
SAG = .28        # blade cross-section sag (concave side up)
BT = .018        # blade thickness
T = .16          # hook sheet thickness == hook travel (1.6 mm)
TL = 2.05        # hook tab length
LIFT = T + .004  # the tab raises the blade end
DR = .30         # rivet shaft diameter
XR = 1.0         # rivet x position in rig coordinates
YR = .74         # rivet y offset
BAR_TOP = .55
BAR_LOW = -1.35


def smooth(t):
    t = max(0., min(1., t))
    return t * t * (3 - 2 * t)


def smoother(t):
    t = max(0., min(1., t))
    return t * t * t * (t * (6 * t - 15) + 10)


def profile(y):
    return SAG * (2 * y / W) ** 2


def lift(x):
    return LIFT * (1 - smooth((x - TL) / 5.5))


def blade_z(x, y):
    """Top surface of the blade."""
    return BT + lift(x) + profile(y)


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def mesh_obj(name, verts, faces, mat, parent=None, bevel=.006, normals=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = link(bpy.data.objects.new(name, mesh), parent)
    if mat:
        obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Edge highlights", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, 2, "ANGLE"
    if normals:
        obj.modifiers.new("Machined normals", "WEIGHTED_NORMAL")
    return obj


def sheet(name, x0, x1, zfun, nx, ny, thick, mat, parent=None, y_half=W / 2, bevel=.005):
    verts, faces = [], []
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx
        for j in range(ny + 1):
            y = -y_half + 2 * y_half * j / ny
            verts.append((x, y, zfun(x, y)))
    for i in range(nx):
        for j in range(ny):
            a = i * (ny + 1) + j
            faces.append((a, a + ny + 1, a + ny + 2, a + 1))
    obj = mesh_obj(name, verts, faces, mat, parent, bevel=0, normals=False)
    solid = obj.modifiers.new("Sheet thickness", "SOLIDIFY")
    solid.thickness, solid.offset = thick, -1
    if bevel:
        mod = obj.modifiers.new("Edge highlights", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, 2, "ANGLE"
    obj.modifiers.new("Machined normals", "WEIGHTED_NORMAL")
    return obj


def prism(name, x0, x1, poly, mat, parent=None, bevel=.01):
    """Extrude a y-z polygon along x between x0 and x1."""
    n = len(poly)
    verts = [(x0, y, z) for y, z in poly] + [(x1, y, z) for y, z in poly]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return mesh_obj(name, verts, faces, mat, parent, bevel=bevel)


def stadium(name, cx, cy, length, width, z0, z1, parent=None):
    """Oblong cutter (axis z), long axis along x."""
    pts = []
    r = width / 2
    half = (length - width) / 2
    for k in range(13):
        a = -math.pi / 2 + math.pi * k / 12
        pts.append((cx + half + r * math.cos(a), cy + r * math.sin(a)))
    for k in range(13):
        a = math.pi / 2 + math.pi * k / 12
        pts.append((cx - half + r * math.cos(a), cy + r * math.sin(a)))
    n = len(pts)
    verts = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = link(bpy.data.objects.new(name, mesh), parent)
    obj.hide_render = True
    obj.hide_viewport = True
    return obj


def cut(obj, cutter):
    mod = obj.modifiers.new("Slot", "BOOLEAN")
    mod.operation, mod.solver, mod.object = "DIFFERENCE", "EXACT", cutter
    # booleans must run before bevel / normals
    while obj.modifiers.find("Slot") > 1:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_move_up(modifier="Slot")


def empty(name, parent=None, loc=(0, 0, 0)):
    obj = link(bpy.data.objects.new(name, None), parent)
    obj.location = loc
    return obj


# ---------------------------------------------------------------- materials
def _nodes(mat):
    mat.use_nodes = True
    return mat.node_tree, mat.node_tree.nodes.get("Principled BSDF")


def steel(name="Zinc steel", color=(.74, .76, .78), rough=.2, scratch=.6):
    mat = bpy.data.materials.new(name)
    tree, bsdf = _nodes(mat)
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = 1
    coord = tree.nodes.new("ShaderNodeTexCoord")
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.0, 150, 1.0)  # long, thin brushed scratches
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.2
    noise.inputs["Detail"].default_value = 4
    noise.inputs["Roughness"].default_value = .55
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = .38
    ramp.color_ramp.elements[1].position = .72
    mix = tree.nodes.new("ShaderNodeMapRange")
    mix.inputs["To Min"].default_value = rough * .7
    mix.inputs["To Max"].default_value = rough + .16 * scratch
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .05 * scratch
    bump.inputs["Distance"].default_value = .004
    tree.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    tree.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    tree.links.new(ramp.outputs["Color"], mix.inputs["Value"])
    tree.links.new(mix.outputs["Result"], bsdf.inputs["Roughness"])
    tree.links.new(ramp.outputs["Color"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def paint(name, color, rough=.34, coat=.5):
    mat = bpy.data.materials.new(name)
    tree, bsdf = _nodes(mat)
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Coat Weight"].default_value = coat
    bsdf.inputs["Coat Roughness"].default_value = .12
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 420
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .08
    bump.inputs["Distance"].default_value = .002
    tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def emissive(name, color, strength):
    mat = bpy.data.materials.new(name)
    tree, bsdf = _nodes(mat)
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Emission Color"].default_value = (*color, 1)
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def wood(name="Birch plywood"):
    mat = bpy.data.materials.new(name)
    tree, bsdf = _nodes(mat)
    coord = tree.nodes.new("ShaderNodeTexCoord")
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (.12, 1.6, .6)
    wave = tree.nodes.new("ShaderNodeTexWave")
    wave.wave_type, wave.bands_direction = "BANDS", "Y"
    wave.inputs["Scale"].default_value = 2.2
    wave.inputs["Distortion"].default_value = 9
    wave.inputs["Detail"].default_value = 6
    wave.inputs["Detail Scale"].default_value = 1.6
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (.24, .12, .045, 1)
    ramp.color_ramp.elements[1].color = (.5, .31, .15, 1)
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .03
    bump.inputs["Distance"].default_value = .01
    tree.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs["Vector"], wave.inputs["Vector"])
    tree.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    tree.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    tree.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = .5
    return mat


class Mats:
    def __init__(self):
        self.steel = steel()
        self.rivet = steel("Rivet steel", (.55, .56, .58), .3, 1)
        self.yellow = paint("Yellow blade coating", (.72, .34, .0), .36, .5)
        self.ink = paint("Black ink", (.012, .012, .012), .6, 0)
        self.slate = alloy("Graphite table", (.008, .010, .013), .0, .55)
        self.plaster = paint("Plaster", (.40, .38, .35), .85, 0)
        self.wood = wood()
        self.cyan = emissive("Zero plane", (.1, .85, 1), 5)
        self.amber = emissive("Travel marker", (1, .64, .12), 8)
        self.red = emissive("Error marker", (1, .12, .08), 8)
        self.green = emissive("Match marker", (.2, 1, .45), 8)


# ---------------------------------------------------------------------- rig
class Rig:
    """Blade + sliding hook. `s` slides the whole rig along x, `d` slides the hook relative to the blade."""

    def __init__(self, mats, name="Tape", length=24., y=0., ticks=True, numbers=True):
        self.name, self.mats, self.length = name, mats, length
        self.root = empty(name, loc=(0, y, 0))
        self.hook = empty(name + " hook", self.root)
        self.rivets = []
        self._blade(mats, length, ticks, numbers)
        self._hook(mats)
        self._rivets(mats)

    def _blade(self, mats, length, ticks, numbers):
        self.blade = sheet(self.name + " blade", T, T + length, blade_z, int(length * 8), 14, BT, mats.yellow, self.root, bevel=.004)
        if ticks:
            verts, faces = [], []
            for k in range(2, int(length * 10)):
                x = k / 10
                if x < T + .05:
                    continue
                span = .95 if k % 10 == 0 else (.6 if k % 5 == 0 else .34)
                y0 = -W / 2 + .1
                w = .008 if k % 10 else .012
                ys = [y0 + span * i / 3 for i in range(4)]
                base = len(verts)
                for y in ys:
                    z = blade_z(x, y) + .0025
                    verts.extend([(x - w, y, z), (x + w, y, z)])
                for i in range(3):
                    a = base + 2 * i
                    faces.append((a, a + 1, a + 3, a + 2))
            mesh_obj(self.name + " graduations", verts, faces, mats.ink, self.root, bevel=0, normals=False)
        if numbers:
            for n in range(1, int(length) - 1):
                curve = bpy.data.curves.new("Number %d" % n, "FONT")
                curve.body, curve.size, curve.extrude = str(n), .5, .0015
                curve.align_x, curve.align_y = "LEFT", "BOTTOM"
                obj = link(bpy.data.objects.new("Number %d" % n, curve), self.root)
                obj.location = (n + .06, .02, blade_z(n, .2) + .003)
                obj.data.materials.append(mats.ink)

    def _hook(self, mats):
        h = self.hook
        top = lambda y: BT + LIFT + profile(y) + BAR_TOP
        ys = [-W / 2 + W * i / 12 for i in range(13)]
        poly = [(ys[0], BAR_LOW), (ys[-1], BAR_LOW)] + [(y, top(y)) for y in reversed(ys)]
        self.bar = prism(self.name + " hook bar", 0, T, poly, mats.steel, h, bevel=.012)
        zt = lambda x, y: LIFT + profile(y) - BT - .004 + (-0.0)
        # tab: top face sits just under the blade, thickness T downward
        self.tab = sheet(self.name + " hook tab", T, TL, lambda x, y: profile(y) + LIFT - BT - .004, 10, 14, T, mats.steel, h, bevel=.006)
        for sign in (-1, 1):
            cutter = stadium("Slot cutter", XR, sign * YR, DR + T + .02, DR + .02, -1, 2, h)
            cut(self.tab, cutter)
        nail = stadium("Nail slot cutter", 0, 0, .5, .95, BAR_LOW + .3, BAR_LOW + 1.0, h)
        nail.rotation_euler = (0, math.pi / 2, 0)
        nail.location = (0, 0, 0)

    def _rivets(self, mats):
        for sign in (-1, 1):
            y = sign * YR
            ztop = blade_z(XR, y)
            zbot = profile(y) + LIFT - BT - .004 - T
            group = empty(self.name + " rivet", self.root)
            _cyl(self.name + " rivet shaft", DR / 2 - .005, zbot + .02, ztop, mats.rivet, group, (XR, y))
            _dome(self.name + " rivet head", .21, .085, (XR, y, ztop), mats.rivet, group)
            _dome(self.name + " rivet tail", .2, .07, (XR, y, zbot), mats.rivet, group, flip=True)
            self.rivets.append(group)

    def pose(self, frame, d=-T, k=0., s=0., z=0.):
        """d: hook travel, k: 0..1 exploded view, s/z: rig position."""
        self.root.location.x, self.root.location.z = s, z
        self.root.keyframe_insert("location", frame=frame)
        self.hook.location = (d - 2.7 * smooth(k), 0, -3.1 * smooth(k))
        self.hook.keyframe_insert("location", frame=frame)
        for group in self.rivets:
            group.location.z = 3.3 * smooth(k)
            group.keyframe_insert("location", frame=frame)

    def zero_plane(self, mats):
        """Glowing outline of the printed zero plane (x = 0 in rig coordinates)."""
        y0, y1, z0, z1, e = -W / 2 - .3, W / 2 + .3, -1.75, BT + LIFT + .8, .02
        parts = [slab(self.name + " zero frame", -e, e, y0, y1, z0, z0 + 2 * e, mats.cyan, 0),
                 slab(self.name + " zero frame", -e, e, y0, y1, z1 - 2 * e, z1, mats.cyan, 0),
                 slab(self.name + " zero frame", -e, e, y0, y0 + 2 * e, z0, z1, mats.cyan, 0),
                 slab(self.name + " zero frame", -e, e, y1 - 2 * e, y1, z0, z1, mats.cyan, 0)]
        for part in parts:
            part.parent = self.root
        self.zero = parts
        return parts

    def gap_marker(self, mats):
        """Amber block that fills the gap between hook bar and blade end (width = |d|)."""
        box = slab(self.name + " travel marker", 0, 1, -W / 2, W / 2, .02, BT + LIFT + .3, mats.amber, 0)
        box.parent = self.root
        self.gap = box
        return box

    def set_gap(self, frame, d, visible=1.):
        width = max(1e-4, -d * visible - .004)
        self.gap.location.x = T - .002 - width   # right edge hugs the blade end
        self.gap.scale.x = width
        self.gap.hide_render = width < 2e-3
        for path in ("location", "scale"):
            self.gap.keyframe_insert(path, frame=frame)
        self.gap.keyframe_insert("hide_render", frame=frame)

    def set(self, frame, s=None, d=None, z=None):
        if s is not None or z is not None:
            if s is not None:
                self.root.location.x = s
            if z is not None:
                self.root.location.z = z
            self.root.keyframe_insert("location", frame=frame)
        if d is not None:
            self.hook.location.x = d
            self.hook.keyframe_insert("location", frame=frame)


def _cyl(name, r, z0, z1, mat, parent, xy, segs=24):
    verts, faces = [], []
    for k in range(segs):
        a = math.tau * k / segs
        verts.append((xy[0] + r * math.cos(a), xy[1] + r * math.sin(a), z0))
        verts.append((xy[0] + r * math.cos(a), xy[1] + r * math.sin(a), z1))
    for k in range(segs):
        n = (k + 1) % segs
        faces.append((2 * k, 2 * n, 2 * n + 1, 2 * k + 1))
    faces.append(tuple(2 * k + 1 for k in range(segs)))
    faces.append(tuple(2 * k for k in range(segs))[::-1])
    return mesh_obj(name, verts, faces, mat, parent, bevel=0)


def _dome(name, r, h, loc, mat, parent, flip=False):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=24, ring_count=12, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = (r, r, h * (-1 if flip else 1))
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.parent = parent
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


# ------------------------------------------------------------- environment
def slab(name, x0, x1, y0, y1, z0, z1, mat, bevel=.05):
    verts = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    obj = mesh_obj(name, verts, faces, mat, None, bevel=bevel)
    return obj


def world(scene, strength=.18, color=(.35, .42, .55)):
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*color, 1)
    bg.inputs["Strength"].default_value = strength


def softbox(name, loc, target, size, energy, color=(1, 1, 1), shape="RECTANGLE"):
    bpy.ops.object.light_add(type="AREA", location=loc)
    light = bpy.context.object
    light.name = name
    light.data.shape = shape
    if shape == "RECTANGLE":
        light.data.size, light.data.size_y = size
    else:
        light.data.size = size[0]
    light.data.energy, light.data.color = energy, color
    light.rotation_euler = (Vector(target) - light.location).to_track_quat("-Z", "Y").to_euler()
    return light


def studio_lights(key=1.0, mood="warm"):
    softbox("Key strip", (-14, -22, 26), (0, 0, 0), (34, 9), 20000 * key, (1, .92, .8))
    softbox("Rim strip", (22, 14, 12), (0, 0, 0), (28, 5), 36000 * key, (.62, .8, 1))
    softbox("Top card", (2, -4, 34), (0, 0, 0), (26, 26), 6000 * key, (1, 1, 1))
    softbox("Front card", (-24, 12, 7), (0, 0, 0), (22, 22), 26000 * key, (1, 1, 1))
    softbox("Back card", (-7, 34, 1), (0, 0, 0), (46, 30), 30000 * key, (.9, .95, 1))
    softbox("Under card", (0, -2, -11), (0, 0, 0), (36, 24), 9000 * key, (.7, .85, 1))
    softbox("Floor kicker", (-6, 24, 4), (0, 0, 0), (20, 4), 16000 * key, (1, .7, .45))


# ------------------------------------------------------------------- camera
def lerp(a, b, t):
    return a + (b - a) * t


def v_lerp(a, b, t):
    return tuple(lerp(x, y, t) for x, y in zip(a, b))


class Cam:
    """Keyframed camera: keys = [(seconds, loc, target, lens, fstop, roll)]; smoother-step blends."""

    def __init__(self, scene, fps, job):
        bpy.ops.object.camera_add()
        self.obj = scene.camera = bpy.context.object
        cam = self.obj.data
        cam.sensor_fit, cam.sensor_width = "HORIZONTAL", 36
        cam.shift_y = -.30   # subject sits above the caption band
        cam.clip_start, cam.clip_end = .05, 400
        cam.dof.use_dof = True
        self.scene, self.fps = scene, fps

    def path(self, keys):
        scene, fps = self.scene, self.fps
        times = [k[0] for k in keys]
        for frame in range(1, scene.frame_end + 1):
            sec = (frame - 1) / fps
            i = max(0, min(len(keys) - 2, sum(1 for t in times[1:] if sec >= t)))
            a, b = keys[i], keys[i + 1]
            u = smoother((sec - a[0]) / max(1e-6, b[0] - a[0])) if sec < times[-1] else 1.
            loc = Vector(v_lerp(a[1], b[1], u))
            tgt = Vector(v_lerp(a[2], b[2], u))
            self.obj.location = loc
            quat = (tgt - loc).to_track_quat("-Z", "Y")
            roll = lerp(a[5], b[5], u)
            quat = quat @ Quaternion((0, 0, 1), roll)
            self.obj.rotation_euler = quat.to_euler()
            cam = self.obj.data
            cam.lens = lerp(a[3], b[3], u)
            cam.dof.focus_distance = max(.5, (tgt - loc).length)
            cam.dof.aperture_fstop = lerp(a[4], b[4], u)
            for path in ("location", "rotation_euler"):
                self.obj.keyframe_insert(path, frame=frame)
            cam.keyframe_insert("lens", frame=frame)
            cam.dof.keyframe_insert("focus_distance", frame=frame)
            cam.dof.keyframe_insert("aperture_fstop", frame=frame)
