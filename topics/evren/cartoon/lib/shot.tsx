// Shot wrapper for "Tek Kişilik Evren". Post chain from the pinned Cartoon 3D Short skill (claude-animated-shorts 772f51f, MIT):
//   lens blur (pre + main) -> bloom (HDR only) -> tone map -> colour grade -> grain, MSAA 4.
// Differences: real 3D PBR models lit by a soft-box environment + shadowed key light, no ink outlines.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { GrainEffect } from "../../bridge/lensblur";
import { LensBlur } from "./dof";
import { HAIR_ENV } from "./noise";
import { GradeEffect, GradeParams } from "../../bridge/grade";
import { clamp01, lerp, smooth } from "./mat";

export type V3 = [number, number, number];
export type Cam = { pos: V3; look: V3; fov: number; roll?: number };
export type CamKey = { f: number; cam: Cam; cut?: boolean; ease?: "linear" | "smooth" | "out" };
const l3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Catmull-Rom style camera path would overshoot; keys glide with smootherstep, `out` for a fast start that settles. */
export const camAt = (keys: CamKey[], f: number): Cam => {
  if (f <= keys[0].f) return keys[0].cam;
  for (let i = 1; i < keys.length; i++) if (f <= keys[i].f) {
    const a = keys[i - 1], b = keys[i]; if (b.cut) return f < b.f ? a.cam : b.cam;
    const u = clamp01((f - a.f) / (b.f - a.f)), t = b.ease === "linear" ? u : b.ease === "out" ? 1 - Math.pow(1 - u, 3) : smooth(u);
    return { pos: l3(a.cam.pos, b.cam.pos, t), look: l3(a.cam.look, b.cam.look, t), fov: lerp(a.cam.fov, b.cam.fov, t), roll: lerp(a.cam.roll ?? 0, b.cam.roll ?? 0, t) };
  }
  return keys[keys.length - 1].cam;
};
/** hand-held breathing + optional impact shake */
export const breathe = (c: Cam, f: number, amp = 0.006): Cam => ({ ...c, pos: [c.pos[0] + amp * Math.sin(f * 0.051), c.pos[1] + amp * 0.8 * Math.sin(f * 0.073 + 1), c.pos[2]], roll: (c.roll ?? 0) + 0.25 * Math.sin(f * 0.043) });
export const shake = (c: Cam, f: number, f0: number, amp = 0.03, len = 9): Cam => {
  const n = f - f0; if (n < 0 || n >= len) return c; const k = amp * Math.pow(1 - n / len, 2);
  return { ...c, pos: [c.pos[0] + k * Math.sin(n * 2.9), c.pos[1] + k * Math.cos(n * 3.7), c.pos[2]] };
};

export const GRADE: GradeParams = { ky: [0, 0.085, 0.245, 0.52, 0.78, 0.92, 1], sat: [1.06, 1.1, 1.04], tintS: [0.004, -0.004], tintM: [0.004, 0], tintH: [0.004, 0.004], vig: [0.26, 0.45] };

/** Studio soft-box environment: `key` big box front-left/top, `rimA`/`rimB` tall strips behind, `amb` dome colour. */
export type EnvSpec = { amb: string; ground?: string; key: string; keyK?: number; rimA: string; rimB: string; rimK?: number };
const envCache = new WeakMap<THREE.WebGLRenderer, Map<string, THREE.Texture>>();
export const buildEnv = (gl: THREE.WebGLRenderer, e: EnvSpec) => {
  const k = JSON.stringify(e); let m = envCache.get(gl); if (!m) envCache.set(gl, (m = new Map())); const hit = m.get(k); if (hit) return hit;
  const s = new THREE.Scene(), amb = new THREE.Color(e.amb), gr = new THREE.Color(e.ground ?? e.amb).multiplyScalar(e.ground ? 1 : 0.4);
  const dome = new THREE.SphereGeometry(20, 32, 16), c = new Float32Array(dome.attributes.position.count * 3);
  for (let i = 0; i < dome.attributes.position.count; i++) { const t = smooth((dome.attributes.position.getY(i) / 20 + 0.4) / 0.9), q = gr.clone().lerp(amb, t); c.set([q.r, q.g, q.b], i * 3); }
  dome.setAttribute("color", new THREE.BufferAttribute(c, 3));
  s.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (col: string, i: number, w: number, h: number, p: V3) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: THREE.DoubleSide })); q.position.set(...p); q.lookAt(0, 0, 0); s.add(q); };
  panel(e.key, e.keyK ?? 5, 7, 6, [-6, 7, 8]); panel(e.key, (e.keyK ?? 5) * 0.35, 4, 7, [9, 3, 6]);
  panel(e.rimA, e.rimK ?? 7, 3, 10, [-10, 3, -7]); panel(e.rimB, e.rimK ?? 7, 3, 10, [10, 3, -7]);
  const pm = new THREE.PMREMGenerator(gl), t = pm.fromScene(s, 0.03).texture; m.set(k, t); return t;
};

/** push the soft-box colours to the strand shader (shared uniforms, read at draw time) */
export const hairEnv = (e: EnvSpec, k: number) => { const H = HAIR_ENV; H.hK.value = k; H.hAmb.value.set(e.amb); H.hGround.value.set(e.ground ?? e.amb).multiplyScalar(e.ground ? 1 : 0.4); H.hKey.value.set(e.key).multiplyScalar(e.keyK ?? 5); H.hRimA.value.set(e.rimA).multiplyScalar(e.rimK ?? 7); H.hRimB.value.set(e.rimB).multiplyScalar(e.rimK ?? 7); };

export type ShotProps = {
  width: number; height: number; f: number; cam: Cam; env: EnvSpec; envK?: number;
  build: (scene: THREE.Scene) => THREE.Object3D;
  update: (root: THREE.Object3D, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) => void;
  bg: string; fog?: { color: string; near: number; far: number };
  dof?: { cInf: number; focus: V3 | number }; bloom?: number; bloomThreshold?: number; exposure?: number; grade?: GradeParams;
  /** shadow-casting key light: position relative to `target`, half-size of its box */
  sun?: { pos: V3; target: V3; color: string; k: number; size: number }; children?: React.ReactNode;
};
const makeBloom = (threshold: number, intensity: number) => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity, luminanceThreshold: threshold, luminanceSmoothing: 0.25, mipmapBlur: true, levels: 7, radius: 0.72 });
  const mip = b.mipmapBlurPass, setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};
const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();
const Inner: React.FC<ShotProps> = (p) => {
  const { camera, scene, gl } = useThree(); const cam = camera as THREE.PerspectiveCamera;
  const w = useMemo(() => {
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.background = new THREE.Color(p.bg); scene.fog = p.fog ? new THREE.Fog(p.fog.color, p.fog.near, p.fog.far) : null;
    scene.environment = buildEnv(gl, p.env);
    const sun = new THREE.DirectionalLight("#fff", 1); sun.castShadow = !!p.sun; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0004; sun.visible = !!p.sun;
    scene.add(sun, sun.target);
    const root = p.build(scene); return { root, sun };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);
  const fx = useMemo(() => ({ lens: new LensBlur({ maxCoC: 26, nearScale: 1.2 }), bloom: makeBloom(p.bloomThreshold ?? 1.0, p.bloom ?? 0.7), tone: new ToneMappingEffect({ mode: ToneMappingMode.AGX }), grade: new GradeEffect(p.grade ?? GRADE, 1), grain: new GrainEffect({ amount: 0.014, cellPx: 1.5 }) }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [cam, scene]);
  const post = useMemo(() => (<EffectComposer multisampling={4}>{[
    <primitive key="pre" object={fx.lens.pre} dispose={null} />, <primitive key="lens" object={fx.lens.main} dispose={null} />,
    <primitive key="bloom" object={fx.bloom} dispose={null} />, <primitive key="tone" object={fx.tone} dispose={null} />,
    <primitive key="grade" object={fx.grade} dispose={null} />, <primitive key="grain" object={fx.grain} dispose={null} />]}</EffectComposer>), [fx]);
  const c = p.cam; cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); if (c.roll) cam.rotateZ((c.roll * Math.PI) / 180);
  cam.fov = c.fov; cam.aspect = p.width / p.height; cam.near = 0.05; cam.far = 600; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  hairEnv(p.env, p.envK ?? 1);
  scene.environmentIntensity = p.envK ?? 1; gl.toneMappingExposure = p.exposure ?? 1;
  if (p.sun) { const s = w.sun, q = p.sun; s.color.set(q.color); s.intensity = q.k; s.target.position.set(...q.target); s.position.set(q.target[0] + q.pos[0], q.target[1] + q.pos[1], q.target[2] + q.pos[2]); s.target.updateMatrixWorld(); const o = s.shadow.camera; o.left = o.bottom = -q.size; o.right = o.top = q.size; o.near = 0.1; o.far = 60; o.updateProjectionMatrix(); }
  p.update(w.root, p.f, cam, scene);
  if (p.dof) { cam.getWorldDirection(fwd); fx.lens.focus = typeof p.dof.focus === "number" ? p.dof.focus : Math.max(0.05, fpt.set(...p.dof.focus).sub(cam.position).dot(fwd)); fx.lens.cInf = p.dof.cInf; } else { fx.lens.focus = 5; fx.lens.cInf = 0; }
  fx.grain.seed = p.f; fx.bloom.intensity = p.bloom ?? 0.7;
  return (<><primitive object={w.root} dispose={null} />{post}</>);
};
export const Shot: React.FC<ShotProps> = (p) => (
  <AbsoluteFill style={{ background: p.bg }}>
    <ThreeCanvas width={p.width} height={p.height} gl={{ antialias: false, stencil: false, powerPreference: "high-performance" }} camera={{ fov: 40, near: 0.05, far: 600 }}><Inner {...p} /></ThreeCanvas>
    {p.children}
  </AbsoluteFill>
);

/** await async assets (GLB) before the first frame is captured */
export const useAsset = <T,>(load: () => Promise<T>): T | null => {
  const [v, set] = useState<T | null>(null); const [h] = useState(() => delayRender("asset", { timeoutInMilliseconds: 120000 }));
  useEffect(() => { let on = true; load().then((r) => { if (on) { set(() => r); continueRender(h); } }); return () => { on = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
};
