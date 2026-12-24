// Scene 3 "Isim" (reveal): a storm of jigsaw pieces locks into a giant 5.6.
// Karsinda 8, Claude 28, Opus 38, bes 49, nokta 58, alti 67 (boom + confetti), Anthropic'in 94, yirmi bir 148-164 (calendar), cikti 179.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_STAGE, NOINK, ToonShot, V3, camAt, clamp01, kick, lerp, smooth } from "./lib/post";
import { box, buildConfetti, canvasTex, easeInCubic, easeOutBack, glow, hash, keyLight, paint, pieceGeo, pieceSig, pop, popLetters, shadowed, text3d } from "./lib/kit";

// chunky jigsaw-pixel digits (rows top to bottom)
const ROWS_ = [
  "#######.......#####.",
  "#######......######.",
  "##..........##......",
  "##..........##......",
  "######......######..",
  "#######.....#######.",
  ".....##.....##...##.",
  ".....##.....##...##.",
  "#######..##.#######.",
  ".#####...##..#####..",
];
const CELL = 0.3, NC = 20, NR = ROWS_.length;
const on = (i: number, j: number) => j >= 0 && j < NR && ROWS_[NR - 1 - j]?.[i] === "#";
const CELLS: { i: number; j: number; part: number }[] = [];
for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) if (on(i, j)) CELLS.push({ i, j, part: i < 8 ? 0 : i < 11 ? 1 : 2 });
const LOCK = [49, 58, 67];
const PAL = ["#ffc24b", "#ff9b45", "#ff7a45", "#ffd98a", "#f2708f"];
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [2.2, -2.2, 8.5], look: [0, 0.2, 0], fov: 46, roll: 12 } },
  { f: 44, cam: { pos: [-0.8, -0.2, 14.4], look: [0, 0.2, 0], fov: 46, roll: -3 } },
  { f: 66, cam: { pos: [0.2, 0, 13.6], look: [0, 0.2, 0], fov: 46, roll: 1 } },
  { f: 82, cam: { pos: [0.5, 0.2, 15.6], look: [0, 0, 0], fov: 46, roll: 0 } },
  { f: 122, cam: { pos: [-1.2, 0.2, 15.2], look: [0, 0, 0], fov: 46, roll: -1 } },
  { f: 140, cam: { pos: [-0.4, -0.6, 17.6], look: [0, -0.65, 0], fov: 46, roll: 0 } },
  { f: 214, cam: { pos: [1.3, -0.6, 16.8], look: [0, -0.65, 0], fov: 46, roll: 1.2 } },
];
const CAL: V3 = [0, -0.72, 0.4];

const Isim: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f), s = kick(f, 49, 0.06, 6) + kick(f, 58, 0.04, 5) + kick(f, 67, 0.2, 10) + kick(f, 164, 0.08, 7);
  const cam = { ...c, pos: [c.pos[0] + s, c.pos[1] - s, c.pos[2]] as V3, roll: c.roll + s * 4 };
  return (
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#101a3d" grade={GRADE_STAGE} shadows lens={false} bloom={{ threshold: 0.95, intensity: 0.75 }}
      build={(scene) => {
        const g = new THREE.Group();
        const burst = canvasTex(2048, 2048, (q, w, h) => {
          q.fillStyle = "#15235a"; q.fillRect(0, 0, w, h);
          q.translate(w / 2, h / 2);
          for (let k = 0; k < 20; k++) { q.fillStyle = k % 2 ? "#1f3278" : "#15235a"; q.beginPath(); q.moveTo(0, 0); q.arc(0, 0, w, (k / 20) * Math.PI * 2, ((k + 1) / 20) * Math.PI * 2); q.closePath(); q.fill(); }
          const gr = q.createRadialGradient(0, 0, 0, 0, 0, w * 0.42); gr.addColorStop(0, "rgba(255,150,80,0.75)"); gr.addColorStop(0.35, "rgba(214,84,110,0.38)"); gr.addColorStop(1, "rgba(20,30,90,0)");
          q.fillStyle = gr; q.fillRect(-w / 2, -h / 2, w, h);
        });
        const sky = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), glow("#ffffff", 0.9, { map: burst })); sky.position.z = -7; sky.layers.set(NOINK);
        const pieces = new THREE.Group();
        const mats = PAL.map((q) => paint(q, { emissive: q, ei: 0.22 })), side = paint("#a8402a");
        CELLS.forEach(({ i, j }, n) => {
          const m = new THREE.Mesh(pieceGeo(pieceSig(i, j, NC, NR, 4, on), 0.9), [mats[Math.floor(hash(n, 2) * mats.length)], side]);
          m.scale.setScalar(CELL); pieces.add(m);
        });
        const white = paint("#fffaf2", { emissive: "#ffffff", ei: 0.22 }), clay = paint("#e0663a", { emissive: "#e0663a", ei: 0.15 });
        const claude = text3d("Claude", 1.6, 0.34, white, clay), opus = text3d("Opus", 1.62, 0.34, white, clay);
        claude.position.set(0, 4.35, 0); opus.position.set(0, 2.95, 0);
        // tear-off calendar
        const cal = new THREE.Group();
        const page = (d: string) => canvasTex(700, 720, (q, w, h) => {
          q.fillStyle = "#fffaf2"; q.fillRect(0, 0, w, h); q.fillStyle = "#e8452f"; q.fillRect(0, 0, w, 190);
          q.fillStyle = "#fff"; q.textAlign = "center"; q.textBaseline = "middle"; q.font = "900 118px 'Inter Display', Inter"; q.fillText("ARALIK", w / 2, 102);
          q.fillStyle = "#241a2a"; q.font = "900 430px 'Inter Display', Inter"; q.fillText(d, w / 2, 470);
        });
        const pages = ["18", "19", "20", "21"].map((d, k) => {
          const hinge = new THREE.Group(); hinge.position.set(0, 0.9, 0.12 + (3 - k) * 0.03);
          const m = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.8), paint("#ffffff", { map: page(d), side: THREE.DoubleSide, emissive: "#ffffff", ei: 0.06 })); m.position.y = -0.9; hinge.add(m); return hinge;
        });
        cal.add(box(1.95, 2.1, 0.22, paint("#b8321f"), 0, -0.02, 0, 0.06), ...pages);
        for (const x of [-0.55, 0.55]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 20), paint("#d8d3cc")); r.position.set(x, 1.0, 0.16); r.rotation.y = Math.PI / 2; cal.add(r); }
        cal.position.set(...CAL);
        const conf = buildConfetti(130, 0.19), rain = buildConfetti(70, 0.15);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 64), glow("#ffd89a", 2.4, { additive: true, opacity: 0.9 })); ring.layers.set(NOINK);
        shadowed(pieces); shadowed(claude); shadowed(opus); shadowed(cal);
        g.add(sky, pieces, claude, opus, cal, conf, rain, ring, keyLight("#fff2de", 2.5, [-4, 7, 10], [0, 0.5, 0], 7.5), new THREE.HemisphereLight("#ffe6d6", "#33407a", 1.35));
        g.userData = { sky, pieces, claude, opus, cal, pages, conf, rain, ring };
        scene.add(g);
        return g;
      }}
      update={(root, ff) => {
        const u = root.userData;
        u.sky.rotation.z = ff * 0.0065;
        (u.pieces.children as THREE.Mesh[]).forEach((m, n) => {
          const { i, j, part } = CELLS[n];
          const hx = (i - (NC - 2) / 2 + 0.2) * CELL, hy = (j - (NR - 1) / 2) * CELL + 0.75;
          const t1 = LOCK[part] - 3 * hash(n, 9), t0 = t1 - 17, k = easeInCubic(clamp01((ff - t0) / (t1 - t0)));
          // vortex that tightens while it waits
          const a = hash(n, 5) * Math.PI * 2 + ff * (0.07 + 0.05 * hash(n, 6)) + ff * ff * 0.0006, r = lerp(4.6, 3.4, smooth(ff / 45)) * (0.45 + 0.75 * hash(n, 7));
          const vx = Math.cos(a) * r * 0.8, vy = Math.sin(a) * r * 1.35 + 0.3, vz = (hash(n, 8) - 0.35) * 5 * (1 - 0.5 * smooth(ff / 45));
          const q = ff - LOCK[2], wob = q > 0 ? 0.35 * Math.sin(Math.max(0, q - Math.hypot(hx, hy) * 2) * 0.5) * Math.exp(-Math.max(0, q - Math.hypot(hx, hy) * 2) / 7) : 0;
          m.position.set(lerp(vx, hx, k), lerp(vy, hy, k), lerp(vz, 0.25, k) + wob);
          const w = 1 - k; m.rotation.set(w * (ff * 0.12 + n), w * (ff * 0.09 + n * 2), w * (ff * 0.1 + n));
          m.position.z -= ff > t1 ? 0.35 * Math.exp(-(ff - t1) / 2.5) : 0; m.scale.setScalar(CELL * lerp(1.7, 1, k));
        });
        popLetters(u.claude, ff, 25, 1.2, 11, 0.7); popLetters(u.opus, ff, 36, 1.4, 11, 0.7);
        const bob = Math.sin(ff * 0.08) * 0.05;
        // re-layout for the date: title folds into one line, the number moves up, the calendar takes the free space
        const q2 = smooth((ff - 122) / 16), ts = lerp(1, 0.6, q2);
        u.claude.scale.setScalar(ts); u.opus.scale.setScalar(ts);
        u.claude.position.set(lerp(0, -1.18, q2), lerp(4.3, 4.45, q2) + bob, 0); u.opus.position.set(lerp(0, 1.92, q2), lerp(3.02, 4.45, q2) + bob * 0.7, 0);
        u.pieces.position.y = lerp(-0.12, 1.62, q2);
        u.conf.burst(ff, 67, [0, 0.75, 0.8], 17, [0.9, 1.15, 0.8], 5);
        u.rain.rain(ff, { x: 5, y0: -9, y1: 9, z0: -3, z1: 3 }, 2.1, 74);
        const r = clamp01((ff - 67) / 18); u.ring.visible = r > 0 && r < 1; u.ring.scale.setScalar(0.5 + 9 * easeOutBack(r, 0.1)); u.ring.position.set(0, 0.75, -0.6); (u.ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - r) ** 2;
        // calendar drops in at 134, pages flip 148 / 154 / 160 -> 21 lands with "yirmi bir"
        const d = clamp01((ff - 132) / 12); u.cal.visible = ff >= 132; u.cal.position.y = CAL[1] - 5 * (1 - easeOutBack(d, 1.4)); u.cal.rotation.set(-0.06, 0.16 * Math.sin(ff * 0.07), lerp(0.5, 0.05, smooth(d)));
        const st = 1 + 0.16 * (ff >= 164 ? Math.exp(-(ff - 164) / 4) * Math.cos((ff - 164) * 0.8) : 0); u.cal.scale.setScalar(1.08 * st);
        (u.pages as THREE.Group[]).forEach((h, k) => { const q = k < 3 ? smooth(clamp01((ff - (147 + k * 5)) / 7)) : 0; h.rotation.x = -q * 2.9; h.visible = q < 0.98; });
        void pop;
      }}
    />
  );
};
export default Isim;
