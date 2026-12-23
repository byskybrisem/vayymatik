// Look library for "Tek Kişilik Evren": PBR materials, soft-box environment, 3D letters and small geometry helpers.
// Everything is real geometry (no billboards). Units: 1 = 1 metre at hero scale. Y up, characters face +Z.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Font } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import fontData from "./font.json";

export const PAL = {
  night: "#070a1c", indigo: "#1b1f5e", violet: "#7a4dff", magenta: "#ff4fa3", cyan: "#39d6ff", gold: "#ffc247",
  orange: "#ff7a2f", cream: "#efe6d6", charcoal: "#17181f", steel: "#8d96ab", mint: "#4fe3b0", white: "#ffffff", red: "#ff3b46",
};

/** matte / plastic / metal PBR material. `glow` > 1 feeds the bloom pass (threshold 1.0, linear HDR). */
export const pbr = (color: string, o: { rough?: number; metal?: number; glow?: number; glowColor?: string; env?: number; flat?: boolean; opacity?: number } = {}) =>
  new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.55, metalness: o.metal ?? 0, envMapIntensity: o.env ?? 1,
    emissive: new THREE.Color(o.glow ? o.glowColor ?? color : "#000"), emissiveIntensity: o.glow ?? 0,
    flatShading: o.flat ?? false, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1,
  });
/** unlit HDR colour (screens, neon, sparks): k > 1 blooms */
export const neon = (color: string, k = 2, opacity = 1) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: opacity < 1, opacity });
  return m;
};
/** glossy lacquer / glass */
export const lacquer = (color: string, o: { rough?: number; metal?: number; coat?: number } = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: o.rough ?? 0.35, metalness: o.metal ?? 0, clearcoat: o.coat ?? 1, clearcoatRoughness: 0.08 });

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], shadow = true) => {
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = shadow; o.receiveShadow = shadow; return o;
};
export const rbox = (w: number, h: number, d: number, r = 0.02, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
/** cylinder with rounded rims (lathe); axis Y, centred */
export const rcyl = (rad: number, h: number, bevel = 0.02, seg = 48) => {
  const b = Math.min(bevel, rad * 0.99, h / 2.01), p: THREE.Vector2[] = [new THREE.Vector2(0, -h / 2)];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; p.push(new THREE.Vector2(rad - b + b * Math.sin(a), -h / 2 + b - b * Math.cos(a))); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; p.push(new THREE.Vector2(rad - b + b * Math.cos(a), h / 2 - b + b * Math.sin(a))); }
  p.push(new THREE.Vector2(0, h / 2));
  return new THREE.LatheGeometry(p, seg);
};
/** gear, axis Z, centred; bevelled extrusion with a hub hole */
export const gear = (rad: number, teeth: number, depth: number, toothH = rad * 0.18, hole = rad * 0.28) => {
  const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const k = i % 4, a = ((i + (k === 1 ? -0.18 : k === 2 ? 0.18 : 0)) / n) * Math.PI * 2, q = k === 1 || k === 2 ? rad : rad - toothH;
    if (i === 0) s.moveTo(Math.cos(a) * q, Math.sin(a) * q); else s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: rad * 0.025, bevelThickness: rad * 0.025, bevelSegments: 2, curveSegments: 24 });
  g.translate(0, 0, -depth / 2); return g;
};
let font: Font | null = null;
/** extruded Montserrat Black letters, centred on X/Y/Z. Returns one group with one mesh per letter (userData.i) so they can be animated. */
export const letters = (text: string, size: number, depth: number, m: THREE.Material, spacing = 0) => {
  font ??= new Font(fontData as never);
  const glyphs = (fontData as unknown as { glyphs: Record<string, { ha: number }>; resolution: number });
  const g = new THREE.Group(); let x = 0; const adv: number[] = [];
  for (const c of text) { adv.push(x); x += (glyphs.glyphs[c].ha / glyphs.resolution) * size + spacing; }
  const total = x - spacing;
  [...text].forEach((c, i) => {
    if (c === " ") return;
    const t = new TextGeometry(c, { font: font!, size, depth, curveSegments: 8, bevelEnabled: true, bevelSize: size * 0.018, bevelThickness: size * 0.025, bevelSegments: 3 });
    const w = (glyphs.glyphs[c].ha / glyphs.resolution) * size;
    t.translate(-w / 2, -size * 0.35, -depth / 2);
    const o = mesh(t, m, [adv[i] - total / 2 + w / 2, 0, 0]); o.userData.i = i; o.userData.x = o.position.x; g.add(o);
  });
  g.userData.width = total; return g;
};
export const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => { const h = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(h.attributes)) if (!["position", "normal"].includes(k)) h.deleteAttribute(k); return h; }))!;
export const at = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)));

// ---- deterministic maths (never use Math.random / clock) ----
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (f: number, a: number, b: number) => smooth((f - a) / (b - a));
/** 0→1 with a springy overshoot (≈10 %) */
export const pop = (f: number, start: number, dur = 16) => { const t = clamp01((f - start) / dur); return t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * Math.PI * 2.6); };
export const rnd = (seed: number, k = 0) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
