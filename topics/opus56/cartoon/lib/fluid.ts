// Loader + surface extraction for the baked syrup particles (sim/syrup.cpp).
// Each frame: particles -> density grid -> naive surface nets with gradient normals. No external mesher.
import * as THREE from "three";

export type Fluid = { frames: number; max: number; min: number[]; size: number[]; count: Uint32Array; offset: number[]; data: Uint32Array };
export const parseFluid = (buf: ArrayBuffer): Fluid => {
  const u = new Uint32Array(buf, 0, 2), fl = new Float32Array(buf, 8, 6), frames = u[0];
  const count = new Uint32Array(buf, 32, frames), offset: number[] = [];
  let o = 0; for (let i = 0; i < frames; i++) { offset.push(o); o += count[i]; }
  return { frames, max: u[1], min: [fl[0], fl[1], fl[2]], size: [fl[3], fl[4], fl[5]], count, offset, data: new Uint32Array(buf, 32 + frames * 4) };
};
/** xyz of every particle of a frame */
export const particles = (fl: Fluid, frame: number): Float32Array => {
  const f = Math.max(0, Math.min(fl.frames - 1, Math.round(frame))), n = fl.count[f], o = fl.offset[f], out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = fl.data[o + i];
    out[i * 3] = fl.min[0] + ((p & 2047) / 2047) * fl.size[0];
    out[i * 3 + 1] = fl.min[1] + (((p >>> 11) & 1023) / 1023) * fl.size[1];
    out[i * 3 + 2] = fl.min[2] + ((p >>> 21) / 2047) * fl.size[2];
  }
  return out;
};

const CELL = 0.05, RAD = 0.118, ISO = 0.62;
/** smooth surface around the particles */
export const surface = (pts: Float32Array): THREE.BufferGeometry => {
  const X0 = -2.45, Y0 = -0.12, Z0 = -2.45, NX = 99, NY = 100, NZ = 99, SX = NX, SXY = NX * NZ;
  let d = new Float32Array(NX * NY * NZ);
  const R2 = RAD * RAD, k = Math.ceil(RAD / CELL);
  for (let i = 0; i < pts.length; i += 3) {
    const px = (pts[i] - X0) / CELL, py = (pts[i + 1] - Y0) / CELL, pz = (pts[i + 2] - Z0) / CELL;
    const cx = Math.round(px), cy = Math.round(py), cz = Math.round(pz);
    for (let y = Math.max(1, cy - k); y <= Math.min(NY - 2, cy + k); y++) for (let z = Math.max(1, cz - k); z <= Math.min(NZ - 2, cz + k); z++) for (let x = Math.max(1, cx - k); x <= Math.min(NX - 2, cx + k); x++) {
      const r2 = ((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2) * CELL * CELL;
      if (r2 < R2) { const w = 1 - r2 / R2; d[y * SXY + z * SX + x] += w * w * w; }
    }
  }
  // two passes of a separable 1-2-1 blur iron out single-particle bumps
  for (let pass = 0; pass < 2; pass++) for (const s of [1, SX, SXY]) {
    const e = new Float32Array(d.length);
    for (let i = SXY; i < d.length - SXY; i++) e[i] = 0.25 * d[i - s] + 0.5 * d[i] + 0.25 * d[i + s];
    d = e;
  }
  const id = new Int32Array(d.length).fill(-1), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const C = [0, 1, SX, SX + 1, SXY, SXY + 1, SXY + SX, SXY + SX + 1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const at = (i: number) => d[i] - ISO;
  for (let y = 1; y < NY - 2; y++) for (let z = 1; z < NZ - 2; z++) for (let x = 1; x < NX - 2; x++) {
    const i = y * SXY + z * SX + x; let m = 0;
    for (let c = 0; c < 8; c++) if (d[i + C[c]] > ISO) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let vx = 0, vy = 0, vz = 0, n = 0;
    for (const [a, b] of E) {
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const va = at(i + C[a]), t = va / (va - at(i + C[b]));
      vx += (a & 1) + t * ((b & 1) - (a & 1)); vz += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); vy += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++;
    }
    id[i] = pos.length / 3;
    pos.push(X0 + (x + vx / n) * CELL, Y0 + (y + vy / n) * CELL, Z0 + (z + vz / n) * CELL);
    let gx = 0, gy = 0, gz = 0;
    for (let c = 0; c < 8; c++) { const q = i + C[c]; gx += d[q - 1] - d[q + 1]; gz += d[q - SX] - d[q + SX]; gy += d[q - SXY] - d[q + SXY]; }
    const l = Math.hypot(gx, gy, gz) || 1; nor.push(gx / l, gy / l, gz / l);
  }
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; if (flip) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c); };
  for (let y = 1; y < NY - 2; y++) for (let z = 1; z < NZ - 2; z++) for (let x = 1; x < NX - 2; x++) {
    const i = y * SXY + z * SX + x, s = d[i] > ISO;
    if (s !== d[i + 1] > ISO) quad(id[i - SX - SXY], id[i - SXY], id[i - SX], id[i], s);
    if (s !== d[i + SX] > ISO) quad(id[i - 1 - SXY], id[i - 1], id[i - SXY], id[i], s);
    if (s !== d[i + SXY] > ISO) quad(id[i - 1 - SX], id[i - SX], id[i - 1], id[i], s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
};
