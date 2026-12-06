// Original set builders for BU ŞEHİRDE: meydan (plaza), karakol (police office), apartman koridoru (hall), istasyon (station).
import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import { Ctx, V3, apartment, box, cyl, plane, lam, glow, pool, lamp, ground, tex, hash, smooth, clamp01, Frame } from "./night";

export const MONO = '"DejaVu Sans Mono", "Liberation Mono", monospace';
export const SANS = '"DejaVu Sans", "Liberation Sans", sans-serif';
const emissive = (map: THREE.Texture, k = 1.5) => { const m = new THREE.MeshBasicMaterial({ map, toneMapped: true }); m.color.setRGB(k, k, k); return m; };

/** a canvas plane that redraws every frame (screens, clocks, papers) */
export const live = (root: THREE.Object3D, w: number, h: number, cw: number, ch: number, x: number, y: number, z: number, draw: (g: CanvasRenderingContext2D, t: number, u: number) => void, k = 1.5, ry = 0, rx = 0, rz = 0) => {
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const g = cv.getContext("2d")!; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), emissive(t, k));
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); root.add(m);
  return { mesh: m, update: (tt: number, u: number) => { draw(g, tt, u); t.needsUpdate = true; } };
};

const NAMES: [string, string][] = [["AYŞE KORKMAZ", "01:42"], ["HASAN ÇELİK", "05:31"], ["ZEYNEP ARSLAN", "00:12"], ["ORHAN DEMİR", "04:05"], ["NURAY ŞAHİN", "02:48"], ["KEMAL YILDIZ", "03:55"]];
/** the SAYAÇ: municipal death-list screen */
export const sayacDraw = (mode: "list" | "zero" | "mert", tOffset = 0) => (g: CanvasRenderingContext2D, t0: number) => {
  const t = t0 + tOffset, W = 1024, H = 448;
  g.fillStyle = "#06080f"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#ff3b3b"; g.lineWidth = 6; g.strokeRect(10, 10, W - 20, H - 20);
  g.font = `bold 34px ${MONO}`; g.fillStyle = "#ffd36b"; g.textBaseline = "middle";
  g.fillText("KIZILIRMAK BELEDİYESİ · SAYAÇ", 40, 52);
  g.fillStyle = "#ff3b3b"; g.fillRect(40, 82, W - 80, 4);
  if (mode === "list") {
    g.font = `bold 30px ${MONO}`; g.fillStyle = "#9fb4d8"; g.fillText("YARIN SAAT", W - 330, 52);
    NAMES.forEach(([n, h], i) => {
      const a = clamp01((t - 0.35 - i * 0.55) / 0.3); if (a <= 0) return;
      const y = 130 + i * 52; g.globalAlpha = a;
      g.font = `bold 40px ${MONO}`; g.fillStyle = "#ffd36b"; g.fillText(n, 50 + (1 - a) * 40, y);
      g.fillStyle = "#ff5a4d"; g.fillText(h, W - 220, y); g.globalAlpha = 1;
    });
  } else if (mode === "zero") {
    g.textAlign = "center"; g.font = `bold 38px ${MONO}`; g.fillStyle = "#9fb4d8"; g.fillText("SİSTEM · KESİNTİSİZ", W / 2, 140);
    const yrs = Math.min(23, Math.floor(clamp01(t / 1.4) * 23));
    g.font = `bold 130px ${MONO}`; g.fillStyle = "#ffd36b"; g.fillText(String(yrs).padStart(2, "0") + " YIL", W / 2, 245);
    g.font = `bold 54px ${MONO}`; g.fillStyle = "#6bffb0"; g.fillText("HATA: 0", W / 2, 350); g.textAlign = "left";
  } else {
    const a = clamp01(t / 0.5); const flick = 0.75 + 0.25 * Math.sin(t * 38);
    g.fillStyle = "#9fb4d8"; g.font = `bold 34px ${MONO}`; g.fillText("YARIN · YENİ KAYIT", 50, 135);
    g.globalAlpha = a; g.fillStyle = `rgba(255,59,59,${flick})`; g.fillRect(30, 165, W - 60, 92);
    g.fillStyle = "#fff"; g.font = `bold 66px ${MONO}`; g.fillText("MERT AYDIN", 56, 213);
    const b = clamp01((t - 1.9) / 0.4);
    g.globalAlpha = b; g.fillStyle = "#ffd36b"; g.font = `bold 40px ${MONO}`; g.fillText("ÖLÜM SAATİ", 56, 322);
    g.fillStyle = "#ff3b3b"; g.font = `bold 140px ${MONO}`; g.fillText("03:17", 380, 330); g.globalAlpha = 1;
  }
  for (let y = 0; y < H; y += 5) { g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(0, y, W, 2); } // scanlines
};

// ---------------- plaza ----------------
export const plaza = (ctx: Ctx, mode: "list" | "zero" | "mert", tOffset = 0) => {
  const R = ctx.root;
  ground(R, 120, 120, 0, -14);
  apartment(R, 0, -30, 28, 8, 6, 0, 3, "#3d4766", 0.18);
  box(R, lam("#0a0e1a"), 0, 5.2, -25.85, 16.4, 8.0, 0.5);
  const s = live(R, 15.4, 6.7, 1024, 448, 0, 5.4 + 3.35, -25.57, sayacDraw(mode, tOffset), 1.7);
  const red = new THREE.PointLight("#ff4a3d", 34, 30, 1.7); red.position.set(0, 8.6, -22); R.add(red);
  glow(R, "#ff4a3d", 0, 9, -24.5, 22, 0.16);
  pool(R, "#ff5a48", 0, -16, 11, 0.22);
  apartment(R, -22, -24, 14, 12, 7, 0, 2, "#46506f", 0.32);
  apartment(R, 22, -24, 14, 12, 8, 0, 5, "#3f4a68", 0.3);
  apartment(R, -28, -6, 12, 16, 6, Math.PI / 2, 4, "#4a5473", 0.35);
  apartment(R, 28, -6, 12, 16, 6, -Math.PI / 2, 7, "#434d6b", 0.3);
  apartment(R, -16, 14, 14, 10, 5, Math.PI, 8, "#434d6b", 0.3);
  apartment(R, 18, 16, 14, 10, 6, Math.PI, 6, "#46506f", 0.3);
  apartment(R, -40, -30, 14, 14, 9, 0, 9, "#3a4360", 0.35);
  apartment(R, 42, -34, 14, 14, 10, 0, 10, "#39425e", 0.3);
  // clock tower (belediye saat kulesi)
  const stone = lam("#59607a");
  box(R, stone, -13, 0, -12, 3.2, 12, 3.2); box(R, stone, -13, 12, -12, 3.8, 1.0, 3.8); box(R, lam("#30384f"), -13, 13, -12, 2.6, 1.8, 2.6);
  live(R, 2.2, 2.2, 256, 256, -13, 10, -10.35, (g, t) => {
    g.fillStyle = "#f2e8c9"; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.strokeStyle = "#241726"; g.lineWidth = 8; g.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); g.lineWidth = 6; g.stroke(); }
    const hh = ((3 + 0.2833) / 12) * 6.283, mm = (17 / 60) * 6.283; g.lineWidth = 10; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(hh) * 60, 128 - Math.cos(hh) * 60); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(mm) * 92, 128 - Math.cos(mm) * 92); g.stroke();
  }, 0.9);
  // plane tree
  const bark = lam("#2b2230"), leaf = lam("#2f5a4a");
  cyl(R, bark, 9.5, 0, -9, 0.45, 4.8, 8);
  for (const [dx, dy, dz, r] of [[0, 6.2, 0, 3.0], [-1.7, 5.2, 0.8, 2.2], [1.8, 5.5, -0.9, 2.4], [0.4, 7.6, 0.2, 2.0]] as [number, number, number, number][]) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leaf); m.position.set(9.5 + dx, dy, -9 + dz); m.castShadow = true; m.receiveShadow = true; R.add(m);
  }
  // benches, kiosk, fountain base
  for (const x of [-6, 6]) { box(R, lam("#3b2f2c"), x, 0.45, -3, 2.0, 0.1, 0.6); box(R, lam("#222"), x, 0, -3.25, 2.0, 0.9, 0.08); }
  box(R, lam("#5a3d36"), 15, 0, -2, 3.2, 3.2, 2.6); box(R, lam("#ffcb6b"), 15, 1.2, -0.67, 2.4, 1.0, 0.05).material = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.9) });
  cyl(R, lam("#4b5470"), 0, 0, -7.5, 2.4, 0.5, 20);
  const lamps: [number, number, boolean][] = [[-8, -6, true], [8, -6, true], [-10, -17, false], [10, -17, false], [-5, 5, true], [5, 5, false], [-14, -2, false], [14, -3, false]];
  for (const [x, z, l] of lamps) lamp(R, x, z, { light: l });
  return (fr: Frame) => s.update(fr.t, fr.u);
};

// ---------------- police office ----------------
export const police = (ctx: Ctx, file: { x: (t: number) => number; y: (t: number) => number; z: (t: number) => number; open?: (t: number) => number }) => {
  const R = ctx.root;
  const floor = lam("#3a2a2a", { map: tex(256, 256, (g) => { g.fillStyle = "#4a3434"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#3a2828" : "#523a38"; g.fillRect(i * 32, 0, 30, 256); } }) });
  (floor.map as THREE.Texture).repeat.set(3, 3);
  plane(R, floor, 0, 0, -3, 14, 14, -Math.PI / 2);
  const wall = lam("#7a7f6b", { map: tex(256, 256, (g) => { g.fillStyle = "#8b8f78"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#5e6254"; g.fillRect(0, 160, 256, 96); for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(0,0,0,${hash(i) * 0.06})`; g.fillRect(hash(i, 2) * 256, hash(i, 3) * 160, 20, 2); } }) });
  (wall.map as THREE.Texture).repeat.set(3, 1);
  plane(R, wall, 0, 2.5, -9, 14, 5, 0); plane(R, wall, -7, 2.5, -3, 12, 5, 0, Math.PI / 2); plane(R, wall, 7, 2.5, -3, 12, 5, 0, -Math.PI / 2);
  plane(R, lam("#14182a"), 0, 5.02, -3, 14, 12, Math.PI / 2);
  // window onto the plaza: red Sayaç glow
  live(R, 3.4, 2.2, 256, 160, 3.4, 2.6, -8.9, (g, t) => { const gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, "#0b1226"); gr.addColorStop(1, "#27324f"); g.fillStyle = gr; g.fillRect(0, 0, 256, 160); g.fillStyle = "#ff4a3d"; g.fillRect(88, 62, 80, 28 + 3 * Math.sin(t * 5)); g.fillStyle = "#06080f"; g.fillRect(124, 0, 8, 160); g.fillRect(0, 76, 256, 8); }, 1.0);
  box(R, lam("#151a2c"), 3.4, 1.4, -8.95, 3.9, 2.6, 0.2);
  // cabinets
  for (let i = 0; i < 4; i++) { box(R, lam("#4b5a55"), -5.6 + i * 1.3, 0, -8.5, 1.2, 2.3, 0.6); box(R, lam("#222"), -5.6 + i * 1.3, 1.1, -8.18, 0.7, 0.05, 0.04); }
  box(R, lam("#4b5a55"), -6.6, 0, -6.5, 0.6, 2.3, 1.4);
  // desk + lamp
  const wood = lam("#5b3d2c");
  box(R, wood, 0, 0.78, -4.2, 3.0, 0.12, 1.4); box(R, wood, -1.3, 0, -4.2, 0.12, 0.8, 1.2); box(R, wood, 1.3, 0, -4.2, 0.12, 0.8, 1.2); box(R, wood, 0, 0.05, -4.75, 2.6, 0.75, 0.05);
  cyl(R, lam("#1b2a1f"), -1.0, 0.9, -4.5, 0.22, 0.3, 10); cyl(R, lam("#222"), -1.0, 0.9, -4.5, 0.03, 0.45, 6);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 1.7) })); bulb.position.set(-1.0, 1.62, -4.5); R.add(bulb);
  const dl = new THREE.PointLight("#ffc77a", 14, 11, 1.4); dl.position.set(-1.0, 1.7, -4.3); dl.castShadow = false; R.add(dl);
  glow(R, "#ffc77a", -1.0, 1.6, -4.5, 3.2, 0.5); pool(R, "#ffc77a", -0.4, -4.1, 2.4, 0.5, 0.82);
  // wall clock: 03:00
  live(R, 0.9, 0.9, 128, 128, -2.4, 3.6, -8.9, (g) => { g.fillStyle = "#e7ddc2"; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = "#241726"; g.lineWidth = 5; g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 36, 64); g.stroke(); g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 14); g.stroke(); }, 0.9);
  // the file (folder): moves from the cabinet to the desk and opens
  const folder = new THREE.Group(); R.add(folder);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.035, 0.86), lam("#b08a4e")); cover.castShadow = true; folder.add(cover);
  const lid = new THREE.Group(); lid.position.set(-0.31, 0.02, 0); folder.add(lid);
  const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.86), lam("#c19b5c")); lidM.position.set(0.31, 0, 0); lid.add(lidM);
  const stamp = tex(256, 256, (g) => { g.fillStyle = "#d8c9a0"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#a02a2a"; g.font = `bold 38px ${MONO}`; g.fillText("ARŞİV", 70, 120); g.font = `bold 30px ${MONO}`; g.fillText("KAPALI", 80, 160); });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshLambertMaterial({ map: stamp })); label.rotation.x = -Math.PI / 2; label.position.set(0.31, 0.014, 0); lid.add(label);
  const photos = new THREE.Group(); folder.add(photos);
  const photoTex = (k: number) => tex(320, 240, (g) => {
    g.fillStyle = "#b8a27c"; g.fillRect(0, 0, 320, 240);
    const gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, "#6e5a43"); gr.addColorStop(1, "#3f3226"); g.fillStyle = gr; g.fillRect(14, 14, 292, 186);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,240,200,${hash(i, k) * 0.07})`; g.fillRect(14 + hash(i, 2 + k) * 290, 14 + hash(i, 3 + k) * 186, 3, 3); }
    g.strokeStyle = "rgba(235,235,225,0.9)"; g.lineWidth = 4; g.setLineDash([9, 6]); g.beginPath();
    g.arc(86 + k * 18, 110, 17, 0, 7); g.moveTo(104 + k * 18, 118); g.lineTo(190 + k * 14, 124); g.moveTo(120 + k * 18, 118); g.lineTo(150 + k * 12, 94); g.moveTo(125 + k * 18, 124); g.lineTo(158 + k * 12, 152); g.moveTo(190 + k * 14, 124); g.lineTo(234, 100); g.moveTo(190 + k * 14, 124); g.lineTo(238, 150); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#2a1e16"; g.font = `bold 22px ${MONO}`; g.fillText(k === 0 ? "14.03.2009" : "ARŞİV " + (k + 6), 20, 224);
    if (k === 0) { g.strokeStyle = "#b02a2a"; g.lineWidth = 3; g.strokeRect(14, 206, 180, 28); }
  });
  [[0.13, 0.034, -0.12, 0.2], [0.2, 0.026, 0.2, -0.28], [0.02, 0.02, 0.0, 0.1]].forEach(([x, y, z, ry], k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.225), new THREE.MeshLambertMaterial({ map: photoTex(k), emissive: "#3a2c1c" }));
    m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, y, z); photos.add(m);
  });
  return (fr: Frame) => {
    const t = fr.t;
    photos.visible = (file.open ? file.open(t) : 0) > 0.5;
    folder.position.set(file.x(t), file.y(t), file.z(t));
    lid.rotation.z = (file.open ? file.open(t) : 0) * Math.PI * 0.92;
  };
};

// ---------------- apartment hall ----------------
export const hall = (ctx: Ctx, o: { flicker?: (t: number) => number; cold?: (t: number) => number; red?: (t: number) => number; letter?: (t: number) => { x: number; y: number; z: number; rx: number; ry: number } | null }) => {
  const R = ctx.root;
  const wp = tex(256, 256, (g) => { g.fillStyle = "#58607a"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)"; g.fillRect(i * 16, 0, 8, 256); } g.fillStyle = "#3a3350"; g.fillRect(0, 180, 256, 76); });
  const wall = lam("#ffffff", { map: wp }); wp.repeat.set(5, 1);
  plane(R, wall, -1.7, 1.5, -2, 14, 3.2, 0, Math.PI / 2); plane(R, wall, 1.7, 1.5, -2, 14, 3.2, 0, -Math.PI / 2);
  plane(R, wall, 0, 1.5, -9, 3.4, 3.2, 0, 0); plane(R, lam("#1b1f33"), 0, 3.1, -2, 3.4, 14, Math.PI / 2);
  const fl = lam("#ffffff", { map: tex(128, 128, (g) => { g.fillStyle = "#3b3340"; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? "#4a4150" : "#302a38"; g.fillRect(i * 32, j * 32, 32, 32); } }) });
  (fl.map as THREE.Texture).repeat.set(2, 10); plane(R, fl, 0, 0, -2, 3.4, 14, -Math.PI / 2);
  // door (left wall, z = -1.2) + mat + gap light
  const door = lam("#7a4b30", { map: tex(128, 256, (g) => { g.fillStyle = "#8a5535"; g.fillRect(0, 0, 128, 256); g.strokeStyle = "#5a3520"; g.lineWidth = 6; g.strokeRect(14, 14, 100, 100); g.strokeRect(14, 138, 100, 104); }) });
  box(R, door, -1.66, 0, -1.2, 0.12, 2.2, 1.0); box(R, lam("#15182a"), -1.64, 0, -1.2, 0.18, 2.34, 1.16).castShadow = false;
  box(R, lam("#d5b25a"), -1.58, 1.0, -0.8, 0.06, 0.1, 0.1);
  plane(R, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.6), side: THREE.DoubleSide }), -1.45, 0.02, -1.2, 0.04, 0.9, 0, 0, 0); // light sliver under door
  box(R, lam("#4a2c3a"), -1.1, 0.0, -1.2, 0.9, 0.03, 0.6);
  // number plate, wall clock
  box(R, lam("#d8d0bc"), -1.62, 1.8, -1.2, 0.04, 0.16, 0.34);
  live(R, 0.7, 0.7, 128, 128, 1.65, 2.2, -3.4, (g) => { g.fillStyle = "#e7ddc2"; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = "#241726"; g.lineWidth = 5; g.stroke(); const hh = (3.26 / 12) * 6.283, mm = (15 / 60) * 6.283; g.lineWidth = 6; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(hh) * 30, 64 - Math.cos(hh) * 30); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(mm) * 46, 64 - Math.cos(mm) * 46); g.stroke(); }, 0.8, -Math.PI / 2);
  // far end: stairs up into the dark
  for (let i = 0; i < 6; i++) box(R, lam("#4a4258"), 0.3, i * 0.18, -8.4 + i * -0.0, 1.8, 0.18, 0.7 - i * 0.0).position.set(0.3, 0.09 + i * 0.18, -7.2 - i * 0.4);
  // ceiling lamp (flickers)
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.8, 1.9) })); bulb.position.set(0, 2.95, -2.5); R.add(bulb);
  const cl = new THREE.PointLight("#ffc979", 26, 12, 1.4); cl.position.set(0, 2.7, -2.5); R.add(cl);
  const hg = glow(R, "#ffc979", 0, 2.8, -2.5, 3.0, 0.7);
  // cold light from the far dark (Deniz)
  const cold = new THREE.PointLight("#7fe0d6", 0, 14, 1.6); cold.position.set(0, 1.6, -7.6); R.add(cold);
  const redL = new THREE.PointLight("#ff3b30", 0, 16, 1.5); redL.position.set(0, 1.8, -8.6); R.add(redL);
  // the letter
  const letterTex = tex(256, 256, (g) => { g.fillStyle = "#efe3c4"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#6b4f3a"; g.font = `italic 28px "DejaVu Serif", serif`; g.fillText("Mert’e", 28, 70); g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, 0, 256, 6); });
  const letter = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshLambertMaterial({ map: letterTex, emissive: "#b88a50", emissiveIntensity: 0.75, side: THREE.DoubleSide })); letter.castShadow = true; R.add(letter);
  return (fr: Frame) => {
    const t = fr.t;
    const fl = o.flicker ? o.flicker(t) : 1;
    cl.intensity = 26 * fl; (bulb.material as THREE.MeshBasicMaterial).color.setRGB(5 * fl, 3.8 * fl, 1.9 * fl);
    const lp = o.letter?.(t);
    if (lp) { letter.visible = true; letter.position.set(lp.x, lp.y, lp.z); letter.rotation.set(lp.rx, lp.ry, 0); } else letter.visible = false;
    hg.material.opacity = fl;
    cold.intensity = o.cold ? o.cold(t) : 0; redL.intensity = o.red ? o.red(t) : 0;
  };
};

// ---------------- station ----------------
export const station = (ctx: Ctx, o: { clockSec: (t: number) => number; ab?: boolean; train?: boolean }) => {
  const R = ctx.root;
  const conc = lam("#6b7390", { map: tex(256, 256, (g) => { g.fillStyle = "#6b7390"; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { g.fillStyle = "rgba(0,0,0,0.14)"; g.fillRect(i * 32, 0, 2, 256); } for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${hash(i) * 0.08})`; g.fillRect(hash(i, 3) * 256, hash(i, 4) * 256, 3, 3); } }) });
  (conc.map as THREE.Texture).repeat.set(4, 20);
  plane(R, conc, 0.5, 0.0, -30, 9, 120, -Math.PI / 2); // platform
  box(R, lam("#d9c25a"), -3.6, 0.012, -30, 0.2, 0.02, 120).castShadow = false; // safety line
  ground(R, 200, 200, 0, -30, "#46557a").position.y = -1.2;
  // rails + sleepers
  for (const x of [-6.7, -5.3]) box(R, lam("#4a4f60"), x, -1.15, -30, 0.1, 0.16, 120);
  for (let i = 0; i < 60; i++) box(R, lam("#3a2f30"), -6.0, -1.2, 28 - i * 2, 2.2, 0.08, 0.34, 0, false);
  // canopy + pillars with lamps
  for (let i = 0; i < 6; i++) { const z = 4 - i * 9; cyl(R, lam("#3a4258"), 3.2, 0, z, 0.16, 4.4, 8); box(R, lam("#2a3148"), 0, 4.4, z, 8, 0.18, 0.6); lamp(R, 3.4, z, { light: i < 3, h: 4.2, k: 0.9 }); }
  box(R, lam("#242b42"), 0, 4.6, -22, 8, 0.2, 60);
  // station building with a big clock
  apartment(R, 12, -8, 12, 14, 3, -Math.PI / 2, 12, "#575f7c", 0.22);
  const clk = live(R, 2.2, 2.2, 256, 256, 4.93, 3.6, -3, (g, t) => {
    g.fillStyle = "#f2e8c9"; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.strokeStyle = "#241726"; g.lineWidth = 8; g.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); g.lineWidth = 6; g.stroke(); }
    const s = o.clockSec(t); const sec = s % 60, min = 15 + Math.floor(s / 60);
    const hh = ((3 + min / 60) / 12) * 6.283, mm = ((min + sec / 60) / 60) * 6.283, ss = (sec / 60) * 6.283;
    g.strokeStyle = "#241726"; g.lineWidth = 10; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(hh) * 58, 128 - Math.cos(hh) * 58); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(mm) * 92, 128 - Math.cos(mm) * 92); g.stroke();
    g.strokeStyle = "#d02a2a"; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(ss) * 104, 128 - Math.cos(ss) * 104); g.stroke();
  }, 1.1, -Math.PI / 2);
  glow(R, "#ffe2a0", 4.6, 3.6, -3, 4, 0.35);
  if (o.train !== false) {
  // the train (last train 03:16): cars with lit windows + headlights
  const carTex = tex(512, 128, (g) => { g.fillStyle = "#3a5f78"; g.fillRect(0, 0, 512, 128); g.fillStyle = "#c9ccd6"; g.fillRect(0, 74, 512, 8); for (let i = 0; i < 8; i++) { g.fillStyle = "#ffcf7a"; g.fillRect(14 + i * 62, 22, 46, 38); } });
  const carEm = tex(512, 128, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 512, 128); for (let i = 0; i < 8; i++) { g.fillStyle = "#ffcf7a"; g.fillRect(14 + i * 62, 22, 46, 38); } });
  const cm = lam("#ffffff", { map: carTex, emissive: "#ffffff", emissiveMap: carEm, emissiveIntensity: 1.5 });
  for (let i = 0; i < 4; i++) { const z = -2 - i * 12.6; box(R, [cm, cm, lam("#2c3c52"), lam("#1a2030"), lam("#2c3c52"), lam("#2c3c52")], -6.0, -1.0, z - 5, 2.8, 4.6, 12); }
  box(R, lam("#2c3c52"), -6.0, -1.0, 6, 2.8, 4.6, 4.5);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.6, 5.2) }));
  for (const dx of [-0.8, 0.8]) { const h = hl.clone(); h.position.set(-6.0 + dx, 0.6, 8.3); R.add(h); }
  glow(R, "#fff2cf", -6.0, 0.7, 8.6, 5.5, 0.9);
  }
  // far city + red Sayaç glow on the horizon
  for (let i = 0; i < 14; i++) apartment(R, -60 + i * 10, -120 - hash(i) * 30, 8 + hash(i, 2) * 5, 8, 4 + Math.floor(hash(i, 3) * 6), 0, 20 + i, "#323b58", 0.3);
  glow(R, "#ff4a3d", 6, 14, -125, 80, 0.5);
  return (fr: Frame) => clk.update(fr.t, fr.u);
};
