// Sahne 6 — A mı B mi? Sonucu göstermeden biter.
import { defineScene, Station, smooth } from "./kit";

export default defineScene((c) => {
  const { w, f, t } = c;
  const [bA = 49, bB = 106, bL = 190, bC = 204] = c.beats; // A:, B:, bul, CTA
  w.clockHang.set(3, 17, 0); w.clockWall.set(3, 17, 0); w.setBoard("03:17", "--  --  --");
  const abs = (t0: number) => 60 - (t0 + 31.7 + 8.7) ; void abs;
  const s = Math.max(0, Math.ceil(60 - (t + 40.4 - 31.7)));
  w.setTimer(`00:${String(s).padStart(2, "0")}`, true);
  const pulse = 0.6 + 0.4 * Math.sin(t * 6);
  w.setBtn(f >= bA ? pulse : 0.55); w.setDoor(f >= bB ? 0.8 + 0.2 * pulse : 0.7);
  w.setLetters(f >= bA ? smooth((f - bA) / 8) : 0, f >= bB ? smooth((f - bB) / 8) : 0);
  const end = f > bC + 60;
  // loop: perona yaklaşan far
  w.setTrain(f > bC + 20 ? 170 - (f - bC - 20) * 0.4 : -400, f > bC + 20);
  w.char("mert", { x: f < bA ? 0.2 : -1.4, z: 2.6, expr: f < bA ? "nervous" : f < bB ? "stern" : "dazed", look: f < bA ? 0 : f < bB ? -0.9 : 0.9 });
  if (f < bA) {
    c.camera([
      { f: 0, p: [0.35, 2.3, 0.35], l: [0.2, 2.2, 2.6], fov: 36, roll: -2 },
      { f: bA, p: [0.3, 2.25, 0.9], l: [0.2, 2.2, 2.6], fov: 32, roll: -3 },
    ]);
    c.dof(10, [0.2, 2.2, 2.6]);
  } else if (f < bB) {
    c.camera([
      { f: bA, p: [-4, 3.1, -0.9], l: [-4, 3.5, 4.8], fov: 48, roll: 2 },
      { f: bB, p: [-4, 3.1, 0.1], l: [-4, 3.5, 4.8], fov: 44, roll: 1 },
    ]);
    c.dof(0);
  } else if (f < bL) {
    c.camera([
      { f: bB, p: [4, 3.2, -0.9], l: [4, 3.55, 4.8], fov: 48, roll: -2 },
      { f: bL, p: [4, 3.2, 0.1], l: [4, 3.55, 4.8], fov: 44, roll: -1 },
    ]);
    c.dof(0);
  } else {
    c.camera([
      { f: bL, p: [-1.4, 3.0, -8.5], l: [-1.4, 2.6, 4.9], fov: 52, roll: 0 },
      { f: bC + 140, p: [-1.4, 2.7, -6.2], l: [-1.4, 2.5, 4.9], fov: 46, roll: 0 },
    ]);
    c.dof(0);
  }
  void end; void Station;
});
