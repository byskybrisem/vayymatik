// Premium cover still (not part of the episode timeline): Mert, the SAYAÇ screen with his own name and 03:17.
import React from "react";
import { scene, Spec, LOOK_STREET, WHO, front } from "./night";
import { plaza } from "./builders";
import { SPECS } from "./specs";

const cover: Spec = {
  ...SPECS.isim,
  look: { ...LOOK_STREET, gain: 0.95 },
  build: (ctx) => plaza(ctx, "mert", 3.2),
  cam: () => ({ pos: [0.3, 1.2, 7.5], look: [0, 5.0, -22], fov: 56 }),
  dof: () => ({ focus: [-0.9, 1.8, 2.0], cInf: 2 }),
  cast: ({ f }, cam) => {
    const places = [front(cam, WHO.mert, -0.9, 0, 2.0, { mode: "stand", expr: "shock", blink: 0, look: 0.5 }, 1.4)];
    return { places, fx: [] };
  },
};
export default scene(cover);
