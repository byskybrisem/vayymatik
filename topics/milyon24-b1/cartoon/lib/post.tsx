// Shared shot wrapper for "24 Saatte 10 Milyon": one three.js world per canvas, post chain taken from the pinned
// Cartoon 3D Short skill (claude-animated-shorts 772f51f, MIT; adapted from bridge/Bridge.tsx):
//   ink (own pass) -> lens blur pre + main -> bloom (HDR emissives only) -> NEUTRAL tone map -> colour grade (MSAA 4).
// Everything pixel-sized is specified at 1080x1920 and scales with the output height in the upstream passes.
// Cameras are pure functions of the frame (CamState) so DOM overlays (phone UI) can follow the exact same camera.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, noInkFallback, NOINK } from "../../bridge/ink";
import { LensBlur, GrainEffect } from "../../bridge/lensblur";
import { GradeEffect, GradeParams } from "../../bridge/grade";

export { NOINK };
export type V3 = [number, number, number];
export type CamState = { pos: V3; look: V3; fov: number; roll: number };

// ---------------- easing + camera keys ----------------
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const lerpCam = (a: CamState, b: CamState, t: number): CamState => ({
  pos: lerp3(a.pos, b.pos, t), look: lerp3(a.look, b.look, t), fov: lerp(a.fov, b.fov, t), roll: lerp(a.roll, b.roll, t),
});
/** key = frame where the camera is `cam`; between keys a smootherstep glide. `hold` keys creep: pass a creeping cam. */
export type CamKey = { f: number; cam: CamState; cut?: boolean };
export const camAt = (keys: CamKey[], f: number): CamState => {
  if (f <= keys[0].f) return keys[0].cam;
  for (let i = 1; i < keys.length; i++) {
    if (f <= keys[i].f) {
      if (keys[i].cut) return keys[i - 1].cam;
      return lerpCam(keys[i - 1].cam, keys[i].cam, smooth((f - keys[i - 1].f) / (keys[i].f - keys[i - 1].f)));
    }
  }
  return keys[keys.length - 1].cam;
};
/** impact shake: flips sign every frame and decays over `len` frames (upstream: 7). */
export const kick = (f: number, f0: number, amp: number, len = 7): number => {
  const n = f - f0;
  if (n < 0 || n >= len) return 0;
  return amp * (1 - n / len) * (n % 2 ? -1 : 1);
};
export const rnd = (seed: number, k = 0) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

export const applyCam = (cam: THREE.PerspectiveCamera, c: CamState, aspect: number) => {
  cam.position.set(...c.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(new THREE.Vector3(...c.look));
  if (c.roll) cam.rotateZ((c.roll * Math.PI) / 180);
  cam.fov = c.fov; cam.aspect = aspect; cam.near = 0.03; cam.far = 400;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
};

/** screen position (px) of a world point for a given camera state */
export const project = (c: CamState, p: V3, w: number, h: number): [number, number] => {
  const cam = new THREE.PerspectiveCamera();
  applyCam(cam, c, w / h);
  const v = new THREE.Vector3(...p).project(cam);
  return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
};

// ---------------- grades ----------------
export const GRADE_NIGHT: GradeParams = { ky: [0, 0.095, 0.26, 0.56, 0.8, 0.93, 1], sat: [1.05, 1.1, 1.1], tintS: [0.03, -0.004], tintM: [0.012, 0], tintH: [-0.004, 0.004], vig: [0.3, 0.38] };
export const GRADE_DAWN: GradeParams = { ky: [0, 0.095, 0.27, 0.58, 0.82, 0.94, 1], sat: [1.05, 1.1, 1.12], tintS: [0.028, -0.004], tintM: [0.008, 0.002], tintH: [-0.006, 0.008], vig: [0.24, 0.4] };
export const GRADE_MORNING: GradeParams = { ky: [0, 0.095, 0.27, 0.58, 0.82, 0.94, 1], sat: [1.0, 1.1, 1.1], tintS: [0.024, -0.002], tintM: [0.006, 0.002], tintH: [-0.004, 0.006], vig: [0.2, 0.42] };
export const GRADE_POLICE: GradeParams = { ky: [0, 0.09, 0.25, 0.55, 0.8, 0.93, 1], sat: [1.1, 1.2, 1.15], tintS: [0.04, 0.004], tintM: [0.01, 0.002], tintH: [0.0, 0.004], vig: [0.3, 0.36] };

// ---------------- shot ----------------
export type Dof = { cInf: number; focus: V3 | number };
export type ShotProps = {
  width: number; height: number; f: number;
  cam: CamState; dof?: Dof; grade: GradeParams; gradeAmount?: number;
  /** build the world once (a group + anything added to the scene) */
  build: (scene: THREE.Scene) => THREE.Object3D;
  /** pose the world for frame f (called every render, deterministic) */
  update: (root: THREE.Object3D, f: number, camera: THREE.PerspectiveCamera, scene: THREE.Scene) => void;
  bg: string; fog?: { color: string; near: number; far: number };
  ink?: boolean; bloom?: { threshold?: number; intensity?: number } | false; grain?: number;
  /** exposure of the tone-mapped scene */
  exposure?: number;
};

const makeBloom = (threshold: number, intensity: number) => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity, luminanceThreshold: threshold, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const Inner: React.FC<ShotProps> = (props) => {
  const { f, cam: cs, dof, grade, gradeAmount = 1, build, update, width, height, bg, fog, grain = 0, bloom = {}, ink = true } = props;
  const { camera, scene } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const root = useMemo(() => {
    scene.background = new THREE.Color(bg);
    scene.fog = fog ? new THREE.Fog(fog.color, fog.near, fog.far) : null;
    return build(scene);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, cam),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(bloom === false ? 9 : bloom.threshold ?? 1.0, bloom === false ? 0 : bloom.intensity ?? 0.5),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(grade, gradeAmount),
    grain: new GrainEffect({ amount: grain || 0.02, cellPx: 1.5 }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [cam, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={4}>
      {[
        ink && <primitive key="ink" object={fx.ink} dispose={null} />,
        <primitive key="pre" object={fx.lens.pre} dispose={null} />,
        <primitive key="lens" object={fx.lens.main} dispose={null} />,
        <primitive key="bloom" object={fx.bloom} dispose={null} />,
        <primitive key="tone" object={fx.tone} dispose={null} />,
        <primitive key="grade" object={fx.grade} dispose={null} />,
        grain > 0 && <primitive key="grain" object={fx.grain} dispose={null} />,
      ].filter((e): e is React.JSX.Element => !!e)}
    </EffectComposer>
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [fx]);
  applyCam(cam, cs, width / height);
  update(root, f, cam, scene);
  noInkFallback(root);
  fx.grade.set(grade); fx.grade.amount = gradeAmount;
  const d = dof ?? { cInf: 0, focus: 5 };
  cam.getWorldDirection(fwd);
  if (typeof d.focus === "number") fx.lens.focus = d.focus;
  else { fpt.set(...d.focus); fx.lens.focus = Math.max(0.05, fpt.sub(cam.position).dot(fwd)); }
  fx.lens.cInf = d.cInf;
  fx.grain.seed = f;
  return (<><primitive object={root} dispose={null} />{post}</>);
};

export const ToonShot: React.FC<ShotProps> = (props) => (
  <AbsoluteFill style={{ background: props.bg }}>
    <ThreeCanvas width={props.width} height={props.height} gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: props.exposure ?? 1.0 }}
      camera={{ fov: 40, near: 0.03, far: 400 }}>
      <Inner {...props} />
    </ThreeCanvas>
  </AbsoluteFill>
);
