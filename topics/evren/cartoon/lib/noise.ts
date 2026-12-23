// Baked, tileable 3D value noise (height + gradient) and the shared soft-box colours used by the strand material.
import * as THREE from "three";
import { rnd } from "./mat";
let tex: THREE.Data3DTexture | null = null;
export const noiseTex = () => {
  if (tex) return tex; const C = 32, K = 3, N = C * K, L = new Float32Array(C * C * C), D = new Uint8Array(N * N * N * 4);
  for (let i = 0; i < L.length; i++) L[i] = rnd(i * 1.31 + 7, 11);
  const at = (x: number, y: number, z: number) => L[(x % C) + (y % C) * C + (z % C) * C * C];
  const F = [...Array(K)].map((_, k) => { const f = k / K; return [f * f * (3 - 2 * f), 6 * f * (1 - f)]; });
  let o = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x / K) | 0, Y = (y / K) | 0, Z = (z / K) | 0, [u, du] = F[x % K], [v, dv] = F[y % K], [w, dw] = F[z % K];
    const a = at(X, Y, Z), b = at(X + 1, Y, Z), c = at(X, Y + 1, Z), d = at(X + 1, Y + 1, Z), e = at(X, Y, Z + 1), f = at(X + 1, Y, Z + 1), g = at(X, Y + 1, Z + 1), h = at(X + 1, Y + 1, Z + 1);
    const l = (p: number, q: number, t: number) => p + (q - p) * t, y0 = l(l(a, b, u), l(c, d, u), v), y1 = l(l(e, f, u), l(g, h, u), v);
    const gx = du * l(l(b - a, d - c, v), l(f - e, h - g, v), w), gy = dv * l(l(c - a, d - b, u), l(g - e, h - f, u), w), gz = dw * (y1 - y0);
    D[o++] = 255 * l(y0, y1, w); for (const q of [gx, gy, gz]) D[o++] = 255 * Math.min(1, Math.max(0, q * 0.25 + 0.5));
  }
  tex = new THREE.Data3DTexture(D, N, N, N); tex.format = THREE.RGBAFormat; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true; return tex;
};
const c = () => ({ value: new THREE.Color("#000") });
export const HAIR_ENV = { hAmb: c(), hGround: c(), hKey: c(), hRimA: c(), hRimB: c(), hK: { value: 1 } };
