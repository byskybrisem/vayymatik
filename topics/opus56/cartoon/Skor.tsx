// Scene 2 "Skor": two shelves. Top: Opus 5.6 completes 5 of 5 puzzles (Bes 5, denemenin 14, besinde 29, bitirdi 44).
// Whip down (Onceki 67). Bottom: Opus 5.5, all five boards stay unfinished and shed pieces (hic 98, bitiremedi 105).
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_STAGE, ToonShot, V3, camAt, clamp01, kick, lerp, smooth } from "./lib/post";
import { box, buildConfetti, buildCursor, buildTrail, canvasTex, easeOutBack, hash, keyLight, paint, picturePuzzle, pop, popLetters, shadowed, text3d } from "./lib/kit";
import { paintBay } from "./lib/picture";

const DONE = [6, 14, 22, 30, 38];           // frames where a top board is finished
// three boards on the upper shelf, two on the lower one; the score sits in the sixth slot
const X = (k: number) => (k % 3 - 1) * 1.72, Y = (k: number) => (k < 3 ? 1.75 : -0.62), TOP = 6.6, LOW = -6.6;
const FAIL = [84, 90, 98, 104, 110];
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-1.3, TOP + 0.6, 11.8], look: [-0.15, TOP - 0.4, 0], fov: 46, roll: -4 } },
  { f: 40, cam: { pos: [0.6, TOP + 0.2, 13.6], look: [0, TOP - 0.62, 0], fov: 46, roll: 1 } },
  { f: 57, cam: { pos: [0.3, TOP + 0.2, 13.0], look: [0, TOP - 0.62, 0], fov: 46, roll: 1 } },
  { f: 69, cam: { pos: [-0.8, LOW + 0.4, 12.6], look: [0, LOW - 0.62, 0], fov: 46, roll: 3 } },
  { f: 140, cam: { pos: [0.7, LOW + 0.1, 13.4], look: [0, LOW - 0.62, 0], fov: 46, roll: -1.5 } },
];
const hop = (f: number): THREE.Vector3 => {
  const top = (k: number) => new THREE.Vector3(X(k) + 0.45, TOP + Y(k) + 0.75, 1.0);
  if (f < 46) {
    let k = 0; while (k < 4 && f > DONE[k]) k++;
    const a = k ? DONE[k - 1] : -4, t = smooth(clamp01((f - a) / (DONE[k] - a)));
    const p = (k ? top(k - 1) : new THREE.Vector3(-5, TOP + 2, 1.5)).lerp(top(k), t);
    p.y += 0.6 * Math.sin(Math.PI * t); return p;
  }
  return top(4).lerp(new THREE.Vector3(2.0, TOP + 0.75, 1.6), smooth((f - 46) / 10));
};

const Skor: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f);
  const s = DONE.reduce((a, d) => a + kick(f, d, 0.03, 4), 0) + kick(f, 46, 0.09, 7) + kick(f, 106, 0.1, 8);
  const cam = { ...c, pos: [c.pos[0] + s, c.pos[1] + s, c.pos[2]] as V3 };
  return (
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#3a1f4d" grade={GRADE_STAGE} shadows lens={false} bloom={{ threshold: 1.0, intensity: 0.5 }}
      build={(scene) => {
        const g = new THREE.Group();
        const wall = canvasTex(1024, 1024, (q, w, h) => {
          q.fillStyle = "#5a2f6e"; q.fillRect(0, 0, w, h);
          q.fillStyle = "#64367a"; for (let i = 0; i < 8; i += 2) q.fillRect((i * w) / 8, 0, w / 8, h);
        });
        wall.wrapS = wall.wrapT = THREE.RepeatWrapping; wall.repeat.set(5, 5);
        const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), paint("#ffffff", { map: wall })); back.position.z = -1.1; back.receiveShadow = true;
        const wood = paint("#c9803f"), wood2 = paint("#8d5126");
        const shelf = (y: number) => { const q = new THREE.Group(); q.add(box(9.6, 0.2, 1.5, wood, 0, y, -0.35, 0.05), box(0.22, 0.5, 1.0, wood2, -1.9, y - 0.32, -0.5, 0.04), box(0.22, 0.5, 1.0, wood2, 1.9, y - 0.32, -0.5, 0.04)); return q; };
        g.add(back, shelf(TOP + 0.6), shelf(LOW + 0.6), shelf(TOP - 1.77), shelf(LOW - 1.77));
        const tex = paintBay(), side = paint("#e9cfa6");
        const boards = (good: boolean) => [0, 1, 2, 3, 4].map((k) => {
          const b = new THREE.Group();
          const frame = paint(good ? "#ffc24b" : "#8c8796"), bk = paint(good ? "#fff3df" : "#4a4453");
          b.add(box(1.42, 1.94, 0.1, bk, 0, 0, -0.08), box(1.5, 0.12, 0.26, frame, 0, 0.98, 0, 0.03), box(1.5, 0.12, 0.26, frame, 0, -0.98, 0, 0.03), box(0.12, 2.06, 0.26, frame, -0.72, 0, 0, 0.03), box(0.12, 2.06, 0.26, frame, 0.72, 0, 0, 0.03));
          const pz = picturePuzzle(3, 4, 0.44, tex, side, 3 + k);
          if (!good) (pz.front as THREE.MeshToonMaterial).color.set("#a9a3b5");
          pz.group.position.z = 0.07; b.add(pz.group);
          b.position.set(X(k), (good ? TOP : LOW) + Y(k), 0); b.rotation.x = -0.05;
          b.userData = { pz };
          g.add(b); return b;
        });
        const good = boards(true), bad = boards(false);
        const gold = paint("#ffc24b", { emissive: "#ffb020", ei: 0.25 }), goldS = paint("#c4632a"), white = paint("#fffaf2", { emissive: "#ffffff", ei: 0.1 }), whiteS = paint("#e0663a"), grey = paint("#c9c3d3"), greyS = paint("#6d6679");
        const nameA = text3d("Opus 5.6", 1.15, 0.26, white, whiteS), nameB = text3d("Opus 5.5", 1.15, 0.26, grey, greyS);
        nameA.position.set(0, TOP + 3.6, -0.75); nameB.position.set(0, LOW + 3.6, -0.75);
        const five = text3d("5/5", 1.05, 0.3, gold, goldS), zero = text3d("0/5", 1.05, 0.3, paint("#ff6b57", { emissive: "#ff3b2a", ei: 0.25 }), paint("#7d1f2b"));
        five.position.set(1.74, TOP - 0.62, 0.1); zero.position.set(1.74, LOW - 0.62, 0.1);
        const cur = buildCursor(); const trail = buildTrail(14, "#ff9a4d", 0.12);
        const conf = buildConfetti(80, 0.15);
        g.add(nameA, nameB, five, zero, cur, trail, conf);
        shadowed(g); conf.traverse((o) => { o.castShadow = false; });
        back.castShadow = false;
        const k1 = keyLight("#fff0d6", 2.5, [-4, TOP + 7, 11], [0, TOP - 0.3, 0], 6.5), k2 = keyLight("#d9d4ff", 2.1, [4, LOW + 7, 11], [0, LOW - 0.3, 0], 6.5);
        g.add(k1, k2, new THREE.HemisphereLight("#ffe9f2", "#4c2b5e", 1.15));
        g.userData = { good, bad, nameA, nameB, five, zero, cur, trail, conf, k1, k2 };
        scene.add(g);
        return g;
      }}
      update={(root, ff) => {
        const u = root.userData;
        u.k1.visible = ff < 64; u.k2.visible = ff >= 64;
        popLetters(u.nameA, ff, -14, 1, 10, 0.6); popLetters(u.nameB, ff, 60, 1, 10, 0.6);
        popLetters(u.five, ff, 42, 2, 11, 0.8); popLetters(u.zero, ff, 102, 2, 11, 0.8);
        (u.good as THREE.Group[]).forEach((b, k) => {
          const t = DONE[k], q = ff - t;
          const hit = q >= 0 ? Math.exp(-q / 3.2) * Math.cos(q * 0.9) : 0;
          b.scale.set(1 + 0.1 * hit, 1 - 0.12 * hit, 1); b.position.y = TOP + Y(k) + (q >= 0 ? 0.35 * Math.max(0, Math.sin(clamp01(q / 9) * Math.PI)) : 0);
          (b.userData.pz.pieces as THREE.Mesh[]).forEach((m, n) => {
            const e = clamp01((ff - (t - 13 + n * 0.75)) / 5), h = m.userData.home as THREE.Vector3, kk = smooth(e);
            m.visible = e > 0; m.position.set(h.x + (1 - kk) * (hash(n, k) - 0.5) * 2.4, h.y + (1 - kk) * (1.4 + hash(n, 4)), h.z + (1 - kk) * 1.6); m.rotation.z = (1 - kk) * 3;
          });
        });
        (u.bad as THREE.Group[]).forEach((b, k) => {
          const t = FAIL[k], q = ff - t, shake = ff > t - 12 && q < 6 ? Math.sin(ff * 2.3 + k) * 0.035 : 0;
          b.rotation.z = shake + (q > 0 ? (k % 2 ? 1 : -1) * 0.09 * easeOutBack(clamp01(q / 10)) : 0);
          (b.userData.pz.pieces as THREE.Mesh[]).forEach((m, n) => {
            const h = m.userData.home as THREE.Vector3, missing = hash(n, 40 + k) < 0.34, loose = !missing && hash(n, 50 + k) < 0.5;
            m.visible = !missing; m.position.copy(h); m.rotation.set(0, 0, 0);
            const tt = (ff - t - hash(n, 60 + k) * 5) / 30;
            if (loose && tt > 0) {
              // slip off, bounce once on the shelf, drop out of frame
              const vx = (hash(n, 61) - 0.5) * 2.2, vz = 1.6 + 1.6 * hash(n, 62);
              m.position.set(h.x + vx * tt, h.y + 0.8 * tt - 11 * tt * tt, h.z + 0.1 + vz * tt);
              m.rotation.set(tt * 5 * (hash(n, 63) + 0.3), tt * 3 * (hash(n, 64) - 0.5), tt * 6 * (hash(n, 65) - 0.5));
            }
          });
        });
        const p = hop(ff), v = hop(ff + 0.7).sub(hop(ff - 0.7)), tap = DONE.reduce((a, d) => a + (ff >= d ? Math.exp(-(ff - d) / 2.4) : 0), 0);
        u.cur.position.copy(p); u.cur.scale.set(1.15, 1.15 * (1 - 0.25 * Math.min(1, tap)), 1.15); u.cur.rotation.set(0.1, THREE.MathUtils.clamp(v.x * 0.5, -0.6, 0.6), 0.12 - THREE.MathUtils.clamp(v.x * 0.35, -0.5, 0.5));
        u.cur.visible = ff < 66; u.trail.pose(ff, hop, 0.55, ff < 60);
        u.conf.burst(ff, 44, [0.6, TOP + 0.4, 1.2], 10, [1.1, 1, 0.7], 6); u.conf.visible = ff < 70;
        for (const [k, t] of [[u.five, 42], [u.zero, 102]] as [THREE.Group, number][]) { const z = 1 - smooth((ff - t - 9) / 9); k.position.z = 0.1 + 3.2 * z; k.position.x = lerp(1.74, 0.5, z); }
        for (const k of [u.five, u.zero]) k.rotation.y = 0.12 * Math.sin(ff * 0.09);
        void pop;
      }}
    />
  );
};
export default Skor;
