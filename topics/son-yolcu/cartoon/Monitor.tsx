// Sahne 4 — Güvenlik monitöründe kayıp kardeş.
import { defineScene, lerp, smooth } from "./kit";
import { drawMonitor } from "./draw";

export default defineScene((c) => {
  const { w, f } = c;
  const [b0 = 62, b1 = 130, b2 = 190] = c.beats; // gördüm, kardeş konuşmaya başlar, "döngü"
  w.setTrain(-400); w.setTimer("00:60"); w.setNote(0); w.setBtn(0.5); w.setDoor(0.7);
  w.clockHang.set(3, 17, 0); w.clockWall.set(3, 17, 0); w.setBoard("03:17", "--  --  --");
  const reveal = smooth((f - b0) / 12);
  const talk = f >= b1 && f < b1 + 70;
  drawMonitor(w, f, f < b0 ? 0 : f < b1 ? reveal : 1, talk, "03:17");
  const cut = b0 - 8;
  if (f < cut) {
    const k = smooth(f / cut);
    w.char("mert", { x: lerp(-1.6, 0.7, k), z: lerp(1.9, 2.95, k), mode: "stroll", phase: f / 30 * 1.8, expr: "stern", look: 0.4 });
    c.camera([
      { f: 0, p: [-3.8, 2.0, 0.6], l: [-1.2, 2.2, 2.0], fov: 46, roll: -2 },
      { f: cut, p: [-1.0, 2.1, 0.8], l: [1.6, 2.5, 3.1], fov: 42, roll: -1 },
    ]);
    c.dof(0);
  } else {
    w.char("mert", { x: 0.55, z: 2.95, expr: "nervous", look: 0.9, headTilt: 5 });
    c.camera([
      { f: cut, p: [2.5, 2.85, 0.35], l: [2.5, 2.85, 3.3], fov: 38 },
      { f: b2 + 70, p: [2.5, 2.85, 0.95], l: [2.5, 2.85, 3.3], fov: 36, roll: 1 },
    ]);
    c.dof(8, [2.5, 2.85, 3.28]);
  }
});
