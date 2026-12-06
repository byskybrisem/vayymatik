// The 11 shots (+ loop) of BU ŞEHİRDE S01E03 — published as "Bölüm 4": Güvenlik Odası.
// Times are seconds from the shot start (≈ narration line start − 0.1 s). Shot starts (absolute, s):
// hook 0 · baglam 4.08 · kameralar 9.47 · sarma 13.25 · kayit 16.84 · oynat 19.91 · nefes 22.33 · ses 27.22 · saat 30.64 · don 34.93 · karar 38.16
import React from "react";
import * as THREE from "three";
import { Spec, LOOK_STREET, WHO, front, side, contactBlob, blinkAt, kf, kf3, clamp01, smooth, hash, box, cyl, lam, glow, V3 } from "./night";
import { station, live, MONO, SANS } from "./builders";
import { room, LOOK_ROOM, CHAIR, PLAY, LCD, CLOCK, SPEAKER, MIC, MAINMON, DECK, tileCenter, stamp } from "./room";
import { Place, FxPlace } from "../bridge/cast";

type P = { places: Place[]; fx: FxPlace[] };
const empty = (): P => ({ places: [], fx: [] });
const add = (o: P, p: Place, blob = true) => { o.places.push(p); if (blob) o.fx.push(contactBlob(p.x, p.y, p.z, p.scale ?? 0.85)); };

// room clock: 03:16:21 at the hook, so the "saat" shot sits seconds before 03:17 and the decision crosses it.
const ABS = { hook: 0, baglam: 4.079, kameralar: 9.473, sarma: 13.247, kayit: 16.836, oynat: 19.905, nefes: 22.325, ses: 27.216, saat: 30.637, don: 34.927, karar: 38.161 };
const roomSec = (shot: keyof typeof ABS) => (t: number) => 21 + ABS[shot] + t;
const SEAT: V3 = [CHAIR[0], 0.3, CHAIR[2] + 0.05];

// ---------------- CCTV look (KAM 21) as an overlay on a real 3D render ----------------
const noise = (f: number, n = 7) => <>{Array.from({ length: n }, (_, i) => {
  const r = hash(f * 7 + i, 1), h = 6 + hash(f * 7 + i, 2) * 34;
  return <div key={i} style={{ position: "absolute", left: `${-10 + hash(f * 7 + i, 3) * 20}%`, width: "120%", top: `${r * 100}%`, height: h, background: i % 3 ? "rgba(255,70,60,0.42)" : "rgba(220,230,255,0.3)" }} />;
})}</>;
const cctv = (t: number, sec: number, k = 1) => (
  <div style={{ position: "absolute", inset: 0, opacity: k }}>
    <div style={{ position: "absolute", inset: 0, background: "#7f8a7f", mixBlendMode: "saturation", opacity: 0.72 }} />
    <div style={{ position: "absolute", inset: 0, background: "rgba(60,110,90,0.16)", mixBlendMode: "screen" }} />
    <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 2px, rgba(0,0,0,0) 2px, rgba(0,0,0,0) 5px)" }} />
    <div style={{ position: "absolute", left: 0, right: 0, top: `${(t * 23) % 100}%`, height: 46, background: "rgba(255,255,255,0.05)" }} />
    <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.6) 100%)" }} />
    {[[40, 200, "0 0"], [1040, 200, "180deg"], [40, 1500, "-90deg"], [1040, 1500, "90deg"]].map(([x, y], i) => (
      <div key={i} style={{ position: "absolute", left: (x as number) - (i % 2 ? 70 : 0), top: y as number, width: 70, height: 70, borderTop: i < 2 ? "6px solid rgba(235,240,245,0.85)" : undefined, borderBottom: i >= 2 ? "6px solid rgba(235,240,245,0.85)" : undefined, borderLeft: i % 2 === 0 ? "6px solid rgba(235,240,245,0.85)" : undefined, borderRight: i % 2 ? "6px solid rgba(235,240,245,0.85)" : undefined }} />
    ))}
    <div style={{ position: "absolute", left: 70, top: 222, fontFamily: MONO, fontWeight: 700, fontSize: 40, color: "#eef3f6", textShadow: "0 2px 6px #000" }}>
      <span style={{ color: "#ff3b3b", opacity: Math.floor(t * 2) % 2 ? 0.25 : 1 }}>●</span> REC · KAM 21
    </div>
    <div style={{ position: "absolute", left: 70, top: 274, fontFamily: MONO, fontWeight: 700, fontSize: 30, color: "#c8d2da", textShadow: "0 2px 6px #000" }}>GÜVENLİK ODASI</div>
    <div style={{ position: "absolute", right: 70, top: 1450, fontFamily: MONO, fontWeight: 700, fontSize: 44, color: "#eef3f6", textShadow: "0 2px 6px #000" }}>{stamp(sec)}</div>
  </div>
);
/** ceiling corner camera (the real KAM 21 position) */
const CCTV_POS: V3 = [-3.5, 2.95, 1.0];

// ---------------- 1 HOOK: an empty chair still spinning… then the monitor: Mert is sitting in it ----------------
const CUT = 1.62;
/** chair yaw that turns the seat toward the ceiling camera (KAM 21) */
const FACE_CAM = Math.PI - 0.607;
const hook: Spec = {
  look: LOOK_ROOM, shadowR: 10, cardGain: () => 0.92,
  build: (ctx) => room(ctx, {
    chairYaw: (t) => (t < CUT ? -2.6 * Math.exp(-1.5 * t) : FACE_CAM), feedSeated: () => true, wallSec: (t) => 44 + t, clockSec: roomSec("hook"),
    red: (t) => 0.5 + 0.5 * Math.sin(t * 7), flicker: (t) => (t < 0.45 ? (Math.sin(t * 60) > 0 ? 1 : 0.2) : Math.sin(t * 23) > 0.9 ? 0.4 : 1),
  }),
  cam: ({ t }) => t < CUT
    ? { pos: kf3([[0, [1.7, 1.6, 0.9]], [CUT, [-0.55, 1.62, -3.35]]], t), look: kf3([[0, [0.1, 0.75, -4.1]], [CUT, [MAINMON[0], MAINMON[1] - 0.05, MAINMON[2]]]], t), fov: kf([[0, 60], [CUT, 38]], t), roll: kf([[0, -0.07], [CUT, 0.02]], t) }
    : { pos: kf3([[CUT, CCTV_POS], [4.1, [-3.25, 2.85, 0.55]]], t), look: kf3([[CUT, [0.0, 0.75, -4.0]], [4.1, [0.0, 0.8, -4.05]]], t), fov: kf([[CUT, 56], [4.1, 44]], t) },
  dof: ({ t }) => ({ focus: t < CUT ? [CHAIR[0], 0.7, CHAIR[2]] : [SEAT[0], 0.9, SEAT[2]], cInf: t < CUT ? 3 : 1.2 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    if (t >= CUT) add(o, front(cam, WHO.mert, ...SEAT, { mode: "sit", expr: "neutral", blink: blinkAt(f, 91), look: 0.55, facing: 1 }, 0.95), false);
    return o;
  },
  overlay: ({ t }) => t < CUT ? (t > CUT - 0.07 ? <>{noise(Math.floor(t * 30), 9)}</> : null) : <>
    {cctv(t, 21 + t)}
    {t < CUT + 0.12 ? <><div style={{ position: "absolute", inset: 0, background: "rgba(255,255,255,0.22)" }} />{noise(Math.floor(t * 30), 8)}</> : null}
    {t > 3.0 && t < 3.12 ? noise(Math.floor(t * 30), 4) : null}
  </>,
};

// ---------------- 2 BAĞLAM: seconds before closing, Mert runs down the platform into the security door ----------------
const DOOR: V3 = [4.97, 0, -9.5];
const baglam: Spec = {
  look: LOOK_STREET, shadowR: 26,
  build: (ctx) => {
    const s = station(ctx, { clockSec: (t) => 72 + t, train: false });
    const R = ctx.root;
    box(R, lam("#1a1f2c"), DOOR[0] + 0.03, 0, DOOR[2], 0.06, 2.4, 1.2, 0, false);
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.2, 2.0) })); inside.position.set(DOOR[0] - 0.005, 1.1, DOOR[2]); inside.rotation.y = -Math.PI / 2; R.add(inside);
    const hinge = new THREE.Group(); hinge.position.set(DOOR[0] - 0.02, 0, DOOR[2] + 0.5); R.add(hinge);
    const leaf = box(hinge, lam("#6b7586"), 0, 0, -0.5, 0.06, 2.2, 1.0); void leaf;
    live(R, 1.1, 0.32, 352, 102, DOOR[0] - 0.04, 2.55, DOOR[2], (g) => { g.fillStyle = "#e9edf2"; g.fillRect(0, 0, 352, 102); g.fillStyle = "#c0392b"; g.fillRect(0, 0, 352, 16); g.fillStyle = "#1b2232"; g.font = `900 44px ${SANS}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("GÜVENLİK", 176, 54); g.font = `700 20px ${SANS}`; g.fillText("PERSONEL HARİCİ GİRİLMEZ", 176, 86); }, 1.1, -Math.PI / 2);
    const lt = new THREE.PointLight("#9ec0ff", 0, 6, 1.6); lt.position.set(DOOR[0] - 0.6, 1.6, DOOR[2]); R.add(lt);
    glow(R, "#ffb257", DOOR[0] - 0.2, 2.9, DOOR[2], 1.4, 0.6);
    return (fr) => { s(fr); const op = kf([[0, 0], [3.55, 0], [3.85, 1], [4.35, 1], [4.55, 0]], fr.t); hinge.rotation.y = op * 1.55; lt.intensity = op * 8; };
  },
  cam: ({ t }) => ({ pos: kf3([[0, [-0.6, 1.5, -17.2]], [5.4, [0.5, 1.45, -16.0]]], t), look: t < 3.7 ? [kf([[0, 0.6], [3.7, 3.9]], t), 1.2, kf([[0, 3.5], [3.7, -9.1]], t)] : kf3([[3.7, [3.9, 1.2, -9.1]], [5.4, [4.6, 1.3, -9.45]]], t), fov: kf([[0, 34], [3.7, 30], [5.4, 26]], t), roll: kf([[0, 0.03], [5.4, -0.01]], t) }),
  dof: ({ t }) => ({ focus: t < 3.9 ? [kf([[0, 0.6], [3.7, 3.9]], t), 1.3, kf([[0, 3.5], [3.7, -9.1]], t)] : [DOOR[0], 1.2, DOOR[2]], cInf: 4 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    if (t < 3.7) add(o, front(cam, WHO.mert, kf([[0, 0.6], [3.7, 3.9]], t), 0, kf([[0, 3.5], [3.7, -9.1]], t), { mode: "march", phase: t * 2.7, expr: t < 1.6 ? "nervous" : "shock", blink: blinkAt(f, 91), look: t > 2.5 ? 0.7 : 0 }, 0.95));
    else if (t < 4.3) add(o, side(cam, WHO.mert, kf([[3.7, 3.95], [4.3, 4.7]], t), 0, kf([[3.7, -9.15], [4.3, -9.45]], t), { mode: "march", phase: t * 2.7, expr: "shock", blink: 0 }, 0.95));
    return o;
  },
};

// ---------------- 3 KAMERALAR: pull back from one screen to the whole wall — 20 screens, the same platform ----------------
const T21 = tileCenter(2, 1);
const kameralar: Spec = {
  look: LOOK_ROOM, shadowR: 10,
  build: (ctx) => room(ctx, { wallHero: 7, wallSec: (t) => 40 + t, wallOn: (t) => clamp01(0.08 + (t - 0.55) * 0.8), clockSec: roomSec("kameralar"), red: (t) => 0.35 + 0.35 * Math.sin(t * 5) }),
  cam: ({ t }) => ({ pos: kf3([[0, [T21[0], T21[1], -4.75]], [0.5, [T21[0] + 0.05, T21[1] - 0.02, -4.5]], [3.8, [2.5, 1.7, 0.4]]], t), look: kf3([[0, [T21[0], T21[1], -5.95]], [3.8, [-0.1, 2.0, -5.95]]], t), fov: kf([[0, 44], [3.8, 54]], t) }),
  dof: ({ t }) => ({ focus: t < 2.4 ? [T21[0], T21[1], -5.9] : [1.35, 1.3, -3.2], cInf: 6 }),
  cast: ({ t, f }, cam) => { const o = empty(); if (t > 1.2) add(o, side(cam, WHO.mert, 1.35, 0, -3.2, { mode: "stand", expr: "nervous", blink: blinkAt(f, 91) }, 0.95, true)); return o; },
};

// ---------------- 4 SARMA: the last minute plays… and every screen rewinds to 03:16:00 ----------------
const RW0 = 1.95, RW1 = 2.95;
const sarmaSec = (t: number) => (t < RW0 ? 56.5 + t : t < RW1 ? 58.5 * (1 - smooth((t - RW0) / (RW1 - RW0))) : t - RW1);
const sarma: Spec = {
  look: LOOK_ROOM, shadowR: 8,
  build: (ctx) => room(ctx, { wallSec: sarmaSec, rewind: (t) => clamp01(Math.min((t - RW0) / 0.12, (RW1 - t) / 0.12)), clockSec: roomSec("sarma"), red: (t) => 0.4 + 0.4 * Math.sin(t * 6) }),
  cam: ({ t }) => {
    const sh = t > RW0 && t < RW1 ? 0.012 * Math.sin(t * 80) : 0;
    return { pos: kf3([[0, [-1.4, 2.2, -3.55]], [3.6, [-0.4, 2.15, -3.95]]], t).map((v, i) => v + (i === 1 ? sh : 0)) as V3, look: kf3([[0, [-1.0, 2.5, -5.95]], [3.6, [0.0, 2.4, -5.95]]], t), fov: kf([[0, 44], [3.6, 38]], t), roll: kf([[0, 0.04], [3.6, -0.02]], t) };
  },
  dof: () => ({ focus: [-0.5, 2.45, -5.93], cInf: 4 }),
  cast: () => empty(),
  overlay: ({ t }) => (t > RW0 && t < RW0 + 0.15) || (t > RW1 - 0.05 && t < RW1 + 0.1) ? noise(Math.floor(t * 30), 5) : null,
};

// ---------------- 5 KAYIT: the announcement desk — one recording still open ----------------
const kayit: Spec = {
  look: LOOK_ROOM, shadowR: 8, cardGain: () => 0.9,
  build: (ctx) => room(ctx, { wallSec: (t) => t + 3, clockSec: roomSec("kayit"), lcd: () => ({ mode: "idle", rec: true }), onAir: (t) => 0.15 + 0.1 * Math.sin(t * 3), red: (t) => 0.3 + 0.3 * Math.sin(t * 5) }),
  cam: ({ t }) => ({ pos: kf3([[0, [1.25, 2.75, -0.55]], [3.1, [2.15, 1.5, -1.55]]], t), look: kf3([[0, [3.0, 0.9, -2.5]], [3.1, [3.05, 1.0, -2.65]]], t), fov: kf([[0, 48], [3.1, 34]], t) }),
  dof: () => ({ focus: LCD, cInf: 4 }),
  cast: () => empty(),
};

// ---------------- 6 OYNAT: the finger comes down on ▶ ----------------
const PRESS = 1.0;
const press = (t: number) => (t < PRESS ? 0 : t < 1.45 ? smooth((t - PRESS) / 0.07) : 1 - 0.35 * smooth((t - 1.45) / 0.1));
const oynat: Spec = {
  look: LOOK_ROOM, shadowR: 6, cardGain: () => 0.9,
  build: (ctx) => {
    const up = room(ctx, { wallSec: (t) => t + 6, clockSec: roomSec("oynat"), press, play: (t) => smooth((t - PRESS - 0.08) / 0.3), lcd: (t) => (t < PRESS + 0.08 ? { mode: "idle", rec: true } : { mode: "play", amp: 0.06 }), onAir: () => 0.15 });
    const hand = new THREE.Group(); ctx.root.add(hand);
    const skin = lam("#f5c9a0"), sleeve = lam("#8c3b4a");
    const cap = (r: number, l: number, m: THREE.Material, x: number, y: number, z: number, rz = 0, rx = 0) => { const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 12), m); c.position.set(x, y, z); c.rotation.set(rx, 0, rz); c.castShadow = true; hand.add(c); return c; };
    cap(0.012, 0.06, skin, 0, 0.042, 0);                         // index finger, tip at the origin
    const palm = cap(0.042, 0.05, skin, -0.035, 0.115, 0.0, 0.9); palm.scale.set(1, 1, 0.7); // fist
    cap(0.013, 0.03, skin, -0.012, 0.09, 0.035, 0.4, 0.5);      // thumb
    cap(0.055, 0.22, sleeve, -0.14, 0.2, 0.0, 1.1);              // red jacket sleeve
    hand.rotation.set(0.25, 0, -0.18);
    return (fr) => { up(fr); const t = fr.t; const y = PLAY[1] + 0.012 - 0.02 * press(t) + 0.22 * (1 - smooth(t / PRESS)) + 0.18 * smooth((t - 1.6) / 0.5); hand.position.set(PLAY[0] - 0.005, y, PLAY[2] + 0.005); hand.visible = t < 2.2; };
  },
  cam: ({ t }) => ({ pos: kf3([[0, [2.36, 1.3, -1.95]], [2.45, [2.46, 1.2, -2.13]]], t), look: kf3([[0, [PLAY[0] + 0.05, PLAY[1], PLAY[2] - 0.05]], [2.45, [PLAY[0] + 0.12, PLAY[1] + 0.02, PLAY[2] - 0.1]]], t), fov: kf([[0, 30], [2.45, 24]], t) }),
  dof: () => ({ focus: PLAY, cInf: 1.5 }),
  cast: () => empty(),
};

// ---------------- 7 NEFES: only a breath through the speaker. slow, scared… familiar ----------------
// breath envelopes (shot time): one already running when the shot starts, the second under "Yavaş, ürkek…"
const breathAmp = (t: number) => {
  const b = (t0: number, d: number) => (t < t0 || t > t0 + d ? 0 : Math.sin(Math.PI * (t - t0) / d) ** 0.7);
  return Math.max(b(-0.57, 1.6), b(2.05, 1.6) * 0.85, b(3.8, 0.9) * 0.5);
};
const MERT_DESK: V3 = [2.85, 0, -4.45];
const nefes: Spec = {
  look: LOOK_ROOM, shadowR: 8, cardGain: () => 0.9,
  build: (ctx) => room(ctx, { wallSec: (t) => t + 9, clockSec: roomSec("nefes"), play: () => 1, lcd: (t) => ({ mode: "play", amp: 0.08 + breathAmp(t) }), speak: (t) => breathAmp(t) * 0.9, onAir: () => 0.15, flicker: (t) => 0.85 + 0.15 * breathAmp(t) }),
  cam: ({ t }) => ({ pos: kf3([[0, [-0.55, 1.6, -0.45]], [4.9, [0.35, 1.55, -1.3]]], t), look: kf3([[0, [3.45, 1.45, -3.85]], [3.4, [3.3, 1.45, -3.95]], [4.9, [2.95, 1.35, -4.3]]], t), fov: kf([[0, 40], [4.9, 33]], t) }),
  dof: ({ t }) => ({ focus: t < 3.5 ? [SPEAKER[0] - 0.08, SPEAKER[1], SPEAKER[2]] : [MERT_DESK[0], 1.55, MERT_DESK[2]], cInf: 4 }),
  cast: ({ t, f }, cam) => { const o = empty(); add(o, front(cam, WHO.mert, ...MERT_DESK, { mode: "stand", expr: t < 3.6 ? "nervous" : "shock", blink: blinkAt(f, 91), look: t < 3.6 ? 0.8 : 0.2, facing: t < 3.6 ? 1 : 0 }, 0.95)); return o; },
};

// ---------------- 8 SES: dolly-zoom on Mert — the voice was his own ----------------
const KENDI = 1.71;
const MERT_S: V3 = [1.1, 0, -2.4];
const ses: Spec = {
  look: LOOK_ROOM, shadowR: 8, cardGain: () => 0.92,
  build: (ctx) => room(ctx, { wallSec: (t) => t + 14, clockSec: roomSec("ses"), play: () => 1, lcd: (t) => ({ mode: "play", amp: 0.35 + 0.3 * Math.abs(Math.sin(t * 7)) }), speak: (t) => 0.4 + 0.3 * Math.abs(Math.sin(t * 9)), onAir: () => 0.15, red: (t) => (t > KENDI ? 0.6 + 0.4 * Math.sin(t * 12) : 0.3) }),
  cam: ({ t }) => {
    const u = smooth((t - 0.2) / 3.0), d = 3.1 - 1.7 * u, dir = new THREE.Vector3(0.42, 0, 0.91).normalize();
    const fov = 2 * Math.atan(1.05 / d) * (180 / Math.PI); // keeps Mert's head-and-shoulders size while the background stretches
    const j = t > KENDI && t < KENDI + 0.35 ? 0.015 * Math.sin(t * 90) : 0;
    return { pos: [MERT_S[0] + dir.x * d + j, 1.6, MERT_S[2] + dir.z * d] as V3, look: [MERT_S[0], 1.5, MERT_S[2]], fov };
  },
  dof: () => ({ focus: [MERT_S[0], 1.55, MERT_S[2]], cInf: 3 }),
  cast: ({ t, f }, cam) => { const o = empty(); add(o, front(cam, WHO.mert, ...MERT_S, { mode: "stand", expr: t < KENDI ? "nervous" : "shock", blink: t < KENDI ? blinkAt(f, 91) : 0, look: t < KENDI ? 0.6 : 0 }, 0.95)); return o; },
  overlay: ({ t }) => t > KENDI && t < KENDI + 0.25 ? <><div style={{ position: "absolute", inset: 0, background: "rgba(255,40,40,0.18)", mixBlendMode: "screen" }} />{noise(Math.floor(t * 30), 4)}</> : null,
};

// ---------------- 9 SAAT: the recording time reads 03:17 — whip to the wall clock: still 03:16 ----------------
const DIG = 1.25, WHIP = 2.2;
const saat: Spec = {
  look: LOOK_ROOM, shadowR: 8, cardGain: () => 0.9,
  build: (ctx) => room(ctx, { wallSec: (t) => t + 18, clockSec: roomSec("saat"), play: () => 1, lcd: (t) => (t < DIG ? { mode: "play", amp: 0.3 } : { mode: "time", time: smooth((t - DIG) / 0.12) }), speak: () => 0.25, onAir: () => 0.15 }),
  cam: ({ t }) => {
    const w = smooth((t - WHIP) / 0.38);
    const a: V3 = kf3([[0, [3.06, 1.62, -1.74]], [WHIP, [3.08, 1.56, -1.86]]], t), b: V3 = kf3([[WHIP, [2.6, 1.85, -2.45]], [4.3, [2.2, 2.0, -2.5]]], t);
    const la: V3 = [LCD[0], LCD[1] + 0.005, LCD[2] - 0.02], lb: V3 = [CLOCK[0], CLOCK[1], CLOCK[2]];
    const look = la.map((v, i) => v + (lb[i] - v) * w) as V3, pos = a.map((v, i) => v + (b[i] - v) * w) as V3;
    return { pos, look, fov: kf([[0, 34], [WHIP, 29], [WHIP + 0.38, 12], [4.3, 9.5]], t), roll: w > 0 && w < 1 ? 0.05 * Math.sin(w * Math.PI) : 0 };
  },
  dof: ({ t }) => ({ focus: t < WHIP + 0.2 ? LCD : CLOCK, cInf: 3 }),
  cast: () => empty(),
  overlay: ({ t }) => (t > WHIP && t < WHIP + 0.38 ? <div style={{ position: "absolute", inset: 0, backdropFilter: "blur(10px)" }} /> : null),
};

// ---------------- 10 DÖN: on the monitor, the seated Mert slowly turns to him ----------------
const TURN0 = 1.15, TURN1 = 2.03;
const don: Spec = {
  look: LOOK_ROOM, shadowR: 10, cardGain: () => 0.92,
  build: (ctx) => room(ctx, { wallSec: (t) => t + 22, clockSec: roomSec("don"), play: () => 1, chairYaw: (t) => 1.25 + (FACE_CAM - 1.25) * smooth((t - TURN0) / (TURN1 - TURN0)), red: (t) => (t > TURN1 ? 0.7 + 0.3 * Math.sin(t * 14) : 0.4) }),
  cam: ({ t }) => ({ pos: kf3([[0, [-3.45, 2.92, 0.9]], [3.3, [-3.2, 2.8, 0.45]]], t), look: kf3([[0, [0, 0.85, -4.0]], [3.3, [SEAT[0], 1.05, SEAT[2]]]], t), fov: kf([[0, 46], [TURN1, 30], [TURN1 + 0.1, 22], [3.3, 19]], t) }),
  dof: () => ({ focus: [SEAT[0], 1.0, SEAT[2]], cInf: 1.2 }),
  cast: ({ t, f }, cam) => {
    const o = empty();
    const k = smooth((t - TURN0) / (TURN1 - TURN0));
    const facing = (k < 0.55 ? 1 : 0) as 1 | 0;
    add(o, front(cam, WHO.mert, ...SEAT, { mode: "sit", expr: t < TURN1 ? "neutral" : "stern", blink: t < TURN1 ? blinkAt(f, 91) : 0, look: 0.6 * (1 - k), facing, headTilt: -0.08 * (1 - k) }, 0.95), false);
    return o;
  },
  overlay: ({ t }) => <>
    {cctv(t, 21 + ABS.don + t)}
    {t > TURN1 && t < TURN1 + 0.2 ? <><div style={{ position: "absolute", inset: 0, background: "rgba(255,30,30,0.2)" }} />{noise(Math.floor(t * 30), 8)}</> : null}
  </>,
};

// ---------------- 11 KARAR: the mic, the ANONS lamp — A / B ----------------
const card = (letter: string, text: string, c: string, top: string, a: number, pulse: number, dx = 0, dy = 0) => (
  <div style={{ position: "absolute", left: 54, right: 54, top, height: 300, borderRadius: 34, border: `7px solid ${c}`, background: "rgba(6,10,22,0.84)", boxShadow: `0 0 ${50 + 40 * pulse}px ${c}88, inset 0 0 40px ${c}33`, opacity: a, transform: `translate(${dx}px, ${(1 - a) * 40 + dy}px)`, display: "flex", alignItems: "center", padding: "0 36px", gap: 32 }}>
    <div style={{ fontFamily: MONO, fontWeight: 900, fontSize: 190, lineHeight: 1, color: c, textShadow: `0 0 ${24 + 24 * pulse}px ${c}` }}>{letter}</div>
    <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 66, lineHeight: 1.06, color: "#fff", letterSpacing: 1 }}>{text}</div>
  </div>
);
const CLOCK17 = 21 + ABS.karar; // room clock at the karar start; 03:17:00 is reached at 60 − CLOCK17 s
const T17 = 60 - CLOCK17;
const karar: Spec = {
  look: LOOK_ROOM, shadowR: 6, cardGain: () => 0.5,
  build: (ctx) => room(ctx, { wallSec: (t) => t + 25, clockSec: roomSec("karar"), play: () => 1, lcd: () => ({ mode: "time", time: 1 }), onAir: (t) => 0.55 + 0.45 * Math.sin(t * 3.2), red: (t) => 0.5 + 0.5 * Math.sin(t * 4) }),
  cam: ({ t }) => ({ pos: kf3([[0, [2.55, 1.42, -1.35]], [8, [2.75, 1.38, -1.6]]], t), look: kf3([[0, [MIC[0], MIC[1], MIC[2]]], [8, [MIC[0] + 0.1, MIC[1] + 0.05, MIC[2] - 0.15]]], t), fov: kf([[0, 34], [8, 26]], t) }),
  dof: () => ({ focus: MIC, cInf: 3 }),
  cast: () => empty(),
  overlay: ({ t }) => {
    const f = Math.floor(t * 30), a = clamp01((t - 0.05) / 0.25), b = clamp01((t - 1.84) / 0.4), c = clamp01((t - 3.95) / 0.45), p = 0.5 + 0.5 * Math.sin(t * 4.2);
    const gl = (t >= T17 && t < T17 + 0.25) || (t >= 5.85 && t < 6.15), jx = gl ? (hash(f, 4) - 0.5) * 60 : 0;
    const fa = 14 * Math.sin(t * 1.9), fb = -14 * Math.sin(t * 1.9 + 0.6), cs = 1 + 0.04 * Math.sin(t * 5.2);
    return <>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.74)" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: "14.5%", textAlign: "center", opacity: a * (0.75 + 0.25 * Math.sin(t * 9)), fontFamily: SANS, fontWeight: 900, fontSize: 46, letterSpacing: 6, color: "#9fb3d8" }}>BÖLÜM 4 · KARAR SENİN</div>
      {card("A", "KAYDI SONUNA KADAR DİNLE", "#4dffb0", "18.5%", a, p, jx, fa)}
      {card("B", "MİKROFONA KONUŞ", "#ff5a4d", "35.5%", b, 1 - p, -jx, fb)}
      <div style={{ position: "absolute", left: 40, right: 40, top: "52.5%", textAlign: "center", opacity: c, transform: `scale(${cs})`, fontFamily: SANS, fontWeight: 900, fontSize: 66, color: "#ffd36b", textShadow: "0 0 24px #000, 0 4px 10px #000" }}>YORUMA A VEYA B YAZ</div>
      {t >= T17 ? <div style={{ position: "absolute", right: 64, top: "9.5%", fontFamily: MONO, fontWeight: 700, fontSize: 40, color: "#ff4d40", opacity: Math.floor(t * 2) % 2 ? 0.55 : 1, textShadow: "0 0 14px #ff2a1a" }}>● 03:17:00</div> : null}
      {t < 0.3 || gl ? noise(f, t < 0.3 ? 7 : 5) : null}
    </>;
  },
};

// ---------------- 12 LOOP: the hook's opening run backwards, so the last frame is the first frame ----------------
const LOOP_LAST = 11 / 30;
const back = <T extends { t: number; u: number }>(fr: T): T => { const t = Math.max(0, LOOP_LAST - fr.t); return { ...fr, t, u: t / 4.08, f: Math.round(t * 30) } as T; };
const loop: Spec = {
  ...hook,
  build: (ctx) => { const up = hook.build(ctx); return (fr) => up?.(back(fr)); },
  cam: (fr) => hook.cam(back(fr)),
  dof: (fr) => hook.dof!(back(fr)),
  cast: (fr, cam) => hook.cast(back(fr), cam),
  cardGain: (fr) => hook.cardGain!(back(fr)),
  overlay: (fr) => hook.overlay!({ ...fr, t: Math.max(0, LOOP_LAST - fr.t) }),
};

void DECK;
export const SPECS: Record<string, Spec> = { hook, baglam, kameralar, sarma, kayit, oynat, nefes, ses, saat, don, karar, loop };
