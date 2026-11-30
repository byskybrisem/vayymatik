"""Procedural lightning discharge, plasma glow and ground shock ring for the cinema template.

Scale: metres, Z up, ground at z=0. Everything is seeded and keyframed, so the same job
always produces the same frames (content-addressed cache stays valid)."""
import math
import random

import bpy
from mathutils import Vector


def emissive(name, color, strength):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    emit = tree.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (*color, 1.0)
    emit.inputs["Strength"].default_value = strength
    tree.links.new(emit.outputs["Emission"], output.inputs["Surface"])
    return mat, emit.inputs["Strength"]


def dark_cloud_material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (.09, .10, .13, 1.0)
    shader.inputs["Roughness"].default_value = .95
    return mat


def stepped(rng, start, end, steps, spread):
    """Random-walk polyline from start to end; lateral jitter peaks mid-path like a real channel."""
    points = [Vector(start)]
    for i in range(1, steps):
        t = i / steps
        p = Vector(start).lerp(Vector(end), t)
        width = spread * math.sin(math.pi * t) + .01
        p.x += rng.uniform(-width, width)
        p.y += rng.uniform(-width, width) * .6
        points.append(p)
    points.append(Vector(end))
    return points


def polyline(name, points, radius, material):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    curve.fill_mode = "FULL"
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, value in zip(spline.points, points):
        point.co = (value.x, value.y, value.z, 1.0)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def visible_frames(obj, first, last, total, flicker=None):
    """Hide everything outside [first, last]; optionally drop one frame (re-ignition flicker)."""
    for frame in range(1, total + 1):
        shown = first <= frame <= last and frame != flicker
        obj.hide_render = not shown
        obj.keyframe_insert(data_path="hide_render", frame=frame)


def key_strength(socket, points, total):
    """Keyframe an emission strength through (frame, value) pairs, holding the end value."""
    for frame in range(1, total + 1):
        value = points[-1][1]
        for (f0, v0), (f1, v1) in zip(points, points[1:]):
            if f0 <= frame <= f1:
                value = v0 + (v1 - v0) * (frame - f0) / max(1, f1 - f0)
                break
        if frame < points[0][0]:
            value = points[0][1]
        socket.default_value = value
        socket.keyframe_insert(data_path="default_value", frame=frame)


def build(scene, job):
    """Builds the storm shot in the current empty Blender scene. Returns beat events (0-based frames)."""
    rng = random.Random(job["seed"])
    total = scene.frame_end
    strike = min(max(2, job["strikeFrame"]), total - 12)

    # Storm mass: dark displaced clusters high above the frame, lit only by the discharge.
    cloud = dark_cloud_material("Storm cloud")
    for _ in range(16):
        bpy.ops.mesh.primitive_uv_sphere_add(
            radius=rng.uniform(.34, .62), segments=24, ring_count=12,
            location=(rng.uniform(-1.4, 1.4), rng.uniform(-.5, .5), rng.uniform(2.35, 2.95)))
        bpy.context.object.data.materials.append(cloud)

    # Main channel and branches. Bright HDR emission reads as a plasma core.
    bolt_mat, bolt_strength = emissive("Discharge plasma", (.78, .86, 1.0), 90.0)
    main = polyline("Discharge main", stepped(rng, (.04, 0, 2.3), (.10, 0, 0.0), 30, .07), .016, bolt_mat)
    visible_frames(main, strike, strike + 5, total, flicker=strike + 2)
    branch_count = job["bolts"]
    anchors = rng.sample(range(8, 24), k=branch_count)
    branches = []
    for index in anchors:
        start = main.data.splines[0].points[index].co
        origin = Vector((start.x, start.y, start.z))
        end = origin + Vector((rng.uniform(-.38, .38), rng.uniform(-.2, .2), -rng.uniform(.35, .7)))
        branch = polyline("Discharge branch %d" % index,
                          stepped(rng, origin, end, 12, .05), .007, bolt_mat)
        visible_frames(branch, strike, strike + 4, total, flicker=strike + 2)
        branches.append(branch)
    key_strength(bolt_strength, [(strike, 90.0), (strike + 2, 55.0), (strike + 6, 0.0)], total)

    # Flash light from the discharge (the only real light source in the storm).
    bpy.ops.object.light_add(type="POINT", location=(.35, -.7, 1.1))
    flash = bpy.context.object
    flash.data.shadow_soft_size = .4
    flash.data.energy = 0.0
    for frame, energy in [(1, 0.0), (strike, 0.0), (strike + 1, 2600.0), (strike + 3, 900.0),
                          (strike + 7, 120.0), (strike + 12, 0.0), (total, 0.0)]:
        flash.data.energy = energy
        flash.data.keyframe_insert(data_path="energy", frame=frame)

    # Plasma contact glow on the ground.
    glow_mat, glow_strength = emissive("Contact plasma", (.62, .75, 1.0), 40.0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.11, segments=32, ring_count=16, location=(.10, 0, .05))
    glow = bpy.context.object
    glow.data.materials.append(glow_mat)
    visible_frames(glow, strike, strike + 9, total)
    key_strength(glow_strength, [(strike, 40.0), (strike + 4, 22.0), (strike + 9, 0.0)], total)

    # Shock ring expanding over the ground after the strike.
    shock_mat, shock_strength = emissive("Shock wavefront", (.7, .8, 1.0), 30.0)
    bpy.ops.mesh.primitive_torus_add(major_radius=.25, minor_radius=.012, location=(.10, 0, .01))
    ring = bpy.context.object
    ring.data.materials.append(shock_mat)
    visible_frames(ring, strike, strike + 16, total)
    for frame, scale in [(strike, .2), (strike + 16, 3.0)]:
        ring.scale = (scale, scale, 1.0)
        ring.keyframe_insert(data_path="scale", frame=frame)
    key_strength(shock_strength, [(strike, 30.0), (strike + 16, 0.0)], total)

    # Slow push-in camera tracking the discharge point, low and close.
    target = bpy.data.objects.new("Discharge target", None)
    bpy.context.collection.objects.link(target)
    target.location = (.06, 0, 1.15)
    camera_data = bpy.data.cameras.new("Discharge camera")
    camera_data.lens = 47
    camera = bpy.data.objects.new("Discharge camera", camera_data)
    bpy.context.collection.objects.link(camera)
    for frame, location in [(1, (1.55, -3.1, 1.25)), (total, (1.15, -2.55, 1.2))]:
        camera.location = location
        camera.keyframe_insert(data_path="location", frame=frame)
    track = camera.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"
    scene.camera = camera

    return [{"frame": strike - 1, "type": "lightning_strike"},
            {"frame": strike + 1, "type": "plasma_flash"},
            {"frame": strike + 2, "type": "shock_ring"}]
