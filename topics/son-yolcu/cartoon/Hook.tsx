// Sahne 1 — Kanca: tren kalkar, Mert peronda kalır (03:16).
import { defineScene, Station, FLOOR } from "./kit";

const MERT: [number, number] = [-1.2, 1.7];
export default defineScene((c) => {
  const { w, f, t } = c;
  const b = c.beats[0] ?? 114; // "tren" satırı
  w.setTrain(Station.trainHead(t));
  w.clockHang.set(3, 16, 42 + t); w.clockWall.set(3, 16, 42 + t);
  w.setBoard("03:16", "KALKIŞ  PERON 2");
  w.setTimer("00:60");
  w.setNote(0); w.setBtn(0.55); w.setDoor(0.7);
  const early = f < b;
  w.char("mert", { x: MERT[0], z: MERT[1], expr: early ? (f < 54 ? "pained" : "nervous") : "dazed", look: early ? 0 : 0.6, headTilt: early ? 0 : 4 });
  const tr = Station.trainHead(t);
  if (f < b) {
    // A: yakın plan, arkasından tren akar
    c.camera([
      { f: 0, p: [0.2, 1.9, 4.7], l: [-1.2, 2.05, 1.7], fov: 44, roll: -6 },
      { f: 46, p: [-0.7, 2.1, 3.9], l: [-1.2, 2.1, 1.7], fov: 36, roll: -4 },
      { f: b, p: [-0.9, 2.15, 3.4], l: [-1.2, 2.15, 1.7], fov: 34, roll: -4 },
    ]);
    c.dof(11, [-1.2, 2.2, 1.7]);
  } else if (f < b + 62) {
    // B: geniş, tren uzaklaşır
    c.camera([
      { f: b, p: [-7.5, 1.9, 2.7], l: [4, 2.3, -2.4], fov: 46, roll: 2 },
      { f: b + 62, p: [-6.2, 2.0, 2.5], l: [5, 2.4, -2.4], fov: 46, roll: 1 },
    ]);
    c.dof(0);
  } else {
    // C: asılı saatin yakın planı
    c.camera([
      { f: b + 62, p: [2.4, 3.2, 3.5], l: [1.8, 3.65, 0.95], fov: 34, roll: 0 },
      { f: b + 160, p: [1.9, 3.62, 2.2], l: [1.8, 3.65, 0.95], fov: 28, roll: 0 },
    ]);
    c.dof(9, [1.8, 3.65, 0.95]);
  }
  void FLOOR; void tr;
});
