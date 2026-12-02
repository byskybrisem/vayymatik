# Append idle + right-arm gesture clips directly into the glTF (node-local quaternion channels).
import struct, json, math, sys
import numpy as np
SRC, DST = "assets/models/human/human_mpfb_clean_anim.glb", "assets/models/human/human_mpfb_clean_anim.glb"
b = open(SRC, "rb").read()
cl, _ = struct.unpack("<I4s", b[12:20]); g = json.loads(b[20:20 + cl])
off = 20 + cl; bl, _ = struct.unpack("<I4s", b[off:off + 8]); binb = bytearray(b[off + 8:off + 8 + bl])
names = {n.get("name"): i for i, n in enumerate(g["nodes"])}

def qmul(a, b):  # (x,y,z,w)
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz])
def qaxis(axis, deg):
    axis = np.array(axis, float); axis /= np.linalg.norm(axis); t = math.radians(deg) / 2
    return np.concatenate([axis*math.sin(t), [math.cos(t)]])
def rest_q(node):
    if "rotation" in node: return np.array(node["rotation"], float)
    if "matrix" in node:
        from numpy.linalg import eigh
        M = np.array(node["matrix"]).reshape(4, 4).T[:3, :3]
        w = math.sqrt(max(0, 1 + M[0,0] + M[1,1] + M[2,2])) / 2
        return np.array([(M[2,1]-M[1,2])/(4*w), (M[0,2]-M[2,0])/(4*w), (M[1,0]-M[0,1])/(4*w), w])
    return np.array([0, 0, 0, 1.0])

def add_bytes(data):
    while len(binb) % 4: binb.append(0)
    start = len(binb); binb.extend(data)
    g["bufferViews"].append({"buffer": 0, "byteOffset": start, "byteLength": len(data)})
    return len(g["bufferViews"]) - 1
def add_accessor(bv, count, typ, ctype, mn=None, mx=None):
    a = {"bufferView": bv, "componentType": ctype, "count": count, "type": typ}
    if mn is not None: a["min"], a["max"] = mn, mx
    g["accessors"].append(a); return len(g["accessors"]) - 1

def clip(name, fps, keys, bones):
    """keys: list of (frame, {bone: (axis, deg)}) ; absolute values relative to rest"""
    frames = [k[0] for k in keys]
    times = np.array([(f - 1) / fps for f in frames], np.float32)
    tacc = add_accessor(add_bytes(times.tobytes()), len(times), "SCALAR", 5126, [float(times.min())], [float(times.max())])
    channels, samplers = [], []
    for bone in bones:
        ni = names[bone]; rq = rest_q(g["nodes"][ni]); outs = []
        for _, pose in keys:
            axis, deg = pose.get(bone, ((0, 0, 1), 0.0))
            q = qmul(rq, qaxis(axis, deg)) if deg else rq
            outs.append(q / np.linalg.norm(q))
        oacc = add_accessor(add_bytes(np.array(outs, np.float32).tobytes()), len(outs), "VEC4", 5126)
        samplers.append({"input": tacc, "output": oacc, "interpolation": "LINEAR"})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": ni, "path": "rotation"}})
    g.setdefault("animations", []).append({"name": name, "channels": channels, "samplers": samplers})

FPS = 30
# grip_full_right: fingers curl 60/segment, thumb (finger1-*) Z -50 (tip-wrist 0.106 -> 0.064), wrist X +15 (hand up), hold, release.
fingers = [f"finger{f}-{s}.R" for f in (2, 3, 4, 5) for s in (1, 2, 3)]
thumb = [f"finger1-{s}.R" for s in (1, 2, 3)]
F = {n: ((1, 0, 0), 60) for n in fingers}
T = {n: ((0, 0, 1), -50) for n in thumb}
Wr = {"wrist.R": ((1, 0, 0), 15)}
hold = {**F, **T, **Wr}
clip("grip_full_right", FPS, [(1, {}), (30, hold), (60, hold), (90, {})], fingers + thumb + ["wrist.R"])
g["buffers"][0]["byteLength"] = len(binb)
jb = json.dumps(g, separators=(",", ":")).encode()
while len(jb) % 4: jb += b" "
bin_pad = bytes(binb) + b"\x00" * ((4 - len(binb) % 4) % 4)
total = 12 + 8 + len(jb) + 8 + len(bin_pad)
with open(DST, "wb") as f:
    f.write(struct.pack("<4sII", b"glTF", 2, total))
    f.write(struct.pack("<I4s", len(jb), b"JSON")); f.write(jb)
    f.write(struct.pack("<I4s", len(bin_pad), b"BIN\x00")); f.write(bin_pad)
print("WROTE", DST, total)
