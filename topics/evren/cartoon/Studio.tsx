// 2 · "Bir fikir düşündün; sahneler kuruldu, kameralar döndü: Vayymatik." The hero conducts a film studio into existence.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Shot, breathe, camAt, shake, useAsset } from "./lib/shot";
import { Hero, armRest, blink, loadHero } from "./lib/hero";
import { armPoint, armRaise, armWide, mixArm } from "./lib/act";
import { ENV, PAL, Sparks, clamp01, lerp, rnd, smooth } from "./lib/fx";
import { buildSpace, buildStudio } from "./lib/sets";
import { cue } from "./lib/cue";

const Studio: React.FC<{ data?: Record<string, unknown> }> = ({ data }) => {
  const f = useCurrentFrame(), { width, height, fps } = useVideoConfig(), t = f / fps, d = useAsset(loadHero);
  const idea = cue(data, "fikir", 0.27) / fps, build = cue(data, "sahneler", 1.35) / fps, roll = cue(data, "kameralar", 2.63) / fps, name = cue(data, "vayymatik", 3.95) / fps; if (!d) return null;
  const S = (s: number) => s * fps;
  const cam = shake(breathe(camAt([
    { f: 0, cam: { pos: [-0.62, 1.44, 1.95], look: [-0.06, 1.42, 0.05], fov: 34, roll: 3 } },
    { f: S(build - 0.05), cam: { pos: [0.12, 1.30, 1.95], look: [-0.05, 1.38, 0.05], fov: 35, roll: 0 }, ease: "smooth" },
    { f: S(roll), cam: { pos: [3.0, 1.5, 5.4], look: [0, 1.15, 0], fov: 40, roll: -2 }, ease: "smooth" },
    { f: S(name + 0.05), cam: { pos: [-1.5, 1.0, 5.9], look: [-0.02, 1.50, -0.2], fov: 40, roll: 1.5 }, ease: "smooth" },
    { f: S(name + 1.5), cam: { pos: [-0.8, 0.95, 5.7], look: [0, 1.52, -0.2], fov: 40, roll: 0 }, ease: "out" },
  ], f), f, 0.006), f, S(name + 0.1), 0.05, 24);
  const k = clamp01((t - build + 0.25) / (name + 0.35 - build + 0.25)), bulb = smooth((t - idea + 0.05) / 0.3) * (1 - smooth((t - build) / 0.25));
  return (
    <Shot width={width} height={height} f={f} cam={cam} env={ENV.studio} envK={lerp(0.5, 0.95, smooth((t - build) / 0.8))} bg="#070a1c" bloom={0.7} exposure={1.1} dof={{ cInf: 9, focus: [0, 1.3, 0.1] }} sun={{ pos: [-3.5, 7, 5], target: [0, 0.8, 0], color: "#fff0dc", k: 2.1, size: 3.1 }}
      build={(s) => {
        const g = new THREE.Group(), h = new Hero(d), set = buildStudio(), space = buildSpace(2), sp = new Sparks(420, [PAL.gold, PAL.cyan, "#ffffff"], 4, 0.012), orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd98a").multiplyScalar(5) })), pl = new THREE.PointLight("#ffc56b", 0, 4, 2);
        h.root.position.y = 0.012; space.group.position.z = -4; g.add(h.root, set.group, space.group, sp.mesh, orb, pl); g.userData = { h, set, space, sp, orb, pl }; s.add(g); return g;
      }}
      update={(r, _f, c) => {
        const { h, set, space, sp, orb, pl } = r.userData as { h: Hero; set: ReturnType<typeof buildStudio>; space: ReturnType<typeof buildSpace>; sp: Sparks; orb: THREE.Mesh; pl: THREE.PointLight };
        set.update(t, k); space.update(t, 1); const br = Math.sin(t * 2) * 0.012, a = smooth((t - 0.05) / 0.45), b = smooth((t - build + 0.12) / 0.5), w = smooth((t - name + 0.25) / 0.45), sw = Math.sin((t - build) * 3.1) * b * (1 - w);
        const R = mixArm(mixArm(mixArm(armRest(-1, br), armPoint(-1), a), armRaise(-1), b), armWide(-1), w), L = mixArm(mixArm(armRest(1, br), armRaise(1), b), armWide(1), w); R.to = [R.to[0], R.to[1] + 0.06 * sw, R.to[2]]; L.to = [L.to[0], L.to[1] - 0.06 * sw, L.to[2]];
        h.set({ hip: [0, 0.006 * Math.sin(t * 4), 0], hipRot: [0, 0.10 * sw, 0], spine: [-0.04 * b, 0.16 * sw, 0], neck: [lerp(-0.02, -0.12, b) + 0.05 * w, lerp(-0.18, 0, b) + 0.22 * sw, 0.03], armR: R, armL: L, look: [lerp(-0.30, 0.18 * sw, b), lerp(0.10, 0.12, b) * (1 - w)], blink: blink(t, 7), smile: lerp(0.30, 0.6, Math.max(b * 0.6, w)), brow: 0.6 * a * (1 - b) + 0.35 * w });
        h.density(t < build + 0.3 ? 1 : 0.6); h.sync(c); const tip = new THREE.Vector3(-0.17, 1.52, 0.46); orb.position.copy(tip).setY(tip.y + 0.02 * Math.sin(t * 5)); orb.visible = bulb > 0.01; orb.scale.setScalar(Math.max(0.001, bulb * (1 + 0.12 * Math.sin(t * 22)) + 2.2 * smooth(1 - Math.abs(t - build) / 0.12))); pl.position.copy(orb.position); pl.intensity = 0.55 * bulb;
        sp.set((i, o) => { const u = (t - build + 0.05 - 0.9 * rnd(i, 1) * rnd(i, 12)) / (1.3 + rnd(i, 2)); if (u <= 0 || u > 1) { o.set(0, -9, 0); return 0; } const e = 1 - Math.pow(1 - u, 2.4), an = rnd(i, 5) * 6.28 + u * 2.6, R0 = 0.3 + 2.6 * rnd(i, 8); o.set(lerp(tip.x, Math.cos(an) * R0, e), lerp(tip.y, 0.2 + 2.6 * rnd(i, 9), e), lerp(tip.z, Math.sin(an) * R0, e)); return (1 - u) * Math.min(1, u * 10); });
      }} />
  );
};
export default Studio;
