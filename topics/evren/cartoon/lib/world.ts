// "Your own world": hero on a small planet, the projects orbit it as little worlds. Used by Peak (direct) and Final (inside the phone).
import * as THREE from "three";
import { Hero, armRest, blink, type HeroData } from "./hero";
import { armRaise, armWide, mixArm } from "./act";
import { PAL, Sparks, clamp01, lerp, rnd, smooth } from "./fx";
import { buildBrain, buildClock, buildFactory, buildPlanet, buildSpace, buildStudio } from "./sets";
import { mesh, neon, pop } from "./mat";
import type { Cam } from "./shot";

/** last camera of Peak, continued by Final so the cut is invisible */
export const WIDE = (t: number): Cam => ({ pos: [0.55 - 0.10 * t, 2.35 + 0.05 * t, 14.2 + 0.22 * t], look: [0, -1.15, 0], fov: 46, roll: 0 });
export const buildWorld = (d: HeroData) => {
  const g = new THREE.Group(), h = new Hero(d), planet = buildPlanet(), space = buildSpace(11), studio = buildStudio(), factory = buildFactory(), clock = buildClock(), brain = buildBrain(); space.group.position.z = -8;
  const orb = [studio, factory, clock, brain].map((s, i) => { const o = new THREE.Group(); o.add(s.group); s.group.scale.setScalar([0.36, 0.44, 0.32, 0.62][i]); s.group.position.y = [-0.25, -0.35, 0, 0][i]; g.add(o); return o; });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.25, 48, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc98a").multiplyScalar(3.2) })), sp = new Sparks(520, [PAL.gold, PAL.cyan, "#ffffff", PAL.magenta], 3.5, 0.022);
  const rings = [0, 1].map((i) => { const m = mesh(new THREE.TorusGeometry(1, 0.0035, 8, 200), neon([PAL.cyan, PAL.gold][i], 1.5), [0, 0, 0], [0, 0, 0], false); g.add(m); return m; });
  g.add(h.root, planet.group, space.group, sun, sp.mesh);
  /** t: clock seconds, k: planet growth, o: orbit reveal, w: hero acting */
  const update = (t: number, k: number, o: number, w: number, c: THREE.Camera, wide: boolean) => {
    planet.update(t, k); space.update(t, 1); h.root.position.y = 0.02 * (k < 1 ? 1 - k : 0) + 0.018; const br = Math.sin(t * 2) * 0.01, mk = (q: 1 | -1) => { const a = mixArm(mixArm(armRest(q, br), armRaise(q), smooth(w * 1.6)), armWide(q), smooth(w * 1.5 - 0.6)); return a; };
    h.set({ spine: [-0.07 * w, 0.03 * Math.sin(t), 0], neck: [lerp(0.10, -0.12, w), lerp(0.12 * Math.sin(t * 0.9), 0, w), 0], armR: mk(-1), armL: mk(1), look: [0.16 * Math.sin(t * 1.3) * (1 - w), lerp(-0.12, 0.12, w)], blink: blink(t, 12), smile: lerp(0.05, 0.75, w), brow: lerp(0.0, 0.5, w), squint: 0.25 * (1 - w) }); h.density(wide ? 0.35 : 1); h.sync(c);
    [studio, factory, clock, brain].forEach((s, i) => { const e = pop(o * 60, 6 * i, 40), a = 0.55 + (i * Math.PI) / 2 + t * 0.34; orb[i].visible = e > 0.01; if (!orb[i].visible) return; s.update(t * 1.3, 1); orb[i].position.set(2.75 * Math.cos(a), 0.85 - 2.35 * Math.sin(a), 0.4 + 4.0 * Math.sin(a)); orb[i].scale.setScalar(Math.max(0.001, e)); orb[i].rotation.set(0.12, 0.35 * Math.sin(t * 0.8 + i), 0.05 * Math.sin(t * 1.1 + i)); });
    rings.forEach((m, i) => { const e = smooth(o * 1.6 - 0.2 * i); m.visible = e > 0.01; m.scale.set((2.75 + 0.35 * i) * e + 0.001, (4.6 + 0.4 * i) * e + 0.001, 1); m.position.set(0, 0.85, 0.4); m.rotation.set(Math.PI / 2 + 0.53, 0, 0); });
    const su = smooth(o / 0.9); sun.position.set(-2.6, lerp(-3.4, 2.7, su), -13); sun.visible = su > 0.01;
    sp.set((i, q) => { const u = clamp01((o - 0.5 * rnd(i, 1)) / 0.9), a = rnd(i, 5) * 6.28 + t * 0.12, y = rnd(i, 6) * 2 - 1, r = Math.sqrt(1 - y * y), R = 3.3 + 2.6 * rnd(i, 8) * u; q.set(Math.cos(a) * r * R, -3 + y * R, Math.sin(a) * r * R); return u * (0.5 + 0.5 * Math.sin(t * 5 + i * 1.7)); });
  };
  return { group: g, h, update };
};
