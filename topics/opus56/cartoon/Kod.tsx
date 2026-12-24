// Scene 4 "Kod": two towers built from lines of code, heights proportional to the published FrontierCode 2.0 (Main) scores,
// both on the same zero line: 47.3 % (Opus 5.5) and 57.6 % (Opus 5.6). Local: kodlama 24, testinde 37, selefini 62, on puan 80-87, geride 95, birakti 105.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_DAY, NOINK, ToonShot, V3, camAt, clamp01, kick, lerp, smooth } from "./lib/post";
import { box, buildConfetti, buildCursor, buildTrail, canvasTex, easeInCubic, easeOutBack, glow, hash, keyLight, label, paint, pop, popLetters, shadowed, text3d } from "./lib/kit";

const U = 0.058, ROW = 3.2, OLD = 47.3, NEW = 57.6;      // world units per percent, percent per row
const TOK = ["#ff7a45", "#ffc24b", "#5cc8c2", "#f2708f", "#8fb7ff", "#b79cf5"];
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-2.6, 0.8, 9.2], look: [0, 0.8, 0], fov: 42, roll: -4 } },
  { f: 40, cam: { pos: [-1.6, 2.0, 13.8], look: [0.1, 1.05, 0], fov: 42, roll: -1 } },
  { f: 60, cam: { pos: [0.6, 2.2, 13.6], look: [0.15, 1.05, 0], fov: 42, roll: 1 } },
  { f: 86, cam: { pos: [2.2, 3.2, 13.7], look: [0.15, 1.1, 0], fov: 42, roll: 2 } },
  { f: 134, cam: { pos: [1.0, 2.6, 14.4], look: [0.12, 1.05, 0], fov: 42, roll: 0 } },
];
type Row = { pct: number; h: number; y: number; t: number };
const rows = (total: number, time: (i: number, n: number) => number): Row[] => {
  const n = Math.ceil(total / ROW), out: Row[] = [];
  for (let i = 0; i < n; i++) { const a = i * ROW, h = Math.min(ROW, total - a); out.push({ pct: a + h, h: h * U, y: (a + h / 2) * U, t: time(i, n) }); }
  return out;
};
const nOld = Math.ceil(OLD / ROW);
const A = rows(OLD, (i) => 6 + i * 3.4), B = rows(NEW, (i) => (i < nOld - 1 ? 7.5 + i * 3.4 : 64 + (i - nOld + 1) * 6));
const X = 1.32;
const hop = (f: number): THREE.Vector3 => {
  let k = 0; while (k < B.length - 1 && f > B[k].t) k++;
  const a = k ? B[k - 1] : null, t = smooth(clamp01((f - (a ? a.t : 0)) / Math.max(1, B[k].t - (a ? a.t : 0))));
  const p = new THREE.Vector3(X + 0.55, lerp(a ? a.y : 3, B[k].y, t) - 0.05, 1.35);
  const out = smooth((f - B[B.length - 1].t - 3) / 14); p.lerp(new THREE.Vector3(X + 0.62, NEW * U - 1.3, 1.5), out); p.y += 0.1 * Math.sin(f * 0.15) * out;
  return p;
};
const tr = (v: number) => "%" + v.toFixed(1).replace(".", ",");

const Kod: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f), s = kick(f, 87, 0.12, 8);
  const cam = { ...c, pos: [c.pos[0] + s, c.pos[1] + s, c.pos[2]] as V3 };
  return (
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#ffe9c9" grade={GRADE_DAY} shadows lens={false} bloom={{ threshold: 1.05, intensity: 0.4 }}
      build={(scene) => {
        const g = new THREE.Group();
        const paper = canvasTex(1024, 1024, (q, w, h) => {
          q.fillStyle = "#ffe6c0"; q.fillRect(0, 0, w, h);
          for (let i = 0; i < 24; i++) { let x = 30 + 40 * Math.floor(hash(i, 1) * 4); for (let k = 0; k < 6 && x < w - 120; k++) { const l = 40 + 150 * hash(i, 5 + k); q.fillStyle = hash(i, 20 + k) > 0.5 ? "#ffdba6" : "#ffd59a"; q.beginPath(); q.roundRect(x, 12 + (i * h) / 24, l, 20, 10); q.fill(); x += l + 18; } }
        });
        paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.repeat.set(5, 5);
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), glow("#ffffff", 0.95, { map: paper })); wall.position.set(0, 6, -5);
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(50, 26), paint("#ffb766")); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.15; floor.receiveShadow = true;
        // shared zero line
        const base = box(6.0, 0.14, 2.2, paint("#3a2550"), 0, -0.07, 0, 0.04);
        const tower = (rs: Row[], x: number, dark: string, seed: number) => rs.map((r, i) => {
          const q = new THREE.Group(); q.add(box(2.05, r.h * 0.97, 1.25, paint(dark), 0, 0, 0, Math.min(0.05, r.h * 0.3)));
          let px = -0.88 + 0.16 * Math.floor(hash(i, seed) * 3), k = 0;
          while (px < 0.7 && k < 4) { const l = Math.min(0.86 - px, 0.22 + 0.5 * hash(i, seed + 3 + k)); if (l > 0.12) { const m = TOK[Math.floor(hash(i, seed + 9 + k) * TOK.length)]; q.add(box(l, r.h * 0.42, 0.08, paint(m, { emissive: m, ei: 0.2 }), px + l / 2, 0, 0.63, Math.min(0.03, r.h * 0.15))); } px += l + 0.09; k++; }
          q.userData = { r, x }; g.add(q); return shadowed(q);
        });
        const a = tower(A, -X, "#8d86a5", 1), b = tower(B, X, "#3a2550", 40);
        const ink = paint("#3a2550"), clay = paint("#e0663a", { emissive: "#e0663a", ei: 0.2 }), cream = paint("#fffaf2", { emissive: "#ffffff", ei: 0.1 });
        const t1 = text3d("FrontierCode 2.0", 0.62, 0.16, ink, clay); t1.position.set(0.1, 4.95, -0.4);
        const na = text3d("Opus 5.5", 0.5, 0.12, cream, paint("#6d6679")), nb = text3d("Opus 5.6", 0.5, 0.12, cream, clay);
        const plA = box(2.3, 0.62, 0.14, paint("#6d6679"), 0, 0, -0.08, 0.06), plB = box(2.3, 0.62, 0.14, paint("#e0663a"), 0, 0, -0.08, 0.06);
        const sA = new THREE.Group(), sB = new THREE.Group(); sA.add(plA, na); sB.add(plB, nb); sA.position.set(-X, 0.42, 1.05); sB.position.set(X, 0.42, 1.05);
        // counters: one label per 0.1 would be wasteful, so the running number is redrawn on a canvas
        const counter = (col: string) => { const cv = document.createElement("canvas"); cv.width = 640; cv.height = 220; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.825), glow("#ffffff", 1, { map: t, transparent: true })); m.userData = { cv, t, col }; m.renderOrder = 6; m.layers.set(NOINK); return m; };
        const cA = counter("#6d6679"), cB = counter("#d9481c");
        const plus = text3d("+10,3", 0.92, 0.24, paint("#ffc24b", { emissive: "#ffb020", ei: 0.3 }), paint("#c4632a")), puan = label("PUAN", 0.42, "#3a2550", { weight: 900 });
        const bracket = new THREE.Group(), bm = paint("#e0663a", { emissive: "#e0663a", ei: 0.4 });
        bracket.add(box(0.09, 1, 0.09, bm), box(0.34, 0.09, 0.09, bm), box(0.34, 0.09, 0.09, bm));
        const dash = new THREE.Group(); for (let i = 0; i < 12; i++) dash.add(box(0.13, 0.05, 0.05, bm, -0.35 - i * 0.22 + 0.25, 0, 0));
        const cur = buildCursor(), trail = buildTrail(12, "#ff9a4d", 0.1), conf = buildConfetti(70, 0.15);
        shadowed(t1, false, false); shadowed(sA); shadowed(sB); shadowed(plus, false, false);
        g.add(wall, floor, shadowed(base), t1, sA, sB, cA, cB, plus, puan, bracket, dash, cur, trail, conf, keyLight("#fff3dc", 2.5, [-5, 9, 9], [0, 2.4, 0], 7), new THREE.HemisphereLight("#fff6e6", "#d98f5a", 1.35));
        g.userData = { a, b, t1, sA, sB, cA, cB, plus, puan, bracket, dash, cur, trail, conf };
        scene.add(g); return g;
      }}
      update={(root, ff) => {
        const u = root.userData;
        popLetters(u.t1, ff, 14, 0.8, 10, 0.6);
        for (const [m, t] of [[u.sA, 2], [u.sB, 4]] as [THREE.Object3D, number][]) { const k = pop(ff, t, 10); m.visible = k > 0; m.scale.setScalar(Math.max(0.01, k)); }
        const top = (rs: Row[]) => { let v = 0; for (const r of rs) { const e = clamp01((ff - r.t + 1) / 3); v = lerp(v, r.pct, e); } return v; };
        for (const list of [u.a, u.b] as THREE.Group[][]) list.forEach((m, i) => {
          const r = m.userData.r as Row, k = clamp01((ff - (r.t - 7)) / 7), q = ff - r.t, sq = q >= 0 ? Math.exp(-q / 2.6) * Math.cos(q * 1.1) : 0;
          m.visible = k > 0; m.position.set(m.userData.x + (1 - k) * (hash(i, 3) - 0.5) * 1.6, r.y + 4.2 * (1 - easeInCubic(k)), (1 - k) * 1.2); m.rotation.set((1 - k) * 0.6, (1 - k) * (hash(i, 4) - 0.5) * 2.4, (1 - k) * (hash(i, 5) - 0.5));
          m.scale.set(1 + 0.05 * sq, 1 - 0.18 * sq, 1 + 0.05 * sq);
        });
        for (const [m, rs, x] of [[u.cA, A, -X], [u.cB, B, X]] as [THREE.Mesh, Row[], number][]) {
          const v = top(rs), { cv, t, col } = m.userData, q = (cv as HTMLCanvasElement).getContext("2d")!; q.clearRect(0, 0, 640, 220);
          q.font = "900 176px 'Inter Display', Inter"; q.textAlign = "center"; q.textBaseline = "middle"; q.lineJoin = "round"; q.lineWidth = 26; q.strokeStyle = "#fffaf2"; q.strokeText(tr(v), 320, 116); q.fillStyle = col; q.fillText(tr(v), 320, 116); (t as THREE.Texture).needsUpdate = true;
          m.visible = v > 3; m.position.set(x, v * U + 0.5, 0.8); const e = rs === B && ff > 94 ? 1 + 0.12 * Math.exp(-(ff - 94) / 4) : 1; m.scale.setScalar(e);
        }
        // difference marker, exact heights
        const k = pop(ff, 85, 9), yo = OLD * U, yn = NEW * U; u.bracket.visible = u.dash.visible = ff >= 85; u.bracket.position.set(0, (yo + yn) / 2, 0.7);
        const [v, h1, h2] = u.bracket.children as THREE.Mesh[]; v.scale.y = Math.max(0.01, (yn - yo) * k); h1.position.set(0.12, ((yn - yo) / 2) * k, 0); h2.position.set(0.12, (-(yn - yo) / 2) * k, 0); u.dash.position.set(0.1, yo, 0.7); u.dash.visible = false;
        popLetters(u.plus, ff, 80, 1.2, 10, 0.6); u.plus.scale.setScalar(0.86); u.plus.position.set(X - 0.02, yn * 0.5, 1.35); u.plus.rotation.y = 0.12 * Math.sin(ff * 0.1);
        u.puan.visible = false;
        const p = hop(ff); p.y = lerp(p.y, yn + 0.1, smooth((ff - 86) / 10)); p.x += 0.12 * smooth((ff - 86) / 10); const d = hop(ff + 0.7).sub(hop(ff - 0.7)), tap = B.reduce((z, r) => z + (ff >= r.t ? Math.exp(-(ff - r.t) / 2) : 0), 0);
        u.cur.position.copy(p); u.cur.scale.set(1.15, 1.15 * (1 - 0.2 * Math.min(1, tap)), 1.15); u.cur.rotation.set(0.1 - d.y * 0.2, -0.25, 0.12); u.trail.pose(ff, hop, 0.55, ff < 100);
        u.conf.burst(ff, B[B.length - 1].t, [X, yn + 0.2, 0.6], 8, [1, 1, 0.7], 6);
        void easeOutBack;
      }}
    />
  );
};
export default Kod;
