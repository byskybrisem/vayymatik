// The 13 shots of BU ŞEHİRDE S01E01 "Henüz Ölmedin". Times are seconds from the shot start (≈ narration line start − 0.1 s).
import React from "react";
import { Spec, Look, LOOK_STREET, LOOK_INDOOR, WHO, folk, front, side, contactBlob, blinkAt, kf, kf3, clamp01, smooth, lerp, hash, V3 } from "./night";
import { plaza, police, hall, station, live, MONO, SANS } from "./builders";
import { Place, FxPlace } from "../bridge/cast";

type P = { places: Place[]; fx: FxPlace[] };
const empty = (): P => ({ places: [], fx: [] });
const add = (o: P, p: Place, blob = true) => { o.places.push(p); if (blob) o.fx.push(contactBlob(p.x, p.y, p.z, p.scale ?? 0.85)); };

// ---- plaza crowd: profile figures watching the SAYAÇ ----
const CROWD: [number, number, boolean][] = [];
for (let i = 0; i < 18; i++) { const L = i % 2 === 0, x = (L ? -1 : 1) * (3.2 + hash(i, 5) * 8.5), z = -4 - hash(i, 6) * 11; CROWD.push([x, z, L]); }
const crowd = (o: P, f: number, cam: { pos: any; right: any }, expr: "neutral" | "nervous" | "shock" = "neutral", n = 18) => {
  CROWD.slice(0, n).forEach(([x, z, L], i) => {
    const bob = Math.sin(f * 0.07 + i) * 0.02;
    add(o, side(cam, folk(i), x, bob, z, { mode: "stand", expr: i % 5 === 0 ? expr : "neutral", blink: blinkAt(f, i), phase: 0 }, 0.9, !L));
  });
};

// ---------------- 1 HOOK ----------------
const hook: Spec = {
  look: LOOK_STREET, shadowR: 34,
  build: (ctx) => plaza(ctx, "list", -0.1),
  cam: ({ t, u }) => ({
    pos: kf3([[0, [0, 30, 26]], [0.5, [0, 10, 9]], [1, [0.5, 3.0, -1.5]]], u),
    look: kf3([[0, [0, 6, -22]], [1, [0, 8.6, -22]]], u),
    fov: kf([[0, 62], [0.5, 46], [1, 36]], u),
    roll: kf([[0, 0.05], [0.6, 0], [1, -0.015]], u),
  }),
  dof: ({ u }) => ({ focus: [0, 8, -22], cInf: kf([[0, 2], [0.6, 5], [1, 7]], u) }),
  cast: ({ f, u }, cam) => { const o = empty(); crowd(o, f, cam, "neutral"); return o; },
};
// ---------------- 2 SİSTEM ----------------
const sistem: Spec = {
  look: LOOK_STREET, shadowR: 34,
  build: (ctx) => plaza(ctx, "zero", 0),
  cam: ({ u }) => ({ pos: kf3([[0, [-10, 1.7, 5]], [1, [9, 2.1, 3]]], u), look: kf3([[0, [-1, 6.6, -22]], [1, [1, 7.4, -22]]], u), fov: 44 }),
  dof: () => ({ focus: [0, 7, -22], cInf: 6 }),
  cast: ({ f }, cam) => { const o = empty(); crowd(o, f, cam, "neutral"); return o; },
};
// ---------------- 3 İSİM + SAAT ----------------
const isim: Spec = {
  look: LOOK_STREET, shadowR: 30,
  build: (ctx) => plaza(ctx, "mert", -1.6),
  cam: ({ u }) => ({ pos: kf3([[0, [-12.8, 1.7, 6.5]], [0.6, [-11.2, 2.0, 3.4]], [1, [-8.8, 2.5, -2.8]]], u), look: kf3([[0, [-8.6, 1.5, 1.5]], [0.45, [-1.5, 5.5, -14]], [1, [0.5, 8.4, -22]]], u), fov: kf([[0, 40], [1, 34]], u) }),
  dof: ({ u }) => ({ focus: kf3([[0, [-8.6, 1.5, 1.5]], [0.5, [-6, 3, -4]], [1, [0, 8.4, -22]]], u), cInf: 4 }),
  cast: ({ t, f }, cam) => {
    const o = empty(); crowd(o, f, cam, "shock", 12);
    const ex = t < 1.9 ? "neutral" : t < 3.5 ? "nervous" : "shock";
    add(o, side(cam, WHO.mert, -8.3, 0, 1.5, { mode: "stand", expr: ex, blink: blinkAt(f, 91) }, 0.95, false), true);
    return o;
  },
};
// ---------------- 4 POLİS ----------------
const polisFile = { x: (t: number) => kf([[0, -4.8], [3.2, -4.8], [3.9, -2.0], [4.5, 0.2]], t), y: (t: number) => kf([[0, 1.25], [3.2, 1.35], [3.9, 1.5], [4.5, 0.93]], t), z: (t: number) => kf([[0, -8.2], [3.2, -8.0], [3.9, -5.6], [4.5, -3.9]], t) };
const polis: Spec = {
  look: LOOK_INDOOR, shadowR: 14, cardGain: () => 0.9,
  build: (ctx) => police(ctx, polisFile),
  cam: ({ u }) => ({ pos: kf3([[0, [-0.9, 1.5, 3.0]], [1, [-0.4, 1.45, 1.2]]], u), look: kf3([[0, [0.15, 1.3, -4.6]], [1, [0.15, 1.15, -4.3]]], u), fov: kf([[0, 40], [1, 34]], u) }),
  dof: ({ u }) => ({ focus: [0.2, 1.4, -5], cInf: kf([[0, 4], [1, 7]], u) }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    add(o, front(cam, WHO.sabri, 0.1, 0, -5.2, { mode: "stand", expr: t < 3.0 ? "stern" : "stern", blink: blinkAt(f, 12), look: t > 3.3 ? 0.3 : 0 }, 1.0));
    add(o, side(cam, WHO.mert, -0.95, 0, -1.9, { mode: "stand", expr: "nervous", blink: blinkAt(f, 91) }, 1.0, false));
    return o;
  },
};
// ---------------- 5 DOSYA ----------------
const dosyaFile = { x: () => 0.2, y: () => 0.93, z: () => -3.9, open: (t: number) => smooth((t - 0.5) / 0.9) };
const dosya: Spec = {
  look: LOOK_INDOOR, shadowR: 10, cardGain: () => 0.9,
  build: (ctx) => police(ctx, dosyaFile),
  cam: ({ u }) => ({ pos: kf3([[0, [0.6, 2.4, -2.6]], [1, [0.3, 1.55, -3.3]]], u), look: [0.2, 0.88, -3.9], fov: kf([[0, 38], [1, 30]], u), roll: kf([[0, 0.12], [1, 0.02]], u) }),
  dof: () => ({ focus: [0.2, 0.9, -3.9], cInf: 5 }),
  cast: ({ f }, cam) => { const o = empty(); add(o, front(cam, WHO.sabri, 0.1, 0, -5.2, { mode: "stand", expr: "stern", blink: blinkAt(f, 12) }, 1.0)); return o; },
};
// ---------------- 6 TARİH ----------------
const tarih: Spec = {
  look: LOOK_INDOOR, shadowR: 8, cardGain: () => 0.9,
  build: (ctx) => police(ctx, dosyaFile),
  cam: ({ u }) => ({ pos: kf3([[0, [0.5, 1.7, -3.2]], [1, [0.3, 1.25, -3.55]]], u), look: [0.3, 0.965, -3.94], fov: kf([[0, 34], [1, 28]], u), roll: kf([[0, -0.05], [1, 0.03]], u) }),
  dof: () => ({ focus: [0.33, 0.9, -3.95], cInf: 3 }),
  cast: () => empty(),
  overlay: ({ t }) => {
    const a = clamp01((t - 0.9) / 0.4), s = 1 + 0.35 * (1 - smooth((t - 0.9) / 0.5));
    return <div style={{ position: "absolute", left: 0, right: 0, top: "17%", textAlign: "center", opacity: a, transform: `scale(${s})`, fontFamily: MONO, fontWeight: 800, fontSize: 150, color: "#ff3b3b", textShadow: "0 0 40px #ff3b3b, 0 0 8px #000" }}>17 YIL</div>;
  },
};
// ---------------- 7 MEKTUP ----------------
const mertWalk = (t: number): V3 => [kf([[0, 0.3], [3.0, -0.15]], t), 0, kf([[0, -6.0], [3.0, -1.0]], t)];
const mektup: Spec = {
  look: LOOK_INDOOR, shadowR: 12, cardGain: () => 0.95,
  build: (ctx) => hall(ctx, {
    flicker: (t) => 1,
    letter: (t) => t < 0.1 ? null : { x: kf([[0.0, -1.35], [0.9, -1.0], [3.9, -1.0], [4.9, -0.05]], t), y: kf([[0, 0.025], [3.9, 0.025], [4.9, 1.08]], t), z: kf([[0, -1.0], [0.9, -0.9], [3.9, -0.9], [4.9, -0.7]], t), rx: kf([[0, -Math.PI / 2], [3.9, -Math.PI / 2], [4.9, -0.3]], t), ry: kf([[0, 0], [4.9, 0.2]], t) },
  }),
  cam: ({ t, u }) => ({ pos: kf3([[0, [0.9, 0.45, 0.9]], [0.5, [0.7, 1.2, 1.5]], [1, [0.3, 1.45, 1.0]]], u), look: kf3([[0, [-0.7, 0.4, -3.0]], [0.5, [-0.2, 1.0, -1.8]], [1, [-0.15, 1.2, -0.9]]], u), fov: kf([[0, 40], [1, 34]], u) }),
  dof: ({ u }) => ({ focus: kf3([[0, [0, 0.8, -4]], [0.6, [-0.3, 1.0, -1.2]], [1, [-0.4, 1.1, -0.8]]], u), cInf: 5 }),
  cast: ({ t, f }, cam) => {
    const o = empty(); const [x, y, z] = mertWalk(t); const walking = t < 3.0;
    add(o, front(cam, WHO.mert, x, y, z, { mode: walking ? "stroll" : "stand", phase: walking ? t * 0.9 : 0, expr: t < 3.0 ? "neutral" : t < 4.2 ? "nervous" : "shock", blink: blinkAt(f, 91), look: walking ? 0 : -0.3 }, 0.95));
    return o;
  },
};
// ---------------- 8 YAZI ----------------
const HAND = ["Bu döngüde de", "polise gittin.", "Aynı hatayı", "bir daha yapma."];
const handDraw = (g: CanvasRenderingContext2D, t: number) => {
  g.fillStyle = "#e9dcb9"; g.fillRect(0, 0, 640, 460);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(90,60,30,${hash(i, 3) * 0.06})`; g.fillRect(hash(i, 1) * 640, hash(i, 2) * 460, 40, 1 + hash(i, 4) * 3); }
  g.fillStyle = "rgba(60,40,20,0.1)"; g.fillRect(0, 228, 640, 3); g.fillRect(318, 0, 3, 460); // folds
  g.fillStyle = "#1c2a5c"; g.font = `italic 600 54px "DejaVu Serif", serif`; g.textBaseline = "alphabetic";
  let n = 0; const total = HAND.join("").length, shown = clamp01((t - 0.15) / 2.9) * total;
  HAND.forEach((line, li) => {
    let x = 44 + li * 3; const y = 120 + li * 96;
    for (const ch of line) { if (n++ > shown) return; g.save(); g.translate(x, y + Math.sin(n * 1.7) * 3); g.rotate((hash(n, 5) - 0.5) * 0.09); g.fillText(ch, 0, 0); g.restore(); x += g.measureText(ch).width * 1.02; }
  });
};
const yazi: Spec = {
  look: LOOK_INDOOR, shadowR: 10, cardGain: () => 0.9,
  build: (ctx) => { const r = hall(ctx, { flicker: (t) => 0.92 + 0.08 * Math.sin(t * 17) }); const L = live(ctx.root, 1.7, 1.222, 640, 460, 0, 1.4, -2.2, handDraw, 0.95); return (fr) => { r(fr); L.update(fr.t, fr.u); }; },
  cam: ({ u }) => ({ pos: kf3([[0, [0.1, 1.55, 2.5]], [1, [0.0, 1.45, 1.6]]], u), look: [0, 1.4, -2.2], fov: 36, roll: kf([[0, 0.05], [1, -0.015]], u) }),
  dof: () => ({ focus: [0, 1.45, -2.2], cInf: 3 }),
  cast: () => empty(),
};
// ---------------- 9 BİLET + TREN ----------------
const biletDraw = (g: CanvasRenderingContext2D, t: number) => {
  g.fillStyle = "#e8e0c8"; g.fillRect(0, 0, 640, 256); g.fillStyle = "#9c2a2a"; g.fillRect(0, 0, 640, 40); g.fillRect(430, 0, 6, 256);
  g.fillStyle = "#f3e9c8"; g.font = `bold 26px ${MONO}`; g.fillText("KIZILIRMAK İSTASYONU · SON TREN", 18, 28);
  g.fillStyle = "#241726"; g.font = `bold 34px ${MONO}`; g.fillText("KIZILIRMAK → ?", 24, 100); g.font = `bold 26px ${MONO}`; g.fillText("PERON 1 · TEK YÖN · BİLET 0001", 24, 146); g.fillText("KALKIŞ", 24, 206);
  const p = clamp01((t - 3.2) / 0.3), pulse = 0.85 + 0.15 * Math.sin(t * 24);
  g.fillStyle = p > 0 ? `rgba(220,40,40,${pulse})` : "#241726"; g.font = `bold 96px ${MONO}`; g.fillText("03:16", 150, 232);
  for (let i = 0; i < 180; i++) { g.fillStyle = `rgba(0,0,0,${hash(i, 8) * 0.05})`; g.fillRect(hash(i, 1) * 640, hash(i, 2) * 256, 30, 2); }
  g.fillStyle = "#241726"; for (let i = 0; i < 26; i++) g.fillRect(450 + i * 7, 90, 3 + (i % 3), 120);
};
const bilet: Spec = {
  look: LOOK_INDOOR, shadowR: 10, cardGain: () => 0.95,
  build: (ctx) => { const r = hall(ctx, { flicker: (t) => 0.95 }); const L = live(ctx.root, 0.64, 0.26, 640, 256, 0, 1.28, -1.55, biletDraw, 1.0, 0.0, 0.0, 0.05); return (fr) => { r(fr); L.update(fr.t, fr.u); }; },
  cam: ({ t, u }) => ({ pos: kf3([[0, [0.1, 1.35, 0.15]], [0.5, [0.05, 1.3, 0.1]], [0.78, [0.15, 1.45, 1.9]], [1, [0.2, 1.5, 2.1]]], u), look: kf3([[0, [0, 1.28, -1.55]], [0.5, [0, 1.28, -1.55]], [0.78, [0, 1.3, -1.5]], [1, [0, 1.32, -1.6]]], u), fov: kf([[0, 34], [0.5, 30], [0.78, 38], [1, 38]], u) }),
  dof: ({ u }) => ({ focus: u < 0.65 ? [0, 1.28, -1.55] : [0, 1.35, -2.0], cInf: 4 }),
  cast: ({ t, f }, cam) => { const o = empty(); add(o, front(cam, WHO.mert, 0, 0, -2.0, { mode: "stand", expr: t < 3.0 ? "nervous" : "shock", blink: blinkAt(f, 91), look: 0.2 }, 0.95)); return o; },
};
// ---------------- 10 KARDEŞ (çıkış) ----------------
const kardes: Spec = {
  look: LOOK_INDOOR, shadowR: 14, cardGain: () => 0.95,
  build: (ctx) => hall(ctx, { flicker: (t) => (t < 1.1 ? 1 : t < 2.6 ? 0.1 + 0.5 * (Math.sin(t * 40) > 0.3 ? 1 : 0) : 0.28), cold: (t) => 30 * smooth((t - 2.5) / 0.5), red: (t) => 0 }),
  cam: ({ u }) => ({ pos: kf3([[0, [0.55, 1.5, 2.2]], [1, [0.3, 1.55, 1.2]]], u), look: kf3([[0, [-0.1, 1.25, -4.0]], [1, [0, 1.35, -6.4]]], u), fov: kf([[0, 40], [1, 34]], u) }),
  dof: ({ u }) => ({ focus: u < 0.4 ? [-0.55, 1.2, -2.2] : [0, 1.3, -7.0], cInf: 5 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    if (t < 1.2) add(o, side(cam, WHO.mert, -0.55, 0, -2.2, { mode: "stand", expr: "nervous", blink: blinkAt(f, 91) }, 1.0, true));
    else add(o, front(cam, WHO.mert, -0.55, 0, -2.2, { mode: "stand", expr: t < 2.7 ? "nervous" : "shock", blink: Math.abs(t - 1.2) < 0.1 ? 1 : blinkAt(f, 91), look: 0.3 }, 1.0));
    if (t > 2.65) add(o, front(cam, WHO.deniz, 0.1, 0, -7.2, { mode: "stand", expr: "stern", blink: blinkAt(f, 44) }, 1.0, false, "#bfeeea"));
    return o;
  },
};
// ---------------- 11 UYARI (Deniz konuşur) ----------------
const uyari: Spec = {
  look: LOOK_INDOOR, shadowR: 12, cardGain: () => 0.95,
  build: (ctx) => hall(ctx, { flicker: () => 0.3, cold: (t) => 34, red: (t) => 70 * smooth((t - 2.8) / 1.5) }),
  cam: ({ u }) => ({ pos: kf3([[0, [0.5, 1.5, 0.4]], [1, [0.35, 1.5, -0.6]]], u), look: kf3([[0, [0, 1.4, -3.9]], [1, [0, 1.45, -3.9]]], u), fov: kf([[0, 34], [1, 25]], u) }),
  dof: () => ({ focus: [0, 1.45, -3.9], cInf: 5 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    const ex = t < 0.6 ? "stern" : t < 3.2 ? "stern" : "pained";
    add(o, front(cam, WHO.deniz, 0, 0, -3.9, { mode: "stand", expr: ex, blink: blinkAt(f, 44), look: t > 3.2 ? 0 : 0 }, 1.0, false, "#cfeff0"));
    add(o, side(cam, WHO.mert, -0.05, 0, -1.5, { mode: "stand", expr: "shock", blink: blinkAt(f, 91) }, 1.0, false));
    return o;
  },
};
// ---------------- 12 DAKİKA (istasyon) ----------------
const clockRun = (t: number) => 12 + t;
const dakika: Spec = {
  look: LOOK_STREET, shadowR: 30,
  build: (ctx) => station(ctx, { clockSec: clockRun }),
  cam: ({ u }) => ({ pos: kf3([[0, [1.4, 0.9, 7.0]], [1, [3.8, 8.5, 12]]], u), look: kf3([[0, [-1.2, 1.6, -3.2]], [1, [-2.0, 2.4, -26]]], u), fov: kf([[0, 42], [1, 50]], u) }),
  dof: ({ u }) => ({ focus: u < 0.5 ? [0, 1.5, -3.6] : [-2, 3, -25], cInf: 3 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    add(o, front(cam, WHO.mert, 0.2, 0, -3.6, { mode: "stand", expr: "nervous", blink: blinkAt(f, 91), look: 0.4 }, 0.95));
    [[2.4, -5, 0], [-2.2, -12, 1], [1.8, -17, 2]].forEach(([x, z, k], i) => add(o, front(cam, folk(i + 4), x, 0, z, { mode: "stand", expr: "neutral", blink: blinkAt(f, 60 + i) }, 0.9)));
    return o;
  },
};
// ---------------- 13 SORU + A/B ----------------
const card = (letter: string, text: string, c: string, top: string, a: number) => (
  <div style={{ position: "absolute", left: 54, right: 54, top, height: 330, borderRadius: 34, border: `7px solid ${c}`, background: "rgba(6,10,22,0.78)", boxShadow: `0 0 70px ${c}88, inset 0 0 40px ${c}33`, opacity: a, transform: `translateY(${(1 - a) * 40}px)`, display: "flex", alignItems: "center", padding: "0 40px", gap: 38 }}>
    <div style={{ fontFamily: MONO, fontWeight: 900, fontSize: 210, lineHeight: 1, color: c, textShadow: `0 0 36px ${c}` }}>{letter}</div>
    <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 82, lineHeight: 1.04, color: "#fff", letterSpacing: 1 }}>{text}</div>
  </div>
);
const final: Spec = {
  look: LOOK_STREET, shadowR: 24, cardGain: () => 0.82,
  build: (ctx) => station(ctx, { clockSec: (t) => 52 + t * 0.4 }),
  cam: ({ u }) => ({ pos: kf3([[0, [2.2, 1.9, 5.8]], [1, [1.2, 1.7, 3.4]]], u), look: kf3([[0, [-0.8, 1.8, -4]], [1, [-0.5, 1.6, -4]]], u), fov: kf([[0, 44], [1, 40]], u) }),
  dof: () => ({ focus: [0.1, 1.5, -3.6], cInf: 5 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    add(o, front(cam, WHO.mert, 0.2, 0, -3.6, { mode: "stand", expr: t < 2.8 ? "nervous" : "stern", blink: blinkAt(f, 91), look: Math.sin(t * 0.8) * 0.4 }, 0.95));
    return o;
  },
  overlay: ({ t, dur }) => {
    const s0 = dur - 3.8; if (t < s0 - 0.6) return null;
    const a = clamp01((t - s0) / 0.45), b = clamp01((t - s0 - 0.35) / 0.45), c = clamp01((t - s0 - 0.9) / 0.5);
    return <>
      <div style={{ position: "absolute", inset: 0, background: `rgba(3,6,14,${0.4 * a})` }} />
      {card("A", "TRENE BİN", "#4dffb0", "11%", a)}
      {card("B", "ŞEHİRDE KAL", "#ff5a4d", "35%", b)}
      <div style={{ position: "absolute", left: 40, right: 40, top: "57%", textAlign: "center", opacity: c, fontFamily: SANS, fontWeight: 900, fontSize: 66, color: "#ffd36b", textShadow: "0 0 24px #000, 0 4px 10px #000" }}>YORUMA A VEYA B YAZ</div>
    </>;
  },
};

export const SPECS: Record<string, Spec> = { hook, sistem, isim, polis, dosya, tarih, mektup, yazi, bilet, kardes, uyari, dakika, final };
export type { Look };
