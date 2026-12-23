// Acting helpers: arm poses, pose blending, walk cycle, emblem worlds.
import * as THREE from "three";
import type { ArmPose, LegPose } from "./hero";
import { PAL, gear, lerp, mesh, neon, pbr, rcyl, at } from "./mat";

type S = 1 | -1; type V = THREE.Vector3Tuple;
export const armRaise = (s: S): ArmPose => ({ to: [0.44 * s, 0.60, 0.14], elbow: [0.7 * s, -1, -0.4], fingers: [0.45 * s, 1, 0.15], palm: [-0.25 * s, 0.1, 1], shape: "handOpen" });
export const armWide = (s: S): ArmPose => ({ to: [0.56 * s, 0.36, 0.10], elbow: [0.3 * s, -1, -0.5], fingers: [1 * s, 0.35, 0.15], palm: [0, 0.75, 0.7], shape: "handOpen" });
export const armConjure = (s: S): ArmPose => ({ to: [0.27 * s, 0.20, 0.33], elbow: [1 * s, -0.5, -0.5], fingers: [0.1 * s, 0.35, 1], palm: [-0.2 * s, -1, 0.3], shape: "handOpen" });
export const armPoint = (s: S): ArmPose => ({ to: [0.16 * s, 0.50, 0.36], elbow: [0.8 * s, -1, -0.2], fingers: [-0.1 * s, 0.75, 1], palm: [-0.2 * s, -1, 0.5], shape: "handPoint" });
const l3 = (a: V, b: V, k: number): V => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export const mixArm = (a: ArmPose, b: ArmPose, k: number): ArmPose => ({ to: l3(a.to, b.to, k), elbow: l3(a.elbow, b.elbow, k), fingers: l3(a.fingers, b.fingers, k), palm: l3(a.palm, b.palm, k), shape: k > 0.45 ? b.shape : a.shape });
/** walk in place: `ph` radians (2π = two steps), stride metres (half) */
export const walk = (ph: number, stride = 0.2) => {
  const leg = (s: S): LegPose => { const p = ph + (s > 0 ? 0 : Math.PI), swing = Math.max(0, Math.sin(p)); return { foot: [0.085 * s, 0.085 * swing, -stride * Math.cos(p)], pitch: -0.35 * Math.max(0, -Math.sin(p - 0.9)) * 0 + 0.45 * Math.max(0, Math.sin(p + 0.9)) * (Math.cos(p) > 0 ? 1 : 0) - 0.22 * Math.max(0, -Math.cos(p)) * swing, yaw: 0.08 * s }; };
  const arm = (s: S): ArmPose => { const c = Math.cos(ph + (s > 0 ? Math.PI : 0)); return { to: [0.27 * s, 0.0 + 0.03 * Math.abs(c), 0.03 - 0.17 * c], elbow: [0.4 * s, 0, -1], fingers: [0, -1, 0.35 - 0.5 * c], palm: [-1 * s, 0, 0.25], shape: "handRelax" }; };
  return { legL: leg(1), legR: leg(-1), armL: arm(1), armR: arm(-1), hip: [0.012 * Math.sin(ph), -0.022 + 0.016 * Math.cos(2 * ph), 0] as V, hipRot: [0.02, -0.10 * Math.cos(ph), 0.02 * Math.sin(ph)] as V, spine: [0.05, 0.16 * Math.cos(ph), 0] as V, neck: [-0.05, -0.08 * Math.cos(ph), 0] as V };
};
/** the three projects as jewel-like emblems inside glass spheres: reel, gear, clock */
export const emblem = (kind: 0 | 1 | 2) => {
  const g = new THREE.Group(), col = [PAL.gold, "#ff7a2f", "#4fe3b0"][kind], core = new THREE.Group();
  const m = pbr(col, { metal: 0.85, rough: 0.25 }); m.emissive = new THREE.Color(col); m.emissiveIntensity = 0.35; const dark = pbr("#1a1f45", { rough: 0.3, metal: 0.4 });
  if (kind === 0) { core.add(mesh(rcyl(0.62, 0.16, 0.05, 56), m, [0, 0, 0], [Math.PI / 2, 0, 0])); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; core.add(mesh(rcyl(0.16, 0.19, 0.02, 28), dark, [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0], [Math.PI / 2, 0, 0])); } core.add(mesh(rcyl(0.09, 0.22, 0.02, 24), dark, [0, 0, 0], [Math.PI / 2, 0, 0])); }
  if (kind === 1) core.add(mesh(gear(0.62, 10, 0.2), m));
  if (kind === 2) { core.add(mesh(new THREE.TorusGeometry(0.58, 0.08, 20, 72), m), mesh(rcyl(0.54, 0.06, 0.02, 56), dark, [0, 0, -0.03], [Math.PI / 2, 0, 0]), mesh(new THREE.CapsuleGeometry(0.03, 0.36, 6, 12), neon("#ffffff", 1.6), [0, 0.18, 0.05]), mesh(new THREE.CapsuleGeometry(0.035, 0.24, 6, 12), neon("#ffffff", 1.6), [0.11, -0.03, 0.05], [0, 0, 1.3])); }
  const glass = new THREE.MeshPhysicalMaterial({ color: "#dff2ff", roughness: 0.04, transparent: true, opacity: 0.16, envMapIntensity: 1.6, depthWrite: false }); const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 36), glass);
  const halo = mesh(new THREE.TorusGeometry(1.12, 0.018, 10, 96), neon(col, 2.2), [0, 0, 0], [1.25, 0.25, 0], false); g.add(core, shell, halo); g.userData = { core, halo }; void at; return g;
};
