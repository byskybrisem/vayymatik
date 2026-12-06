// BU ŞEHİRDE S01E03 (yayın: Bölüm 4) — original set: the station security room (güvenlik odası).
// Monitor wall (20 CCTV screens), console with the main KAM 21 monitor, swivel chair, announcement desk
// (tape deck with reels, gooseneck mic, ANONS lamp), wall speaker, wall clock. Built from three.js primitives.
import * as THREE from "three";
import { Ctx, Frame, Look, NIGHT_GRADE, box, cyl, plane, lam, glow, pool, tex, hash, clamp01, smooth } from "./night";
import { live, MONO, SANS } from "./builders";

export const LOOK_ROOM: Look = {
  sky: ["#05080f", "#0b1426", "#13213c"], fog: "#0a1120", fogNear: 7, fogFar: 32,
  moon: "#6d8fd0", moonI: 0.35, moonAz: 25, moonEl: 62, hemiSky: "#2c4272", hemiGround: "#17121c", hemiI: 0.8,
  grade: NIGHT_GRADE, gain: 0.86,
};

// ---- layout (metres). Monitor wall on z = -5.95, chair in front of it, announcement desk on the right wall.
export const CHAIR: [number, number, number] = [0, 0, -4.05];
export const DESK_X = 3.05, DESK_Z = -2.6;        // announcement desk centre (against right wall x = 4)
export const DECK: [number, number, number] = [2.95, 0.86, -2.75];   // tape deck (on the desk top)
export const PLAY: [number, number, number] = [2.72, 1.02, -2.55];   // play key
export const LCD: [number, number, number] = [3.12, 1.04, -2.52];    // deck display
export const MIC: [number, number, number] = [3.35, 1.32, -2.05];    // mic head
export const SPEAKER: [number, number, number] = [3.92, 2.25, -3.3]; // wall speaker (faces -x)
export const CLOCK: [number, number, number] = [-3.93, 2.35, -2.6];  // wall clock (faces +x)
export const MAINMON: [number, number, number] = [-0.95, 1.22, -5.42]; // KAM 21 desk monitor
export const WALL = { cx: 0, y0: 1.08, z: -5.93, cols: 5, rows: 4, w: 0.8, h: 0.5, gap: 0.07 };
export const tileCenter = (c: number, r: number): [number, number, number] => {
  const W = WALL.cols * WALL.w + (WALL.cols - 1) * WALL.gap;
  return [WALL.cx - W / 2 + WALL.w / 2 + c * (WALL.w + WALL.gap), WALL.y0 + WALL.h / 2 + (WALL.rows - 1 - r) * (WALL.h + WALL.gap), WALL.z + 0.02];
};

const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
/** "03:16:42" from seconds after 03:16:00 (can exceed 60 → 03:17) */
export const stamp = (s: number) => { const m = 16 + Math.floor(s / 60), sec = ((s % 60) + 60) % 60; return `03:${pad(m)}:${pad(sec)}`; };

// ---------------- 2D CCTV drawings ----------------
/** One CCTV tile of the empty platform with Mert's small figure at the edge. rw = rewind strength 0..1 */
export const platformTile = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, sec: number, i: number, t: number, rw = 0) => {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const sk = g.createLinearGradient(0, y, 0, y + h); sk.addColorStop(0, "#1b2740"); sk.addColorStop(1, "#2c3650"); g.fillStyle = sk; g.fillRect(x, y, w, h);
  const vx = x + w * 0.42, vy = y + h * 0.38;
  // track bed (left) and platform (right) in one-point perspective
  g.fillStyle = "#151b2a"; g.beginPath(); g.moveTo(x, y + h); g.lineTo(vx, vy); g.lineTo(x, vy + h * 0.06); g.closePath(); g.fill();
  g.fillStyle = "#5d667f"; g.beginPath(); g.moveTo(x + w * 0.18, y + h); g.lineTo(vx, vy); g.lineTo(x + w, vy + h * 0.1); g.lineTo(x + w, y + h); g.closePath(); g.fill();
  g.strokeStyle = "#d9c25a"; g.lineWidth = Math.max(1, w * 0.012); g.beginPath(); g.moveTo(x + w * 0.27, y + h); g.lineTo(vx, vy); g.stroke();
  // canopy pillars + lamps
  for (let k = 0; k < 5; k++) {
    const d = Math.pow(0.62, k), px = vx + (w * 0.7) * d, pb = vy + (h * 0.62) * d, ph = h * 0.75 * d;
    g.fillStyle = "#2d3550"; g.fillRect(px - w * 0.012 * d * 2, pb - ph, w * 0.024 * d * 2, ph);
    g.fillStyle = "rgba(255,190,110,0.85)"; g.beginPath(); g.arc(px - w * 0.03 * d, pb - ph * 0.95, Math.max(1, w * 0.018 * d), 0, 7); g.fill();
  }
  // Mert at the platform edge (red jacket); walks back when rewinding
  const fx = x + w * (0.5 + 0.06 * Math.sin(i * 1.7)) - rw * w * 0.08 * Math.sin(t * 9), fy = y + h * 0.8, fh = h * 0.26;
  g.fillStyle = "#3b3f52"; g.fillRect(fx - fh * 0.09, fy - fh * 0.42, fh * 0.18, fh * 0.42);
  g.fillStyle = "#8c3b4a"; g.fillRect(fx - fh * 0.13, fy - fh * 0.8, fh * 0.26, fh * 0.42);
  g.fillStyle = "#f5c9a0"; g.beginPath(); g.arc(fx, fy - fh * 0.9, fh * 0.11, 0, 7); g.fill();
  g.fillStyle = "#2b1d16"; g.beginPath(); g.arc(fx, fy - fh * 0.94, fh * 0.11, Math.PI, 0); g.fill();
  // recording noise, scanlines, rewind tear
  for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(255,255,255,${0.03 + 0.05 * hash(k + i * 9, Math.floor(t * 24))})`; g.fillRect(x, y + hash(k, i + Math.floor(t * 24)) * h, w, 1 + hash(k, 3) * 2); }
  if (rw > 0) {
    for (let k = 0; k < 3; k++) { const ty = y + ((t * 1.9 + k / 3 + i * 0.13) % 1) * h; g.fillStyle = `rgba(230,240,255,${0.35 * rw})`; g.fillRect(x, ty, w, h * 0.05); }
    g.fillStyle = `rgba(255,255,255,${0.9 * rw})`; g.font = `900 ${Math.round(h * 0.34)}px ${SANS}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("◀◀", x + w / 2, y + h * 0.45);
  }
  g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(x, y + h - h * 0.17, w, h * 0.17);
  g.textBaseline = "middle"; g.font = `700 ${Math.round(h * 0.11)}px ${MONO}`;
  g.textAlign = "left"; g.fillStyle = "#e8eef8"; g.fillText(`KAM ${pad(i + 1)} · PERON 1`, x + w * 0.04, y + h * 0.085 + 2);
  g.textAlign = "right"; g.fillText(stamp(sec), x + w * 0.96, y + h - h * 0.085);
  if (Math.floor(t * 2) % 2 === 0) { g.fillStyle = "#ff3b3b"; g.beginPath(); g.arc(x + w * 0.93, y + h * 0.09, h * 0.035, 0, 7); g.fill(); }
  g.restore();
};

/** KAM 21: the security room itself, seen from the ceiling corner — the chair, and (if seated) Mert in it */
export const roomFeed = (g: CanvasRenderingContext2D, W: number, H: number, sec: number, t: number, seated: boolean) => {
  const sk = g.createLinearGradient(0, 0, 0, H); sk.addColorStop(0, "#1d2a44"); sk.addColorStop(1, "#30293a"); g.fillStyle = sk; g.fillRect(0, 0, W, H);
  g.fillStyle = "#3a3346"; g.beginPath(); g.moveTo(0, H); g.lineTo(W * 0.1, H * 0.42); g.lineTo(W * 0.95, H * 0.42); g.lineTo(W, H); g.fill();
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { g.fillStyle = `rgba(120,170,255,${0.55 + 0.25 * hash(r * 5 + c, Math.floor(t * 3))})`; g.fillRect(W * 0.22 + c * W * 0.12, H * 0.06 + r * H * 0.085, W * 0.105, H * 0.07); }
  const cx = W * 0.55, cy = H * 0.72;
  g.fillStyle = "#14161f"; g.fillRect(cx - W * 0.07, cy - H * 0.28, W * 0.14, H * 0.2); g.fillRect(cx - W * 0.08, cy - H * 0.06, W * 0.16, H * 0.05); g.fillRect(cx - 3, cy, 6, H * 0.12);
  if (seated) {
    g.fillStyle = "#8c3b4a"; g.fillRect(cx - W * 0.05, cy - H * 0.27, W * 0.1, H * 0.22);
    g.fillStyle = "#f5c9a0"; g.beginPath(); g.arc(cx, cy - H * 0.33, H * 0.06, 0, 7); g.fill();
    g.fillStyle = "#2b1d16"; g.beginPath(); g.arc(cx, cy - H * 0.35, H * 0.06, Math.PI, 0); g.fill();
    g.fillStyle = "#3b3f52"; g.fillRect(cx - W * 0.05, cy - H * 0.06, W * 0.1, H * 0.12);
  }
  for (let y = 0; y < H; y += 4) { g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, y, W, 1.5); }
  g.font = `700 ${Math.round(H * 0.08)}px ${MONO}`; g.textBaseline = "middle"; g.fillStyle = "#e8eef8";
  g.textAlign = "left"; g.fillText("KAM 21 · GÜVENLİK", W * 0.04, H * 0.08); g.textAlign = "right"; g.fillText(stamp(sec), W * 0.96, H * 0.92);
  if (Math.floor(t * 2) % 2 === 0) { g.fillStyle = "#ff3b3b"; g.beginPath(); g.arc(W * 0.93, H * 0.08, H * 0.03, 0, 7); g.fill(); }
};

/** tape-deck display. mode: idle | play | time ; amp = audio level 0..1 */
export type LcdMode = { mode: "idle" | "play" | "time"; amp?: number; time?: number; rec?: boolean };
export const lcdDraw = (g: CanvasRenderingContext2D, W: number, H: number, s: LcdMode, t: number) => {
  g.fillStyle = "#071410"; g.fillRect(0, 0, W, H);
  g.textBaseline = "middle"; g.textAlign = "left";
  const on = "#7dffb6", red = "#ff4d40";
  if (s.mode === "time") {
    g.font = `700 ${Math.round(H * 0.17)}px ${MONO}`; g.fillStyle = on; g.fillText("KAYIT SAATİ", W * 0.05, H * 0.2);
    const a = clamp01(s.time ?? 1), fl = 0.8 + 0.2 * Math.sin(t * 30);
    g.globalAlpha = a; g.font = `900 ${Math.round(H * 0.52)}px ${MONO}`; g.fillStyle = red; g.globalAlpha = a * fl; g.fillText("03:17", W * 0.05, H * 0.62); g.globalAlpha = 1;
    g.font = `700 ${Math.round(H * 0.15)}px ${MONO}`; g.fillStyle = on; g.textAlign = "right"; g.fillText("BUGÜN", W * 0.96, H * 0.84);
  } else {
    g.font = `700 ${Math.round(H * 0.2)}px ${MONO}`; g.fillStyle = on;
    g.fillText(s.mode === "play" ? "▶ OYNATILIYOR" : "■ KAYIT 01", W * 0.05, H * 0.22);
    if (s.rec || s.mode === "idle") { if (Math.floor(t * 2.5) % 2 === 0) { g.fillStyle = red; g.textAlign = "right"; g.fillText("● AÇIK", W * 0.96, H * 0.22); } }
    // level meter / waveform
    const n = 40, amp = s.amp ?? 0;
    for (let i = 0; i < n; i++) {
      const v = s.mode === "play" ? Math.max(0.04, amp * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.9 + t * 17) * Math.sin(i * 0.37 + t * 5)))) : 0.03;
      const bh = v * H * 0.55;
      g.fillStyle = v > 0.6 ? red : on; g.fillRect(W * 0.05 + i * (W * 0.9 / n), H * 0.68 - bh / 2, W * 0.9 / n - 2, Math.max(2, bh));
    }
  }
  for (let y = 0; y < H; y += 3) { g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, y, W, 1); }
};

// ---------------- the room ----------------
export type RoomOpts = {
  wallSec?: (t: number) => number; rewind?: (t: number) => number; wallOn?: (t: number) => number; wallHero?: number;
  chairYaw?: (t: number) => number; feedSeated?: (t: number) => boolean;
  press?: (t: number) => number; play?: (t: number) => number; lcd?: (t: number) => LcdMode;
  speak?: (t: number) => number; onAir?: (t: number) => number;
  flicker?: (t: number) => number; red?: (t: number) => number; clockSec?: (t: number) => number;
};
export const room = (ctx: Ctx, o: RoomOpts = {}) => {
  const R = ctx.root;
  // floor (linoleum tiles), walls, ceiling
  const fl = lam("#ffffff", { map: tex(256, 256, (g) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? "#4a4656" : "#3c3848"; g.fillRect(i * 64, j * 64, 64, 64); } for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(0,0,0,${hash(k) * 0.08})`; g.fillRect(hash(k, 2) * 256, hash(k, 3) * 256, 3, 3); } }) });
  (fl.map as THREE.Texture).repeat.set(4, 4); plane(R, fl, 0, 0, -2.2, 8, 7.6, -Math.PI / 2);
  const wt = tex(256, 256, (g) => { g.fillStyle = "#5d6a7c"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#47505f"; g.fillRect(0, 170, 256, 86); g.fillStyle = "#2c3340"; g.fillRect(0, 166, 256, 5); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${hash(i) * 0.06})`; g.fillRect(hash(i, 2) * 256, hash(i, 3) * 166, 22, 2); } });
  const wall = lam("#ffffff", { map: wt }); wt.repeat.set(3, 1);
  plane(R, wall, 0, 1.75, -6.0, 8, 3.5, 0); plane(R, wall, -4, 1.75, -2.2, 7.6, 3.5, 0, Math.PI / 2); plane(R, wall, 4, 1.75, -2.2, 7.6, 3.5, 0, -Math.PI / 2);
  plane(R, wall, 0, 1.75, 1.6, 8, 3.5, 0, Math.PI);
  plane(R, lam("#1a1f2c"), 0, 3.5, -2.2, 8, 7.6, Math.PI / 2);
  // ceiling fluorescent tubes (cold) — flicker
  const tubeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.6, 4.2) });
  const tubes: THREE.Mesh[] = [];
  for (const z of [-4.2, -1.2]) { box(R, lam("#2a2f3c"), 0, 3.38, z, 1.5, 0.08, 0.32, 0, false); const m = box(R, tubeM, 0, 3.33, z, 1.3, 0.05, 0.12, 0, false); tubes.push(m); }
  const cold = new THREE.PointLight("#cfe0ff", 16, 11, 1.4); cold.position.set(0, 3.1, -2.8); R.add(cold);
  // red emergency beacon (closing time)
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.5, 0.4) })); beacon.position.set(-3.7, 3.25, -5.6); R.add(beacon);
  const redL = new THREE.PointLight("#ff3b30", 0, 12, 1.5); redL.position.set(-3.4, 3.0, -5.2); R.add(redL);
  const redG = glow(R, "#ff3b30", -3.7, 3.25, -5.6, 1.2, 0.6);
  // ---- monitor wall ----
  const W = WALL.cols * WALL.w + (WALL.cols - 1) * WALL.gap, H = WALL.rows * WALL.h + (WALL.rows - 1) * WALL.gap;
  box(R, lam("#0c0f17"), 0, WALL.y0 - 0.1, WALL.z - 0.06, W + 0.24, H + 0.2, 0.1, 0, false);
  const CW = 1600, CH = Math.round((1600 * H) / W);
  const wallTex = live(R, W, H, CW, CH, 0, WALL.y0 + H / 2, WALL.z, (g, t) => {
    g.fillStyle = "#07090f"; g.fillRect(0, 0, CW, CH);
    const sx = CW / W, tw = WALL.w * sx, th = WALL.h * sx, gp = WALL.gap * sx;
    const sec = o.wallSec ? o.wallSec(t) : 30 + t, rw = o.rewind ? o.rewind(t) : 0, on = o.wallOn ? o.wallOn(t) : 1;
    for (let r = 0; r < WALL.rows; r++) for (let c = 0; c < WALL.cols; c++) {
      const i = r * WALL.cols + c;
      if (on < 1 && i !== o.wallHero && hash(i, 77) > on) { g.fillStyle = "#0b0e16"; g.fillRect(c * (tw + gp), r * (th + gp), tw, th); continue; }
      platformTile(g, c * (tw + gp), r * (th + gp), tw, th, sec, i, t, rw);
    }
  }, 1.35);
  const wallGlow = [new THREE.PointLight("#7fa8ff", 7, 6, 1.6), new THREE.PointLight("#7fa8ff", 7, 6, 1.6)];
  wallGlow[0].position.set(-1.2, 2.2, -5.2); wallGlow[1].position.set(1.2, 2.2, -5.2); R.add(...wallGlow);
  // console under the wall + keyboards + KAM 21 main monitor
  box(R, lam("#2b3142"), 0, 0, -5.55, 5.0, 0.84, 0.8); box(R, lam("#3a4155"), 0, 0.84, -5.55, 5.1, 0.04, 0.86);
  for (const x of [-1.6, 0.2, 1.6]) box(R, lam("#1a1d26"), x, 0.88, -5.3, 0.5, 0.03, 0.16);
  box(R, lam("#14161f"), MAINMON[0], 0.88, MAINMON[2] - 0.05, 0.12, 0.2, 0.1);
  box(R, lam("#14161f"), MAINMON[0], MAINMON[1] - 0.3, MAINMON[2] - 0.04, 0.84, 0.56, 0.05);
  const feed = live(R, 0.76, 0.48, 480, 300, MAINMON[0], MAINMON[1], MAINMON[2], (g, t) => roomFeed(g, 480, 300, o.wallSec ? o.wallSec(t) : 30 + t, t, o.feedSeated ? o.feedSeated(t) : true), 1.4, 0.12);
  // ---- swivel chair ----
  const chair = new THREE.Group(); chair.position.set(...CHAIR); R.add(chair);
  const blk = lam("#1b1d26"), seatM = lam("#2e3346");
  cyl(chair, blk, 0, 0.05, 0, 0.035, 0.38, 8);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, leg = box(chair, blk, Math.sin(a) * 0.17, 0.03, Math.cos(a) * 0.17, 0.05, 0.04, 0.34, a, true); leg.rotation.y = a; }
  const seat = cyl(chair, seatM, 0, 0.42, 0, 0.26, 0.08, 18);
  box(chair, seatM, 0, 0.55, 0.22, 0.46, 0.62, 0.07); // backrest toward +z (chair faces the wall)
  for (const s of [-1, 1]) { box(chair, blk, s * 0.25, 0.5, 0.0, 0.04, 0.2, 0.04); box(chair, blk, s * 0.25, 0.68, -0.05, 0.06, 0.03, 0.3); }
  void seat;
  // ---- announcement desk (right wall) ----
  const wood = lam("#4a3a33");
  box(R, wood, DESK_X, 0.8, DESK_Z, 1.6, 0.06, 1.6); box(R, wood, DESK_X - 0.7, 0, DESK_Z, 0.06, 0.8, 1.5); box(R, wood, DESK_X + 0.7, 0, DESK_Z, 0.06, 0.8, 1.5);
  const dl = new THREE.PointLight("#ffc27a", 6, 3.2, 1.5); dl.position.set(DESK_X - 0.3, 1.75, DESK_Z - 0.2); R.add(dl);
  pool(R, "#ffc27a", DESK_X - 0.2, DESK_Z, 1.1, 0.35, 0.87);
  // tape deck with two reels, play key, display
  box(R, lam("#30343f"), DECK[0], DECK[1], DECK[2], 0.62, 0.14, 0.42);
  const reelM = lam("#c9ccd4"), hubM = lam("#1a1c22");
  const reels = [-0.14, 0.14].map((dx) => { const g = new THREE.Group(); g.position.set(DECK[0] + dx, DECK[1] + 0.15, DECK[2] - 0.06); R.add(g); const d = cyl(g, reelM, 0, 0, 0, 0.11, 0.012, 20); d.castShadow = false; for (let k = 0; k < 3; k++) { const s = box(g, hubM, 0, 0.012, 0, 0.18, 0.006, 0.03, (k / 3) * Math.PI, false); s.rotation.y = (k / 3) * Math.PI; } cyl(g, hubM, 0, 0.012, 0, 0.025, 0.01, 10); return g; });
  const keyM = new THREE.MeshLambertMaterial({ color: "#d8d2c0", emissive: "#000000" });
  const key = box(R, keyM, PLAY[0], PLAY[1] - 0.03, PLAY[2], 0.09, 0.03, 0.07, 0, false);
  const keyLabel = live(R, 0.07, 0.045, 64, 40, PLAY[0], PLAY[1] + 0.003, PLAY[2], (g) => { g.fillStyle = "#d8d2c0"; g.fillRect(0, 0, 64, 40); g.fillStyle = "#0f8a4a"; g.beginPath(); g.moveTo(24, 8); g.lineTo(46, 20); g.lineTo(24, 32); g.fill(); }, 0.9, 0, -Math.PI / 2);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.4, 0.3) })); led.position.set(DECK[0] + 0.25, DECK[1] + 0.145, DECK[2] + 0.17); R.add(led);
  const lcd = live(R, 0.24, 0.072, 320, 96, LCD[0], LCD[1], LCD[2], (g, t) => lcdDraw(g, 320, 96, o.lcd ? o.lcd(t) : { mode: "idle" }, t), 1.4, 0, -0.9);
  // gooseneck microphone
  cyl(R, lam("#22252e"), MIC[0] + 0.05, 0.86, MIC[2] + 0.2, 0.07, 0.03, 14);
  const neck = new THREE.CatmullRomCurve3([new THREE.Vector3(MIC[0] + 0.05, 0.89, MIC[2] + 0.2), new THREE.Vector3(MIC[0] + 0.05, 1.12, MIC[2] + 0.18), new THREE.Vector3(MIC[0] + 0.02, 1.28, MIC[2] + 0.06), new THREE.Vector3(MIC[0], MIC[1], MIC[2])]);
  const nm = new THREE.Mesh(new THREE.TubeGeometry(neck, 24, 0.012, 6), lam("#1e2129")); nm.castShadow = true; R.add(nm);
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.08, 4, 10), lam("#2a2d36")); head.position.set(MIC[0], MIC[1], MIC[2] - 0.04); head.rotation.x = Math.PI / 2 - 0.4; R.add(head);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.007, 6, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.05, 0.05) })); ring.position.set(MIC[0], MIC[1] - 0.01, MIC[2] + 0.005); ring.rotation.x = Math.PI / 2 - 0.4; R.add(ring);
  // ANONS lamp above the desk
  const anonsT = tex(256, 80, (g) => { g.fillStyle = "#2a0606"; g.fillRect(0, 0, 256, 80); g.fillStyle = "#ff3b30"; g.font = `900 52px ${SANS}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("ANONS", 128, 42); });
  const anonsM = new THREE.MeshBasicMaterial({ map: anonsT }); box(R, lam("#15161c"), 3.96, 2.55, -2.2, 0.06, 0.26, 0.74, 0, false);
  const anons = plane(R, anonsM, 3.92, 2.55, -2.2, 0.66, 0.2, 0, -Math.PI / 2);
  const anonsGlow = glow(R, "#ff3b30", 3.85, 2.55, -2.2, 1.6, 0.0);
  // wall speaker (faces -x) with a breathing glow
  box(R, lam("#2f3340"), SPEAKER[0], SPEAKER[1] - 0.25, SPEAKER[2], 0.14, 0.5, 0.4);
  const grill = tex(128, 160, (g) => { g.fillStyle = "#3e4352"; g.fillRect(0, 0, 128, 160); g.fillStyle = "#0d0f14"; for (let j = 0; j < 12; j++) for (let i = 0; i < 9; i++) { const dx = 64 + (i - 4) * 12, dy = 80 + (j - 5.5) * 12; if ((dx - 64) ** 2 + (dy - 80) ** 2 < 56 ** 2) { g.beginPath(); g.arc(dx, dy, 3.6, 0, 7); g.fill(); } } });
  plane(R, lam("#ffffff", { map: grill }), SPEAKER[0] - 0.075, SPEAKER[1], SPEAKER[2], 0.36, 0.46, 0, -Math.PI / 2);
  const spkLed = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.5, 1.2) })); spkLed.position.set(SPEAKER[0] - 0.08, SPEAKER[1] - 0.27, SPEAKER[2] + 0.14); R.add(spkLed);
  const spkGlow = glow(R, "#9fe8ff", SPEAKER[0] - 0.12, SPEAKER[1], SPEAKER[2], 1.1, 0);
  // wall clock (left wall, faces +x): 03:16 and a live second hand
  const clk = live(R, 0.55, 0.55, 192, 192, CLOCK[0], CLOCK[1], CLOCK[2], (g, t) => {
    g.clearRect(0, 0, 192, 192); g.fillStyle = "#e9e0c6"; g.beginPath(); g.arc(96, 96, 90, 0, 7); g.fill(); g.strokeStyle = "#241726"; g.lineWidth = 7; g.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.lineWidth = 4; g.beginPath(); g.moveTo(96 + Math.sin(a) * 74, 96 - Math.cos(a) * 74); g.lineTo(96 + Math.sin(a) * 84, 96 - Math.cos(a) * 84); g.stroke(); }
    const s = o.clockSec ? o.clockSec(t) : 40 + t, sec = s % 60, min = 16 + Math.floor(s / 60);
    const hh = ((3 + min / 60) / 12) * 6.283, mm = ((min + sec / 60) / 60) * 6.283, ss = (Math.floor(sec) / 60) * 6.283;
    g.lineWidth = 8; g.beginPath(); g.moveTo(96, 96); g.lineTo(96 + Math.sin(hh) * 44, 96 - Math.cos(hh) * 44); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(96, 96); g.lineTo(96 + Math.sin(mm) * 68, 96 - Math.cos(mm) * 68); g.stroke();
    g.strokeStyle = "#d02a2a"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(96, 96); g.lineTo(96 + Math.sin(ss) * 78, 96 - Math.cos(ss) * 78); g.stroke();
  }, 1.0, Math.PI / 2);
  (clk.mesh.material as THREE.MeshBasicMaterial).transparent = true; (clk.mesh.material as THREE.MeshBasicMaterial).alphaTest = 0.5;
  // ceiling CCTV camera (KAM 21) in the front-left corner
  box(R, lam("#d8dbe2"), -3.75, 3.1, 1.25, 0.16, 0.14, 0.32, 0.6); const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.4, 0.3) })); camLed.position.set(-3.68, 3.2, 1.1); R.add(camLed);
  // door (front-right wall) with a sliver of platform light
  box(R, lam("#55606f"), 3.96, 0, 0.6, 0.08, 2.15, 0.95);
  pool(R, "#ffb46a", 3.3, 0.6, 1.2, 0.25);
  return (fr: Frame) => {
    const t = fr.t;
    wallTex.update(t, fr.u); feed.update(t, fr.u); lcd.update(t, fr.u); clk.update(t, fr.u); keyLabel.update(t, fr.u);
    const flk = o.flicker ? o.flicker(t) : 1;
    cold.intensity = 16 * flk; for (const m of tubes) (m.material as THREE.MeshBasicMaterial).color.setRGB(3.2 * flk, 3.6 * flk, 4.2 * flk);
    const rd = o.red ? o.red(t) : 0.5 + 0.5 * Math.sin(t * 5);
    redL.intensity = 14 * rd; redG.material.opacity = 0.3 + 0.7 * rd; (beacon.material as THREE.MeshBasicMaterial).color.setRGB(1 + 5 * rd, 0.2 + 0.4 * rd, 0.2 + 0.3 * rd);
    const on = o.wallOn ? o.wallOn(t) : 1; for (const l of wallGlow) l.intensity = 7 * on;
    const yaw = o.chairYaw ? o.chairYaw(t) : 0; chair.rotation.y = yaw;
    const pr = o.press ? o.press(t) : 0; key.position.y = PLAY[1] - 0.03 + 0.015 - 0.02 * pr; keyLabel.mesh.position.y = PLAY[1] + 0.003 - 0.02 * pr;
    const pl = o.play ? o.play(t) : 0; reels[0].rotation.y = -pl * t * 7; reels[1].rotation.y = -pl * t * 6.2;
    (led.material as THREE.MeshBasicMaterial).color.setRGB(pl > 0.5 ? 0.4 : 5, pl > 0.5 ? 5 : 0.4, 0.3);
    const sp = o.speak ? o.speak(t) : 0; spkGlow.material.opacity = sp; (spkLed.material as THREE.MeshBasicMaterial).color.setRGB(0.4 + 3 * sp, 2.5 + 2 * sp, 1.2 + 2 * sp);
    const oa = o.onAir ? o.onAir(t) : 0.15; anonsM.color.setRGB(0.35 + 1.6 * oa, 0.35 + 1.6 * oa, 0.35 + 1.6 * oa); anonsGlow.material.opacity = oa; (ring.material as THREE.MeshBasicMaterial).color.setRGB(0.3 + 4 * oa, 0.05 + 0.3 * oa, 0.05 + 0.3 * oa);
    void anons; void smooth;
  };
};
