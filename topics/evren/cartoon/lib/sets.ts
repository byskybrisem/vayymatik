// Diorama sets for "Tek Kişilik Evren": studio island, factory, clock, neural brain, toy planet and star field.
// Every builder returns { group, update(t, k) }: t = seconds inside the scene (loops), k = 0..1 assembly progress.
// update() is a pure function of (t, k). Static geometry is baked into one mesh per finish per animated part.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PAL, gear, letters, lacquer, rbox, rcyl, pop, clamp01, smooth, lerp, rnd } from "./mat";

export type SetPiece = { group: THREE.Group; update: (t: number, k: number) => void };
type V3 = [number, number, number];
const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const fract = (x: number) => x - Math.floor(x);

// ───────────────────────── kit: vertex-coloured finishes, so a whole part is only a few draw calls ─────────────────────────
type Fin = "matte" | "satin" | "gloss" | "metal" | "brush" | "glow";
/** roughness, metalness per finish: carried as a vertex attribute so every part is one lit mesh + one glow mesh */
const RM: Record<Fin, [number, number]> = { matte: [0.82, 0], satin: [0.44, 0.08], gloss: [0.2, 0.05], metal: [0.24, 1], brush: [0.48, 0.85], glow: [1, 0] };
const finishes = () => {
  const std = new THREE.MeshStandardMaterial({ vertexColors: true });
  std.onBeforeCompile = (sh) => {
    sh.vertexShader = "attribute vec2 rm;\nvarying vec2 vRM;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRM = rm;");
    sh.fragmentShader = "varying vec2 vRM;\n" + sh.fragmentShader.replace("#include <roughnessmap_fragment>", "float roughnessFactor = vRM.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vRM.y;");
  };
  std.customProgramCacheKey = () => "vayy-rm";
  return { std, glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
};
type Mats = ReturnType<typeof finishes>;

/** bake a colour into a geometry (linear, k > 1 = HDR) and strip everything but position/normal/color */
const paint = (g: THREE.BufferGeometry, color: string | THREE.Color, k = 1, f: Fin = "satin") => {
  const h = g.index ? g.toNonIndexed() : g;
  for (const a of Object.keys(h.attributes)) if (a !== "position" && a !== "normal") h.deleteAttribute(a);
  const c = new THREE.Color(color).multiplyScalar(k), n = h.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  h.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  const rm = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) rm.set(RM[f], i * 2);
  h.setAttribute("rm", new THREE.BufferAttribute(rm, 2));
  return h;
};
const xf = (g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1) =>
  g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === "number" ? V(s, s, s) : V(...s)));

class Bag {
  private m = new Map<"std" | "glow", THREE.BufferGeometry[]>();
  private push(f: Fin, g: THREE.BufferGeometry) {
    const key = f === "glow" ? "glow" : "std"; let l = this.m.get(key); if (!l) this.m.set(key, (l = [])); l.push(g); return this;
  }
  add(f: Fin, color: string | THREE.Color, g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], k = 1) {
    return this.push(f, paint(xf(g, p, r), color, k, f));
  }
  /** rounded box; small boxes get fewer bevel segments */
  box(f: Fin, c: string, w: number, h: number, d: number, p: V3, r: V3 = [0, 0, 0], bev = 0.025, k = 1) {
    return this.add(f, c, rbox(w, h, d, bev, Math.max(w, h, d) > 0.6 ? 2 : 1), p, r, k);
  }
  /** rounded cylinder, axis Y (rotate with r) */
  cyl(f: Fin, c: string, rad: number, h: number, p: V3, r: V3 = [0, 0, 0], bev = 0.015, seg?: number, k = 1) {
    return this.add(f, c, rcyl(rad, h, bev, seg ?? (rad > 1 ? 72 : rad > 0.25 ? 32 : rad > 0.08 ? 18 : 10)), p, r, k);
  }
  /** capsule-ish strut between two points */
  rod(f: Fin, c: string, a: V3, b: V3, rad: number, k = 1, seg = 8) {
    const va = V(...a), d = V(...b).sub(va), len = d.length();
    const g = new THREE.CylinderGeometry(rad, rad, len, seg, 1);
    g.applyMatrix4(new THREE.Matrix4().compose(va.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1)));
    return this.push(f, paint(g, c, k, f));
  }
  torus(f: Fin, c: string, R: number, r: number, p: V3, rot: V3 = [0, 0, 0], k = 1, arc = TAU) {
    return this.add(f, c, new THREE.TorusGeometry(R, r, r > 0.04 ? 12 : 6, Math.max(12, Math.min(96, Math.round(R * 70))), arc), p, rot, k);
  }
  ball(f: Fin, c: string, rad: number, p: V3, k = 1) { return this.add(f, c, new THREE.IcosahedronGeometry(rad, rad > 0.1 ? 3 : 1), p, [0, 0, 0], k); }
  /** one mesh per finish; geometry is re-expressed around `pivot` and the group sits there */
  build(M: Mats, pivot: V3 = [0, 0, 0]) {
    const grp = new THREE.Group(); grp.position.set(...pivot);
    for (const [f, list] of this.m) {
      const g = mergeGeometries(list)!; g.translate(-pivot[0], -pivot[1], -pivot[2]);
      const o = new THREE.Mesh(g, M[f]); o.castShadow = o.receiveShadow = f !== "glow"; grp.add(o);
    }
    return grp;
  }
}
const bag = () => new Bag();

/** staggered springy assembly: register objects, then call apply(k) */
const assembler = () => {
  const list: { o: THREE.Object3D; base: THREE.Vector3; s0: THREE.Vector3; start: number; from: THREE.Vector3; dur: number }[] = [];
  return {
    add<T extends THREE.Object3D>(o: T, start: number, from: V3 = [0, 0.7, 0], dur = 0.24) { list.push({ o, base: o.position.clone(), s0: o.scale.clone(), start, from: V(...from), dur }); return o; },
    apply(k: number) {
      for (const a of list) {
        const s = k >= 1 ? 1 : pop(k, a.start, a.dur);
        a.o.visible = s > 0.002;
        a.o.scale.copy(a.s0).multiplyScalar(Math.max(s, 0.001));
        a.o.position.copy(a.base).addScaledVector(a.from, Math.pow(1 - clamp01((k - a.start) / a.dur), 3));
      }
    },
  };
};

const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true) => {
  const o = new THREE.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = shadow; o.frustumCulled = false; return o;
};
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler();
const setI = (o: THREE.InstancedMesh, i: number, p: THREE.Vector3, q: THREE.Quaternion, s: number, sy = s, sz = s) => { o.setMatrixAt(i, M4.compose(p, q, V(s, sy, sz))); };
const qe = (x: number, y: number, z: number) => Q.setFromEuler(EU.set(x, y, z));

/** flat slab with rounded corners in plan and bevelled edges; top face at y = 0 */
const slab = (w: number, d: number, h: number, r: number, bev = 0.025) => {
  const s = new THREE.Shape(), x = w / 2 - bev, z = d / 2 - bev;
  s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r); s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z);
  s.lineTo(-x + r, z); s.quadraticCurveTo(-x, z, -x, z - r); s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 8 });
  g.rotateX(-Math.PI / 2); g.translate(0, -h + bev, 0); return g;
};
/** floating 3D word fitted to `maxW`; each letter pops separately and bobs */
const wordmark = (text: string, maxW: number, m: THREE.Material, y: number, z: number, start: number, arc: number) => {
  const probe = letters(text, 1, 0.01, m, 0.035).userData.width as number;
  const size = maxW / (probe + 0.03);
  const g = letters(text, size, size * 0.42, m, 0.035 * size);
  g.position.set(0, y, z);
  const half = (g.userData.width as number) / 2, n = g.children.length;
  const update = (t: number, k: number) => {
    g.children.forEach((o, j) => {
      const u = (o.userData.x as number) / half, s = k >= 1 ? 1 : pop(k, start + j * ((0.98 - start - 0.2) / n), 0.2);
      o.visible = s > 0.002; o.scale.setScalar(Math.max(s, 0.001));
      o.position.set(o.userData.x as number, arc * (1 - u * u) + 0.018 * Math.sin(t * 2 + j * 0.6) - (1 - Math.min(s, 1)) * 0.5, 0);
      o.rotation.set(0, (1 - s) * 2.2, -u * arc * 0.7);
    });
  };
  return { group: g, update };
};

// ───────────────────────────────────────────── 1. floating film studio ─────────────────────────────────────────────
export const buildStudio = (): SetPiece => {
  const M = finishes(), group = new THREE.Group(), A = assembler();
  const addPart = (b: Bag, pivot: V3, start: number, from?: V3, dur?: number) => { const g = b.build(M, pivot); group.add(A.add(g, start, from, dur)); return g; };
  const INK = "#20234f", INK2 = "#2c3070", GOLD = PAL.gold, CH = "#1d1f29", STEEL = "#aab3c8", CREAM = PAL.cream;

  // deck: layered lacquer discs, inlaid rings, panel seams, rivets, glowing rim
  const deck = bag();
  deck.cyl("satin", "#272b66", 2.56, 0.16, [0, -0.08, 0], [0, 0, 0], 0.045, 96);
  deck.cyl("metal", "#c9a060", 2.63, 0.05, [0, -0.155, 0], [0, 0, 0], 0.02, 96);
  deck.cyl("gloss", INK, 2.5, 0.2, [0, -0.27, 0], [0, 0, 0], 0.06, 96);
  deck.cyl("brush", "#3b3f66", 2.3, 0.14, [0, -0.43, 0], [0, 0, 0], 0.05, 72);
  deck.cyl("gloss", "#343a86", 0.82, 0.012, [0, 0.002, 0], [0, 0, 0], 0.004, 64);
  deck.torus("metal", "#e0b868", 0.86, 0.018, [0, 0.008, 0], [Math.PI / 2, 0, 0]);
  deck.torus("glow", PAL.cyan, 0.76, 0.006, [0, 0.012, 0], [Math.PI / 2, 0, 0], 1.3);
  deck.torus("metal", "#7b82b8", 1.55, 0.008, [0, 0.002, 0], [Math.PI / 2, 0, 0]);
  deck.torus("metal", "#e0b868", 2.34, 0.016, [0, 0.004, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.196; deck.box("matte", "#15173a", 0.012, 0.006, 1.46, [Math.sin(a) * 1.6, 0.001, Math.cos(a) * 1.6], [0, a, 0], 0.003); }
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; deck.ball("metal", "#d9dced", 0.022, [Math.sin(a) * 2.44, 0.004, Math.cos(a) * 2.44]); }
  deck.torus("glow", PAL.violet, 2.575, 0.022, [0, -0.02, 0], [Math.PI / 2, 0, 0], 2.4);
  deck.torus("glow", PAL.cyan, 2.51, 0.014, [0, -0.31, 0], [Math.PI / 2, 0, 0], 2.0);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU, c = Math.cos(a), s = Math.sin(a);
    deck.box("satin", "#11132c", 0.2, 0.09, 0.05, [s * 2.49, -0.23, c * 2.49], [0, a, 0], 0.012);
    for (let j = -1; j <= 1; j++) deck.box("metal", "#8a90b8", 0.15, 0.01, 0.015, [s * 2.515, -0.23 + j * 0.026, c * 2.515], [0, a, 0], 0.004);
    if (i % 3 === 0) deck.ball("glow", i % 6 ? PAL.magenta : PAL.gold, 0.028, [Math.sin(a + 0.087) * 2.5, -0.23, Math.cos(a + 0.087) * 2.5], 2.2);
  }
  // cables and floor marks
  const cable = (pts: V3[], c: string) => { const cur = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))); deck.add("satin", c, new THREE.TubeGeometry(cur, 48, 0.022, 6)); };
  cable([[1.75, 0.03, -0.9], [1.3, 0.025, -0.35], [1.75, 0.025, 0.1], [2.1, 0.025, -0.15], [2.25, 0.02, -0.5]], "#111218");
  cable([[-1.45, 0.025, -1.45], [-0.8, 0.025, -1.2], [-0.2, 0.025, -1.55], [0.5, 0.025, -1.35], [1.5, 0.025, -1.2]], "#0d0e14");
  cable([[-2.0, 0.025, -0.1], [-1.55, 0.025, -0.45], [-1.6, 0.025, -0.95], [-1.45, 0.025, -1.45]], "#c24a1e");
  for (const [x, z] of [[-0.95, 0.75], [0.95, 0.75]] as const) for (const r of [0.6, -0.6]) deck.box("satin", GOLD, 0.24, 0.008, 0.055, [x, 0.004, z], [0, r, 0], 0.003);
  addPart(deck, [0, -0.2, 0], 0, [0, -1.2, 0], 0.22);

  // rock under the deck: facetted body + boulders + hanging crystals
  const rock = bag();
  const prof: [number, number][] = [[0.02, -2.12], [0.3, -1.9], [0.62, -1.62], [0.95, -1.45], [1.3, -1.12], [1.72, -0.95], [2.0, -0.72], [2.22, -0.55], [2.2, -0.45]];
  const body = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 22).toNonIndexed(), bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    if (y > -0.5 || y < -2.1) continue;
    const a = Math.round(((Math.atan2(x, z) + TAU) % TAU) / TAU * 22) % 22, lv = Math.round(y * 100);
    const f = 0.82 + 0.34 * rnd(a * 7 + 3, lv);
    bp.setXYZ(i, x * f, y + 0.14 * (rnd(a, lv + 9) - 0.5), z * f);
  }
  body.computeVertexNormals();
  const rp = paint(body, "#4a3f7a", 1, "matte"), col = rp.attributes.color as THREE.BufferAttribute, c0 = new THREE.Color("#211b44"), c1 = new THREE.Color("#5a4a8c"), cc = new THREE.Color();
  for (let i = 0; i < col.count; i += 3) { const y = rp.attributes.position.getY(i); cc.copy(c0).lerp(c1, clamp01((y + 2.1) / 1.6)).multiplyScalar(0.8 + 0.45 * rnd(i, 4)); for (let j = 0; j < 3; j++) col.setXYZ(i + j, cc.r, cc.g, cc.b); }
  const rockMesh = new THREE.Mesh(rp, M.std); rockMesh.castShadow = rockMesh.receiveShadow = true;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.1, r = 1.55 + 0.55 * rnd(i, 1), y = -0.55 - 0.5 * rnd(i, 2) * (2.3 - r);
    rock.add("matte", i % 3 ? "#453a73" : "#57498a", new THREE.DodecahedronGeometry(0.2 + 0.17 * rnd(i, 3), 0), [Math.sin(a) * r, y - 0.08, Math.cos(a) * r], [rnd(i, 5) * 3, rnd(i, 6) * 3, 0]);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.5, r = 0.9 + 0.8 * rnd(i, 8), y = -0.55 - (2.2 - r) * 0.82;
    rock.add("glow", i % 2 ? PAL.violet : PAL.cyan, new THREE.OctahedronGeometry(1, 0).scale(0.06, 0.2, 0.06), [Math.sin(a) * r, y, Math.cos(a) * r], [0.35 * Math.cos(a), 0, -0.35 * Math.sin(a)], 1.7);
  }
  const rg = rock.build(M, [0, -0.7, 0]); rockMesh.position.y = 0.7; rg.add(rockMesh); group.add(A.add(rg, 0.03, [0, -1.6, 0], 0.26));
  // little floating shards around
  const shards = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const s = bag(), a = (i / 7) * TAU + 0.9, r = 2.45 + 0.4 * rnd(i, 11), p: V3 = [Math.sin(a) * r, -1.35 - 0.7 * rnd(i, 12), Math.cos(a) * r];
    s.add("matte", "#4b3f7c", new THREE.DodecahedronGeometry(0.09 + 0.1 * rnd(i, 13), 0), p, [i, i * 2, 0]);
    s.torus("glow", i % 2 ? PAL.cyan : PAL.magenta, 0.06, 0.008, [p[0], p[1] - 0.2, p[2]], [Math.PI / 2, 0, 0], 2);
    const g = s.build(M, p); const holder = new THREE.Group(); holder.add(g); shards.add(holder); A.add(g, 0.1 + i * 0.03);
  }
  group.add(shards);

  // cinema camera on a crane
  const PIV: V3 = [1.68, 0, -1.12];
  const crane = new THREE.Group(); crane.position.set(...PIV);
  const base = bag();
  base.cyl("gloss", CH, 0.34, 0.12, [0, 0.14, 0], [0, 0, 0], 0.04);
  base.cyl("metal", GOLD, 0.28, 0.04, [0, 0.22, 0]);
  base.cyl("brush", STEEL, 0.085, 0.7, [0, 0.58, 0]);
  base.cyl("gloss", PAL.orange, 0.125, 0.14, [0, 0.93, 0], [0, 0, 0], 0.03);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.6; base.rod("brush", STEEL, [0, 0.2, 0], [Math.sin(a) * 0.46, 0.07, Math.cos(a) * 0.46], 0.028); base.cyl("satin", "#0c0d12", 0.075, 0.07, [Math.sin(a) * 0.48, 0.075, Math.cos(a) * 0.48], [Math.PI / 2, a, 0]); base.cyl("metal", STEEL, 0.03, 0.085, [Math.sin(a) * 0.48, 0.075, Math.cos(a) * 0.48], [Math.PI / 2, a, 0]); }
  const bg = base.build(M, [0, 0, 0]); crane.add(bg);
  const swing = new THREE.Group(); swing.position.y = 1.0; crane.add(swing);
  const HEAD: V3 = [-0.62, 0.5, 0.3], TAIL: V3 = [0.34, -0.2, -0.17];
  const arm = bag();
  for (const off of [0.055, -0.055]) arm.rod("gloss", PAL.orange, [TAIL[0], TAIL[1] + off, TAIL[2]], [HEAD[0], HEAD[1] + off - 0.2, HEAD[2]], 0.027);
  for (let i = 0; i <= 6; i++) { const u = i / 6, p: V3 = [lerp(TAIL[0], HEAD[0], u), lerp(TAIL[1], HEAD[1] - 0.2, u), lerp(TAIL[2], HEAD[2], u)]; arm.rod("metal", STEEL, [p[0], p[1] - 0.055, p[2]], [p[0], p[1] + 0.055, p[2]], 0.014); }
  arm.cyl("metal", GOLD, 0.075, 0.2, [0, 0, 0], [Math.PI / 2, 0.55, 0]);
  for (let i = 0; i < 3; i++) arm.cyl("satin", CH, 0.16, 0.055, [TAIL[0] + 0.05 * i, TAIL[1] - 0.04 * i, TAIL[2] - 0.028 * i], [0, 0, Math.PI / 2 - 0.55], 0.015);
  arm.cyl("metal", STEEL, 0.04, 0.22, [HEAD[0], HEAD[1] - 0.2, HEAD[2]]);
  swing.add(arm.build(M));
  const cam = bag();
  cam.box("gloss", "#262a3d", 0.3, 0.32, 0.46, [0, 0, 0], [0, 0, 0], 0.06);
  cam.box("satin", PAL.orange, 0.312, 0.045, 0.47, [0, -0.085, 0], [0, 0, 0], 0.008);
  cam.box("metal", STEEL, 0.314, 0.012, 0.472, [0, -0.045, 0], [0, 0, 0], 0.003);
  for (const x of [-0.156, 0.156]) { cam.box("satin", "#151721", 0.012, 0.16, 0.26, [x, 0.04, -0.02], [0, 0, 0], 0.004); for (let i = 0; i < 4; i++) cam.ball("metal", "#dfe3f0", 0.012, [x * 1.04, i < 2 ? 0.1 : -0.02, i % 2 ? 0.09 : -0.13]); for (let j = 0; j < 4; j++) cam.box("matte", "#05060a", 0.008, 0.012, 0.14, [x * 1.045, 0.015 + j * 0.026, -0.02], [0, 0, 0], 0.003); }
  cam.cyl("satin", "#10121a", 0.115, 0.14, [0, 0, 0.29], [Math.PI / 2, 0, 0]);
  cam.torus("metal", GOLD, 0.115, 0.013, [0, 0, 0.27]);
  cam.cyl("metal", STEEL, 0.103, 0.07, [0, 0, 0.385], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; cam.box("matte", "#0a0b10", 0.014, 0.014, 0.07, [Math.sin(a) * 0.116, Math.cos(a) * 0.116, 0.32], [0, 0, -a], 0.003); }
  cam.cyl("gloss", "#0e2350", 0.088, 0.02, [0, 0, 0.425], [Math.PI / 2, 0, 0]);
  cam.torus("glow", PAL.cyan, 0.063, 0.007, [0, 0, 0.44], [0, 0, 0], 2);
  cam.ball("glow", "#dff6ff", 0.014, [-0.033, 0.033, 0.44], 2.2);
  for (const [x, y, rx, ry] of [[0, 0.155, -0.32, 0], [0, -0.155, 0.32, 0], [0.155, 0, 0, 0.32], [-0.155, 0, 0, -0.32]] as const)
    cam.box("satin", "#14151f", x === 0 ? 0.34 : 0.018, x === 0 ? 0.018 : 0.32, 0.17, [x, y, 0.5], [rx, ry, 0], 0.007);
  cam.box("metal", GOLD, 0.27, 0.016, 0.02, [0, 0.182, 0.575], [0, 0, 0], 0.006);
  for (const [z, r] of [[-0.14, 0.17], [0.15, 0.135]] as const) {
    cam.cyl("gloss", "#1a1c2a", r, 0.11, [0, 0.16 + r, z], [0, 0, Math.PI / 2], 0.035);
    for (const x of [-0.062, 0.062]) { cam.torus("metal", GOLD, r * 0.78, 0.012, [x, 0.16 + r, z], [0, Math.PI / 2, 0]); cam.cyl("metal", STEEL, 0.038, 0.02, [x, 0.16 + r, z], [0, 0, Math.PI / 2]); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; cam.cyl("matte", "#04050a", r * 0.17, 0.008, [x * 0.92, 0.16 + r + Math.sin(a) * r * 0.48, z + Math.cos(a) * r * 0.48], [0, 0, Math.PI / 2], 0.002, 12); } }
    cam.box("metal", STEEL, 0.05, 0.08, 0.07, [0, 0.18, z], [0, 0, 0], 0.012);
  }
  cam.cyl("satin", CH, 0.045, 0.28, [0.215, 0.09, -0.12], [Math.PI / 2, 0, 0]);
  cam.cyl("satin", "#090a0f", 0.066, 0.06, [0.215, 0.09, -0.28], [Math.PI / 2, 0, 0]);
  cam.ball("glow", PAL.red, 0.028, [0.11, 0.175, 0.19], 2.6);
  cam.box("metal", STEEL, 0.14, 0.07, 0.2, [0, -0.19, 0], [0, 0, 0], 0.02);
  const head = cam.build(M); head.position.set(...HEAD); head.lookAt(V(-1.78 + 0.0, 0.0, 2.6)); // aims at the actor / audience
  swing.add(head);
  group.add(A.add(crane, 0.2, [0.3, 1.4, 0]));

  // fresnel spotlights with barn doors and soft beams
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const spot = (pos: V3, h: number, aim: V3, warm: string, start: number) => {
    const root = new THREE.Group(); root.position.set(...pos);
    const tri = bag();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.3, f: V3 = [Math.sin(a) * 0.34, 0.035, Math.cos(a) * 0.34]; tri.rod("brush", STEEL, [0, h * 0.42, 0], f, 0.02); tri.rod("metal", STEEL, [0, h * 0.2, 0], [f[0] * 0.55, h * 0.22, f[2] * 0.55], 0.01); tri.ball("satin", "#0c0d12", 0.04, f); }
    tri.rod("metal", STEEL, [0, h * 0.2, 0], [0, h * 0.72, 0], 0.028);
    tri.rod("brush", STEEL, [0, h * 0.7, 0], [0, h - 0.19, 0], 0.018);
    for (const y of [h * 0.42, h * 0.72]) tri.cyl("gloss", PAL.orange, 0.045, 0.06, [0, y, 0]);
    root.add(tri.build(M));
    const lamp = bag();
    lamp.cyl("gloss", "#2a2e48", 0.19, 0.28, [0, 0, -0.02], [Math.PI / 2, 0, 0], 0.06);
    for (let i = 0; i < 4; i++) lamp.torus("satin", "#12131c", 0.165 - i * 0.012, 0.014, [0, 0, -0.17 - i * 0.022]);
    lamp.torus("metal", GOLD, 0.175, 0.025, [0, 0, 0.13]);
    lamp.cyl("glow", warm, 0.15, 0.012, [0, 0, 0.128], [Math.PI / 2, 0, 0], 0.004, 32, 1.7);
    for (const r of [0.05, 0.095, 0.135]) lamp.torus("satin", "#b9a27a", r, 0.004, [0, 0, 0.137]);
    for (const [x, y, rx, ry] of [[0, 0.235, -0.65, 0], [0, -0.235, 0.65, 0], [0.235, 0, 0, 0.65], [-0.235, 0, 0, -0.65]] as const) lamp.box("satin", "#15161e", x === 0 ? 0.3 : 0.016, x === 0 ? 0.016 : 0.3, 0.17, [x, y, 0.2], [rx, ry, 0], 0.006);
    for (const x of [-0.215, 0.215]) { lamp.rod("metal", STEEL, [x, 0, 0], [x, -0.19, 0], 0.016); lamp.cyl("metal", GOLD, 0.038, 0.03, [x, 0, 0], [0, 0, Math.PI / 2]); }
    lamp.box("metal", STEEL, 0.45, 0.028, 0.05, [0, -0.2, 0], [0, 0, 0], 0.008);
    const lg = lamp.build(M); lg.position.y = h; root.add(lg);
    lg.lookAt(V(...aim));
    const cone = new THREE.CylinderGeometry(0.62, 0.14, 1.5, 40, 10, true); cone.rotateX(Math.PI / 2); cone.translate(0, 0, 0.9);
    const cp = cone.attributes.position, cols = new Float32Array(cp.count * 3), wc = new THREE.Color(warm);
    for (let i = 0; i < cp.count; i++) { const u = clamp01((cp.getZ(i) - 0.15) / 1.5), a = 0.055 * Math.pow(1 - u, 1.6); cols.set([wc.r * a, wc.g * a, wc.b * a], i * 3); }
    cone.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const beam = new THREE.Mesh(cone, beamMat); lg.add(beam);
    group.add(A.add(root, start, [0, 1.2, 0]));
    return lg;
  };
  spot([-1.82, 0, -1.12], 1.62, [0.1, 0.35, 0.35], "#ffd9a0", 0.28);
  spot([2.22, 0, 0.42], 0.82, [0.2, 0.75, 0.15], "#a9dcff", 0.36);

  // director's chair
  const ch = bag(), wood = "#c47a3d";
  for (const x of [-0.24, 0.24]) {
    ch.rod("satin", wood, [x, 0.02, -0.2], [x, 0.5, 0.2], 0.022); ch.rod("satin", wood, [x, 0.02, 0.2], [x, 0.5, -0.2], 0.022);
    ch.box("satin", wood, 0.06, 0.035, 0.46, [x, 0.66, 0], [0, 0, 0], 0.012); ch.rod("satin", wood, [x, 0.48, 0.19], [x, 0.66, 0.19], 0.02); ch.rod("satin", wood, [x, 0.48, -0.19], [x, 1.02, -0.22], 0.022);
    ch.ball("metal", GOLD, 0.028, [x, 1.04, -0.222]); ch.cyl("metal", GOLD, 0.017, 0.06, [x, 0.26, 0], [0, 0, Math.PI / 2]);
  }
  ch.box("matte", PAL.red, 0.47, 0.035, 0.38, [0, 0.5, 0], [0, 0, 0], 0.014);
  ch.box("matte", PAL.red, 0.47, 0.19, 0.028, [0, 0.89, -0.212], [-0.05, 0, 0], 0.012);
  for (const y of [0.82, 0.96]) ch.box("satin", CREAM, 0.44, 0.012, 0.008, [0, y, -0.196], [-0.05, 0, 0], 0.003);
  ch.add("metal", GOLD, gear(0.045, 5, 0.015, 0.022, 0.012), [0, 0.89, -0.19]);
  ch.rod("metal", STEEL, [-0.24, 0.16, 0.1], [0.24, 0.16, 0.1], 0.014);
  const chair = ch.build(M); chair.scale.setScalar(1.05); chair.position.set(-1.8, 0, 0.55); chair.rotation.y = 0.75; group.add(A.add(chair, 0.44));
  // megaphone + apple box beside the chair
  const props = bag();
  props.box("satin", "#d99a55", 0.34, 0.2, 0.24, [-1.42, 0.1, 1.45], [0, 0.4, 0], 0.03);
  props.box("matte", "#6e4424", 0.13, 0.05, 0.245, [-1.42, 0.12, 1.45], [0, 0.4, 0], 0.01);
  props.add("gloss", PAL.magenta, new THREE.CylinderGeometry(0.1, 0.035, 0.26, 24), [-1.42, 0.3, 1.45], [0, 0.4, -1.35]);
  props.torus("satin", CREAM, 0.1, 0.014, [-1.3, 0.327, 1.4], [0, 0.4 + Math.PI / 2, 0.22]);
  addPart(props, [-1.42, 0, 1.45], 0.5);

  // clapperboard
  const CW = 0.82, CH2 = 0.5;
  const cb = bag();
  cb.box("gloss", "#171922", CW, CH2, 0.09, [0, CH2 / 2 + 0.06, 0], [0, 0, 0], 0.03);
  cb.box("metal", STEEL, CW + 0.03, 0.035, 0.11, [0, 0.055, 0], [0, 0, 0], 0.012);
  for (let i = 0; i < 3; i++) cb.box("satin", CREAM, CW - 0.1, 0.009, 0.006, [0, 0.14 + i * 0.12, 0.047], [0, 0, 0], 0.002);
  for (const x of [-0.14, 0.16]) cb.box("satin", CREAM, 0.009, 0.24, 0.006, [x, 0.26, 0.047], [0, 0, 0], 0.002);
  for (let i = 0; i < 7; i++) cb.box("matte", "#cfd3e6", 0.05 + 0.08 * rnd(i, 30), 0.028, 0.006, [-0.3 + (i % 3) * 0.29, 0.2 + (i % 2) * 0.12, 0.048], [0, 0, 0.03 * (rnd(i, 31) - 0.5)], 0.002);
  cb.ball("glow", PAL.red, 0.022, [0.31, 0.1, 0.05], 2);
  for (const x of [-0.36, 0.36]) cb.ball("metal", "#dfe3f0", 0.018, [x, 0.51, 0.048]);
  const stripes = (b: Bag, y: number) => {
    b.box("gloss", "#14151c", CW, 0.11, 0.1, [CW / 2, y, 0], [0, 0, 0], 0.022);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Shape(), x0 = 0.04 + i * 0.2; s.moveTo(x0, -0.046); s.lineTo(x0 + 0.095, -0.046); s.lineTo(x0 + 0.15, 0.046); s.lineTo(x0 + 0.055, 0.046); s.closePath();
      b.add("satin", "#f4f1e8", new THREE.ExtrudeGeometry(s, { depth: 0.104, bevelEnabled: false }), [0, y, -0.052]);
    }
  };
  const low = bag(); stripes(low, 0.62);
  const clap = new THREE.Group(), boardG = cb.build(M), lowG = low.build(M); lowG.position.x = -CW / 2;
  clap.add(boardG, lowG);
  const lid = bag(); stripes(lid, 0.055);
  const lidG = new THREE.Group(); lidG.add(lid.build(M)); lidG.position.set(-CW / 2, 0.675, 0); clap.add(lidG);
  const hinge = bag(); hinge.cyl("metal", GOLD, 0.045, 0.13, [-CW / 2 + 0.02, 0.675, 0], [Math.PI / 2, 0, 0]); clap.add(hinge.build(M));
  clap.position.set(1.52, 0, 1.22); clap.rotation.set(0, -0.3, 0); clap.scale.setScalar(0.95); group.add(A.add(clap, 0.52));

  // film reels on stands, spinning
  const reel = (pos: V3, R: number, c: string, dir: number, start: number) => {
    const st = bag();
    st.box("gloss", CH, R * 1.3, 0.07, 0.3, [0, 0.035, 0], [0, 0, 0], 0.025);
    for (const x of [-R * 0.45, R * 0.45]) st.rod("brush", STEEL, [x, 0.05, -0.11], [0, pos[1], -0.11], 0.026);
    st.cyl("metal", GOLD, 0.05, 0.3, [0, pos[1], -0.02], [Math.PI / 2, 0, 0]);
    const w = bag();
    const disc = new THREE.Shape(); disc.absarc(0, 0, R, 0, TAU, false);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, h = new THREE.Path(); h.absarc(Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, R * 0.25, 0, TAU, true); disc.holes.push(h); }
    for (const z of [-0.075, 0.05]) w.add("gloss", c, new THREE.ExtrudeGeometry(disc, { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 40 }), [0, 0, z]);
    w.cyl("satin", "#3a2417", R * 0.82, 0.09, [0, 0, 0], [Math.PI / 2, 0, 0], 0.02, 40);
    for (let i = 1; i < 5; i++) w.torus("satin", "#0e0a0a", R * (0.3 + i * 0.1), 0.006, [0, 0, 0.047]);
    w.torus("metal", STEEL, R * 0.985, 0.016, [0, 0, 0.082]); w.torus("metal", STEEL, R * 0.985, 0.016, [0, 0, -0.075]);
    w.cyl("metal", GOLD, R * 0.2, 0.2, [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; w.ball("matte", "#111", 0.02, [Math.cos(a) * R * 0.11, Math.sin(a) * R * 0.11, 0.1]); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.3; w.ball("metal", "#e8ebf5", 0.014, [Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 0.083]); }
    const root = new THREE.Group(); root.position.set(pos[0], 0, pos[2]); root.rotation.y = -pos[0] * 0.18;
    const wheel = w.build(M); wheel.position.y = pos[1]; root.add(st.build(M), wheel); group.add(A.add(root, start));
    return { wheel, dir };
  };
  const reels = [reel([-0.72, 0.66, -1.78], 0.56, "#c9cfe2", 1, 0.56), reel([0.5, 0.47, -1.98], 0.4, PAL.orange, -1.4, 0.6)];

  // film strip helix: ribbon built along u so the draw range can unroll it
  const P = (u: number, v: number, lift: number) => {
    const th = -1.75 + u * TAU * 1.2, r = 2.93 + 0.1 * Math.sin(u * 9) + lift;
    const y = -1.25 + 2.9 * Math.pow(u, 1.55) + 0.06 * Math.sin(u * 17);
    const tw = 0.35 * Math.sin(u * 11);
    return V(Math.sin(th) * (r + v * Math.sin(tw)), y + v * Math.cos(tw), Math.cos(th) * (r + v * Math.sin(tw)));
  };
  const quads = (list: { u0: number; u1: number; v0: number; v1: number; lift: number; c: THREE.Color }[]) => {
    const pos: number[] = [], colr: number[] = [];
    for (const q of list) {
      const a = P(q.u0, q.v0, q.lift), b = P(q.u1, q.v0, q.lift), c = P(q.u1, q.v1, q.lift), d = P(q.u0, q.v1, q.lift);
      for (const p of [a, b, c, a, c, d]) { pos.push(p.x, p.y, p.z); colr.push(q.c.r, q.c.g, q.c.b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3)); g.computeVertexNormals(); return g;
  };
  const N = 300, dark = new THREE.Color("#2b2d45"), W = 0.17;
  const film: Parameters<typeof quads>[0] = [], lit: typeof film = [];
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N, um = u0 + (u1 - u0) * 0.5;
    for (const s of [-1, 1]) { film.push({ u0, u1, v0: s * W, v1: s * W * 0.86, lift: 0, c: dark }, { u0, u1, v0: s * W * 0.68, v1: s * W * 0.56, lift: 0, c: dark }, { u0, u1: um, v0: s * W * 0.86, v1: s * W * 0.68, lift: 0, c: dark }); }
    if (i % 8 === 0) film.push({ u0, u1, v0: -W * 0.56, v1: W * 0.56, lift: 0, c: dark });
  }
  const frameCols = [PAL.cyan, PAL.violet, PAL.magenta, PAL.gold];
  for (let f = 0; f < N / 8; f++) {
    const a = (f * 8 + 1.2) / N, b = (f * 8 + 7.8) / N, base = new THREE.Color(frameCols[f % 4]);
    for (let j = 0; j < 4; j++) {
      const u0 = lerp(a, b, j / 4), u1 = lerp(a, b, (j + 1) / 4);
      for (const lift of [0.002, -0.002]) lit.push({ u0, u1, v0: -W * 0.53, v1: -W * 0.1, lift, c: base.clone().multiplyScalar(0.42) }, { u0, u1, v0: -W * 0.1, v1: W * 0.53, lift, c: base.clone().multiplyScalar(0.85) });
    }
  }
  const filmMesh = new THREE.Mesh(quads(film), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.35, side: THREE.DoubleSide }));
  const frameMesh = new THREE.Mesh(quads(lit), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  filmMesh.castShadow = true; group.add(filmMesh, frameMesh);

  const gold = new THREE.MeshStandardMaterial({ color: "#ffd466", roughness: 0.25, metalness: 0.85, emissive: new THREE.Color("#ffa51f"), emissiveIntensity: 0.55 });
  const name = wordmark("VAYYMATİK", 2.5, gold, 2.62, -0.95, 0.5, 0.13); group.add(name.group);

  const update = (t: number, k: number) => {
    A.apply(k); name.update(t, k);
    swing.rotation.y = 0.14 * Math.sin(t * 0.65); swing.rotation.z = 0.03 * Math.sin(t * 0.9);
    const close = k >= 1 ? 1 : smooth((k - 0.86) / 0.07);
    lidG.rotation.z = lerp(0.55, 0.0, close) + 0.05 * Math.sin(clamp01((k - 0.93) / 0.07) * Math.PI) + (k >= 1 ? 0.16 * Math.pow(Math.max(0, Math.sin(t * 1.3 - 1.2)), 8) : 0);
    reels.forEach((r) => (r.wheel.rotation.z = -t * 1.6 * r.dir));
    shards.children.forEach((c, i) => (c.position.y = 0.07 * Math.sin(t * 1.3 + i * 2)));
    const rv = smooth((k - 0.3) / 0.6);
    filmMesh.visible = frameMesh.visible = rv > 0;
    filmMesh.geometry.setDrawRange(0, Math.floor((film.length * rv)) * 6);
    frameMesh.geometry.setDrawRange(0, Math.floor((lit.length * rv)) * 6);
  };
  update(0, 1);
  return { group, update };
};

// ───────────────────────────────────────────── 2. factory on a plate ─────────────────────────────────────────────
export const buildFactory = (): SetPiece => {
  const M = finishes(), group = new THREE.Group(), A = assembler();
  const addPart = (b: Bag, pivot: V3, start: number, from?: V3, dur?: number) => { const g = b.build(M, pivot); group.add(A.add(g, start, from, dur)); return g; };
  const OR = PAL.orange, GD = PAL.gold, TE = "#19b3a6", TE2 = "#0f6f74", NV = "#1c2150", CH = "#1d1f29", ST = "#aab3c8", CR = PAL.cream;

  // plate
  const pl = bag();
  pl.add("satin", "#4a4f86", slab(2.4, 2.4, 0.1, 0.24));
  pl.add("metal", "#d8a84e", slab(2.46, 2.46, 0.05, 0.27, 0.015), [0, -0.09, 0]);
  pl.add("gloss", NV, slab(2.36, 2.36, 0.1, 0.22), [0, -0.13, 0]);
  pl.box("matte", "#2a2d52", 2.24, 0.008, 0.42, [0, 0.002, 0.74], [0, 0, 0], 0.003);
  pl.box("matte", "#383c6a", 0.5, 0.008, 0.62, [-0.84, 0.003, 0.2], [0, 0, 0], 0.003);
  for (let i = 0; i < 5; i++) pl.box("satin", CR, 0.03, 0.006, 0.07, [-0.84, 0.009, -0.02 + i * 0.12], [0, 0, 0], 0.002);
  for (let i = 0; i < 26; i++) { const x = -0.975 + i * 0.078; pl.box("satin", i % 2 ? CH : GD, 0.062, 0.012, 0.085, [x, 0.008, 1.085], [0, 0.6, 0], 0.003); }
  for (const x of [-1.09, 1.09]) for (const z of [-1.09, 1.09]) { pl.cyl("metal", "#d9dced", 0.04, 0.025, [x, 0.01, z]); pl.box("matte", CH, 0.05, 0.005, 0.01, [x, 0.025, z], [0, 0.7, 0], 0.001); }
  for (let i = 0; i < 8; i++) { pl.ball("glow", i % 2 ? PAL.cyan : GD, 0.022, [-0.98 + i * 0.28, -0.11, 1.195], 2); }
  addPart(pl, [0, -0.1, 0], 0, [0, -0.8, 0], 0.2);

  // main hall
  const hall = bag(), HX = -0.12, HZ = -0.32, HW = 1.44, HD = 0.66, HH = 0.82;
  const front = HZ + HD / 2;
  hall.box("satin", OR, HW, HH, HD, [HX, HH / 2, HZ], [0, 0, 0], 0.04);
  hall.box("satin", TE2, HW + 0.04, 0.1, HD + 0.04, [HX, 0.05, HZ], [0, 0, 0], 0.02);
  hall.box("satin", CR, HW + 0.06, 0.06, HD + 0.06, [HX, HH + 0.01, HZ], [0, 0, 0], 0.018);
  for (const x of [-HW / 2 + 0.02, HW / 2 - 0.02]) for (const z of [HD / 2, -HD / 2]) hall.box("satin", GD, 0.075, HH, 0.075, [HX + x, HH / 2, HZ + z], [0, 0, 0], 0.022);
  // gear bay panel
  hall.box("gloss", NV, 1.14, 0.64, 0.03, [-0.25, 0.47, front + 0.006], [0, 0, 0], 0.012);
  for (let i = 0; i < 12; i++) for (const y of [0.175, 0.765]) hall.ball("metal", "#d9dced", 0.012, [-0.79 + i * 0.098, y, front + 0.024]);
  // windows right of the bay + sides
  const win = (x: number, y: number, z: number, ry: number) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    hall.box("metal", ST, 0.145, 0.15, 0.022, [x, y, z], [0, ry, 0], 0.008);
    hall.box("glow", "#ffc978", 0.115, 0.12, 0.014, [x + s * 0.01, y, z + c * 0.01], [0, ry, 0], 0.004, 1.35);
    hall.box("satin", CH, 0.008, 0.125, 0.008, [x + s * 0.02, y, z + c * 0.02], [0, ry, 0], 0.002);
    hall.box("satin", CH, 0.12, 0.008, 0.008, [x + s * 0.02, y, z + c * 0.02], [0, ry, 0], 0.002);
    hall.box("satin", CR, 0.17, 0.022, 0.035, [x, y - 0.085, z], [0, ry, 0], 0.006);
  };
  win(0.47, 0.62, front + 0.008, 0); win(0.47, 0.39, front + 0.008, 0);
  for (const z of [-0.14, 0.08]) for (const y of [0.52, 0.28]) { win(HX + HW / 2 + 0.004, y, HZ + z, Math.PI / 2); win(HX - HW / 2 - 0.004, y, HZ + z, -Math.PI / 2); }
  // sawtooth roof
  const sawW = HW / 4;
  for (let i = 0; i < 4; i++) {
    const x0 = HX - HW / 2 + i * sawW, s = new THREE.Shape(); s.moveTo(0.012, 0); s.lineTo(sawW - 0.012, 0); s.lineTo(sawW - 0.012, 0.24); s.closePath();
    hall.add("gloss", i % 2 ? TE : TE2, new THREE.ExtrudeGeometry(s, { depth: HD - 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), [x0, HH + 0.045, HZ - HD / 2 + 0.015]);
    for (let j = 0; j < 4; j++) hall.box("glow", "#ffd48a", 0.012, 0.1, 0.11, [x0 + sawW + 0.003, HH + 0.15, HZ - 0.22 + j * 0.147], [0, 0, 0], 0.003, 1.3);
    const slope = Math.atan2(0.24, sawW - 0.024), len = Math.hypot(0.24, sawW - 0.024);
    for (let j = 0; j < 3; j++) hall.box("metal", ST, len, 0.01, 0.016, [x0 + sawW / 2 - 0.004, HH + 0.182, HZ - 0.18 + j * 0.18], [0, 0, slope], 0.003);
    hall.cyl("metal", GD, 0.015, HD - 0.02, [x0 + sawW - 0.008, HH + 0.3, HZ], [Math.PI / 2, 0, 0]);
  }
  addPart(hall, [HX, 0, HZ], 0.08);

  // meshing gears
  const MOD = 0.0135, TH = 0.05;
  const specs = [{ n: 18, c: GD }, { n: 12, c: TE }, { n: 9, c: OR }, { n: 12, c: CR }];
  const angles = [0, 0.26, -0.7, 0.42];
  const gears: { o: THREE.Group; n: number; phase: number; dir: number }[] = [];
  let gx = -0.55, gy = 0.455;
  specs.forEach((s, i) => {
    const pr = s.n * MOD, R = pr + TH / 2;
    const th0 = (0.375 * TAU) / s.n;
    let phase = 0;
    if (i) {
      const a = angles[i], prev = gears[i - 1], d = prev.n * MOD + pr + 0.009; gx += Math.cos(a) * d; gy += Math.sin(a) * d;
      const u1 = (a - prev.phase - (0.375 * TAU) / prev.n) / (TAU / prev.n), u2 = 0.5 - u1;
      phase = a + Math.PI - th0 - u2 * (TAU / s.n);
    }
    const b = bag();
    b.add("gloss", s.c, gear(R, s.n, 0.05, TH, pr * 0.62));
    b.torus("gloss", s.c, pr * 0.62, 0.014, [0, 0, 0.025]);
    const spokes = i === 0 ? 6 : 4;
    for (let j = 0; j < spokes; j++) { const a = (j / spokes) * TAU; b.box("gloss", s.c, pr * 0.66, 0.03, 0.03, [Math.cos(a) * pr * 0.33, Math.sin(a) * pr * 0.33, 0], [0, 0, a], 0.009); }
    b.cyl("metal", "#dfe3f0", pr * 0.22, 0.085, [0, 0, 0], [Math.PI / 2, 0, 0]);
    b.cyl("gloss", PAL.red, pr * 0.1, 0.11, [0, 0, 0], [Math.PI / 2, 0, 0]);
    const o = b.build(M); o.position.set(gx, gy, front + 0.06); group.add(A.add(o, 0.3 + i * 0.07, [0, 0, 0.9]));
    gears.push({ o, n: s.n, phase, dir: i % 2 ? -1 : 1 });
  });

  // smokestacks
  const stacks: V3[] = [[0.78, 1.38, -0.8], [1.0, 1.12, -0.46]];
  stacks.forEach(([x, h, z], i) => {
    const b = bag();
    b.cyl("satin", TE2, 0.15, 0.14, [x, 0.07, z]);
    b.add("satin", CR, new THREE.CylinderGeometry(0.085, 0.12, h, 28), [x, h / 2, z]);
    for (let j = 0; j < 3; j++) { const y = h * (0.45 + j * 0.2), r = 0.12 - 0.035 * (y / h); b.add("gloss", OR, new THREE.CylinderGeometry(r + 0.0045, r + 0.009, h * 0.1, 28, 1, true), [x, y, z]); }
    b.torus("metal", "#d8a84e", 0.092, 0.022, [x, h, z], [Math.PI / 2, 0, 0]);
    b.cyl("matte", "#08080c", 0.078, 0.012, [x, h + 0.008, z]);
    b.torus("metal", ST, 0.12, 0.008, [x, h * 0.34, z], [Math.PI / 2, 0, 0]);
    for (let j = 0; j < 9; j++) b.box("metal", ST, 0.055, 0.008, 0.008, [x, 0.2 + j * h * 0.08, z + 0.122 - (0.035 * (0.2 + j * h * 0.08)) / h], [0, 0, 0], 0.002);
    b.ball("glow", PAL.red, 0.022, [x + 0.09, h + 0.02, z + 0.045], 2.4);
    addPart(b, [x, 0, z], 0.16 + i * 0.06);
  });
  const puffMat = new THREE.MeshStandardMaterial({ color: "#f2ecff", roughness: 0.95, emissive: new THREE.Color("#8d86c0"), emissiveIntensity: 0.22 });
  const puffs = inst(new THREE.IcosahedronGeometry(1, 3), puffMat, 14, false); group.add(puffs);

  // silo / water tower
  const silo = bag(), SX = -0.96, SZ = -0.82;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785; silo.rod("brush", ST, [SX + Math.sin(a) * 0.19, 0, SZ + Math.cos(a) * 0.19], [SX + Math.sin(a) * 0.13, 0.66, SZ + Math.cos(a) * 0.13], 0.017); silo.rod("metal", ST, [SX + Math.sin(a) * 0.17, 0.18, SZ + Math.cos(a) * 0.17], [SX + Math.sin(a + 1.571) * 0.145, 0.5, SZ + Math.cos(a + 1.571) * 0.145], 0.007); }
  silo.cyl("gloss", TE, 0.19, 0.36, [SX, 0.82, SZ], [0, 0, 0], 0.06);
  for (const y of [0.72, 0.92]) silo.torus("metal", "#d8a84e", 0.192, 0.012, [SX, y, SZ], [Math.PI / 2, 0, 0]);
  silo.add("gloss", OR, new THREE.ConeGeometry(0.22, 0.17, 32), [SX, 1.085, SZ]);
  silo.ball("metal", GD, 0.035, [SX, 1.19, SZ]);
  silo.box("glow", PAL.cyan, 0.03, 0.2, 0.012, [SX + 0.05, 0.82, SZ + 0.19], [0, 0.26, 0], 0.004, 1.6);
  addPart(silo, [SX, 0, SZ], 0.22);

  // pipes + valves
  const pipes = bag();
  const pipe = (pts: V3[], c: string, r: number) => {
    for (let i = 1; i < pts.length; i++) pipes.rod("metal", c, pts[i - 1], pts[i], r, 1, 14);
    pts.forEach((p, i) => { pipes.ball("metal", c, r * 1.12, p); if (i) { const a = V(...pts[i - 1]), b = V(...p), d = b.clone().sub(a).normalize(), m = a.clone().lerp(b, 0.5); pipes.add("brush", ST, new THREE.CylinderGeometry(r * 1.4, r * 1.4, r * 0.9, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d)), [m.x, m.y, m.z]); } });
  };
  pipe([[SX + 0.18, 0.76, SZ], [-0.62, 0.76, SZ], [-0.62, 0.76, -0.62]], "#c98a4b", 0.033);
  pipe([[SX, 0.62, SZ + 0.16], [SX, 0.2, SZ + 0.16], [-0.84, 0.2, -0.4]], TE, 0.028);
  pipe([[0.6, 0.6, -0.5], [0.78, 0.6, -0.5], [0.78, 0.6, -0.72]], "#c98a4b", 0.035);
  for (const [x, y, z] of [[SX, 0.42, SZ + 0.21], [0.74, 0.6, -0.45]] as const) {
    pipes.torus("gloss", PAL.red, 0.055, 0.011, [x, y, z + 0.02]);
    for (let j = 0; j < 3; j++) pipes.box("gloss", PAL.red, 0.11, 0.012, 0.012, [x, y, z + 0.02], [0, 0, (j * Math.PI) / 3], 0.004);
    pipes.cyl("metal", ST, 0.014, 0.05, [x, y, z], [Math.PI / 2, 0, 0]);
  }
  addPart(pipes, [-0.3, 0.3, -0.6], 0.34);

  // conveyor
  const CZ = 0.78, BY = 0.18;
  const conv = bag();
  conv.box("matte", "#191a24", 2.08, 0.05, 0.27, [0, BY - 0.045, CZ], [0, 0, 0], 0.02);
  for (const z of [-0.158, 0.158]) {
    conv.box("gloss", GD, 2.14, 0.08, 0.04, [0, BY - 0.035, CZ + z], [0, 0, 0], 0.015);
    for (let i = 0; i < 17; i++) conv.cyl("metal", "#dfe3f0", 0.018, 0.012, [-0.96 + i * 0.12, BY - 0.035, CZ + z * 1.16], [Math.PI / 2, 0, 0]);
  }
  for (let i = 0; i < 5; i++) { const x = -0.88 + i * 0.44; for (const z of [-0.13, 0.13]) { conv.box("brush", ST, 0.045, 0.13, 0.045, [x, 0.065, CZ + z], [0, 0, 0], 0.01); conv.box("satin", CH, 0.075, 0.018, 0.075, [x, 0.01, CZ + z], [0, 0, 0], 0.005); } }
  for (const x of [-0.98, 0.98]) {
    conv.box("gloss", TE, 0.26, 0.27, 0.38, [x, BY + 0.09, CZ], [0, 0, 0], 0.06);
    conv.box("satin", CR, 0.27, 0.03, 0.39, [x, BY + 0.16, CZ], [0, 0, 0], 0.01);
    conv.box("matte", "#05060a", 0.012, 0.2, 0.27, [x - Math.sign(x) * 0.128, BY + 0.075, CZ], [0, 0, 0], 0.004);
    for (let j = 0; j < 4; j++) conv.box("satin", CH, 0.012, 0.075, 0.055, [x - Math.sign(x) * 0.138, BY + 0.13, CZ - 0.1 + j * 0.067], [0, 0, 0], 0.003);
    conv.ball("glow", x < 0 ? PAL.mint : GD, 0.026, [x, BY + 0.24, CZ + 0.09], 2.2);
    for (let j = 0; j < 3; j++) conv.box("matte", CH, 0.15, 0.014, 0.008, [x, BY + j * 0.035, CZ + 0.192], [0, 0, 0], 0.003);
  }
  // scanner arch
  const AX = -0.2;
  for (const z of [-0.2, 0.2]) conv.box("gloss", CR, 0.085, 0.4, 0.06, [AX, 0.28, CZ + z], [0, 0, 0], 0.025);
  conv.box("gloss", CR, 0.11, 0.09, 0.48, [AX, 0.51, CZ], [0, 0, 0], 0.035);
  conv.box("glow", PAL.cyan, 0.022, 0.014, 0.33, [AX, 0.462, CZ], [0, 0, 0], 0.005, 2.6);
  for (const z of [-0.168, 0.168]) conv.box("glow", PAL.cyan, 0.022, 0.22, 0.008, [AX, 0.33, CZ + z], [0, 0, 0], 0.003, 1.8);
  conv.box("satin", CH, 0.07, 0.04, 0.09, [AX, 0.57, CZ], [0, 0, 0], 0.012);
  conv.ball("glow", PAL.red, 0.016, [AX, 0.6, CZ], 2.5);
  const convG = addPart(conv, [0, 0, CZ], 0.26, [-1.0, 0, 0]);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.25, 0.32), new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.cyan), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.position.set(AX, 0.33, 0); convG.add(beam);
  const slats = inst(rbox(0.035, 0.012, 0.26, 0.005, 1), new THREE.MeshStandardMaterial({ color: "#3b3e55", roughness: 0.6 }), 26); convG.add(slats);
  const crate = (body: string, rib: string) => {
    const b = bag();
    b.box("gloss", body, 0.15, 0.13, 0.15, [0, 0.065, 0], [0, 0, 0], 0.022);
    b.box("gloss", body, 0.165, 0.032, 0.165, [0, 0.135, 0], [0, 0, 0], 0.012);
    b.box("satin", rib, 0.03, 0.155, 0.17, [0, 0.077, 0], [0, 0, 0], 0.004);
    b.box("satin", rib, 0.17, 0.155, 0.03, [0, 0.077, 0], [0, 0, 0], 0.004);
    for (const s of [-1, 1]) b.torus("satin", rib, 0.028, 0.011, [s * 0.028, 0.166, 0], [0.3, 0, s * 0.5]);
    b.ball("satin", rib, 0.018, [0, 0.162, 0]);
    return b.build(M);
  };
  const cratesCols: [string, string][] = [[OR, CR], [TE, GD], [PAL.magenta, CR], [PAL.violet, GD], [GD, PAL.red], [CR, TE], [OR, CR]];
  const crates = cratesCols.map(([a, b]) => { const c = crate(a, b); convG.add(c); return c; });

  // robot arm
  const RB: V3 = [0.72, 0, 0.36];
  const robot = new THREE.Group(); robot.position.set(...RB);
  const rbase = bag();
  rbase.cyl("gloss", CH, 0.15, 0.08, [0, 0.04, 0], [0, 0, 0], 0.025);
  rbase.torus("glow", PAL.cyan, 0.128, 0.007, [0, 0.082, 0], [Math.PI / 2, 0, 0], 2);
  rbase.cyl("metal", ST, 0.095, 0.12, [0, 0.14, 0]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; rbase.cyl("metal", "#e8ebf5", 0.014, 0.015, [Math.sin(a) * 0.118, 0.085, Math.cos(a) * 0.118]); }
  robot.add(rbase.build(M));
  const yaw = new THREE.Group(); yaw.position.y = 0.24; robot.add(yaw);
  const L1 = 0.36, L2 = 0.34;
  const link = (len: number, c: string, r: number) => {
    const b = bag();
    b.cyl("metal", ST, r * 1.15, r * 2.6, [0, 0, 0], [0, 0, Math.PI / 2]);
    b.cyl("gloss", PAL.red, r * 0.6, r * 2.85, [0, 0, 0], [0, 0, Math.PI / 2]);
    b.box("gloss", c, r * 1.5, r * 1.4, len - r, [0, 0, len / 2], [0, 0, 0], r * 0.5);
    b.rod("satin", CH, [r, r * 0.5, r], [r, r * 0.5, len - r], r * 0.18);
    return b.build(M);
  };
  const upper = link(L1, GD, 0.052), fore = link(L2, GD, 0.04);
  yaw.add(upper); upper.add(fore); fore.position.z = L1;
  const wr = bag();
  wr.cyl("metal", ST, 0.04, 0.1, [0, 0, 0], [0, 0, Math.PI / 2]);
  wr.cyl("gloss", CH, 0.03, 0.07, [0, -0.045, 0]);
  wr.box("metal", ST, 0.19, 0.025, 0.06, [0, -0.085, 0], [0, 0, 0], 0.008);
  const wrist = wr.build(M); wrist.position.z = L2; fore.add(wrist);
  const fingers = [-1, 1].map((s) => { const b = bag(); b.box("metal", ST, 0.022, 0.11, 0.05, [0, -0.145, 0], [0, 0, 0], 0.008); b.box("satin", CH, 0.012, 0.05, 0.055, [-s * 0.012, -0.175, 0], [0, 0, 0], 0.004); const g = b.build(M); wrist.add(g); return g; });
  const held = crate(PAL.mint, CR); held.position.y = -0.245; wrist.add(held);
  group.add(A.add(robot, 0.48));
  const stack = bag();
  stack.box("satin", "#a8703c", 0.3, 0.035, 0.26, [1.0, 0.025, 0.05], [0, 0, 0], 0.008);
  addPart(stack, [1.0, 0, 0.05], 0.52);
  const piled = [[0.94, 0.045, 0.06, OR], [1.085, 0.045, 0.02, TE]] as const;
  piled.forEach(([x, y, z, c], i) => { const b = crate(c, CR); b.position.set(x, y, z); b.scale.setScalar(0.85); b.rotation.y = i * 0.35; group.add(A.add(b, 0.56 + i * 0.04)); });

  // truck
  const tk = bag();
  tk.box("gloss", CR, 0.24, 0.2, 0.34, [0, 0.19, -0.07], [0, 0, 0], 0.035);
  tk.box("satin", OR, 0.246, 0.04, 0.345, [0, 0.17, -0.07], [0, 0, 0], 0.008);
  tk.box("gloss", TE, 0.23, 0.17, 0.15, [0, 0.165, 0.18], [0, 0, 0], 0.045);
  tk.box("gloss", "#143a66", 0.19, 0.065, 0.012, [0, 0.205, 0.252], [0, 0, 0], 0.004);
  for (const x of [-0.117, 0.117]) tk.box("gloss", "#143a66", 0.008, 0.062, 0.08, [x, 0.205, 0.19], [0, 0, 0], 0.002);
  tk.box("matte", CH, 0.22, 0.045, 0.52, [0, 0.085, 0.02], [0, 0, 0], 0.012);
  for (const x of [-0.12, 0.12]) for (const z of [-0.17, -0.04, 0.18]) { tk.cyl("matte", "#0b0c11", 0.055, 0.045, [x, 0.058, z], [0, 0, Math.PI / 2], 0.012); tk.cyl("metal", "#dfe3f0", 0.024, 0.052, [x, 0.058, z], [0, 0, Math.PI / 2]); }
  for (const x of [-0.07, 0.07]) tk.ball("glow", "#fff0c0", 0.018, [x, 0.125, 0.258], 2);
  const truck = tk.build(M); truck.position.set(-0.8, 0.004, 0.3); truck.rotation.y = 0.12; group.add(A.add(truck, 0.55, [-0.9, 0, 0]));

  // trees + lamp posts + barrels
  const deco: [number, number, number][] = [[-1.04, 0.5, 1], [-1.05, -0.45, 0.85], [-0.72, -1.0, 1.1], [-0.44, -1.02, 0.8], [0.14, -0.98, 1], [0.42, -1.04, 0.75], [1.05, -0.98, 0.9], [1.07, 0.38, 0.75]];
  deco.forEach(([x, z, s], i) => {
    const b = bag();
    b.cyl("matte", "#6e4a33", 0.02 * s, 0.09 * s, [x, 0.045 * s, z]);
    b.add("satin", i % 2 ? "#2fbf8f" : "#1f9a86", new THREE.IcosahedronGeometry(0.085 * s, 1), [x, 0.14 * s, z]);
    b.add("satin", "#57d6a0", new THREE.IcosahedronGeometry(0.055 * s, 1), [x + 0.01, 0.225 * s, z]);
    addPart(b, [x, 0, z], 0.6 + i * 0.022);
  });
  const misc = bag();
  for (const [x, z] of [[-0.55, 0.45], [0.3, 0.45]] as const) { misc.cyl("metal", CH, 0.012, 0.32, [x, 0.16, z]); misc.box("metal", CH, 0.1, 0.022, 0.04, [x + 0.035, 0.32, z], [0, 0, 0], 0.008); misc.box("glow", "#ffdc9a", 0.05, 0.008, 0.028, [x + 0.055, 0.306, z], [0, 0, 0], 0.002, 2.2); }
  for (const [x, z, c] of [[0.2, 0.2, TE], [0.29, 0.14, OR], [0.34, 0.24, TE]] as const) { misc.cyl("gloss", c, 0.045, 0.12, [x, 0.06, z]); for (const y of [0.035, 0.09]) misc.torus("metal", ST, 0.046, 0.005, [x, y, z], [Math.PI / 2, 0, 0]); }
  addPart(misc, [0, 0, 0.3], 0.64);

  const sign = lacquer(PAL.orange, { rough: 0.28 }); sign.emissive = new THREE.Color(PAL.orange); sign.emissiveIntensity = 0.2;
  const name = wordmark("FABRİKATÖR", 2.48, sign, 3.62, -0.55, 0.6, 0.08); group.add(name.group);

  const p = V(), q = new THREE.Quaternion();
  const smoothKeys = (u: number, keys: [number, number][]) => { if (u <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (u <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smooth((u - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]))); return keys[keys.length - 1][1]; };
  const update = (t: number, k: number) => {
    A.apply(k); name.update(t, k);
    const w1 = t * 0.9;
    gears.forEach((g) => (g.o.rotation.z = g.phase + g.dir * w1 * (gears[0].n / g.n)));
    stacks.forEach(([x, h, z], s) => {
      for (let i = 0; i < 7; i++) {
        const u = fract(t * 0.32 + i / 7 + s * 0.07), sc = Math.pow(Math.sin(Math.PI * Math.min(0.98, u * 0.92 + 0.04)), 0.8) * (0.05 + 0.1 * u) * smooth((k - 0.55) / 0.35);
        p.set(x + 0.26 * u * u + 0.035 * Math.sin(i * 2.4 + u * 5), h + 0.04 + u * 0.62, z + 0.04 * Math.cos(i * 1.7 + u * 4));
        setI(puffs, s * 7 + i, p, q, Math.max(sc, 0.0001));
      }
    });
    puffs.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 26; i++) { p.set(-0.91 + fract(i / 26 + t * 0.12) * 1.82, BY - 0.018, 0); setI(slats, i, p, q, 1); }
    slats.instanceMatrix.needsUpdate = true;
    crates.forEach((c, i) => {
      const u = fract(i / crates.length + t * 0.12), x = -0.98 + u * 1.96, e = smooth(Math.min(u, 1 - u) / 0.05);
      c.position.set(x, BY - 0.012, 0); c.scale.setScalar(Math.max(0.001, e * 0.95));
    });
    (beam.material as THREE.MeshBasicMaterial).opacity = 0.17 + 0.1 * Math.sin(t * 9);
    // arm cycle: hover pile -> pick from belt -> lift -> place on pile
    const u = fract(t / 3.6);
    const bx = 0.56 - RB[0], bz = CZ - RB[2], sx = 1.0 - RB[0], sz = 0.04 - RB[2];
    const mix = smoothKeys(u, [[0, 0], [0.34, 0], [0.62, 1], [0.84, 1], [1, 0]]);
    const tx = lerp(bx, sx, mix), tz = lerp(bz, sz, mix);
    const ty = smoothKeys(u, [[0, 0.6], [0.2, 0.445], [0.26, 0.445], [0.42, 0.64], [0.6, 0.6], [0.72, 0.43], [0.76, 0.43], [0.9, 0.62], [1, 0.6]]);
    yaw.rotation.y = Math.atan2(tx, tz);
    const rr = Math.hypot(tx, tz), hh = ty - 0.24, d = Math.min(L1 + L2 - 0.005, Math.max(0.12, Math.hypot(rr, hh)));
    const el = Math.atan2(hh, rr), a1 = el + Math.acos(clamp01((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))), a2 = Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
    upper.rotation.x = -a1; fore.rotation.x = a2; wrist.rotation.x = a1 - a2;
    const holding = u > 0.235 && u < 0.74;
    held.visible = holding;
    fingers.forEach((f, i) => (f.position.x = (i ? 1 : -1) * (holding ? 0.088 : 0.105)));
  };
  update(0, 1);
  return { group, update };
};

// ───────────────────────────────────────────────── 3. giant clock ─────────────────────────────────────────────────
export const buildClock = (): SetPiece => {
  const M = finishes(), group = new THREE.Group(), A = assembler();
  const addPart = (b: Bag, pivot: V3, start: number, from?: V3, dur?: number) => { const g = b.build(M, pivot); group.add(A.add(g, start, from, dur)); return g; };
  const GD = "#d9a441", GD2 = "#f3c766", NV = "#161c4c", NV2 = "#232c6b", ST = "#aab3c8", MI = PAL.mint;
  const R90: V3 = [Math.PI / 2, 0, 0];
  const ring = (r0: number, r1: number, d: number, bev = 0.03) => {
    const s = new THREE.Shape(); s.absarc(0, 0, r1, 0, TAU, false); const h = new THREE.Path(); h.absarc(0, 0, r0, 0, TAU, true); s.holes.push(h);
    return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 72 });
  };
  const CY = -0.72, CR_ = 0.56;

  const back = bag();
  back.cyl("gloss", NV, 2.1, 0.16, [0, 0, -0.27], R90, 0.06, 96);
  back.add("brush", "#a87a2e", ring(1.93, 2.12, 0.34), [0, 0, -0.29]);
  back.cyl("metal", GD, 1.5, 0.06, [0, 0, -0.36], R90, 0.025, 72);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; back.box("metal", GD, 0.17, 0.12, 0.2, [Math.cos(a) * 2.16, Math.sin(a) * 2.16, -0.13], [0, 0, a], 0.04); }
  // recess behind the window
  back.cyl("matte", "#070918", CR_ + 0.08, 0.02, [0, CY, -0.17], R90, 0.006, 48);
  back.torus("glow", PAL.orange, CR_ * 0.9, 0.022, [0, CY, -0.15], [0, 0, 0], 1.5);
  for (let i = 0; i < 5; i++) back.torus("metal", "#2e3766", 0.1 + i * 0.1, 0.007, [0, CY, -0.152]);
  addPart(back, [0, 0, -0.2], 0, [0, 0, -1.5]);

  // skeleton gears (meshing chain) behind the window
  const MOD = 0.023, TH = 0.075;
  const specs = [{ n: 16, c: GD2, x: -0.16, y: CY - 0.04, a: 0 }, { n: 9, c: "#cfd5e6", a: 0.62 }, { n: 10, c: "#c9713d", a: -0.75 }] as { n: number; c: string; x?: number; y?: number; a: number }[];
  const gears: { o: THREE.Group; n: number; phase: number; dir: number; x: number; y: number }[] = [];
  const mkGear = (n: number, c: string, x: number, y: number, z: number) => {
    const pr = n * MOD, b = bag();
    b.add("metal", c, gear(pr + TH / 2, n, 0.06, TH, pr * 0.64));
    b.torus("metal", c, pr * 0.64, 0.018, [0, 0, 0.03]);
    for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU; b.box("metal", c, pr * 0.68, 0.035, 0.035, [Math.cos(a) * pr * 0.34, Math.sin(a) * pr * 0.34, 0], [0, 0, a], 0.01); }
    b.cyl("metal", "#e8ebf5", pr * 0.2, 0.1, [0, 0, 0], R90);
    b.cyl("gloss", PAL.magenta, pr * 0.09, 0.125, [0, 0, 0], R90);
    const o = b.build(M); o.position.set(x, y, z); return o;
  };
  specs.forEach((s, i) => {
    let x = s.x ?? 0, y = s.y ?? 0, phase = 0;
    if (i) {
      const prev = gears[i === 2 ? 0 : i - 1], d = prev.n * MOD + s.n * MOD + 0.012, a = i === 2 ? -2.6 : s.a;
      x = prev.x + Math.cos(a) * d; y = prev.y + Math.sin(a) * d;
      const u1 = (a - prev.phase - (0.375 * TAU) / prev.n) / (TAU / prev.n), u2 = 0.5 - u1;
      phase = a + Math.PI - (0.375 * TAU) / s.n - u2 * (TAU / s.n);
    }
    const o = mkGear(s.n, s.c, x, y, -0.05); group.add(A.add(o, 0.18 + i * 0.05, [0, 0, -0.8]));
    gears.push({ o, n: s.n, phase, dir: i ? -1 : 1, x, y });
  });

  const face = bag();
  const fs = new THREE.Shape(); fs.absarc(0, 0, 1.92, 0, TAU, false);
  const hole = new THREE.Path(); hole.absarc(0, CY, CR_, 0, TAU, true); fs.holes.push(hole);
  face.add("satin", NV, new THREE.ExtrudeGeometry(fs, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 72 }), [0, 0, 0.03]);
  face.torus("metal", GD2, CR_ + 0.01, 0.045, [0, CY, 0.125]);
  face.torus("glow", MI, CR_ + 0.075, 0.008, [0, CY, 0.125], [0, 0, 0], 1.8);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26; face.ball("metal", "#e8ebf5", 0.026, [Math.cos(a) * (CR_ + 0.075), CY + Math.sin(a) * (CR_ + 0.075), 0.13]); }
  face.box("metal", ST, CR_ * 2.05, 0.07, 0.03, [0, CY - 0.2, 0.1], [0, 0, -0.18], 0.012);
  for (const x of [-0.3, 0.0, 0.3]) face.ball("gloss", PAL.magenta, 0.028, [x, CY - 0.2 - x * 0.182, 0.12]);
  // face decoration
  face.torus("metal", "#6a74b8", 1.18, 0.009, [0, 0, 0.122]);
  face.torus("metal", GD, 1.86, 0.02, [0, 0, 0.125]);
  face.torus("metal", "#6a74b8", 1.55, 0.006, [0, 0, 0.12]);
  for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU; face.box("metal", "#59639f", 0.075, 0.008, 0.008, [Math.cos(a) * 1.805, Math.sin(a) * 1.805, 0.122], [0, 0, a], 0.002); }
  // small sub-dial
  face.cyl("gloss", NV2, 0.34, 0.03, [0, 0.66, 0.12], R90, 0.012, 48);
  face.torus("metal", GD2, 0.34, 0.022, [0, 0.66, 0.14]);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; face.box("glow", i % 3 ? "#8b93d8" : MI, 0.06, 0.013, 0.008, [Math.cos(a) * 0.265, 0.66 + Math.sin(a) * 0.265, 0.14], [0, 0, a], 0.002, 1.2); }
  addPart(face, [0, 0, 0.05], 0.08, [0, 0, 1.2]);
  const sub = new THREE.Group(); const sh = bag(); sh.box("metal", GD2, 0.025, 0.24, 0.016, [0, 0.085, 0], [0, 0, 0], 0.006); sh.cyl("metal", GD2, 0.038, 0.04, [0, 0, 0], R90); sub.add(sh.build(M)); sub.position.set(0, 0.66, 0.165); group.add(A.add(sub, 0.5, [0, 0, 0.6]));

  // bezel in three arcs that fly in
  const bez = bag();
  bez.add("metal", GD, ring(1.99, 2.15, 0.16, 0.05), [0, 0, 0.0]);
  bez.torus("metal", GD2, 1.955, 0.045, [0, 0, 0.17]);
  bez.torus("gloss", NV2, 2.07, 0.06, [0, 0, 0.19]);
  bez.torus("glow", MI, 2.07, 0.01, [0, 0, 0.252], [0, 0, 0], 2.0);
  bez.torus("metal", GD2, 2.165, 0.034, [0, 0, 0.17]);
  bez.torus("glow", PAL.violet, 2.235, 0.012, [0, 0, -0.02], [0, 0, 0], 2.2);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + TAU / 48, x = Math.cos(a) * 2.07, y = Math.sin(a) * 2.07; bez.cyl("metal", "#e8ebf5", 0.042, 0.04, [x, y, 0.255], R90, 0.012); bez.box("matte", "#14151c", 0.05, 0.01, 0.008, [x, y, 0.278], [0, 0, a * 3], 0.002); }
  addPart(bez, [0, 0, 0.1], 0.14, [0, 0, 1.6]);
  // crown and lugs
  const crown = bag();
  crown.cyl("metal", GD, 0.14, 0.16, [2.3, 0, -0.05], [0, 0, Math.PI / 2], 0.035);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; crown.box("metal", GD2, 0.18, 0.04, 0.04, [2.4, Math.sin(a) * 0.15, -0.05 + Math.cos(a) * 0.15], [-a, 0, 0], 0.012); }
  crown.cyl("gloss", MI, 0.09, 0.08, [2.47, 0, -0.05], [0, 0, Math.PI / 2], 0.03);
  for (const s of [-1, 1]) { crown.box("metal", GD, 0.22, 0.3, 0.2, [s * 0.95, -2.12, -0.12], [0, 0, s * 0.43], 0.07); crown.ball("glow", MI, 0.035, [s * 0.99, -2.2, 0.0], 2); }
  addPart(crown, [0, -1, -0.1], 0.3);

  // hour markers
  for (let i = 0; i < 12; i++) {
    const a = Math.PI / 2 - (i / 12) * TAU, major = i % 3 === 0, b = bag(), r = 1.4;
    const c: V3 = [Math.cos(a) * r, Math.sin(a) * r, 0.14];
    b.box("metal", GD2, major ? 0.3 : 0.24, major ? 0.13 : 0.085, 0.085, c, [0, 0, a], 0.03);
    b.box("gloss", NV2, major ? 0.19 : 0.14, major ? 0.05 : 0.032, 0.03, [c[0], c[1], 0.185], [0, 0, a], 0.01);
    b.box("glow", major ? MI : "#cfd5ff", major ? 0.15 : 0.1, major ? 0.022 : 0.014, 0.012, [c[0], c[1], 0.2], [0, 0, a], 0.004, major ? 1.8 : 1.1);
    addPart(b, c, 0.22 + i * 0.022, [0, 0, 1.0], 0.2);
  }

  // 60 ticks, lit as the second hand passes
  const ticks = inst(rbox(0.1, 0.026, 0.035, 0.01, 1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 60, false);
  group.add(ticks);

  // hands
  const hand = (len: number, w: number, c: string, tail: number, glow: string, z: number) => {
    const b = bag();
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w * 0.62, len * 0.72); s.lineTo(0, len); s.lineTo(w * 0.62, len * 0.72); s.lineTo(w / 2, 0); s.closePath();
    b.add("metal", c, new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), [0, 0, -0.015]);
    b.box("glow", glow, w * 0.28, len * 0.45, 0.01, [0, len * 0.45, 0.032], [0, 0, 0], 0.004, 1.7);
    b.box("metal", c, w * 0.7, tail, 0.03, [0, -tail / 2, 0], [0, 0, 0], 0.012);
    b.cyl("metal", c, w * 0.95, 0.04, [0, -tail, 0], R90);
    b.cyl("metal", c, w * 0.9, 0.045, [0, 0, 0], R90);
    const g = b.build(M); g.position.z = z; return g;
  };
  const hourH = hand(0.9, 0.14, GD2, 0.26, "#fff1cc", 0.24), minH = hand(1.34, 0.105, "#e8ebf5", 0.32, MI, 0.3);
  const sb = bag();
  sb.box("gloss", PAL.magenta, 0.024, 2.0, 0.018, [0, 0.58, 0], [0, 0, 0], 0.008);
  sb.torus("gloss", PAL.magenta, 0.09, 0.022, [0, -0.5, 0]);
  sb.ball("glow", PAL.magenta, 0.036, [0, 1.58, 0.012], 2.6);
  const secH = sb.build(M); secH.position.z = 0.36;
  const hub = bag();
  hub.cyl("metal", GD, 0.13, 0.3, [0, 0, 0.24], R90, 0.04);
  hub.cyl("metal", GD2, 0.075, 0.07, [0, 0, 0.4], R90, 0.025);
  hub.ball("gloss", PAL.magenta, 0.045, [0, 0, 0.43]);
  const hands = new THREE.Group(); hands.add(hourH, minH, secH, hub.build(M)); group.add(A.add(hands, 0.42, [0, 0, 1.2]));

  // coins
  const cg = mergeGeometries([
    paint(xf(rcyl(0.16, 0.045, 0.012, 32), [0, 0, 0], R90), "#e7a72e"),
    ...[-1, 1].flatMap((s) => [
      paint(xf(new THREE.TorusGeometry(0.14, 0.016, 6, 32), [0, 0, s * 0.023]), "#ffd36a"),
      paint(xf(new THREE.TorusGeometry(0.08, 0.01, 6, 24), [0, 0, s * 0.025]), "#ffe29a"),
      paint(xf(rbox(0.028, 0.09, 0.012, 0.005, 1), [0, 0, s * 0.025], [0, 0, -0.5]), "#ffe29a"),
    ]),
  ])!;
  const coinMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.24, emissive: new THREE.Color("#7a4a00"), emissiveIntensity: 0.25 });
  const coins = inst(cg, coinMat, 22); group.add(coins);

  const mint = lacquer(PAL.mint, { rough: 0.22, metal: 0.55 }); mint.emissive = new THREE.Color(PAL.mint); mint.emissiveIntensity = 0.18;
  const name = wordmark("PAYTIME", 2.86, mint, 2.95, 0, 0.55, 0.14); group.add(name.group);

  const p = V(), q = new THREE.Quaternion(), col = new THREE.Color(), mintC = new THREE.Color(MI), dim = new THREE.Color("#4b5391");
  const update = (t: number, k: number) => {
    A.apply(k); name.update(t, k);
    const w = t * 0.8;
    gears.forEach((g) => (g.o.rotation.z = g.phase + g.dir * w * (gears[0].n / g.n)));
    const prog = fract(t * 0.25);
    for (let i = 0; i < 60; i++) {
      const a = Math.PI / 2 - (i / 60) * TAU, s = k >= 1 ? 1 : pop(k, 0.25 + (i / 60) * 0.45, 0.14), on = i / 60 <= prog, major = i % 5 === 0;
      p.set(Math.cos(a) * 1.68, Math.sin(a) * 1.68, 0.135);
      setI(ticks, i, p, q.setFromEuler(EU.set(0, 0, a)), Math.max(0.001, s * (major ? 1.35 : 1)), Math.max(0.001, s * (on ? 1.3 : 1)), Math.max(0.001, s));
      ticks.setColorAt(i, on ? col.copy(mintC).multiplyScalar(2.1) : dim);
    }
    ticks.instanceMatrix.needsUpdate = true; ticks.instanceColor!.needsUpdate = true;
    const spin = k >= 1 ? 0 : (1 - smooth((k - 0.42) / 0.5)) * TAU;
    hourH.rotation.z = TAU * (2 / 12) - t * 0.02 + spin; // 10 o'clock
    minH.rotation.z = -TAU * (10 / 60) - t * 0.12 - spin * 2; // 10 minutes
    secH.rotation.z = -prog * TAU;
    sub.rotation.z = -t * 1.7;
    for (let i = 0; i < 22; i++) {
      const c = k >= 1 ? 1 : clamp01((k - 0.5 - i * 0.012) / 0.22), e = 1 - Math.pow(1 - c, 3);
      const a = (i / 22) * TAU + t * 0.3 - (1 - e) * 4.5, r = e * (2.45 + 0.1 * Math.sin(i * 2.3 + t));
      p.set(Math.cos(a) * r, Math.sin(a) * r * 0.99, 0.2 + e * 0.42 * Math.sin(a * 3 + i * 1.3) + (1 - e) * 0.9);
      const s = c <= 0 ? 0.0001 : Math.min(1, c * 3) * (0.85 + 0.25 * rnd(i, 2));
      setI(coins, i, p, qe(0.5 * Math.sin(t * 1.4 + i), t * (1.6 + rnd(i, 3)) + i * 1.7, 0.4 * Math.sin(i * 3)), s);
    }
    coins.instanceMatrix.needsUpdate = true;
  };
  update(0, 1);
  return { group, update };
};

// ───────────────────────────────────────────────── 4. neural brain ─────────────────────────────────────────────────
/** surface point of hemisphere `side` for unit direction d, and the groove factor (1 = in a sulcus) */
const brainPoint = (d: THREE.Vector3, side: number, out: THREE.Vector3) => {
  const x = d.x * 0.58, y = d.y * (d.y > 0 ? 0.9 : 0.64), z = d.z * (1.2 - 0.06 * d.z);
  const u = (x + side * 0.47) * 1.0;
  const n = Math.sin(8.5 * u + 2.2 * Math.sin(5.1 * y + z * 2)) + Math.sin(8.0 * y + 2.0 * Math.sin(6.3 * z + side)) + Math.sin(7.4 * z + 2.3 * Math.sin(5.7 * u + y * 3));
  const groove = Math.exp(-Math.abs(n) * 2.6);
  const f = 1.05 - 0.13 * groove;
  let px = side * 0.47 + x * f;
  if (px * side < 0.035) px = side * (0.035 + (px * side - 0.035) * 0.08); // flat medial wall = central fissure
  out.set(px, y * f + 0.08, z * f);
  return groove;
};
export const buildBrain = (): SetPiece => {
  const group = new THREE.Group();
  const STEM = V(0, -0.95, -0.3);
  const cyan = new THREE.Color(PAL.cyan), vio = new THREE.Color(PAL.violet), mag = new THREE.Color(PAL.magenta);
  const colAt = (p: THREE.Vector3, out = new THREE.Color()) => { const u = clamp01(0.5 + p.x * 0.36 - p.z * 0.34 + p.y * 0.14); return u < 0.5 ? out.copy(cyan).lerp(vio, u * 2) : out.copy(vio).lerp(mag, u * 2 - 1); };

  // glass shell: additive fresnel + glowing sulci, no sorting problems
  const shellU = { uR: { value: 9 }, uStem: { value: STEM }, uTime: { value: 0 } };
  const shellMat = new THREE.ShaderMaterial({
    uniforms: shellU, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute vec3 color; attribute float groove; varying vec3 vC,vN,vV,vP; varying float vG;
      void main(){ vC=color; vG=groove; vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uR,uTime; uniform vec3 uStem; varying vec3 vC,vN,vV,vP; varying float vG;
      void main(){ float d=distance(vP,uStem); float a=smoothstep(0.0,0.2,uR-d); if(a<=0.0) discard;
        vec3 n=normalize(vN), v=normalize(vV); float f=pow(1.0-clamp(dot(n,v),0.0,1.0),2.4);
        vec3 l=normalize(vec3(-0.45,0.75,0.6)); float lit=max(dot(n,l),0.0); float spec=pow(max(dot(n,normalize(l+v)),0.0),50.0);
        float ridge=1.0-smoothstep(0.08,0.75,vG);
        vec3 base=mix(vec3(0.10,0.03,0.42),vC,0.45);
        vec3 c=base*(0.1+0.55*lit*lit)*(0.1+0.9*ridge) + vC*f*0.9 + vec3(0.8,0.85,1.0)*spec*0.55*ridge
          + vC*smoothstep(0.82,1.0,vG)*(0.14+0.12*sin(uTime*2.5-d*7.0));
        c += vec3(0.7,0.9,1.0)*(1.0-smoothstep(0.0,0.14,uR-d))*step(uR,2.6)*0.8;
        float al=clamp(0.42+0.3*ridge+0.25*f+spec*0.4,0.0,0.92);
        gl_FragColor=vec4(c,al*a); }`,
  });
  // depth pre-pass so the glass shell never shows sorting artefacts; nodes inside are already in the colour buffer
  const depthMat = shellMat.clone(); depthMat.uniforms = shellU; depthMat.colorWrite = false; depthMat.depthWrite = true;
  const shellGeo = (dirs: THREE.BufferGeometry, fn: (d: THREE.Vector3, o: THREE.Vector3) => number) => {
    dirs.deleteAttribute("uv"); dirs.deleteAttribute("normal");
    const g = mergeVertices(dirs, 1e-5), pos = g.attributes.position, d = V(), o = V(), gr = new Float32Array(pos.count), cl = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { d.fromBufferAttribute(pos, i).normalize(); gr[i] = fn(d, o); pos.setXYZ(i, o.x, o.y, o.z); colAt(o, c); cl.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute("groove", new THREE.BufferAttribute(gr, 1)); g.setAttribute("color", new THREE.BufferAttribute(cl, 3)); g.computeVertexNormals(); return g;
  };
  const parts: THREE.BufferGeometry[] = [-1, 1].map((s) => shellGeo(new THREE.IcosahedronGeometry(1, 28), (d, o) => brainPoint(d, s, o)));
  // cerebellum + brain stem
  for (const s of [-1, 1]) parts.push(shellGeo(new THREE.IcosahedronGeometry(1, 14), (d, o) => { const gr = Math.exp(-Math.abs(Math.sin(d.y * 17 + d.x * 2)) * 4); const f = 1 - 0.06 * gr; o.set(s * 0.26 + d.x * 0.33 * f, -0.54 + d.y * 0.24 * f, -0.72 + d.z * 0.36 * f); return gr; }));
  parts.push(shellGeo(new THREE.IcosahedronGeometry(1, 10), (d, o) => { const h = d.y; o.set(d.x * (0.19 + 0.04 * h), -0.74 + h * 0.36, -0.3 + d.z * (0.16 + 0.05 * h) + h * 0.08); return Math.exp(-Math.abs(Math.sin(Math.atan2(d.x, d.z) * 5)) * 5) * 0.7; }));
  const inner = new THREE.Group(); group.add(inner);
  const shellG = mergeGeometries(parts)!;
  const pre = new THREE.Mesh(shellG, depthMat), shell = new THREE.Mesh(shellG, shellMat); pre.renderOrder = 1; shell.renderOrder = 2; inner.add(pre, shell);

  // nodes (fibonacci directions) on both hemispheres, a few deeper
  const nodes: { p: THREE.Vector3; d: number; s: number }[] = [];
  for (const side of [-1, 1]) for (let i = 0; i < 132; i++) {
    const y = 1 - (2 * (i + 0.5)) / 132, r = Math.sqrt(1 - y * y), a = i * 2.399963 + side, p = V();
    brainPoint(V(Math.cos(a) * r, y, Math.sin(a) * r), side, p);
    const depth = i % 7 === 3 ? 0.62 : 0.985;
    p.sub(V(side * 0.47, 0.08, 0)).multiplyScalar(depth).add(V(side * 0.47, 0.08, 0));
    nodes.push({ p, d: p.distanceTo(STEM), s: 0.013 + 0.014 * rnd(i, side + 4) + (i % 19 === 0 ? 0.018 : 0) });
  }
  [[0, -0.95, -0.3], [0, -0.7, -0.28], [0, -0.45, -0.25], [-0.25, -0.55, -0.8], [0.25, -0.55, -0.8], [0, -0.2, -0.2]].forEach(([x, y, z]) => { const p = V(x, y, z); nodes.push({ p, d: p.distanceTo(STEM), s: 0.038 }); });
  const links: [number, number][] = [], seen = new Set<string>();
  const addLink = (i: number, j: number) => { if (nodes[j].d < nodes[i].d) [i, j] = [j, i]; const key = i < j ? `${i}_${j}` : `${j}_${i}`; if (!seen.has(key)) { seen.add(key); links.push([i, j]); } };
  nodes.forEach((n, i) => nodes.map((m, j) => [n.p.distanceToSquared(m.p), j]).sort((a, b) => a[0] - b[0]).slice(1, i >= 264 ? 6 : 4).forEach(([, j]) => addLink(i, j)));
  // corpus callosum bridges
  for (let i = 0; i < 6; i++) { let a = 0, b = 0, ba = 9, bb = 9; const t = V(0, -0.02, -0.6 + i * 0.24); nodes.forEach((n, j) => { const q = n.p.distanceTo(t); if (n.p.x < 0 && q < ba) { ba = q; a = j; } if (n.p.x > 0 && q < bb) { bb = q; b = j; } }); addLink(a, b); }

  const white = () => new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const nodeI = inst(new THREE.IcosahedronGeometry(1, 1), white(), nodes.length, false);
  const linkI = inst(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), white(), links.length, false);
  const c = new THREE.Color();
  nodes.forEach((n, i) => nodeI.setColorAt(i, colAt(n.p, c).lerp(new THREE.Color("#ffffff"), 0.12).multiplyScalar(1.9)));
  links.forEach(([a, b], i) => linkI.setColorAt(i, colAt(nodes[a].p.clone().lerp(nodes[b].p, 0.5), c).multiplyScalar(0.55)));
  const NP = 44;
  const pulseI = inst(new THREE.IcosahedronGeometry(1, 2), white(), NP, false);
  const picks = Array.from({ length: NP }, (_, i) => Math.floor(rnd(i, 17) * links.length));
  picks.forEach((l, i) => pulseI.setColorAt(i, colAt(nodes[links[l][0]].p, c).lerp(new THREE.Color("#ffffff"), 0.35).multiplyScalar(4.2)));
  inner.add(linkI, nodeI, pulseI);

  const maxD = Math.max(...nodes.map((n) => n.d)) + 0.45;
  const p = V(), q = new THREE.Quaternion(), dir = V(), iq = new THREE.Quaternion();
  const update = (t: number, k: number) => {
    const R = k >= 1 ? 9 : smooth(k) * maxD;
    group.visible = k > 0.001;
    shellU.uR.value = R; shellU.uTime.value = t;
    nodes.forEach((n, i) => setI(nodeI, i, n.p, iq, Math.max(0.00001, n.s * pop((R - n.d) * 100, 0, 30) * (1 + 0.18 * Math.sin(t * 3 + i * 1.7)))));
    links.forEach(([a, b], i) => {
      const u = clamp01((R - nodes[a].d) / 0.3);
      dir.subVectors(nodes[b].p, nodes[a].p); const len = dir.length() * u;
      dir.normalize(); p.copy(nodes[a].p).addScaledVector(dir, len / 2);
      setI(linkI, i, p, q.setFromUnitVectors(UP, dir), u > 0 ? 0.0042 : 0.00001, Math.max(0.00001, len), u > 0 ? 0.0042 : 0.00001);
    });
    picks.forEach((l, i) => {
      const [a, b] = links[l], u = fract(t * (0.55 + 0.5 * rnd(i, 21)) + rnd(i, 22)), on = R > nodes[b].d + 0.1;
      p.copy(nodes[a].p).lerp(nodes[b].p, u);
      setI(pulseI, i, p, iq, on ? 0.031 * Math.sin(Math.PI * (0.08 + 0.84 * u)) : 0.00001);
    });
    nodeI.instanceMatrix.needsUpdate = linkI.instanceMatrix.needsUpdate = pulseI.instanceMatrix.needsUpdate = true;
    inner.rotation.y = -0.72 + 0.14 * Math.sin(t * 0.5);
  };
  update(0, 1);
  return { group, update };
};

// ───────────────────────────────────────────────── 5. toy planet ─────────────────────────────────────────────────
const vnoise = (x: number, y: number, z: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = (a: number) => a * a * (3 - 2 * a);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi), h = (i: number, j: number, k: number) => rnd(i * 1.13 + j * 7.77 + k * 3.31, 5);
  return lerp(lerp(lerp(h(xi, yi, zi), h(xi + 1, yi, zi), u), lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    lerp(lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
};
const R0 = 3;
/** terrain height above radius 3 for unit direction d (negative = sea floor) */
const height = (d: THREE.Vector3) => {
  const n = 0.62 * vnoise(d.x * 2.1 + 5, d.y * 2.1 + 1, d.z * 2.1 + 9) + 0.28 * vnoise(d.x * 4.6, d.y * 4.6 + 3, d.z * 4.6) + 0.1 * vnoise(d.x * 10, d.y * 10, d.z * 10 + 2);
  const land = n - 0.47;
  let h = land > 0 ? 0.012 + Math.min(0.06, land * 0.9) + Math.max(0, land - 0.13) * 0.9 : Math.max(-0.14, land * 1.6 - 0.02);
  const ang = Math.acos(Math.max(-1, Math.min(1, d.y))), w = smooth((ang - 0.21) / 0.22);
  h = lerp(0, h, w);
  return h;
};
export const buildPlanet = (): SetPiece => {
  const M = finishes(), group = new THREE.Group(), planet = new THREE.Group(), A = assembler();
  planet.position.set(0, -R0, 0); group.add(planet);

  // terrain
  const ico = new THREE.IcosahedronGeometry(1, 56); ico.deleteAttribute("uv"); ico.deleteAttribute("normal");
  const tg = mergeVertices(ico, 1e-5), pos = tg.attributes.position, cols = new Float32Array(pos.count * 3), d = V(), c = new THREE.Color();
  const K = (s: string) => new THREE.Color(s);
  const sand = K("#f0cd84"), grass = K("#58c36a"), grass2 = K("#8fd45a"), teal = K("#1f9c80"), rockC = K("#b39a86"), snow = K("#f4f7ff"), floor = K("#c9b47a");
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize(); const h = height(d);
    const m = vnoise(d.x * 5 + 11, d.y * 5, d.z * 5), m2 = vnoise(d.x * 14, d.y * 14 + 7, d.z * 14);
    if (h < -0.01) c.copy(floor);
    else if (h < 0.014 && Math.acos(d.y) > 0.3) c.copy(sand);
    else { c.copy(grass).lerp(grass2, smooth((m - 0.4) * 3)).lerp(teal, smooth((0.45 - m) * 3.5)); c.lerp(rockC, smooth((h - 0.15) / 0.04)).lerp(snow, smooth((h - 0.215) / 0.025)); }
    c.multiplyScalar(0.92 + 0.16 * m2);
    cols.set([c.r, c.g, c.b], i * 3); d.multiplyScalar(R0 + h); pos.setXYZ(i, d.x, d.y, d.z);
  }
  tg.setAttribute("color", new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
  const land = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })); land.receiveShadow = land.castShadow = true;
  const ocean = new THREE.Mesh(new THREE.SphereGeometry(R0 - 0.014, 96, 64), lacquer("#1466c9", { rough: 0.2 })); ocean.receiveShadow = true;
  const world = new THREE.Group(); world.add(land, ocean); planet.add(world);

  // decorated pole plaza (clear inside radius 0.6)
  const plaza = bag();
  const sphY = (r: number) => Math.sqrt(R0 * R0 - r * r);
  plaza.torus("satin", PAL.cream, 0.64, 0.018, [0, sphY(0.64), 0], [Math.PI / 2, 0, 0]);
  plaza.torus("glow", PAL.cyan, 0.69, 0.006, [0, sphY(0.69), 0], [Math.PI / 2, 0, 0], 2);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; plaza.cyl("satin", i % 2 ? "#d9cdb4" : PAL.cream, 0.033, 0.018, [Math.sin(a) * 0.73, sphY(0.73), Math.cos(a) * 0.73], [Math.cos(a) * 0.24, 0, -Math.sin(a) * 0.24], 0.006); }
  planet.add(plaza.build(M));

  // placements on land
  const rings = (n: number, seed: number, a0: number, a1: number, gap: number, taken: { d: THREE.Vector3; g: number }[], ok: (h: number) => boolean) => {
    const out: { d: THREE.Vector3; h: number; ang: number; az: number }[] = [];
    for (let i = 0; i < 4000 && out.length < n; i++) {
      const ang = Math.acos(lerp(Math.cos(a0), Math.cos(a1), rnd(i, seed))), az = rnd(i, seed + 1) * TAU;
      const dd = V(Math.sin(ang) * Math.sin(az), Math.cos(ang), Math.sin(ang) * Math.cos(az)), h = height(dd);
      if (!ok(h) || taken.some((q) => q.d.distanceTo(dd) * R0 < q.g + gap)) continue;
      taken.push({ d: dd, g: gap }); out.push({ d: dd, h, ang, az });
    }
    return out;
  };
  const taken: { d: THREE.Vector3; g: number }[] = [];
  const onLand = (h: number) => h > 0.022 && h < 0.11;
  const bake = (b: Bag) => { const g = b.build(M); const list = g.children as THREE.Mesh[]; return list; };

  // instanced props: each type/finish is one draw call, each instance pops individually
  type Spot = { d: THREE.Vector3; r: number; yaw: number; s: number; t0: number };
  const groups: { meshes: THREE.InstancedMesh[]; spots: Spot[] }[] = [];
  const scatter = (b: Bag, spots: Spot[]) => {
    const meshes = bake(b).map((m) => { const o = inst(m.geometry, m.material as THREE.Material, spots.length, m.castShadow); planet.add(o); return o; });
    groups.push({ meshes, spots });
  };
  const spotsOf = (l: ReturnType<typeof rings>, seed: number, s0: number, s1: number, a1 = 2.4): Spot[] =>
    l.map((q, i) => ({ d: q.d, r: R0 + q.h - 0.008, yaw: rnd(i, seed) * TAU, s: lerp(s0, s1, rnd(i, seed + 1)), t0: 0.12 + 0.62 * clamp01(q.ang / a1) + 0.06 * rnd(i, seed + 2) }));

  const houseSpots = rings(16, 40, 0.3, 1.5, 0.17, taken, onLand);
  const mountSpots = rings(16, 60, 0.55, 2.1, 0.26, taken, (h) => h > 0.045);
  const house = (roof: string, wall: string) => {
    const b = bag();
    b.box("satin", wall, 0.15, 0.11, 0.12, [0, 0.055, 0], [0, 0, 0], 0.014);
    const s = new THREE.Shape(); s.moveTo(-0.097, 0); s.lineTo(0.097, 0); s.lineTo(0, 0.085); s.closePath();
    b.add("gloss", roof, new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), [0, 0.11, -0.065]);
    b.box("satin", "#6b4634", 0.035, 0.06, 0.01, [0, 0.03, 0.062], [0, 0, 0], 0.003);
    for (const x of [-0.045, 0.045]) b.box("glow", "#ffcf6e", 0.028, 0.03, 0.008, [x, 0.066, 0.062], [0, 0, 0], 0.002, 2.1);
    for (const x of [-0.077, 0.077]) b.box("glow", "#ffcf6e", 0.008, 0.03, 0.028, [x, 0.062, 0], [0, 0, 0], 0.002, 2.1);
    b.box("satin", "#d7d0e8", 0.024, 0.07, 0.024, [0.045, 0.165, -0.025], [0, 0, 0], 0.004);
    return b;
  };
  scatter(house(PAL.orange, PAL.cream), spotsOf(houseSpots.filter((_, i) => i % 2 === 0), 41, 1.25, 1.55));
  scatter(house(PAL.magenta, "#e3f2ff"), spotsOf(houseSpots.filter((_, i) => i % 2 === 1), 43, 1.25, 1.55));
  const mount = bag();
  const cone = (r: number, h: number, c2: string, p: V3, f: Fin = "matte") => mount.add(f, c2, new THREE.ConeGeometry(r, h, 9, 1), [p[0], p[1] + h / 2, p[2]]);
  cone(0.17, 0.27, "#7d6c9e", [0, -0.02, 0]); cone(0.072, 0.114, "#f4f7ff", [0, 0.142, 0]);
  cone(0.11, 0.17, "#8f7fb0", [0.12, -0.02, 0.04]); cone(0.043, 0.068, "#f4f7ff", [0.12, 0.084, 0.04]);
  cone(0.09, 0.12, "#695a8c", [-0.1, -0.02, -0.05]);
  scatter(mount, spotsOf(mountSpots, 61, 0.8, 1.3));
  const pine = bag();
  pine.cyl("matte", "#7a4f35", 0.014, 0.06, [0, 0.025, 0]);
  for (let i = 0; i < 3; i++) pine.add("satin", i === 2 ? "#3cc08a" : "#178a6c", new THREE.ConeGeometry(0.065 - i * 0.013, 0.09, 9), [0, 0.085 + i * 0.043, 0]);
  scatter(pine, spotsOf(rings(130, 80, 0.27, 2.3, 0.045, taken, onLand), 81, 1.05, 1.7));
  const bush = bag();
  bush.cyl("matte", "#7a4f35", 0.012, 0.07, [0, 0.03, 0]);
  bush.add("satin", "#8ad65a", new THREE.IcosahedronGeometry(0.055, 1), [0, 0.1, 0]);
  bush.add("satin", "#b4e266", new THREE.IcosahedronGeometry(0.033, 1), [0.022, 0.145, 0.01]);
  scatter(bush, spotsOf(rings(90, 90, 0.27, 2.3, 0.04, taken, onLand), 91, 0.9, 1.55));
  const stone = bag();
  stone.add("matte", "#b9a9c9", new THREE.DodecahedronGeometry(0.03, 0), [0, 0.012, 0]);
  stone.add("matte", "#9d8db5", new THREE.DodecahedronGeometry(0.018, 0), [0.038, 0.006, 0.012]);
  scatter(stone, spotsOf(rings(60, 100, 0.26, 2.2, 0.02, taken, (h) => h > 0.004), 101, 0.7, 1.4));
  const boat = bag();
  boat.box("gloss", PAL.red, 0.06, 0.03, 0.14, [0, 0.008, 0], [0, 0, 0], 0.014);
  boat.rod("satin", "#e8ebf5", [0, 0.01, 0], [0, 0.15, 0], 0.005);
  boat.add("satin", "#ffffff", new THREE.ConeGeometry(0.045, 0.11, 3).scale(0.25, 1, 1), [0, 0.085, -0.028]);
  const seaSpots = rings(12, 120, 0.4, 1.6, 0.22, taken, (h) => h < -0.06).map((q) => ({ ...q, h: -0.006 }));
  scatter(boat, spotsOf(seaSpots, 121, 1.1, 1.5));

  // clouds circle around the vertical axis (they never cross the pole cap)
  const cloudMat = new THREE.MeshStandardMaterial({ color: "#f6f2ff", roughness: 0.95, emissive: new THREE.Color("#8d86c8"), emissiveIntensity: 0.2 });
  const clouds: { g: THREE.Group; ang: number; az: number; sp: number; alt: number }[] = [];
  for (let i = 0; i < 11; i++) {
    const blobs = [[0, 0, 0, 0.13], [0.13, -0.02, 0.01, 0.095], [-0.13, -0.025, 0, 0.09], [0.05, 0.06, -0.02, 0.09], [0.23, -0.04, 0, 0.055], [-0.21, -0.045, 0.01, 0.05]]
      .map(([x, y, z, r], j) => { const s = new THREE.IcosahedronGeometry(r * (0.85 + 0.3 * rnd(i, j)), 3); s.scale(1, 0.72, 0.85); s.translate(x, y, z); return s; });
    const m = new THREE.Mesh(mergeGeometries(blobs)!, cloudMat); m.castShadow = true;
    const g = new THREE.Group(); g.add(m); planet.add(g);
    clouds.push({ g, ang: 0.56 + 1.15 * rnd(i, 130), az: (i / 11) * TAU + 0.5 * rnd(i, 131), sp: 0.05 + 0.04 * rnd(i, 132), alt: 0.36 + 0.3 * rnd(i, 133) });
  }
  // satellites
  const sats = [0, 1, 2].map((i) => {
    const b = bag();
    b.box("gloss", PAL.cream, 0.1, 0.1, 0.14, [0, 0, 0], [0, 0, 0], 0.022);
    b.box("metal", PAL.gold, 0.104, 0.04, 0.144, [0, 0, 0], [0, 0, 0], 0.006);
    for (const s of [-1, 1]) {
      b.rod("metal", "#aab3c8", [s * 0.05, 0, 0], [s * 0.09, 0, 0], 0.008);
      b.box("metal", "#aab3c8", 0.2, 0.012, 0.11, [s * 0.19, 0, 0], [0, 0, 0], 0.004);
      for (let j = 0; j < 3; j++) b.box("gloss", "#1f3fae", 0.055, 0.008, 0.094, [s * (0.128 + j * 0.062), 0.008, 0], [0, 0, 0], 0.003);
    }
    b.rod("metal", "#aab3c8", [0, 0.05, 0], [0, 0.13, 0], 0.006);
    b.ball("glow", i === 1 ? PAL.magenta : PAL.cyan, 0.022, [0, 0.14, 0], 2.8);
    b.add("metal", "#e8ebf5", new THREE.ConeGeometry(0.045, 0.035, 20, 1, true), [0, 0, 0.09], [-Math.PI / 2, 0, 0]);
    const g = b.build(M); planet.add(g); return g;
  });

  // atmosphere rim
  const atmoU = { uK: { value: 1 } };
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R0 * 1.11, 96, 64), new THREE.ShaderMaterial({
    uniforms: atmoU, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN,vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uK; varying vec3 vN,vV; void main(){ float x=clamp(abs(dot(normalize(vN),normalize(vV)))/0.44,0.0,1.0);
      vec3 c=mix(vec3(0.12,0.18,0.9),vec3(0.12,0.65,1.0),x); gl_FragColor=vec4(c*pow(x,2.6)*0.95*uK,1.0); }`,
  }));
  planet.add(atmo);

  A.add(world, 0, [0, -1.5, 0], 0.3);
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = V(), dir = V();
  const update = (t: number, k: number) => {
    A.apply(k);
    plazaVis(k);
    for (const gr of groups) {
      gr.spots.forEach((s, i) => {
        const e = k >= 1 ? 1 : pop(k, s.t0, 0.16);
        q.setFromUnitVectors(UP, s.d).multiply(q2.setFromAxisAngle(UP, s.yaw));
        p.copy(s.d).multiplyScalar(s.r);
        for (const m of gr.meshes) setI(m, i, p, q, Math.max(0.0001, e * s.s));
      });
      for (const m of gr.meshes) m.instanceMatrix.needsUpdate = true;
    }
    clouds.forEach((cl, i) => {
      const az = cl.az + t * cl.sp, e = k >= 1 ? 1 : pop(k, 0.55 + i * 0.025, 0.18), r = R0 + cl.alt + (1 - Math.min(1, e)) * 1.2;
      dir.set(Math.sin(cl.ang) * Math.sin(az), Math.cos(cl.ang), Math.sin(cl.ang) * Math.cos(az));
      cl.g.position.copy(dir).multiplyScalar(r); cl.g.quaternion.setFromUnitVectors(UP, dir);
      cl.g.scale.setScalar(Math.max(0.0001, e)); cl.g.visible = e > 0.002;
    });
    sats.forEach((s, i) => {
      const ang = [1.02, 0.8, 1.35][i], az = [-0.75, 1.25, 2.9][i] + t * (0.14 - i * 0.03), e = k >= 1 ? 1 : pop(k, 0.72 + i * 0.05, 0.16);
      dir.set(Math.sin(ang) * Math.sin(az), Math.cos(ang), Math.sin(ang) * Math.cos(az));
      s.position.copy(dir).multiplyScalar(R0 + 0.85);
      s.rotation.set(0.35 * Math.sin(t * 0.7 + i), az + 0.4, 0.3 * Math.cos(t * 0.5 + i * 2));
      s.scale.setScalar(Math.max(0.0001, e * 0.95)); s.visible = e > 0.002;
    });
    atmoU.uK.value = smooth((k - 0.1) / 0.5); atmo.visible = k > 0.1;
  };
  const plazaGroup = planet.children.find((o) => o instanceof THREE.Group && o !== world)!;
  const plazaVis = (k: number) => { const e = k >= 1 ? 1 : smooth((k - 0.2) / 0.15); plazaGroup.visible = e > 0; plazaGroup.scale.setScalar(0.96 + 0.04 * e); };
  update(0, 1);
  return { group, update };
};

// ───────────────────────────────────────────────── space background ─────────────────────────────────────────────────
export const buildSpace = (seed = 1): SetPiece => {
  const group = new THREE.Group();
  const uni = { uT: { value: 0 }, uK: { value: 1 }, uS: { value: 1 } };
  const size = new THREE.Vector2();
  const hook = (o: THREE.Object3D) => {
    o.onBeforeRender = (renderer) => { const rt = renderer.getRenderTarget(); uni.uS.value = (rt ? rt.height : renderer.getDrawingBufferSize(size).y) / 1920; };
    o.frustumCulled = false;
  };
  const points = (n: number, place: (i: number, p: THREE.Vector3) => void, style: (i: number, c: THREE.Color) => number, drift: number) => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n), p = V(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { place(i, p); pos.set([p.x, p.y, p.z], i * 3); sz[i] = style(i, c); col.set([c.r, c.g, c.b], i * 3); ph[i] = rnd(i, seed + 9) * TAU; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("col", new THREE.BufferAttribute(col, 3));
    g.setAttribute("size", new THREE.BufferAttribute(sz, 1)); g.setAttribute("ph", new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...uni, uD: { value: drift } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `attribute vec3 col; attribute float size,ph; uniform float uT,uS,uD,uK; varying vec3 vC;
        void main(){ vec3 p=position + uD*vec3(sin(uT*0.23+ph*3.0), sin(uT*0.31+ph)+0.4*sin(uT*0.11+ph*5.0), cos(uT*0.19+ph*2.0));
          float tw=0.72+0.28*sin(uT*(1.2+mod(ph,1.7))+ph*4.0); vC=col*tw*uK; gl_PointSize=max(1.0,size*uS*(0.9+0.1*tw)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); if(r>1.0) discard; float a=exp(-r*3.2)*(1.0-r); gl_FragColor=vec4(vC*a*1.25,1.0); }`,
    });
    const o = new THREE.Points(g, m); hook(o); group.add(o); return o;
  };
  const onShell = (i: number, r: number, p: THREE.Vector3) => { const y = rnd(i, seed) * 2 - 1, a = rnd(i, seed + 1) * TAU, s = Math.sqrt(1 - y * y); p.set(Math.cos(a) * s * r, y * r, Math.sin(a) * s * r); };
  const tints = ["#ffffff", "#cfe4ff", "#9fc8ff", "#ffe6bd", "#e3ccff", "#ffc2e2"];
  points(1400, (i, p) => onShell(i, 60 + 140 * rnd(i, seed + 2), p), (i, c) => {
    const big = rnd(i, seed + 3); c.set(tints[Math.floor(rnd(i, seed + 4) * tints.length)]).multiplyScalar(big > 0.975 ? 2.6 : 0.35 + 0.9 * rnd(i, seed + 5));
    return big > 0.975 ? 14 + 8 * rnd(i, seed + 6) : 3 + 5 * Math.pow(rnd(i, seed + 7), 2);
  }, 0);
  const dust = points(260, (i, p) => p.set((rnd(i, seed + 20) - 0.5) * 13, (rnd(i, seed + 21) - 0.45) * 12, (rnd(i, seed + 22) - 0.6) * 10), (i, c) => {
    c.set([PAL.cyan, PAL.violet, PAL.magenta, PAL.gold][i % 4]).multiplyScalar(0.3 + 0.55 * rnd(i, seed + 23)); return 4 + 7 * rnd(i, seed + 24);
  }, 0.25);
  dust.renderOrder = 3;

  const neb = new THREE.Mesh(new THREE.SphereGeometry(250, 48, 32), new THREE.ShaderMaterial({
    uniforms: { uK: uni.uK, uT: uni.uT, uSeed: { value: seed * 3.17 } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uK,uT,uSeed; varying vec3 vD;
      float h(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y), mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ return 0.55*n(p)+0.3*n(p*2.13+1.7)+0.15*n(p*4.37+3.1); }
      void main(){ vec3 d=normalize(vD), p=d*2.3+uSeed+vec3(0.0,0.0,uT*0.008);
        float w=fbm(p); float a=fbm(p*1.25+w*1.8); float b=fbm(p*1.7+vec3(5.2,1.3,2.8)+w);
        vec3 base=vec3(0.00212,0.00303,0.01161), ind=vec3(0.0103,0.0122,0.1119), vio=vec3(0.1022,0.0284,0.4233), pink=vec3(1.0,0.0782,0.3712), cy=vec3(0.0103,0.3515,0.5271);
        vec3 c=mix(base,ind,smoothstep(0.3,0.75,a));
        c=mix(c,vio,smoothstep(0.52,0.82,a)*0.6);
        c+=pink*pow(smoothstep(0.58,0.85,b),2.0)*0.13;
        c+=cy*pow(smoothstep(0.58,0.86,fbm(p*1.4-vec3(3.1,4.2,1.0)+a)),2.0)*0.17;
        c*=0.65+0.5*smoothstep(0.2,0.7,w);
        gl_FragColor=vec4(c*uK,1.0); }`,
  }));
  neb.renderOrder = -10; neb.frustumCulled = false; group.add(neb);
  const update = (t: number, k: number) => { uni.uT.value = t; uni.uK.value = smooth(k); group.visible = k > 0; };
  update(0, 1);
  return { group, update };
};
