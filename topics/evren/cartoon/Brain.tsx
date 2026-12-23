// 5 · "Sonra hepsini, tek bir beyne bağladın." The three projects plug into one shared brain.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Shot, breathe, camAt, shake, useAsset } from "./lib/shot";
import { Hero, armRest, blink, loadHero } from "./lib/hero";
import { armRaise, emblem, mixArm } from "./lib/act";
import { Arc, ENV, PAL, Sparks, lerp, rnd, smooth } from "./lib/fx";
import { buildBrain, buildSpace } from "./lib/sets";
import { cue } from "./lib/cue";

const POS: [number, number, number][] = [[-0.74, 1.62, 0.10], [0.76, 1.50, 0.12], [0.62, 2.52, -0.25]];
const Brain: React.FC<{ data?: Record<string, unknown> }> = ({ data }) => {
  const f = useCurrentFrame(), { width, height, fps } = useVideoConfig(), t = f / fps, d = useAsset(loadHero);
  const all = cue(data, "hepsini", 0.42) / fps, one = cue(data, "beyne", 1.75) / fps; if (!d) return null; const S = (s: number) => s * fps;
  const cam = shake(breathe(camAt([
    { f: 0, cam: { pos: [-0.95, 1.05, 2.5], look: [0, 1.62, 0], fov: 42, roll: 4 } },
    { f: S(one), cam: { pos: [0.55, 1.12, 3.15], look: [0, 1.72, 0], fov: 41, roll: -1.5 }, ease: "smooth" },
    { f: S(one + 1.3), cam: { pos: [0.12, 1.30, 2.35], look: [0, 1.78, 0], fov: 41, roll: 0 }, ease: "smooth" },
  ], f), f, 0.005), f, S(one + 0.15), 0.03, 24), on = smooth((t - one) / 0.35), flash = smooth(1 - Math.abs(t - one - 0.12) / 0.3);
  return (
    <Shot width={width} height={height} f={f} cam={cam} env={ENV.night} envK={lerp(0.75, 1.05, on)} bg="#070716" bloom={0.75 + 0.35 * flash} exposure={1.12 + 0.1 * flash} dof={{ cInf: 9, focus: [0, 1.5, 0.1] }} sun={{ pos: [-2.4, 4, 4], target: [0, 1.4, 0], color: "#ffe6d0", k: 1.8, size: 1.7 }}
      build={(s) => {
        const g = new THREE.Group(), h = new Hero(d), set = buildBrain(), space = buildSpace(8), sp = new Sparks(360, [PAL.cyan, PAL.magenta, "#ffffff"], 4, 0.006), em = ([0, 1, 2] as const).map((i) => emblem(i)), arcs = ["#ffc247", "#ff7a2f", "#4fe3b0"].map((q) => new Arc(q, 0.011)), wrist = [new Arc("#7cc8ff", 0.007), new Arc("#c08aff", 0.007)], pl = new THREE.PointLight("#a56bff", 1, 4, 2);
        set.group.scale.setScalar(0.40); set.group.position.set(0, 2.18, 0); space.group.position.z = -4; pl.position.set(0, 2.0, 0.55); g.add(h.root, set.group, space.group, sp.mesh, pl, ...em, ...arcs.map((a) => a.mesh), ...wrist.map((a) => a.mesh)); g.userData = { h, set, space, sp, em, arcs, wrist, pl }; s.add(g); return g;
      }}
      update={(r, _f, c) => {
        const { h, set, space, sp, em, arcs, wrist, pl } = r.userData as { h: Hero; set: ReturnType<typeof buildBrain>; space: ReturnType<typeof buildSpace>; sp: Sparks; em: THREE.Group[]; arcs: Arc[]; wrist: Arc[]; pl: THREE.PointLight };
        const bk = smooth((t + 0.55) / 1.4), B = new THREE.Vector3(0, 2.18 + 0.02 * Math.sin(t * 2), 0); set.update(t, bk); set.group.position.copy(B); set.group.scale.setScalar(0.40 * (1 + 0.07 * flash + 0.012 * Math.sin(t * 6) * on)); set.group.rotation.y = t * 0.35; space.update(t, 1); pl.intensity = 0.7 + 1.1 * on + 2 * flash;
        const up = smooth((t - 0.05) / 0.5), mk = (q: 1 | -1) => { const a = mixArm(armRest(q), armRaise(q), up); a.to = [a.to[0], a.to[1] + 0.03 * Math.sin(t * 2.6 + q), a.to[2]]; return a; };
        h.set({ spine: [-0.05, 0.05 * Math.sin(t * 1.3), 0], neck: [lerp(-0.16, -0.02, on), 0.08 * Math.sin(t * 1.7), 0], armR: mk(-1), armL: mk(1), look: [0, lerp(0.24, 0.02, on)], blink: blink(t, 9), smile: lerp(0.25, 0.7, on), brow: lerp(0.6, 0.35, on) }); h.sync(c);
        em.forEach((q, i) => { const a = smooth((t - 0.05 - 0.13 * i) / 0.45), p = POS[i], P = new THREE.Vector3(lerp(p[0] * 2.4, p[0], a), p[1] + 0.03 * Math.sin(t * 1.8 + i * 2), p[2]); q.position.copy(P); q.scale.setScalar(Math.max(0.001, 0.175 * a)); (q.userData.core as THREE.Object3D).rotation.set(0.1, 0.5 * Math.sin(t * 1.1 + i), i === 1 ? t * 1.4 : 0); (q.userData.halo as THREE.Object3D).rotation.z = t; const dir = B.clone().sub(P), n = dir.clone().normalize(), a0 = P.clone().addScaledVector(n, 0.2), a1 = B.clone().addScaledVector(n, -0.33); arcs[i].set(a0, a0.clone().add(a1).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.16 + 0.03 * Math.sin(t * 7 + i), 0.12)), a1, smooth((t - all - 0.12 * i) / (one - all)), t + i * 0.3); });
        (["R", "L"] as const).forEach((k, i) => { const q = i ? 1 : -1, P = new THREE.Vector3(0.52 * q, 1.50, 0.17), a1 = new THREE.Vector3(0.24 * q, 2.05, 0.12); wrist[i].set(P, P.clone().add(a1).multiplyScalar(0.5).add(new THREE.Vector3(0.10 * q, 0.02 * Math.sin(t * 9), 0.05)), a1, smooth((t - all) / 0.7), t * 1.2 + i); void k; });
        sp.set((i, o) => { const u = (t - one - 0.05) / (0.7 + 0.9 * rnd(i, 2)); if (u <= 0 || u > 1) { o.set(0, -9, 0); return 0; } const e = 1 - Math.pow(1 - u, 3), a = rnd(i, 5) * 6.28, y = rnd(i, 6) * 2 - 1, q = Math.sqrt(1 - y * y), R = 0.3 + 1.5 * rnd(i, 8) * e; o.set(B.x + Math.cos(a) * q * R, B.y + y * R, B.z + Math.sin(a) * q * R); return 1 - u; });
      }} />
  );
};
export default Brain;
