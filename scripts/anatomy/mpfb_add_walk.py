"""Bake a looping, in-place walk for the cleaned MPFB rig.

At the matching scene speed (0.84 m/s), the supported foot stays fixed
relative to the ground. The authored cycle is 40 frames at 30 fps.
"""
import json
from pathlib import Path
import struct
import sys

import numpy as np

if len(sys.argv) == 1:
    sys.argv.append("assets/models/human/human_mpfb_clean_anim.glb")

from mpfb_grip_solve import b, cl, g, names, parent, q2m, qaxis, qmul, rq, world


def unit(vector):
    return vector / np.linalg.norm(vector)


def inverse(quaternion):
    return quaternion * [-1, -1, -1, 1]


def rotation_between(source, target):
    source, target = unit(source), unit(target)
    return unit(np.r_[np.cross(source, target), 1 + source @ target])


def world_rotation(node, pose):
    result = pose.get(node, rq(node))
    if node in parent:
        return qmul(world_rotation(parent[node], pose), result)
    return result


def aim(node, rest_child_offset, target_offset, pose):
    initial = world_rotation(node, pose)
    current_offset = q2m(initial)[:3, :3] @ rest_child_offset
    desired = qmul(rotation_between(current_offset, target_offset), initial)
    pose[node] = qmul(inverse(world_rotation(parent[node], pose)), desired)


def solve_leg(side, phase, root_delta, pose):
    hip, knee, ankle = (names[f"{bone}.{side}"] for bone in
                        ("upperleg01", "lowerleg01", "foot"))
    hip_rest, knee_rest, ankle_rest = (world(node, {})[:3, 3] for node in (hip, knee, ankle))
    upper = q2m(inverse(world_rotation(hip, {})))[:3, :3] @ (knee_rest - hip_rest)
    lower = q2m(inverse(world_rotation(knee, {})))[:3, :3] @ (ankle_rest - knee_rest)
    thigh, shin = np.linalg.norm(upper), np.linalg.norm(lower)

    stance = 0.60
    stride = 0.672
    target = ankle_rest.copy()
    if phase <= stance:
        target[2] += stride * (0.5 - phase / stance)
    else:
        swing = (phase - stance) / (1 - stance)
        target[2] += stride * (-0.5 + swing**2 * (3 - 2 * swing))
        target[1] += 0.115 * np.sin(np.pi * swing)**2

    hip_position = hip_rest + root_delta
    offset = target - hip_position
    distance = np.linalg.norm(offset)
    if not abs(thigh - shin) < distance < thigh + shin:
        raise ValueError(f"{side} foot target is out of reach at phase {phase:.3f}")
    direction = offset / distance
    forward = np.array([0.0, 0.0, 1.0])
    bend = unit(forward - direction * (direction @ forward))
    along = (thigh**2 - shin**2 + distance**2) / (2 * distance)
    knee_position = hip_position + along * direction + np.sqrt(thigh**2 - along**2) * bend

    aim(hip, upper, knee_position - hip_position, pose)
    aim(knee, lower, target - knee_position, pose)
    pose[ankle] = qmul(inverse(world_rotation(parent[ankle], pose)), world_rotation(ankle, {}))
    actual = world(ankle, pose)[:3, 3] + root_delta
    np.testing.assert_allclose(actual, target, atol=1e-6, rtol=0)


def bake():
    root = names["root"]
    root_rest = np.array(g["nodes"][root]["translation"])
    parent_basis = world(parent[root], {})[:3, :3]
    tracks = {}
    frames = 40
    for frame in range(frames + 1):
        phase = (frame % frames) / frames
        delta = np.array([0.02 * np.sin(2 * np.pi * phase),
                          -0.108 - 0.012 * np.cos(4 * np.pi * phase), 0.0])
        tracks.setdefault((root, "translation"), []).append(root_rest + parent_basis.T @ delta)
        pose = {}
        for side, offset in (("R", 0.0), ("L", 0.5)):
            solve_leg(side, (phase + offset) % 1, delta, pose)
            arm = names[f"upperarm01.{side}"]
            arm_basis = q2m(inverse(world_rotation(arm, {})))[:3, :3]
            swing = 12 * np.cos(2 * np.pi * (phase + offset))
            pose[arm] = qmul(rq(arm), qaxis(arm_basis @ [1, 0, 0], swing))
        for node, rotation in pose.items():
            keys = tracks.setdefault((node, "rotation"), [])
            rotation = unit(rotation)
            keys.append(-rotation if keys and rotation @ keys[-1] < 0 else rotation)
    return np.arange(frames + 1) / 30, tracks


def export(path):
    if any(clip["name"] == "walk" for clip in g.get("animations", [])):
        raise SystemExit("The input already contains a walk clip.")
    times, tracks = bake()
    binary = bytearray(b[28 + cl:28 + cl + g["buffers"][0]["byteLength"]])

    def accessor(values, element_type):
        data = np.asarray(values, dtype="<f4")
        binary.extend(bytes(-len(binary) % 4))
        view = len(g["bufferViews"])
        g["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": data.nbytes})
        binary.extend(data.tobytes())
        entry = {"bufferView": view, "componentType": 5126, "type": element_type, "count": len(data)}
        if element_type == "SCALAR":
            entry.update(min=[float(data[0])], max=[float(data[-1])])
        g["accessors"].append(entry)
        return len(g["accessors"]) - 1

    clock = accessor(times, "SCALAR")
    clip = {"name": "walk", "channels": [], "samplers": [],
            "extras": {"groundSpeedMetersPerSecond": 0.84}}
    for (node, property_name), values in tracks.items():
        output = accessor(values, "VEC4" if property_name == "rotation" else "VEC3")
        clip["channels"].append({"sampler": len(clip["samplers"]),
                                 "target": {"node": node, "path": property_name}})
        clip["samplers"].append({"input": clock, "output": output, "interpolation": "LINEAR"})
    g.setdefault("animations", []).append(clip)
    g["buffers"][0]["byteLength"] = len(binary)
    document = json.dumps(g, separators=(",", ":")).encode()
    document += b" " * (-len(document) % 4)
    output = struct.pack("<4sII", b"glTF", 2, 28 + len(document) + len(binary))
    output += struct.pack("<I4s", len(document), b"JSON") + document
    output += struct.pack("<I4s", len(binary), b"BIN\0") + binary
    path.write_bytes(output)


if __name__ == "__main__":
    export(Path(sys.argv[1]))
