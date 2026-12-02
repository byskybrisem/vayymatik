// Sahne 3 — Ölüm saati silinir, sonra herkesinki 03:18 olur.
import { defineScene, smooth, hash } from "./kit";
import { drawWrist } from "./draw";

const TIMES = ["03:41", "04:07", "03:52", "05:30", "03:29", "04:48", "03:36", "06:12", "03:58", "04:21", "05:03", "03:47"];
const XS = [-6.5, -4.2, -2.6, 0.9, 4.9, 6.2, 8.3, -8.8, 0.0, 10.0, -1.0, 5.4];
const ZS = [3.4, 1.4, 3.5, 2.0, 3.3, 1.2, 3.6, 2.4, 3.8, 2.9, 1.0, 3.9];
const EX = ["neutral", "nervous", "neutral", "stern", "neutral", "nervous", "dazed", "neutral", "stern", "nervous", "neutral", "dazed"] as const;

export default defineScene((c) => {
  const { w, f } = c;
  const [b0 = 40, b1 = 78, b2 = 135, b3 = 160, b4 = 200] = c.beats; // silindi, Sonra, değişti, üç, bilek
  w.setTrain(-400); w.setTimer("00:60"); w.setNote(0); w.setBtn(0.5); w.setDoor(0.7);
  w.clockHang.set(3, 17, 0); w.clockWall.set(3, 17, 0); w.setBoard("03:17", "--  --  --");
  if (f < b1 - 6) {
    // A: el bileği yakın planı (kameraya yapışık ek)
    const st = f < b0 - 14 ? "time" : f < b0 + 6 ? "glitch" : "blank";
    drawWrist(w, f, st, "03:41"); w.insert(true);
    c.camera([{ f: 0, p: [0, 2, 8], l: [0, 2, 0], fov: 40, roll: Math.sin(f / 18) * 1.5 }]);
    c.dof(0);
    return;
  }
  w.insert(false);
  const flipT = smooth((f - b2) / 10);
  const after = f >= b2 + 5;
  // kalabalık + ölüm saati etiketleri
  TIMES.forEach((tm, i) => {
    const x = XS[i], z = ZS[i], id = `p${i}`;
    w.char(id, { x, z, expr: f >= b4 ? "shock" : EX[i], look: f >= b4 ? 0 : (hash(i, 2) - 0.5) });
    const h = 1.0 + (i === 10 ? 1.25 : 1.95) + 0.5;
    const fl = f >= b2 && f < b2 + 10 ? flipT : 0;
    w.tag(x, h, z, after ? "03:18" : tm, 0.82, after ? [3.4, 0.9, 0.5] : [2.4, 0.7, 0.45], fl);
  });
  const mx = 2.9, mz = 2.1;
  w.char("mert", { x: mx, z: mz, expr: f >= b4 ? "dazed" : "shock", look: f >= b4 ? -0.4 : 0 });
  w.tag(mx, 1.0 + 1.78 + 0.5, mz, "--:--", 0.82, [0.9, 0.35, 0.3]);
  if (f < b4) {
    c.camera([
      { f: b1 - 6, p: [-10.5, 2.5, -1.4], l: [1.5, 2.6, 3.0], fov: 50, roll: 2 },
      { f: b4, p: [-7.0, 2.7, -1.0], l: [3.0, 2.6, 3.0], fov: 50, roll: 1 },
    ]);
    c.dof(0);
  } else {
    // donmuş kalabalığın ortasında Mert: yavaş yaklaşma
    c.camera([
      { f: b4, p: [1.0, 2.5, -0.6], l: [mx, 2.35, mz], fov: 44, roll: -3 },
      { f: b4 + 120, p: [2.3, 2.3, 0.2], l: [mx, 2.2, mz], fov: 34, roll: -4 },
    ]);
    c.dof(7, [mx, 2.2, mz]);
  }
  void b3;
});
