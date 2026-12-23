// 4 · "Emeğin her dakikasını saydın: Paytime." Walking out of a giant watch while every minute turns into a coin.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Shot, breathe, camAt, shake, useAsset } from "./lib/shot";
import { Hero, blink, loadHero } from "./lib/hero";
import { walk } from "./lib/act";
import { ENV, PAL, Sparks, clamp01, lerp, rnd, smooth } from "./lib/fx";
import { buildClock, buildSpace } from "./lib/sets";
import { lacquer, mesh, neon, pbr, rcyl } from "./lib/mat";
import { cue } from "./lib/cue";

const Clock: React.FC<{ data?: Record<string, unknown> }> = ({ data }) => {
  const f = useCurrentFrame(), { width, height, fps } = useVideoConfig(), t = f / fps, d = useAsset(loadHero);
  const min = cue(data, "dakikasını", 0.85) / fps, name = cue(data, "paytime", 2.34) / fps; if (!d) return null; const S = (s: number) => s * fps;
  const z = -0.6 + t * 0.62, cam = shake(breathe(camAt([
    { f: 0, cam: { pos: [-0.95, 0.55, 2.0], look: [0, 1.25, -0.6], fov: 42, roll: -5 } },
    { f: S(min + 0.45), cam: { pos: [0.65, 0.75, 3.4], look: [0, 1.38, 0], fov: 41, roll: 2 }, ease: "smooth" },
    { f: S(name + 0.05), cam: { pos: [0.28, 0.85, 5.25], look: [0, 1.62, 0], fov: 41, roll: 0 }, ease: "smooth" },
    { f: S(name + 1.1), cam: { pos: [0.05, 0.88, 5.15], look: [0, 1.62, 0.2], fov: 41, roll: 0 }, ease: "out" },
  ], f), f, 0.005), f, S(name + 0.08), 0.03, 20);
  const k = clamp01(0.45 + (t / (name + 0.25)) * 0.55);
  return (
    <Shot width={width} height={height} f={f} cam={cam} env={ENV.mint} envK={0.9} bg="#051018" bloom={0.7} exposure={1.1} dof={{ cInf: 8, focus: [0, 1.3, z] }} sun={{ pos: [-2.8, 5, 5], target: [0, 1.2, 0], color: "#fff0d8", k: 2.2, size: 2.6 }}
      build={(s) => {
        const g = new THREE.Group(), h = new Hero(d), set = buildClock(), space = buildSpace(6), sp = new Sparks(200, [PAL.gold, "#8ff0d0", "#ffffff"], 4, 0.008); set.group.scale.setScalar(0.66); set.group.position.set(0, 1.62, -1.35); space.group.position.z = -5;
        const floor = new THREE.Group(); floor.add(mesh(rcyl(3.4, 0.12, 0.03, 96), lacquer("#0a2230", { rough: 0.16 }), [0, -0.062, 0])); for (const [q, c] of [[1.1, "#4fe3b0"], [1.9, "#ffc247"], [2.8, "#39d6ff"]] as [number, string][]) floor.add(mesh(new THREE.TorusGeometry(q, 0.007, 8, 160), neon(c, 1.8), [0, 0.002, 0], [Math.PI / 2, 0, 0], false)); for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; floor.add(mesh(new THREE.BoxGeometry(i % 5 ? 0.012 : 0.03, 0.006, i % 5 ? 0.09 : 0.2), neon(i % 5 ? "#2a7f86" : "#8ff0d0", 1.2), [Math.sin(a) * 2.35, 0.002, Math.cos(a) * 2.35], [0, a, 0], false)); }
        const cg = rcyl(0.085, 0.022, 0.008, 36), cm = Object.assign(pbr("#ffc247", { metal: 0.75, rough: 0.3 }), { emissive: new THREE.Color("#7a4a08"), emissiveIntensity: 0.5 }), coins = new THREE.InstancedMesh(cg, cm, 46); coins.castShadow = true; coins.frustumCulled = false; g.add(h.root, set.group, space.group, sp.mesh, floor, coins); g.userData = { h, set, space, sp, coins }; s.add(g); return g;
      }}
      update={(r, _f, c) => {
        const { h, set, space, sp, coins } = r.userData as { h: Hero; set: ReturnType<typeof buildClock>; space: ReturnType<typeof buildSpace>; sp: Sparks; coins: THREE.InstancedMesh };
        set.update(t * 1.6 + 2, k); space.update(t, 1); h.root.position.set(0, 0, z); const w = smooth((t - name + 0.1) / 0.4), W = walk(t * 6.2, 0.155);
        h.set({ ...W, neck: [-0.04, W.neck[1] + 0.12 * Math.sin(t * 1.5), 0.02], look: [0.16 * Math.sin(t * 1.5), 0.05 * (1 - w)], blink: blink(t, 5), smile: lerp(0.35, 0.7, w), brow: 0.25 + 0.4 * w }); h.density(0.8); h.sync(c);
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
        for (let i = 0; i < 46; i++) { const t0 = min - 0.35 + 1.9 * rnd(i, 1), u = t - t0, on = u > 0, a = rnd(i, 2) * 6.28, v0 = 1.6 + 1.6 * rnd(i, 3), R = 0.7 + 1.5 * rnd(i, 4); let y = 1.62 + v0 * u - 3.4 * u * u; const g0 = 0.03; if (y < g0) y = g0 + 0.10 * Math.abs(Math.sin(u * 9)) * Math.exp(-2.2 * Math.max(0, u - 0.9)); P.set(Math.cos(a) * R * Math.min(1, u * 1.1), y, -1.05 + (0.5 + 1.7 * rnd(i, 5)) * Math.min(1.2, Math.max(0, u))); e.set(u * (4 + 5 * rnd(i, 6)) * (y > 0.05 ? 1 : 0), a, 1.57 * rnd(i, 7) * (y > 0.05 ? 1 : 0)); Sc.setScalar(on ? smooth(u / 0.12) + 1e-4 : 1e-4); coins.setMatrixAt(i, M.compose(P, q.setFromEuler(e), Sc)); } coins.instanceMatrix.needsUpdate = true;
        sp.set((i, o) => { const u = (t * 0.45 + rnd(i, 1)) % 1; o.set((rnd(i, 2) - 0.5) * 4, 0.05 + u * 3, -1 + 2.4 * rnd(i, 3)); return Math.sin(Math.PI * u) * 0.8; });
      }} />
  );
};
export default Clock;
