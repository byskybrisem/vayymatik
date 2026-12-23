// 1 · "Elinde sadece bir telefon var. Kafanın içinde ise... koca bir evren."
// Macro on the eyes lit by the phone -> pull out to the hero in the dark -> the universe bursts out of the screen around his head.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, Shot, breathe, camAt, shake, useAsset } from "./lib/shot";
import { Hero, armPhone, armRest, blink, loadHero } from "./lib/hero";
import { ENV, PAL, Sparks, clamp01, lerp, rnd, screenTexture, smooth, toyPlanet } from "./lib/fx";
import { buildSpace } from "./lib/sets";
import { pop, ramp } from "./lib/mat";
import { cue } from "./lib/cue";

const PL: { r: number; d: number; y: number; w: number; ph: number }[] = [{ r: 0.105, d: 0.62, y: 0.22, w: 0.75, ph: 0.4 }, { r: 0.07, d: 0.50, y: -0.06, w: 1.05, ph: 2.6 }, { r: 0.085, d: 0.78, y: 0.02, w: 0.6, ph: 4.4 }, { r: 0.05, d: 0.56, y: 0.36, w: 0.95, ph: 5.4 }, { r: 0.13, d: 1.05, y: 0.42, w: 0.4, ph: 1.7 }];
const Hook: React.FC<{ data?: Record<string, unknown> }> = ({ data }) => {
  const f = useCurrentFrame(), { width, height, fps } = useVideoConfig(), t = f / fps, d = useAsset(loadHero);
  const head = cue(data, "kafa", 2.28) / fps, boom = cue(data, "koca", 3.76) / fps;
  if (!d) return null;
  const S = (s: number) => s * fps;
  const KEYS: CamKey[] = [
    { f: 0, cam: { pos: [0.16, 1.47, 0.86], look: [0.015, 1.462, 0.1], fov: 23, roll: -4 } },
    { f: S(1.35), cam: { pos: [0.34, 1.33, 1.62], look: [-0.02, 1.27, 0.08], fov: 32, roll: 1.5 }, ease: "smooth" },
    { f: S(head), cam: { pos: [0.27, 1.32, 1.50], look: [-0.01, 1.28, 0.08], fov: 32, roll: 1 }, ease: "linear" },
    { f: S(boom - 0.08), cam: { pos: [0.02, 1.44, 0.98], look: [0, 1.44, 0.05], fov: 29, roll: -1.5 } },
    { f: S(boom + 1.7), cam: { pos: [-0.62, 1.36, 2.35], look: [0, 1.43, 0], fov: 38, roll: 3 }, ease: "out" },
  ];
  const cam = shake(breathe(camAt(KEYS, f), f, 0.003), f, S(boom), 0.028, 26);
  const up = ramp(t, head - 0.1, head + 0.55), b = clamp01((t - boom) / 1.3), k = pop(t * 60, boom * 60, 70);
  return (
    <Shot width={width} height={height} f={f} cam={cam} env={ENV.night} envK={lerp(0.30, 0.95, smooth((t - boom) / 0.5))} bg="#04050d" bloom={lerp(0.55, 0.85, b)} exposure={1.12}
      dof={{ cInf: lerp(13, 7, b), focus: [0, 1.43, 0.12] }} sun={{ pos: [-2.2, 3, 3.4], target: [0, 1.2, 0], color: "#ffe9d2", k: lerp(0.55, 2.0, smooth((t - boom) / 0.5)), size: 1.1 }}
      build={(s) => {
        const h = new Hero(d, { screenTex: screenTexture() }), space = buildSpace(3); const g = new THREE.Group(); space.group.position.z = -4; g.add(h.root, space.group);
        const glow = new THREE.PointLight("#7cc8ff", 0.5, 3, 2), rim = new THREE.PointLight("#8a5cff", 3, 6, 2); rim.position.set(0.9, 2.0, -0.9); g.add(glow, rim);
        const boomL = new THREE.PointLight("#ffb36b", 0, 5, 2); boomL.position.set(0, 1.62, -0.55); g.add(boomL);
        const sp = new Sparks(900, [PAL.cyan, PAL.gold, PAL.magenta, "#ffffff", PAL.violet], 4, 0.0075), dust = new Sparks(160, ["#9fd8ff", "#ffffff"], 1.6, 0.0035); g.add(sp.mesh, dust.mesh);
        const pl = [toyPlanet(2, ["#ff7a2f", "#ffd08a", "#c23a2a"], "#ffd9a0"), toyPlanet(5, ["#1a9fc0", "#39d6ff", "#e8fbff"]), toyPlanet(9, ["#5a2fae", "#ff4fa3", "#ffd0ea"]), toyPlanet(12, ["#8d96ab", "#d8dced", "#5b6178"]), toyPlanet(17, ["#0f6b5a", "#4fe3b0", "#f4f0c0"], "#8ff0d0")]; pl.forEach((p) => g.add(p));
        const rings = [0.5, 0.62, 0.78, 1.05].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0012, 6, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color([PAL.cyan, PAL.gold, PAL.magenta, PAL.violet][i]).multiplyScalar(1.4) })); g.add(m); return m; });
        g.userData = { h, space, glow, boomL, sp, dust, pl, rings }; s.add(g); return g;
      }}
      update={(r, _f, c) => {
        const { h, space, glow, boomL, sp, dust, pl, rings } = r.userData as { h: Hero; space: ReturnType<typeof buildSpace>; glow: THREE.PointLight; boomL: THREE.PointLight; sp: Sparks; dust: Sparks; pl: THREE.Group[]; rings: THREE.Mesh[] };
        const br = Math.sin(t * 1.9) * 0.012, sway = Math.sin(t * 0.9) * 0.012;
        h.set({ hipRot: [0, sway, 0], spine: [0.05 - 0.04 * up + br * 0.6, sway, 0], neck: [lerp(0.24, -0.05, up) - 0.05 * k, lerp(0.04, -0.05, up) + 0.10 * Math.sin(t * 0.8) * b, lerp(-0.03, 0.05, up)], armR: { ...armPhone, to: [-0.055, 0.262 + br * 0.4 - 0.05 * up, 0.285] }, armL: armRest(1, br), look: [lerp(-0.08, 0.02, up), lerp(-0.30, 0.04, up) + 0.10 * b], blink: Math.max(blink(t, 4), smooth(1 - Math.abs(t - head - 0.12) / 0.13)), smile: lerp(0.1, 0.35, up) + 0.45 * smooth((t - boom) / 0.6), brow: 0.15 * up + 0.75 * k, squint: 0.35 * (1 - up) });
        h.density(cam.pos[2] > 2 ? 0.7 : 1); h.sync(c); h.screenMat.color.setScalar(1.5 + 0.12 * Math.sin(t * 7) + 2.5 * smooth(1 - Math.abs(t - boom) / 0.35));
        const w = new THREE.Vector3(); h.phone.getWorldPosition(w); glow.position.copy(w).add(new THREE.Vector3(0.03, 0.07, -0.05)); glow.intensity = 0.085 + 0.02 * Math.sin(t * 6) + 0.5 * smooth(1 - Math.abs(t - boom) / 0.4); boomL.intensity = 4.5 * smooth((t - boom) / 0.35);
        space.update(t, lerp(0.10, 1, smooth((t - boom) / 0.45)));
        const cx = 0, cy = 1.47;
        pl.forEach((p, i) => { const q = PL[i], e = pop(t * 60, (boom + 0.06 * i) * 60, 64), a = q.ph + t * q.w, D = q.d * lerp(0.1, 1, smooth((t - boom - 0.06 * i) / 0.8)); p.visible = e > 0.01; p.position.set(cx + Math.cos(a) * D, cy + q.y * D * 1.2 - 0.17 * Math.sin(a) + 0.05, Math.sin(a) * D); p.scale.setScalar(Math.max(0.001, q.r * e)); p.rotation.set(0.3, t * 0.9 + i, 0.2); });
        rings.forEach((m, i) => { const e = smooth((t - boom - 0.05 * i) / 0.7); m.visible = e > 0.01; m.scale.setScalar(Math.max(e, 0.001)); m.position.set(cx, cy + [0, 0.12, 0.02, 0.4][i], 0); m.rotation.set(Math.PI / 2 + [0.1, -0.12, 0.16, -0.06][i], 0.1 * Math.sin(t + i), 0); });
        sp.set((i, o) => { const u = (t - boom - 0.35 * rnd(i, 1)) / (1.6 + 1.4 * rnd(i, 2)); if (u <= 0) { o.set(0, -5, 0); return 0; } const s0 = smooth(clamp01(u * 1.7)), a = rnd(i, 5) * 6.28 + u * (4 + 3 * rnd(i, 6)), R = lerp(0.02, 0.35 + 1.5 * rnd(i, 8), s0); o.set(lerp(w.x, 0, s0) + Math.cos(a) * R, lerp(w.y, 1.15 + 1.1 * rnd(i, 9), s0), lerp(w.z, 0, s0) + Math.sin(a) * R); return Math.min(1, u * 8) * (0.55 + 0.45 * Math.sin(t * 9 + i)) * (1 - 0.6 * clamp01(u)); });
        dust.set((i, o) => { o.set((rnd(i, 1) - 0.5) * 1.6, 0.9 + ((rnd(i, 2) + t * 0.03) % 1) * 1.0, -0.35 - 1.2 * rnd(i, 3)); return 0.5 + 0.5 * Math.sin(t * 1.5 + i); });
      }} />
  );
};
export default Hook;
