// 3 · "Bir fabrika hayal ettin, oyuna dönüştü: Fabrikatör." A working factory grows out of a phone at the hero's fingertips.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Shot, breathe, camAt, shake, useAsset } from "./lib/shot";
import { Hero, blink, loadHero } from "./lib/hero";
import { armConjure, armRaise, mixArm } from "./lib/act";
import { ENV, PAL, Sparks, clamp01, lerp, rnd, screenTexture, smooth } from "./lib/fx";
import { buildFactory, buildSpace } from "./lib/sets";
import { lacquer, mesh, neon, pbr, rbox } from "./lib/mat";
import { cue } from "./lib/cue";

const FS = 0.31, FY = 0.60, FZ = 0.60;
const Factory: React.FC<{ data?: Record<string, unknown> }> = ({ data }) => {
  const f = useCurrentFrame(), { width, height, fps } = useVideoConfig(), t = f / fps, d = useAsset(loadHero);
  const fab = cue(data, "fabrika", 0.42) / fps, game = cue(data, "oyuna", 1.75) / fps, name = cue(data, "fabrikatör", 2.83) / fps; if (!d) return null; const S = (s: number) => s * fps;
  const cam = shake(breathe(camAt([
    { f: 0, cam: { pos: [0.72, 1.30, 1.95], look: [0.02, 1.02, 0.3], fov: 40, roll: -4 } },
    { f: S(game), cam: { pos: [-0.66, 1.20, 2.25], look: [0, 1.04, 0.35], fov: 38, roll: 2 }, ease: "smooth" },
    { f: S(name + 0.05), cam: { pos: [0.10, 1.34, 3.05], look: [0, 1.16, 0.3], fov: 37, roll: 0 }, ease: "smooth" },
    { f: S(name + 1.2), cam: { pos: [0.22, 1.32, 2.92], look: [0, 1.17, 0.3], fov: 37, roll: 0 }, ease: "out" },
  ], f), f, 0.004), f, S(name + 0.1), 0.025, 22);
  const k = clamp01((t - fab + 0.3) / (name - fab + 0.55));
  return (
    <Shot width={width} height={height} f={f} cam={cam} env={ENV.warm} envK={0.9} bg="#130c1e" bloom={0.65} exposure={1.08} dof={{ cInf: 11, focus: [0, 1.0, lerp(0.75, 0.5, smooth((t - game) / 0.6))] }} sun={{ pos: [-2.6, 4.5, 3.8], target: [0, 0.8, 0.3], color: "#ffe9cc", k: 2.4, size: 1.25 }}
      build={(s) => {
        const g = new THREE.Group(), h = new Hero(d), set = buildFactory(), space = buildSpace(4), sp = new Sparks(260, ["#ff9a4a", PAL.gold, "#ffffff"], 4, 0.006); set.group.scale.setScalar(FS); set.group.position.set(0, FY + 0.085, FZ);
        const ph = new THREE.Group(); ph.add(mesh(rbox(0.86, 1.02, 0.05, 0.024, 6), pbr("#3d4150", { metal: 1, rough: 0.25 }), [0, 0, 0], [-Math.PI / 2, 0, 0]), mesh(rbox(0.83, 0.99, 0.012, 0.005, 3), lacquer("#07080f", { rough: 0.08 }), [0, 0.0225, 0], [-Math.PI / 2, 0, 0])); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.96), new THREE.MeshBasicMaterial({ map: screenTexture() })); scr.rotation.x = -Math.PI / 2; scr.position.y = 0.0295; const edge = mesh(new THREE.TorusGeometry(0.6, 0.004, 8, 120), neon("#ff9a4a", 2.4), [0, 0.035, 0], [Math.PI / 2, 0, 0], false); ph.add(scr, edge); ph.position.set(0, FY, FZ); space.group.position.z = -4;
        const pl = new THREE.PointLight("#ff9a55", 0.5, 2.4, 2); pl.position.set(0, FY + 0.32, FZ - 0.28); g.add(h.root, set.group, ph, space.group, sp.mesh, pl); g.userData = { h, set, space, sp, ph, edge, scr, pl }; s.add(g); return g;
      }}
      update={(r, _f, c) => {
        const { h, set, space, sp, ph, edge, scr, pl } = r.userData as { h: Hero; set: ReturnType<typeof buildFactory>; space: ReturnType<typeof buildSpace>; sp: Sparks; ph: THREE.Group; edge: THREE.Mesh; scr: THREE.Mesh; pl: THREE.PointLight };
        const fl = 0.012 * Math.sin(t * 1.7), up = smooth((t - fab + 0.25) / 1.1), w = smooth((t - name + 0.2) / 0.4); set.update(t, k); space.update(t, 1); ph.position.y = FY + fl; set.group.position.y = FY + 0.105 + fl; ph.rotation.y = set.group.rotation.y = lerp(-0.45, 0.12, smooth(t / (name + 0.3))) + 0.05 * Math.sin(t);
        (scr.material as THREE.MeshBasicMaterial).color.setScalar(1.1 + 1.6 * smooth(1 - Math.abs(t - fab) / 0.4)); edge.scale.setScalar(0.35 + 0.65 * smooth(((t * 0.9) % 1))); (edge.material as THREE.Material).opacity = 1; pl.intensity = 0.35 + 0.5 * up;
        const mk = (q: 1 | -1) => { const a = mixArm(armConjure(q), armRaise(q), 0.85 * w); a.to = [a.to[0] + q * 0.09 * (1 - w), a.to[1] + 0.13 * up * (1 - w) + 0.02 * Math.sin(t * 3 + q), a.to[2]]; return a; };
        h.set({ hipRot: [0, 0, 0], spine: [lerp(0.16, 0.0, w), 0.05 * Math.sin(t * 1.4), 0], neck: [lerp(0.26, -0.02, w), lerp(0.06, 0, w), lerp(0.05, -0.03, w)], armR: mk(-1), armL: mk(1), look: [0, lerp(-0.26, 0.02, w)], blink: blink(t, 3), smile: lerp(0.25, 0.75, Math.max(0.5 * up, w)), brow: lerp(0.3, 0.7, w) }); h.sync(c);
        sp.set((i, o) => { const u = (((t - fab) * 0.55 + rnd(i, 1)) % 1 + 1) % 1; if (t < fab - 0.1) { o.set(0, -9, 0); return 0; } const a = rnd(i, 5) * 6.28 + u * 1.5, R = 0.18 + 0.42 * rnd(i, 8); o.set(Math.cos(a) * R, FY + 0.05 + u * 1.0, FZ + Math.sin(a) * R); return Math.sin(Math.PI * u) * smooth((t - fab + 0.1) / 0.4) * (1 - 0.6 * w); });
      }} />
  );
};
export default Factory;
