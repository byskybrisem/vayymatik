// The 11 shots of BU ŞEHİRDE S01E02 "Ölüler Treni". Times are seconds from the shot start (≈ narration line start − 0.1 s).
import React from "react";
import * as THREE from "three";
import { Spec, LOOK_STREET, LOOK_INDOOR, WHO, front, side, contactBlob, blinkAt, kf, kf3, clamp01, smooth, hash, box, cyl, lam } from "./night";
import { hall, station, live, MONO, SANS } from "./builders";
import { ghostTrain, passengers, TX, doubleZ } from "./train";
import { Place, FxPlace } from "../bridge/cast";

type P = { places: Place[]; fx: FxPlace[] };
const empty = (): P => ({ places: [], fx: [] });
const add = (o: P, p: Place, blob = true) => { o.places.push(p); if (blob) o.fx.push(contactBlob(p.x, p.y, p.z, p.scale ?? 0.85)); };

// Mert hides against the right wall of the stairwell hall (E01 world), facing the corridor.
const HIDE: [number, number, number] = [0.95, 0, -3.7];
const siren = (t: number) => 26 + 22 * Math.sin(t * 7.5);

// ---------------- 1 HOOK: rush through the red-pulsing hall to Mert hiding ----------------
const hook: Spec = {
  look: LOOK_INDOOR, shadowR: 12, cardGain: () => 0.92,
  build: (ctx) => hall(ctx, { flicker: (t) => (Math.sin(t * 31) > 0.55 ? 0.15 : 0.85), red: siren }),
  cam: ({ u }) => ({
    pos: kf3([[0, [-0.2, 0.35, 4.6]], [0.55, [0.1, 0.7, 0.2]], [1, [0.45, 0.85, -1.7]]], u),
    look: kf3([[0, [0.2, 0.6, -6]], [1, [0.9, 0.75, -3.7]]], u),
    fov: kf([[0, 60], [0.6, 44], [1, 34]], u), roll: kf([[0, -0.09], [0.5, 0.03], [1, 0]], u),
  }),
  dof: ({ u }) => ({ focus: [0.95, 0.75, -3.7], cInf: kf([[0, 2], [1, 6]], u) }),
  cast: ({ t, f }, cam) => { const o = empty(); add(o, front(cam, WHO.mert, ...HIDE, { mode: "sit", expr: t < 1.6 ? "shock" : "nervous", blink: blinkAt(f, 91), look: Math.sin(t * 3) * 0.6 }, 0.95)); return o; },
};
// ---------------- 2 SESSİZ: the sounds stop; light steadies, Mert listens ----------------
const sessiz: Spec = {
  look: LOOK_INDOOR, shadowR: 12, cardGain: () => 0.9,
  build: (ctx) => hall(ctx, { flicker: (t) => (t < 2.1 ? (Math.sin(t * 27) > 0.6 ? 0.2 : 0.8) : 0.55), red: (t) => (t < 2.1 ? siren(t) : 0) }),
  cam: ({ u }) => ({ pos: kf3([[0, [-0.9, 1.2, -1.2]], [1, [-0.6, 0.95, -2.5]]], u), look: kf3([[0, [0.9, 0.8, -3.7]], [1, [0.95, 0.8, -3.8]]], u), fov: kf([[0, 40], [1, 33]], u) }),
  dof: () => ({ focus: [0.95, 0.8, -3.7], cInf: 5 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    const look = t < 2.1 ? 0 : t < 2.7 ? -0.8 : t < 3.2 ? 0.7 : 0;
    add(o, front(cam, WHO.mert, ...HIDE, { mode: "sit", expr: t < 2.1 ? "nervous" : "shock", blink: t > 2.1 && t < 2.2 ? 1 : blinkAt(f, 91), look }, 0.95));
    return o;
  },
};
// ---------------- 3 MESAJ: unknown number on the phone ----------------
const MSG = "Son tren kalkmadan istasyona ulaş.";
const phoneDraw = (g: CanvasRenderingContext2D, t: number) => {
  g.fillStyle = "#05070d"; g.fillRect(0, 0, 360, 640);
  const lg = g.createLinearGradient(0, 0, 0, 640); lg.addColorStop(0, "#1a2348"); lg.addColorStop(1, "#0b0f22"); g.fillStyle = lg; g.fillRect(14, 14, 332, 612);
  g.fillStyle = "#e9ecf5"; g.textAlign = "center"; g.font = `200 92px ${SANS}`; g.fillText("03:15", 180, 150);
  g.font = `600 22px ${SANS}`; g.fillStyle = "#9aa6c8"; g.fillText("Kızılırmak · Salı", 180, 186);
  const a = smooth((t - 0.85) / 0.35), y = 230 - (1 - a) * 60;
  if (a > 0) {
    g.globalAlpha = a; g.fillStyle = "rgba(235,238,248,0.95)"; g.beginPath(); g.roundRect(26, y, 308, 250, 26); g.fill();
    g.textAlign = "left"; g.fillStyle = "#c0392b"; g.beginPath(); g.arc(58, y + 36, 16, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.font = `800 20px ${SANS}`; g.fillText("?", 52, y + 43);
    g.fillStyle = "#1b1e2b"; g.font = `800 21px ${SANS}`; g.fillText("Bilinmeyen Numara", 84, y + 34);
    g.fillStyle = "#6b7086"; g.font = `500 17px ${SANS}`; g.fillText("şimdi · +90 *** *** ** **", 84, y + 56);
    const n = Math.floor(clamp01((t - 2.85) / 1.7) * MSG.length), shown = MSG.slice(0, n);
    g.fillStyle = "#111421"; g.font = `800 30px ${SANS}`;
    const words = shown.split(" "); let line = "", ly = y + 108;
    for (const w of words) { const tryL = line ? line + " " + w : w; if (g.measureText(tryL).width > 270) { g.fillText(line, 44, ly); line = w; ly += 40; } else line = tryL; }
    g.fillText(line + (n < MSG.length && Math.floor(t * 4) % 2 ? "▍" : ""), 44, ly);
    g.globalAlpha = 1;
  }
  // signal glitch when the text lands
  const gl = t > 2.85 && t < 3.15;
  if (gl) for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,60,60,${0.25 + hash(i, Math.floor(t * 30)) * 0.3})`; g.fillRect(14, hash(i, Math.floor(t * 30) + 1) * 600, 332, 3 + hash(i, 4) * 10); }
};
const PHONE: [number, number, number] = [0.72, 0.78, -3.22];
const mesaj: Spec = {
  look: LOOK_INDOOR, shadowR: 10, cardGain: () => 0.85,
  build: (ctx) => {
    const r = hall(ctx, { flicker: () => 0.4 });
    const L = live(ctx.root, 0.2, 0.356, 360, 640, PHONE[0], PHONE[1], PHONE[2], phoneDraw, 2.4, -0.5, -0.25);
    const pl = new THREE.PointLight("#9fb4ff", 0, 3, 1.6); pl.position.set(PHONE[0] + 0.05, PHONE[1] + 0.15, PHONE[2] + 0.1); ctx.root.add(pl);
    return (fr) => { r(fr); L.update(fr.t, fr.u); pl.intensity = 2.5 + 2 * smooth((fr.t - 0.85) / 0.3); };
  },
  cam: ({ u }) => ({ pos: kf3([[0, [0.36, 1.05, -2.62]], [0.6, [0.44, 0.97, -2.84]], [1, [0.2, 1.25, -2.4]]], u), look: kf3([[0, [0.72, 0.8, -3.3]], [0.6, [0.72, 0.79, -3.24]], [1, [0.85, 0.95, -3.7]]], u), fov: kf([[0, 34], [0.6, 30], [1, 38]], u), roll: kf([[0, 0.06], [1, -0.02]], u) }),
  dof: ({ u }) => ({ focus: u < 0.8 ? PHONE : [0.95, 0.95, -3.7], cInf: 6 }),
  cast: ({ t, f }, cam) => { const o = empty(); add(o, front(cam, WHO.mert, ...HIDE, { mode: "sit", expr: t < 2.9 ? "nervous" : "shock", blink: blinkAt(f, 91), look: 0.25 }, 0.95)); return o; },
};
// ---------------- shared train motion ----------------
const arrive = (t: number) => { const u = clamp01(t / 3.3); return -150 * Math.pow(1 - u, 3); }; // decelerates to a stop at t = 3.3
const DEP = 0.30, ACC = 1.25;
const depart = (t: number) => (t < DEP ? 0 : 0.5 * ACC * (t - DEP) * (t - DEP)); // t = time since "donus" shot start
const DONUS = 4.87, ANONS1 = 2.76, ANONS2 = 3.31;
const clock = (s0: number) => (t: number) => s0 + t;
// ---------------- 4 TREN: Mert runs onto the platform, the train comes out of the dark ----------------
const tren: Spec = {
  look: LOOK_STREET, shadowR: 30,
  build: (ctx) => { const s = station(ctx, { clockSec: clock(58.8), train: false }); const tr = ghostTrain(ctx, arrive); return (fr) => { s(fr); tr(fr); }; },
  cam: ({ u }) => ({ pos: kf3([[0, [0.6, 1.1, 15.5]], [1, [-1.4, 1.35, 13.2]]], u), look: kf3([[0, [-2.5, 1.3, -20]], [1, [-5.0, 1.3, -10]]], u), fov: kf([[0, 50], [1, 42]], u), roll: kf([[0, 0.03], [1, 0]], u) }),
  dof: ({ u }) => ({ focus: [-1.0, 1.4, 9.0], cInf: 4 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    const run = t < 1.5, x = kf([[0, 2.6], [1.5, -1.0]], t), z = kf([[0, 12.5], [1.5, 9.0]], t);
    if (run) add(o, side(cam, WHO.mert, x, 0, z, { mode: "march", phase: t * 2.6, expr: "nervous", blink: blinkAt(f, 91), stride: 1.1 }, 0.95, true));
    else add(o, side(cam, WHO.mert, -1.0, 0, 9.0, { mode: "stand", expr: t < 2.4 ? "nervous" : "shock", blink: blinkAt(f, 91) }, 0.95, true));
    return o;
  },
};
// ---------------- 5 YOLCULAR: dolly along the frozen passengers ----------------
const yolcular: Spec = {
  look: LOOK_STREET, shadowR: 24, cardGain: () => 0.88,
  build: (ctx) => { const s = station(ctx, { clockSec: clock(63), train: false }); const tr = ghostTrain(ctx, () => 0, { lights: (t) => (Math.sin(t * 23) > 0.85 ? 0.55 : 1) }); return (fr) => { s(fr); tr(fr); }; },
  cam: ({ u }) => ({ pos: kf3([[0, [-2.4, 1.55, -1.5]], [1, [-2.6, 1.6, -12.5]]], u), look: kf3([[0, [TX, 1.45, -5.5]], [1, [TX, 1.45, -16.5]]], u), fov: 40 }),
  dof: ({ u }) => ({ focus: [TX, 1.5, kf([[0, -5.5], [1, -16.5]], u)], cInf: 5 }),
  cast: ({ t, f }, cam) => { const o = empty(); passengers(o.places, cam, t, f, 0, false); return o; },
};
// ---------------- 6 YÜZ: push past Mert into the window with his own face ----------------
const MERT_P: [number, number, number] = [-3.2, 0, doubleZ + 1.6];
const yuz: Spec = {
  look: LOOK_STREET, shadowR: 20, cardGain: () => 0.88,
  build: (ctx) => { const s = station(ctx, { clockSec: clock(66.5), train: false }); const tr = ghostTrain(ctx, () => 0); return (fr) => { s(fr); tr(fr); }; },
  cam: ({ u }) => ({
    pos: kf3([[0, [-0.6, 1.75, doubleZ + 4.4]], [0.55, [-2.6, 1.65, doubleZ + 2.0]], [1, [-4.05, 1.58, doubleZ + 0.75]]], u),
    look: kf3([[0, [TX, 1.5, doubleZ - 0.6]], [1, [TX - 0.2, 1.56, doubleZ]]], u), fov: kf([[0, 44], [0.6, 34], [1, 22]], u),
  }),
  dof: ({ u }) => ({ focus: u < 0.35 ? [MERT_P[0], 1.5, MERT_P[2]] : [TX - 0.2, 1.55, doubleZ], cInf: 5 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    passengers(o.places, cam, t, f, 0, false, { doubleExpr: t > 2.6 ? "smile_closed" : "neutral" });
    add(o, side(cam, WHO.mert, ...MERT_P, { mode: "stand", expr: t < 2.2 ? "nervous" : "shock", blink: blinkAt(f, 91) }, 0.95, true));
    return o;
  },
};
// ---------------- 7 BİNMEDİ: Mert backs away from the open train ----------------
const binmedi: Spec = {
  look: LOOK_STREET, shadowR: 20, cardGain: () => 0.9,
  build: (ctx) => { const s = station(ctx, { clockSec: clock(70.3), train: false }); const tr = ghostTrain(ctx, () => 0); return (fr) => { s(fr); tr(fr); }; },
  cam: ({ u }) => ({ pos: kf3([[0, [-4.3, 1.45, doubleZ + 0.3]], [1, [-4.4, 1.35, doubleZ + 0.1]]], u), look: kf3([[0, [-2.6, 1.35, doubleZ + 1.6]], [1, [-1.6, 1.3, doubleZ + 1.9]]], u), fov: kf([[0, 38], [1, 44]], u) }),
  dof: ({ t }) => ({ focus: [kf([[0, -3.0], [1.5, -1.9]], t), 1.4, doubleZ + 1.7], cInf: 4 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    const x = kf([[0, -3.1], [0.3, -3.0], [1.5, -1.9]], t);
    add(o, front(cam, WHO.mert, x, 0, doubleZ + 1.7, { mode: t > 0.3 ? "stroll" : "stand", phase: t * 1.4, expr: "shock", blink: blinkAt(f, 91), look: 0.2 }, 0.95));
    return o;
  },
};
// ---------------- 8 DÖNÜŞ: the train starts, every head turns to Mert at once ----------------
const TURN = 3.05;
const donus: Spec = {
  look: LOOK_STREET, shadowR: 26, cardGain: () => 0.9,
  build: (ctx) => { const s = station(ctx, { clockSec: clock(72), train: false }); const tr = ghostTrain(ctx, depart, { lights: (t) => (t > TURN && t < TURN + 0.12 ? 0.2 : 1) }); return (fr) => { s(fr); tr(fr); }; },
  cam: ({ t, u }) => {
    const shake = t > TURN && t < TURN + 0.4 ? 0.04 * Math.sin(t * 90) * (1 - (t - TURN) / 0.4) : 0;
    return { pos: kf3([[0, [1.6, 1.7, doubleZ + 6.5]], [TURN / DONUS, [0.6, 1.6, doubleZ + 5.0]], [1, [0.2, 1.55, doubleZ + 4.4]]], u).map((v, i) => v + (i === 1 ? shake : 0)) as [number, number, number],
      look: kf3([[0, [TX, 1.4, doubleZ - 3]], [1, [TX, 1.5, doubleZ + 1]]], u), fov: kf([[0, 50], [TURN / DONUS, 46], [(TURN + 0.25) / DONUS, 34], [1, 32]], u) };
  },
  dof: () => ({ focus: [TX, 1.5, doubleZ + 2], cInf: 4 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    const turned = t >= TURN, snap = Math.round(TURN * 30);
    passengers(o.places, cam, t, f, depart(t), turned, { snap, doubleExpr: turned ? "stern" : "neutral" });
    add(o, side(cam, WHO.mert, -1.7, 0, doubleZ + 2.2, { mode: "stand", expr: turned ? "shock" : "nervous", blink: blinkAt(f, 91) }, 0.95, true));
    return o;
  },
};
// ---------------- 9 ANONS: the horn speaker behind him ----------------
const SPK: [number, number, number] = [2.95, 3.55, -14];
const speaker = (R: THREE.Object3D) => {
  const m = lam("#3c4256");
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 16, 1, true), new THREE.MeshLambertMaterial({ color: "#545b72", side: THREE.DoubleSide }));
  cone.position.set(SPK[0] - 0.3, SPK[1], SPK[2]); cone.rotation.z = -Math.PI / 2; R.add(cone);
  cyl(R, m, SPK[0], SPK[1] - 0.05, SPK[2], 0.12, 0.3, 10);
  box(R, m, SPK[0] + 0.12, SPK[1] - 0.2, SPK[2], 0.12, 0.5, 0.12);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.6, 0.4) })); led.position.set(SPK[0] - 0.05, SPK[1] + 0.22, SPK[2] + 0.1); R.add(led);
  return led;
};
const anons1: Spec = {
  look: LOOK_STREET, shadowR: 26,
  build: (ctx) => { const s = station(ctx, { clockSec: clock(77), train: false }); const tr = ghostTrain(ctx, (t) => depart(DONUS + t)); const led = speaker(ctx.root); return (fr) => { s(fr); tr(fr); led.visible = Math.floor(fr.t * 4) % 2 === 0 || fr.t > 1.6; }; },
  cam: ({ u }) => ({ pos: kf3([[0, [3.5, 3.95, -12.7]], [1, [3.3, 3.75, -12.3]]], u), look: kf3([[0, [-1.6, 1.4, -15.5]], [1, [-1.8, 1.2, -16.0]]], u), fov: kf([[0, 42], [1, 36]], u) }),
  dof: ({ u }) => ({ focus: u < 0.3 ? SPK : [-1.7, 1.3, -15.8], cInf: 4 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    if (t < 1.3) add(o, side(cam, WHO.mert, -1.7, 0, -15.8, { mode: "stand", expr: "shock", blink: blinkAt(f, 91) }, 0.95, true));
    else add(o, front(cam, WHO.mert, -1.7, 0, -15.8, { mode: "stand", expr: "nervous", blink: Math.abs(t - 1.3) < 0.07 ? 1 : blinkAt(f, 91), look: 0.5 }, 0.95));
    return o;
  },
};
// Lost-signal static: moving red/white bars (never a pure black frame).
const noise = (f: number, n = 7) => <>{Array.from({ length: n }, (_, i) => {
  const r = hash(f * 7 + i, 1), h = 6 + hash(f * 7 + i, 2) * 34;
  return <div key={i} style={{ position: "absolute", left: `${-10 + hash(f * 7 + i, 3) * 20}%`, width: "120%", top: `${r * 100}%`, height: h, background: i % 3 ? "rgba(255,70,60,0.45)" : "rgba(220,230,255,0.28)" }} />;
})}</>;
// ---------------- 10 "Mert… sen zaten bu trendesin." then the signal dies ----------------
const anons2: Spec = {
  look: LOOK_STREET, shadowR: 18, cardGain: ({ t }) => 0.9 * (1 - 0.7 * smooth((t - 2.0) / 0.6)),
  build: (ctx) => { const s = station(ctx, { clockSec: clock(80), train: false }); const tr = ghostTrain(ctx, (t) => depart(DONUS + ANONS1 + t)); speaker(ctx.root); return (fr) => { s(fr); tr(fr); }; },
  cam: ({ t, u }) => {
    const j = t > 1.6 && t < 2.5 ? 0.012 * Math.sin(t * 70) : 0;
    return { pos: kf3([[0, [-0.3, 1.62, -13.6]], [1, [-1.0, 1.58, -14.7]]], u).map((v, i) => v + (i === 0 ? j : 0)) as [number, number, number], look: [-1.7, 1.5, -15.8], fov: kf([[0, 34], [1, 24]], u), roll: kf([[0, 0], [1, 0.06]], u) };
  },
  dof: () => ({ focus: [-1.7, 1.5, -15.8], cInf: 6 }),
  cast: ({ t, f }, cam) => { const o = empty(); add(o, front(cam, WHO.mert, -1.7, 0, -15.8, { mode: "stand", expr: t < 1.5 ? "nervous" : "shock", blink: blinkAt(f, 91), look: t < 1.5 ? 0.5 : 0 }, 0.95)); return o; },
  overlay: ({ t }) => {
    const k = 0.82 * smooth((t - 2.25) / 0.45), g = t > 1.6 && t < 2.3 ? Math.floor(t * 30) % 3 : -1;
    return <>
      {g >= 0 ? <div style={{ position: "absolute", left: 0, right: 0, top: `${20 + g * 23}%`, height: 26 + g * 8, background: "rgba(255,40,40,0.22)", mixBlendMode: "screen" }} /> : null}
      <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${k})` }} />
      {t > 2.3 ? noise(Math.floor(t * 30)) : null}
    </>;
  },
};
// ---------------- 11 KARAR: black, the tail lights vanish, A / B ----------------
const card = (letter: string, text: string, c: string, top: string, a: number, pulse: number, dx = 0, dy = 0) => (
  <div style={{ position: "absolute", left: 54, right: 54, top, height: 300, borderRadius: 34, border: `7px solid ${c}`, background: "rgba(6,10,22,0.82)", boxShadow: `0 0 ${50 + 40 * pulse}px ${c}88, inset 0 0 40px ${c}33`, opacity: a, transform: `translate(${dx}px, ${(1 - a) * 40 + dy}px)`, display: "flex", alignItems: "center", padding: "0 36px", gap: 32 }}>
    <div style={{ fontFamily: MONO, fontWeight: 900, fontSize: 190, lineHeight: 1, color: c, textShadow: `0 0 ${24 + 24 * pulse}px ${c}` }}>{letter}</div>
    <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 70, lineHeight: 1.05, color: "#fff", letterSpacing: 1 }}>{text}</div>
  </div>
);
const karar: Spec = {
  look: LOOK_STREET, shadowR: 18, cardGain: () => 0.3,
  build: (ctx) => { const s = station(ctx, { clockSec: clock(83), train: false }); const tr = ghostTrain(ctx, (t) => depart(DONUS + ANONS1 + ANONS2 + t)); return (fr) => { s(fr); tr(fr); }; },
  cam: ({ u }) => ({ pos: kf3([[0, [-3.0, 1.4, -10]], [1, [-3.4, 1.3, -8]]], u), look: kf3([[0, [TX, 1.0, 40]], [1, [TX, 1.0, 60]]], u), fov: kf([[0, 40], [1, 30]], u) }),
  dof: () => ({ focus: [TX, 1.0, 60], cInf: 3 }),
  cast: () => empty(),
  overlay: ({ t }) => {
    // Cards fade in fast out of the static, then float (A/B in opposite phase); at 5.0 s the signal glitches once more.
    const f = Math.floor(t * 30), a = clamp01(t / 0.25), b = clamp01((t - 1.25) / 0.4), c = clamp01((t - 2.7) / 0.45), p = 0.5 + 0.5 * Math.sin(t * 4.2);
    const gl = t >= 5.0 && t < 5.3, jx = gl ? (hash(f, 4) - 0.5) * 60 : 0;
    const fa = 14 * Math.sin(t * 1.9), fb = -14 * Math.sin(t * 1.9 + 0.6), cs = 1 + 0.04 * Math.sin(t * 5.2);
    return <>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.86)" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: "14.5%", textAlign: "center", opacity: a * (0.75 + 0.25 * Math.sin(t * 9)), fontFamily: SANS, fontWeight: 900, fontSize: 46, letterSpacing: 6, color: "#9fb3d8" }}>BÖLÜM 3 · KARAR SENİN</div>
      {card("A", "TRENİN PEŞİNDEN GİT", "#4dffb0", "18.5%", a, p, jx, fa)}
      {card("B", "GÜVENLİK ODASINA GİR", "#ff5a4d", "35.5%", b, 1 - p, -jx, fb)}
      <div style={{ position: "absolute", left: 40, right: 40, top: "52.5%", textAlign: "center", opacity: c, transform: `scale(${cs})`, fontFamily: SANS, fontWeight: 900, fontSize: 66, color: "#ffd36b", textShadow: "0 0 24px #000, 0 4px 10px #000" }}>YORUMA A VEYA B YAZ</div>
      {t < 0.3 || gl ? noise(f, t < 0.3 ? 7 : 5) : null}
    </>;
  },
};

// ---------------- 12 LOOP: the hook's opening run backwards, so the last frame is the first frame ----------------
const HOOK_DUR = 3.03, LOOP_LAST = 11 / 30;
const back = <T extends { t: number; u: number }>(fr: T): T => { const t = Math.max(0, LOOP_LAST - fr.t); return { ...fr, t, u: t / HOOK_DUR, f: Math.round(t * 30) } as T; };
const loop: Spec = {
  ...hook,
  build: (ctx) => { const up = hook.build(ctx); return (fr) => up?.(back(fr)); },
  cam: (fr) => hook.cam(back(fr)),
  dof: (fr) => hook.dof!(back(fr)),
  cast: (fr, cam) => hook.cast(back(fr), cam),
  cardGain: (fr) => hook.cardGain!(back(fr)),
};

export const SPECS: Record<string, Spec> = { hook, sessiz, mesaj, tren, yolcular, yuz, binmedi, donus, anons1, anons2, karar, loop };
