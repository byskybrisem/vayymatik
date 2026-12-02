// Sahne 2 — Saatler durur: 03:17'de peronun ve şehrin bütün saatleri donar.
import { defineScene, hash } from "./kit";

export default defineScene((c) => {
  const { w, f } = c;
  const [b0 = 14, b1 = 74, b2 = 110] = c.beats;
  w.setTrain(-400); w.setTimer("00:60"); w.setNote(0); w.setBtn(0.55); w.setDoor(0.7);
  const stopped = f >= b0;
  // son saniyeler: 03:16:57 → 03:17:00, sonra ikinci ibre donar ve titrer
  const sec = stopped ? 0 : 57 + (f / Math.max(1, b0)) * 2.9;
  const quiver = stopped && f < b0 + 10 ? 0.7 * Math.sin((f - b0) * 2.6) * (1 - (f - b0) / 10) : 0;
  const mm = stopped ? 17 : 16, ss = stopped ? quiver : sec;
  w.clockHang.set(3, mm, ss); w.clockWall.set(3, mm, ss);
  for (const t of w.towers) t.set(3, 17, 0);
  w.setBoard(stopped ? "03:17" : "03:16", stopped ? "--  --  --" : "KALKTI");
  w.char("mert", { x: -1.2, z: 1.7, expr: f < b1 ? "shock" : "dazed", look: f < b1 ? 0 : -0.5 });
  if (f < b1) {
    c.camera([
      { f: 0, p: [2.45, 3.3, 2.7], l: [1.8, 3.65, 0.95], fov: 30 },
      { f: b1, p: [1.95, 3.6, 1.9], l: [1.8, 3.65, 0.95], fov: 26 },
    ]);
    c.dof(8, [1.8, 3.65, 0.95]);
  } else if (f < b2) {
    // şehir silueti, saat kuleleri
    c.camera([
      { f: b1, p: [-9, 5.6, 3.0], l: [10, 30, -60], fov: 56, roll: -2 },
      { f: b2, p: [-6, 8.2, 3.0], l: [14, 36, -60], fov: 52, roll: -1 },
    ]);
    c.dof(0);
  } else {
    // donmuş peron: duvar saati, kalabalık
    const frozen = ["p0", "p3", "p6", "p9"] as const;
    const xs = [-4.4, 3.0, 5.5, -7.2];
    frozen.forEach((id, i) => w.char(id, { x: xs[i], z: 3.0 + hash(i, 4) * 0.8, expr: "shock", look: 0.2 }));
    c.camera([
      { f: b2, p: [1.8, 2.6, 0.8], l: [0.2, 3.9, 4.95], fov: 52, roll: 3 },
      { f: b2 + 120, p: [1.2, 2.9, 1.4], l: [0.2, 3.9, 4.95], fov: 44, roll: 2 },
    ]);
    c.dof(6, [0.2, 3.9, 4.95]);
  }
});
