# Solve finger curl axis on the cleaned GLB rest pose (glTF node-local axes). Prints candidate ranking.
import struct, json, math, sys
import numpy as np
sys.argv += []
GLB = sys.argv[1] if len(sys.argv) > 1 else "assets/models/human/human_mpfb_clean_rig.glb"
b = open(GLB, "rb").read()
cl, _ = struct.unpack("<I4s", b[12:20]); g = json.loads(b[20:20 + cl])
names = {n.get("name"): i for i, n in enumerate(g["nodes"])}
parent = {c: i for i, n in enumerate(g["nodes"]) for c in n.get("children", [])}
def q2m(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w), 0], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w), 0], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y), 0], [0, 0, 0, 1]])
def local(i, ov):
    n = g["nodes"][i]
    M = np.eye(4); M[:3, 3] = n.get("translation", [0, 0, 0])
    return M @ q2m(ov.get(i, n.get("rotation", [0, 0, 0, 1])))
def world(i, ov):
    M = local(i, ov); p = parent.get(i)
    return M if p is None else world(p, ov) @ M
def qaxis(axis, deg):
    a = np.array(axis, float); a /= np.linalg.norm(a); t = math.radians(deg) / 2
    return np.concatenate([a * math.sin(t), [math.cos(t)]])
def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz])
def rq(i): return np.array(g["nodes"][i].get("rotation", [0, 0, 0, 1.0]), float)
if __name__ == "__main__":
    W = names["wrist.R"]
    fingers = [("finger2-1.R", "finger2-2.R", "finger2-3.R")]
    tip = names["finger2-3.R"]
    wr = world(W, {})[:3, 3]
    rest = np.linalg.norm(world(tip, {})[:3, 3] - wr)
    print("REST_TIP_DIST", round(float(rest), 4))
    for ax_name, ax in {"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}.items():
        for sgn in (1, -1):
            ov = {}
            for seg in fingers[0]:
                i = names[seg]; ov[i] = qmul(rq(i), qaxis(ax, sgn * 60))
            d = np.linalg.norm(world(tip, ov)[:3, 3] - wr)
            print("CURL", ax_name, sgn, "tip_dist", round(float(d), 4))
