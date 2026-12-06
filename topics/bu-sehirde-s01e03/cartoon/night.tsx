// BU ŞEHİRDE — original night-city shot framework (from S01E01/E02) on the pinned Cartoon 3D Short engine (MIT, EssouliAnas/mromidev).
// Reuses the upstream post chain (ink pass, thin-lens DOF, bloom, neutral tone map, grade) and its flat-card character
// renderer (toon.ts Pen / bodyFront / bodySide, cast.ts Pool / Actor / Fx). World, cast, story and camera are original.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, noInkFallback, NOINK } from "../bridge/ink";
import { LensBlur, GrainEffect } from "../bridge/lensblur";
import { GradeEffect, GradeParams } from "../bridge/grade";
import { Pool, Actor, Fx, Place, FxPlace, CamInfo } from "../bridge/cast";
import { CHAR } from "../bridge/shade";
import { CARD_K } from "../bridge/cardshade";
import { bodyFront, bodySide, Outfit, FrontOpts, SideOpts, INK, fxContact } from "../bridge/toon";

export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** keyframes [[t, v], ...] with smoothstep easing between keys (t in seconds, or 0..1) */
export const kf = (keys: [number, number][], t: number) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
};
export const kf3 = (keys: [number, V3][], t: number): V3 => [0, 1, 2].map((c) => kf(keys.map(([k, v]) => [k, v[c]] as [number, number]), t)) as V3;
export const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------------- scene spec ----------------
export type Look = {
  sky: [string, string, string]; fog: string; fogNear: number; fogFar: number;
  moon: string; moonI: number; moonAz: number; moonEl: number; hemiSky: string; hemiGround: string; hemiI: number;
  grade: GradeParams; gain: number; stars?: boolean;
};
export type CamKey = { pos: V3; look: V3; fov: number; roll?: number };
export type Ctx = { dur: number; fps: number; root: THREE.Group; scene: THREE.Scene };
export type Frame = { t: number; u: number; f: number; cam: THREE.PerspectiveCamera };
export type Spec = {
  look: Look;
  build: (ctx: Ctx) => ((fr: Frame) => void) | void;
  cam: (fr: { t: number; u: number }) => CamKey;
  cast: (fr: { t: number; u: number; f: number }, cam: CamInfo) => { places: Place[]; fx?: FxPlace[] };
  dof?: (fr: { t: number; u: number }) => { focus: V3; cInf: number };
  overlay?: (fr: { t: number; u: number; dur: number }) => React.ReactNode;
  cardGain?: (fr: { t: number; u: number }) => number;
  shadowR?: number;
};

export const NIGHT_GRADE: GradeParams = {
  ky: [0, 0.075, 0.235, 0.52, 0.79, 0.925, 1],
  sat: [1.08, 1.2, 1.3],
  tintS: [0.034, -0.026], tintM: [0.012, -0.012], tintH: [-0.016, 0.012],
  vig: [0.3, 0.36],
};

export const LOOK_STREET: Look = {
  sky: ["#0a1128", "#1a2f56", "#3b5a80"], fog: "#17284a", fogNear: 14, fogFar: 150,
  moon: "#8fb2ff", moonI: 2.1, moonAz: -40, moonEl: 38, hemiSky: "#3b5aa0", hemiGround: "#14182b", hemiI: 1.15,
  grade: NIGHT_GRADE, gain: 0.78, stars: true,
};
export const LOOK_INDOOR: Look = {
  sky: ["#070c1a", "#10203c", "#1d3358"], fog: "#0d1428", fogNear: 5, fogFar: 40,
  moon: "#5d7cc0", moonI: 0.6, moonAz: 30, moonEl: 50, hemiSky: "#2b3f70", hemiGround: "#161a28", hemiI: 0.9,
  grade: NIGHT_GRADE, gain: 0.82,
};

// ---------------- helpers ----------------
export const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) => {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
const radial = (stops: [number, string][]) => tex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [s, c] of stops) gr.addColorStop(s, c);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
let glowT: THREE.Texture | null = null;
const glowTex = () => glowT ?? (glowT = radial([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,0.45)"], [1, "rgba(255,255,255,0)"]]));
/** additive soft glow card (lamp halos, window haze, moon) — never inked */
export const glow = (root: THREE.Object3D, color: string, x: number, y: number, z: number, size: number, k = 1) => {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  m.position.set(x, y, z); m.scale.set(size, size, 1); m.layers.set(NOINK); root.add(m); return m;
};
/** additive light pool on the ground */
export const pool = (root: THREE.Object3D, color: string, x: number, z: number, r: number, k = 1, y = 0.03) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.layers.set(NOINK); root.add(m); return m;
};
export const lam = (color: string, o: Partial<THREE.MeshLambertMaterialParameters> = {}) => new THREE.MeshLambertMaterial({ color, ...o });
export const box = (root: THREE.Object3D, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, shadow = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; root.add(m); return m;
};
export const cyl = (root: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 10) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; root.add(m); return m;
};
export const plane = (root: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.receiveShadow = true; root.add(m); return m;
};

/** wet cobblestone ground */
export const cobbleTex = (key = "c") => tex(512, 512, (g) => {
  g.fillStyle = "#222c3f"; g.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const r = hash(i + j * 16, key.length), off = j % 2 ? 16 : 0;
    const l = 36 + r * 26;
    g.fillStyle = `hsl(${218 + r * 18},${22 + r * 14}%,${l}%)`;
    g.beginPath(); g.roundRect(i * 32 + off + 2, j * 32 + 2, 28, 28, 6); g.fill();
  }
});
export const ground = (root: THREE.Object3D, w: number, d: number, cx = 0, cz = 0, color = "#8aa0c4") => {
  const t = cobbleTex(); t.repeat.set(w / 4, d / 4);
  const m = lam(color, { map: t });
  const p = plane(root, m, cx, 0, cz, w, d, -Math.PI / 2);
  p.receiveShadow = true; return p;
};

const facadeCache = new Map<string, THREE.Texture[]>();
/** apartment facade: floors x cols windows, each window lit amber / cyan / dark; returns [diffuse, emissive] */
export const facade = (floors: number, cols: number, seed: number, wall = "#4a5370", litChance = 0.28) => {
  const key = `${floors}|${cols}|${seed}|${wall}|${litChance}`;
  let r = facadeCache.get(key);
  if (r) return r;
  const W = 96 * cols, H = 112 * floors;
  const em = document.createElement("canvas"); em.width = W; em.height = H;
  const ge = em.getContext("2d")!; ge.fillStyle = "#000"; ge.fillRect(0, 0, W, H);
  const dif = tex(W, H, (g) => {
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + hash(i, seed) * 0.05})`; g.fillRect(hash(i, 1 + seed) * W, hash(i, 2 + seed) * H, 3 + hash(i, 3) * 20, 1 + hash(i, 4) * 6); }
    for (let j = 0; j < floors; j++) {
      g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, j * 112 + 104, W, 5); // floor slab line
      for (let i = 0; i < cols; i++) {
        const x = i * 96 + 22, y = j * 112 + 20, w = 52, h = 66, rr = hash(i + j * 13, seed);
        g.fillStyle = "#0b1020"; g.fillRect(x - 4, y - 4, w + 8, h + 8);
        const lit = rr < litChance;
        const col = lit ? (rr < litChance * 0.7 ? "#ffcb6b" : "#8fe3ff") : (rr < 0.5 ? "#15213b" : "#1b2a47");
        g.fillStyle = col; g.fillRect(x, y, w, h);
        if (lit) { ge.fillStyle = col; ge.fillRect(x, y, w, h); }
        g.fillStyle = "#0b1020"; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.4, w, 3); // frame
        if (hash(i + j * 7, seed + 9) < 0.22) { g.fillStyle = "#2b3550"; g.fillRect(x - 6, y + h + 2, w + 12, 7); } // balcony
        if (hash(i + j * 5, seed + 4) < 0.1) { g.fillStyle = "#cfd6e6"; g.fillRect(x + w + 8, y + 40, 14, 14); } // AC unit
      }
    }
  });
  const emT = new THREE.CanvasTexture(em); emT.colorSpace = THREE.SRGBColorSpace; emT.wrapS = emT.wrapT = THREE.RepeatWrapping;
  r = [dif, emT]; facadeCache.set(key, r); return r;
};
const roofMat = lam("#1c2438");
/** Turkish apartment block: facade on all four sides, parapet, water tank, antenna */
export const apartment = (root: THREE.Object3D, x: number, z: number, w: number, d: number, floors: number, ry = 0, seed = 1, wall = "#4d5776", lit = 0.3) => {
  const cols = Math.max(2, Math.round(w / 2.6)), colsD = Math.max(2, Math.round(d / 2.6));
  const [df, ef] = facade(floors, cols, seed, wall, lit), [ds, es] = facade(floors, colsD, seed + 7, wall, lit);
  const mf = lam("#ffffff", { map: df, emissive: "#ffffff", emissiveMap: ef, emissiveIntensity: 1.7 });
  const ms = lam("#ffffff", { map: ds, emissive: "#ffffff", emissiveMap: es, emissiveIntensity: 1.7 });
  const h = floors * 3.1;
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
  box(g, [ms, ms, roofMat, roofMat, mf, mf], 0, 0, 0, w, h, d);
  box(g, roofMat, 0, h, 0, w + 0.4, 0.5, d + 0.4);
  if (seed % 2) { cyl(g, lam("#30384f"), w * 0.25, h + 0.5, 0, 0.9, 1.6, 12); }
  box(g, lam("#222a40"), -w * 0.3, h + 0.5, d * 0.2, 0.15, 2.4, 0.15);
  return g;
};
/** amber street lamp with real point light, glow halo and ground pool */
export const lamp = (root: THREE.Object3D, x: number, z: number, o: { light?: boolean; h?: number; color?: string; k?: number } = {}) => {
  const h = o.h ?? 5.2, col = o.color ?? "#ffb257", iron = lam("#232a3c");
  cyl(root, iron, x, 0, z, 0.09, h, 8);
  box(root, iron, x + 0.35, h - 0.1, z, 0.9, 0.08, 0.08);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(5) }));
  bulb.position.set(x + 0.75, h - 0.28, z); root.add(bulb);
  glow(root, col, x + 0.75, h - 0.28, z, 4.4, 0.85);
  pool(root, col, x + 0.75, z, 5.2, 0.5);
  if (o.light ?? true) { const l = new THREE.PointLight(col, (o.k ?? 1) * 38, 17, 1.6); l.position.set(x + 0.75, h - 0.5, z); root.add(l); }
};
export const sky = (root: THREE.Object3D, look: Look) => {
  const g = new THREE.SphereGeometry(700, 32, 16);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c0 = new THREE.Color(look.sky[0]), c1 = new THREE.Color(look.sky[1]), c2 = new THREE.Color(look.sky[2]), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const el = Math.asin(THREE.MathUtils.clamp(pos.getY(i) / 700, -1, 1)) / (Math.PI / 2);
    if (el > 0.3) c.copy(c1).lerp(c0, smooth((el - 0.3) / 0.7)); else c.copy(c2).lerp(c1, smooth((el + 0.05) / 0.35));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.layers.set(NOINK); m.renderOrder = -1; root.add(m);
  if (look.stars) {
    const n = 420, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = hash(i, 1) * Math.PI * 2, e = 0.12 + hash(i, 2) * 1.2; p[i * 3] = Math.cos(a) * Math.cos(e) * 650; p[i * 3 + 1] = Math.sin(e) * 650; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 650; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const st = new THREE.Points(sg, new THREE.PointsMaterial({ color: new THREE.Color(3, 3, 3.4), size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
    st.layers.set(NOINK); root.add(st);
  }
  return m;
};

// ---------------- cast ----------------
export const LIGHT = (-120 * Math.PI) / 180;
export type Who = { id: string; o: Outfit; seed: number };
export const WHO: Record<string, Who> = {
  mert: { id: "mert", seed: 3, o: { jacket: "#8c3b4a", pants: "#3b3f52", boots: INK, hat: "hair", hair: "#2b1d16", skin: "#f5c9a0" } },
  sabri: { id: "sabri", seed: 5, o: { jacket: "#2f4f7a", pants: "#2b3548", boots: INK, hat: "cap", cap: "#1f3358", moustache: "#4a3020", skin: "#ecd0b6", build: "stout", belt: "#c8b070", buttons: "#e8c45a" } },
  deniz: { id: "deniz", seed: 6, o: { jacket: "#2f5f6a", pants: "#2b2f3b", boots: INK, hat: "hair", hair: "#1d1b2a", skin: "#f5c9a0" } },
};
const FOLK_COATS = ["#3f6fb5", "#8c8f3a", "#b5653f", "#7b5ac9", "#5d7a3a", "#a04050"];
export const folk = (i: number): Who => ({
  id: "f" + (i % 12), seed: (i * 5 + 3) % 7 + 1,
  o: { jacket: FOLK_COATS[i % 6], pants: "#3b3f52", boots: "#2a2230", skin: ["#ffe2c2", "#f5c9a0", "#ecd0b6", "#c99067"][i % 4], hat: i % 3 === 0 ? "tophat" : i % 3 === 1 ? "hair" : "bonnet", hair: ["#2b1d16", "#5a3b2a", "#1d1b2a"][i % 3], dress: ["#d9a441", "#c25a7a", "#5a8fc2"][i % 3] },
});
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];
const q = (v: number, n = 90) => Math.round(v * n) / n;
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));
const tmpV = new THREE.Vector3();
/** blink value 0 open .. 1 shut, 4-frame cycle every 1-2.5 s per person */
export const blinkAt = (f: number, i: number) => {
  let s = Math.round(-60 * hash(i, 9));
  for (let n = 0; s <= f && n < 300; n++) { const k = f - s; if (k >= 0 && k < 4) return [0.5, 1, 1, 0.5][k]; s += Math.round(30 + 45 * hash(i * 31 + n, 13)); }
  return 0;
};
/** front-view card (frame-driven, shares canvases between identical poses) */
export const front = (cam: CamInfo, who: Who, x: number, y: number, z: number, fo: FrontOpts, scale = 0.85, mirror = false, tint?: string): Place => {
  const d = cam.pos.distanceTo(tmpV.set(x, y + 1.2, z)) / scale, [w, h, k] = tier(d);
  const f2: FrontOpts = { ...fo, light: LIGHT, seed: who.seed };
  return { key: `F|${who.id}|${fkey(f2)}`, x, y, z, scale, mirror, size: [w, h, k], draw: (p) => bodyFront(p, who.o, f2), ...(tint ? { tint } : {}) } as Place;
};
/** side view facing screen-right (mirror to face left) */
export const side = (cam: CamInfo, who: Who, x: number, y: number, z: number, so: SideOpts, scale = 0.85, mirror = false, tint?: string): Place => {
  const d = cam.pos.distanceTo(tmpV.set(x, y + 1.2, z)) / scale, [w, h, k] = tier(d);
  const s2: SideOpts = { ...so, light: LIGHT, seed: who.seed };
  return { key: `S|${who.id}|${fkey(s2)}`, x, y, z, scale, mirror, size: [w, h, k], draw: (p) => bodySide(p, who.o, s2), ...(tint ? { tint } : {}) } as Place;
};
export const contactBlob = (x: number, y: number, z: number, sc = 0.85): FxPlace => ({
  key: "blob|contact|#1e2a47", cw: 128, ch: 128, draw: (p) => fxContact(p, "#1e2a47"), x, y: y + 0.022, z, w: 0.62 * sc, h: 0.46 * sc, flat: true, rot: 0,
});

// ---------------- the shot ----------------
const Inner: React.FC<{ spec: Spec }> = ({ spec }) => {
  const f = useCurrentFrame();
  const { durationInFrames: dur, fps } = useVideoConfig();
  const { camera, scene } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const root = useMemo(() => new THREE.Group(), []);
  const world = useMemo(() => {
    scene.add(root); scene.add(cam);
    const upd = spec.build({ dur, fps, root, scene });
    sky(root, spec.look);
    return { upd };
  }, [spec, root, scene, dur, fps, cam]);
  const rig = useMemo(() => {
    const L = spec.look;
    const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI);
    const moon = new THREE.DirectionalLight(L.moon, L.moonI);
    moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03;
    root.add(hemi, moon, moon.target);
    scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar); scene.background = new THREE.Color(L.sky[2]);
    return { hemi, moon };
  }, [spec, root, scene]);
  const pl = useMemo(() => new Pool(), []);
  const actors = useMemo<Actor[]>(() => [], []);
  const fxs = useMemo<Fx[]>(() => [], []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const fp = useMemo(() => new THREE.Vector3(), []);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  const fx = useMemo(() => {
    const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.62, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, mipmapBlur: true, levels: 6, radius: 0.7 });
    const mip = bloom.mipmapBlurPass; const setSize = mip.setSize.bind(mip);
    mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
    return {
      ink: new InkPass(scene, cam),
      lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
      bloom, tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      grade: new GradeEffect(spec.look.grade, 1),
      grain: new GrainEffect({ amount: 0.02, cellPx: 1.5 }),
    };
  }, [camera, scene, spec]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={4}>
      {[
        <primitive key="ink" object={fx.ink} dispose={null} />,
        <primitive key="pre" object={fx.lens.pre} dispose={null} />,
        <primitive key="lens" object={fx.lens.main} dispose={null} />,
        <primitive key="bloom" object={fx.bloom} dispose={null} />,
        <primitive key="tone" object={fx.tone} dispose={null} />,
        <primitive key="grade" object={fx.grade} dispose={null} />,
        <primitive key="grain" object={fx.grain} dispose={null} />,
      ]}
    </EffectComposer>
  ), [fx]);

  const t = f / fps, u = clamp01(f / Math.max(1, dur - 1));
  // camera
  const c = spec.cam({ t, u });
  cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); if (c.roll) cam.rotateZ(c.roll);
  cam.fov = c.fov; cam.near = 0.15; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  cam.layers.enable(NOINK);
  target.set(...c.look);
  // light
  const L = spec.look, az = (L.moonAz * Math.PI) / 180, el = (L.moonEl * Math.PI) / 180;
  const R = spec.shadowR ?? 26;
  rig.moon.position.set(c.look[0] + Math.sin(az) * Math.cos(el) * 120, c.look[1] + Math.sin(el) * 120, c.look[2] + Math.cos(az) * Math.cos(el) * 120);
  rig.moon.target.position.set(...c.look);
  const sc = rig.moon.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 20; sc.far = 300; sc.updateProjectionMatrix();
  CHAR.uCharTint.value.set(0.82, 0.92, 1.12); CHAR.uCharShade.value = 0.8; CHAR.uGrad.value = 0.08; CHAR.uBodyGrad.value = 0.22; CHAR.uSideTint.value.set(0.8, 0.84, 1.0);
  CARD_K.uGain.value = spec.cardGain ? spec.cardGain({ t, u }) : L.gain;
  world.upd?.({ t, u, f, cam });
  // cast
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const st = spec.cast({ t, u, f }, { pos: cam.position, right });
  let ai = 0; const used: Actor[] = [];
  for (const p of st.places) {
    while (actors.length <= ai) actors.push(new Actor(root));
    const a = actors[ai++]; const [w, h, k] = p.size ?? [300, 500, 0.5], sc2 = p.scale ?? 1;
    a.r = pl.req(p.key, w, h, k, p.draw);
    a.mesh.visible = true; a.mesh.position.set(p.x, p.y, p.z);
    a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
    a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
    a.mat.color.set((p as unknown as { tint?: string }).tint ?? "#ffffff");
    a.mesh.castShadow = true; used.push(a);
  }
  for (let i = ai; i < actors.length; i++) actors[i].mesh.visible = false;
  let fi = 0; const fused: Fx[] = [];
  for (const p of st.fx ?? []) {
    while (fxs.length <= fi) fxs.push(new Fx(root));
    const e = fxs[fi++];
    e.r = pl.req(p.key, p.cw, p.ch, 1, p.draw); e.use(!!p.soft); e.mesh.visible = true; e.mesh.position.set(p.x, p.y, p.z);
    if (p.flat) e.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0); else { e.mesh.quaternion.copy(cam.quaternion); e.mesh.rotateZ(p.rot ?? 0); }
    e.mesh.scale.set(p.w, p.h, 1); fused.push(e);
  }
  for (let i = fi; i < fxs.length; i++) fxs[i].mesh.visible = false;
  pl.flush(); for (const a of used) a.bind(); for (const e of fused) e.bind();
  noInkFallback(root);
  // lens
  const d = spec.dof ? spec.dof({ t, u }) : { focus: c.look, cInf: 6 };
  cam.getWorldDirection(fwd); fp.set(...d.focus);
  fx.lens.focus = Math.max(0.3, fp.sub(cam.position).dot(fwd)); fx.lens.cInf = d.cInf;
  fx.grain.seed = f;
  return <>{post}</>;
};

export const NightShot: React.FC<{ spec: Spec }> = ({ spec }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = f / 30, u = clamp01(f / Math.max(1, durationInFrames - 1));
  return (
    <AbsoluteFill style={{ background: "#070b18" }}>
      <ThreeCanvas width={1080} height={1920} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance" }} camera={{ fov: 40, near: 0.15, far: 1500 }}>
        <Inner spec={spec} />
      </ThreeCanvas>
      {spec.overlay?.({ t, u, dur: durationInFrames / 30 })}
    </AbsoluteFill>
  );
};
export const scene = (spec: Spec): React.FC<{ data: Record<string, unknown> }> => () => <NightShot spec={spec} />;
