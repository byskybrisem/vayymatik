// Sahne 5 — Bir dakika, kırmızı düğme ve kendi el yazısıyla not.
import { defineScene, smooth } from "./kit";

export default defineScene((c) => {
  const { w, f, t } = c;
  const [b0 = 78, b1 = 190, b2 = 215] = c.beats; // Kırmızı, not, "Bu düğmeye"
  w.setTrain(-400);
  w.clockHang.set(3, 17, 0); w.clockWall.set(3, 17, 0); w.setBoard("03:17", "--  --  --");
  // 60 saniyelik gerçek geri sayım: sahne başından itibaren
  const left = Math.max(0, 60 - Math.max(0, f - 3) / 30);
  const s = Math.ceil(left);
  w.setTimer(`00:${String(s).padStart(2, "0")}`, s <= 20);
  w.setBtn(0.65 + 0.35 * Math.sin(t * 5.5)); w.setDoor(0.7);
  w.setNote(f < b2 ? 0 : (f - b2) / 38);
  if (f < b0 - 6) {
    w.char("mert", { x: -2.9, z: 3.4, expr: "shock", look: -0.5, headTilt: -4 });
    c.camera([
      { f: 0, p: [-3.2, 3.2, 1.6], l: [-4, 3.85, 4.9], fov: 36, roll: 3 },
      { f: b0, p: [-3.5, 3.4, 2.3], l: [-4, 3.85, 4.9], fov: 32, roll: 2 },
    ]);
    c.dof(7, [-4, 3.85, 4.85]);
  } else if (f < b1 - 4) {
    w.char("mert", { x: -2.7, z: 3.3, expr: "nervous", look: -0.8 });
    c.camera([
      { f: b0 - 6, p: [-4, 2.35, 1.4], l: [-4, 2.35, 4.7], fov: 40 },
      { f: b1, p: [-4, 2.4, 2.7], l: [-4, 2.35, 4.7], fov: 34 },
    ]);
    c.dof(8, [-4, 2.35, 4.7]);
  } else {
    c.camera([
      { f: b1 - 4, p: [-4, 1.9, 2.7], l: [-4, 1.4, 4.86], fov: 34 },
      { f: b2 + 70, p: [-4, 1.45, 3.7], l: [-4, 1.35, 4.86], fov: 26 },
    ]);
    c.dof(8, [-4, 1.35, 4.855]);
  }
  void smooth;
});
