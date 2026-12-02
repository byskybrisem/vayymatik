import struct, json
import numpy as np
b = open("out/human_clean_anim.glb", "rb").read()
cl, ct = struct.unpack("<I4s", b[12:20]); g = json.loads(b[20:20 + cl])
off = 20 + cl; bl, _ = struct.unpack("<I4s", b[off:off + 8]); binb = b[off + 8:off + 8 + bl]
assert struct.unpack("<4sII", b[:12])[2] == len(b)
names = {n.get("name"): i for i, n in enumerate(g["nodes"])}
parent = {c: i for i, n in enumerate(g["nodes"]) for c in n.get("children", [])}
def q2m(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w), 0], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w), 0], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y), 0], [0, 0, 0, 1]])
def local(i, override):
    n = g["nodes"][i]
    if "matrix" in n: M = np.array(n["matrix"]).reshape(4, 4).T
    else:
        M = np.eye(4); M[:3, 3] = n.get("translation", [0, 0, 0]); M = M @ q2m(override.get(i, n.get("rotation", [0, 0, 0, 1])))
        if "scale" in n: M = M @ np.diag(list(n["scale"]) + [1.0])
    return M
def world(i, override):
    M = local(i, override); p = parent.get(i)
    return M if p is None else world(p, override) @ M
def sample(anim, t):
    out = {}
    for ch in anim["channels"]:
        s = anim["samplers"][ch["sampler"]]
        ta = g["accessors"][s["input"]]; oa = g["accessors"][s["output"]]
        def read(a):
            bv = g["bufferViews"][a["bufferView"]]; n = {"SCALAR": 1, "VEC4": 4}[a["type"]]
            st = bv.get("byteOffset", 0)
            return np.frombuffer(binb[st:st + a["count"] * n * 4], dtype="<f4").reshape(a["count"], n)
        T = read(ta)[:, 0]; O = read(oa)
        k = np.searchsorted(T, t, side="right") - 1; k = min(max(k, 0), len(T) - 2)
        f = (t - T[k]) / (T[k + 1] - T[k]); q = O[k] * (1 - f) + O[k + 1] * f
        out[ch["target"]["node"]] = q / np.linalg.norm(q)
    return out
for anim in g["animations"]:
    print("CLIP", anim["name"], "channels", len(anim["channels"]))
rest = {}
ov_rest = {}
sh = world(names["upperarm01.R"], {})[:3, 3]; wr_rest = world(names["wrist.R"], {})[:3, 3]
ov = sample([a for a in g["animations"] if a["name"] == "gesture_right_arm"][0], 1.0)
ov_hold = sample([a for a in g["animations"] if a["name"] == "gesture_right_arm"][0], 1.0)
g_hold = sample([a for a in g["animations"] if a["name"] == "gesture_right_arm"][0], 0.9)
wr = world(names["wrist.R"], g_hold)[:3, 3]; sh2 = world(names["upperarm01.R"], g_hold)[:3, 3]
print("REST wrist-shoulder dy,dx", np.round(wr_rest - sh, 3)[1], np.round(wr_rest - sh, 3)[0])
print("HOLD wrist-shoulder dy,dx", np.round(wr - sh2, 3)[1], np.round(wr - sh2, 3)[0], "dist", round(float(np.linalg.norm(wr - sh2)), 3))
print("--- variants (upper Z-90 fixed; elbow X deg) ---")
from math import radians
def qaxis(axis, deg):
    a = np.array(axis, float); a /= np.linalg.norm(a); t = radians(deg) / 2
    return np.concatenate([a * np.sin(t), [np.cos(t)]])
def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz])
def restq(i): return np.array(g["nodes"][i].get("rotation", [0,0,0,1.0]), float)
U = names["upperarm01.R"]; L = names["lowerarm01.R"]
for elb in (0, 30, 45, 60, 90):
    ovd = {U: qmul(restq(U), qaxis((0,0,1), -90)), L: qmul(restq(L), qaxis((1,0,0), elb))}
    sh = world(U, ovd)[:3, 3]; wr = world(names["wrist.R"], ovd)[:3, 3]
    print("ELB", elb, "wrist dy", round(float(wr[1]-sh[1]),3), "dx", round(float(wr[0]-sh[0]),3), "dist", round(float(np.linalg.norm(wr-sh)),3))
