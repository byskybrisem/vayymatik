// Sahne 6 — A mı B mi? Sonucu göstermeden biter.
import { useVideoConfig } from "remotion";
import { defineScene, Station, smooth } from "./kit";

export default defineScene((c) => {
  const { w, f, t } = c;
  const { durationInFrames: D } = useVideoConfig();
  const [bA = 49, bB = 106, bL = 190, bC = 204] = c.beats; // A:, B:, bul, CTA
  w.clockHang.set(3, 17, 0); w.clockWall.set(3, 17, 0); w.setBoard("03:17", "--  --  --");
  const abs = (t0: number) => 60 - (t0 + 31.7 + 8.7) ; void abs;
  const s = Math.max(0, Math.ceil(60 - (t + 40.4 - 31.7)));
  w.setTimer(`00:${String(s).padStart(2, "0")}`, true);
  const pulse = 0.6 + 0.4 * Math.sin(t * 6);
  w.setBtn(f >= bA ? pulse : 0.55); w.setDoor(f >= bB ? 0.8 + 0.2 * pulse : 0.7);
  w.setLetters(f >= bA ? smooth((f - bA) / 8) : 0, f >= bB ? smooth((f - bB) / 8) : 0);
  // döngü: son kare, Hook'un ilk karesiyle aynı kompozisyon; tren Hook'un 0. karesindeki konuma 22 m/s ile varır
  const closing = f >= bC;
  w.setTrain(f >= bC - 20 ? 20.5 - (22 * (D - 1 - f)) / 30 : -400, false);
  if (closing) w.char("mert", { x: -1.2, z: 1.7, expr: "pained", look: 0, headTilt: 0 });
  else w.char("mert", { x: f < bA ? 0.2 : -1.4, z: 2.6, expr: f < bA ? "nervous" : f < bB ? "stern" : "dazed", look: f < bA ? 0 : f < bB ? -0.9 : 0.9 });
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
  } else if (!closing) {
    c.camera([
      { f: bL, p: [-1.4, 3.0, -8.5], l: [-1.4, 2.6, 4.9], fov: 52, roll: 0 },
      { f: bC, p: [-1.4, 2.8, -7.4], l: [-1.4, 2.55, 4.9], fov: 50, roll: 0 },
    ]);
    c.dof(0);
  } else {
    // Hook'un açılış kamerasına bağlanır (aynı poz, FOV, roll, DoF)
    c.camera([
      { f: bC, p: [0.6, 1.95, 4.1], l: [-1.2, 2.05, 1.7], fov: 40, roll: -5 },
      { f: D - 1, p: [0.2, 1.9, 4.7], l: [-1.2, 2.05, 1.7], fov: 44, roll: -6 },
    ]);
    c.dof(11, [-1.2, 2.2, 1.7]);
  }
  void Station;
});
