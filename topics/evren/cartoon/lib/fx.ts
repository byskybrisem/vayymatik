// Effects shared by the scenes: spark streams, toy planets, energy arcs, phone screen texture, environments.
import * as THREE from "three";
import { PAL, clamp01, lerp, mesh, pbr, rnd, smooth } from "./mat";
import type { EnvSpec, V3 } from "./shot";

export const ENV: Record<string, EnvSpec> = {
  night: { amb: "#232a5c", ground: "#0b0a18", key: "#ffe2c4", keyK: 3.2, rimA: "#3fb8ff", rimB: "#b06bff", rimK: 7 },
  studio: { amb: "#2f3470", ground: "#141230", key: "#fff0dd", keyK: 4.4, rimA: "#7a5cff", rimB: "#39d6ff", rimK: 6 },
  warm: { amb: "#4a3a52", ground: "#1c1420", key: "#ffe7c8", keyK: 5.0, rimA: "#ff9a4a", rimB: "#39c6d6", rimK: 6 },
  mint: { amb: "#1f3f58", ground: "#0b1520", key: "#fff0dc", keyK: 4.4, rimA: "#4fe3b0", rimB: "#ffc247", rimK: 6 },
  dawn: { amb: "#50659c", ground: "#20304a", key: "#fff0d8", keyK: 4.8, rimA: "#ffb066", rimB: "#6fb4ff", rimK: 6 },
};

/** stream of glowing motes: `path(u, i)` gives the position for life u∈0..1; colours cycle. One InstancedMesh. */
export class Sparks {
  mesh: THREE.InstancedMesh; private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private s = new THREE.Vector3();
  constructor(public n: number, cols: string[], k = 3, r = 0.006, geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 1)) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: "#fff" }), n); this.mesh.frustumCulled = false; this.r = r;
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, new THREE.Color(cols[Math.floor(rnd(i, 3) * cols.length)]).multiplyScalar(k * (0.5 + rnd(i, 4))));
  }
  r: number;
  set(path: (i: number, out: THREE.Vector3) => number) {
    for (let i = 0; i < this.n; i++) { const a = path(i, this.p) * this.r * (0.45 + 1.1 * rnd(i, 7)); this.s.setScalar(Math.max(a, 1e-5)); this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(i, this.m); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const vnoise = (x: number, y: number, z: number, s: number) => { const i = [Math.floor(x), Math.floor(y), Math.floor(z)], f = [x - i[0], y - i[1], z - i[2]].map((a) => a * a * (3 - 2 * a)); let r = 0; for (let a = 0; a < 8; a++) { const o = [a & 1, (a >> 1) & 1, (a >> 2) & 1]; r += rnd((i[0] + o[0]) * 1.7 + (i[1] + o[1]) * 57.3 + (i[2] + o[2]) * 113.9, s) * o.reduce((w, b, j) => w * (b ? f[j] : 1 - f[j]), 1); } return r; };
/** toy planet: banded / marbled relief, optional ring */
export const toyPlanet = (seed: number, cols: [string, string, string], ring?: string) => {
  const g = new THREE.SphereGeometry(1, 64, 44), p = g.attributes.position as THREE.BufferAttribute, c = new Float32Array(p.count * 3), C = cols.map((x) => new THREE.Color(x)), band = rnd(seed, 1) > 0.5, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = vnoise(v.x * 2.4 + seed, v.y * 2.4, v.z * 2.4, seed) * 0.65 + vnoise(v.x * 6 + seed, v.y * 6, v.z * 6, seed + 1) * 0.35, t = band ? 0.5 + 0.5 * Math.sin(v.y * 9 + n * 4) : smooth((n - 0.32) / 0.36), q = t < 0.5 ? C[0].clone().lerp(C[1], t * 2) : C[1].clone().lerp(C[2], t * 2 - 1); c.set([q.r, q.g, q.b], i * 3); v.multiplyScalar(1 + (band ? 0 : 0.05 * (n - 0.5))); p.setXYZ(i, v.x, v.y, v.z); }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  const m = pbr("#fff", { rough: 0.55 }); m.vertexColors = true; const o = new THREE.Group(); o.add(mesh(g, m));
  if (ring) for (const [a, b, op] of [[1.35, 1.62, 1], [1.68, 1.95, 0.7]]) { const r = new THREE.RingGeometry(a, b, 96, 1); const q = mesh(r, new THREE.MeshStandardMaterial({ color: ring, roughness: 0.4, side: THREE.DoubleSide, transparent: op < 1, opacity: op }), [0, 0, 0], [Math.PI / 2 - 0.35, 0.15, 0]); o.add(q); }
  return o;
};
/** glowing energy arc between two moving points; `head` 0..1 travels along the curve, tail fades */
export class Arc {
  mesh: THREE.Mesh; private pos: THREE.BufferAttribute; private U: { uH: { value: number }; uC: { value: THREE.Color }; uT: { value: number } };
  constructor(col: string, private r = 0.008, private seg = 40, private rad = 6) {
    const g = new THREE.BufferGeometry(), n = (seg + 1) * rad, idx: number[] = [], u = new Float32Array(n); this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); g.setAttribute("position", this.pos);
    for (let i = 0; i <= seg; i++) for (let j = 0; j < rad; j++) { u[i * rad + j] = i / seg; if (i < seg) { const a = i * rad + j, b = i * rad + ((j + 1) % rad); idx.push(a, b, a + rad, b, b + rad, a + rad); } }
    g.setAttribute("u", new THREE.BufferAttribute(u, 1)); g.setIndex(idx); this.U = { uH: { value: 0 }, uC: { value: new THREE.Color(col) }, uT: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: "attribute float u; varying float vU; void main(){vU=u; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform float uH,uT; uniform vec3 uC; varying float vU; void main(){ if(vU>uH) discard; float p=pow(.5+.5*sin((vU*5.-uT*2.4)*6.2831),6.); gl_FragColor=vec4(uC*(.55+3.2*p+3.*exp(-pow((vU-uH)*14.,2.))),1.);}" })); this.mesh.frustumCulled = false;
  }
  set(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, head: number, t: number) {
    const cv = new THREE.QuadraticBezierCurve3(a, c, b), P = new THREE.Vector3(), T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
    for (let i = 0; i <= this.seg; i++) { const u = i / this.seg; cv.getPoint(u, P); cv.getTangent(u, T); X.set(0, 0, 1).cross(T).normalize(); Y.crossVectors(T, X); const r = this.r * (0.5 + 0.7 * Math.sin(Math.PI * u)); for (let j = 0; j < this.rad; j++) { const w = (j / this.rad) * Math.PI * 2, x = Math.cos(w) * r, y = Math.sin(w) * r; this.pos.setXYZ(i * this.rad + j, P.x + X.x * x + Y.x * y, P.y + X.y * x + Y.y * y, P.z + X.z * x + Y.z * y); } }
    this.pos.needsUpdate = true; this.U.uH.value = head; this.U.uT.value = t; this.mesh.visible = head > 0.001;
  }
}
/** phone wallpaper: a tiny galaxy with app tiles (drawn once) */
export const screenTexture = (k = 1.5) => {
  const c = document.createElement("canvas"); c.width = 390; c.height = 830; const g = c.getContext("2d")!; const bg = g.createLinearGradient(0, 0, 390, 830); bg.addColorStop(0, "#0b1440"); bg.addColorStop(0.5, "#3d2a9c"); bg.addColorStop(1, "#0a5f8c"); g.fillStyle = bg; g.fillRect(0, 0, 390, 830);
  const neb = g.createRadialGradient(195, 330, 10, 195, 330, 230); neb.addColorStop(0, "#fff6e0"); neb.addColorStop(0.12, "#ffc98a"); neb.addColorStop(0.4, "rgba(255,80,170,.55)"); neb.addColorStop(1, "rgba(60,60,255,0)"); g.fillStyle = neb; g.fillRect(0, 0, 390, 830);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * rnd(i, 1)})`; g.beginPath(); g.arc(rnd(i, 2) * 390, rnd(i, 3) * 830, 0.6 + 1.6 * rnd(i, 4), 0, 7); g.fill(); }
  ["#ffc247", "#ff7a2f", "#4fe3b0", "#7a4dff"].forEach((q, i) => { g.fillStyle = q; g.beginPath(); g.roundRect(34 + i * 84, 716, 70, 70, 18); g.fill(); });
  g.fillStyle = "#000"; g.beginPath(); g.roundRect(135, 22, 120, 34, 17); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; void k; return t;
};
export const pt = (p: V3) => new THREE.Vector3(...p);
export { PAL, clamp01, lerp, smooth, rnd };
