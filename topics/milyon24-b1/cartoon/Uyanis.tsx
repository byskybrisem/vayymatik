// Scene 2 "Uyanis": morning light stripes through the blinds, Emre jolts up in bed (duvet slides off), shock turns to
// excitement, he grabs the phone from the nightstand and checks the balance again. Camera glides in on him.
import React from "react";
import { RoomScene, RoomFrame, cardPoint, easeOutBack, creep } from "./lib/roomscene";
import { CamKey, camAt, clamp01, smooth, lerp, lerp3, V3 } from "./lib/post";
import { PHONE_REST } from "./lib/room";
import { PhonePose, tl } from "./lib/phoneui";
import { CROPS, blinkAt, EmreOpts } from "./lib/emre";

const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [0.9, 1.35, 0.6], look: [-1.0, 0.8, -1.9], fov: 42, roll: 3 } },
  { f: 22, cam: { pos: [0.55, 1.3, 0.2], look: [-0.98, 1.0, -1.9], fov: 40, roll: 0 } },
  { f: 120, cam: { pos: [0.05, 1.3, -0.35], look: [-0.98, 1.2, -1.95], fov: 38, roll: 1 } },
];
const SIT: V3 = [-0.86, 0.58, -1.95], LIE: V3 = [-0.8, 0.72, -1.95];

const compute = (f: number): RoomFrame => {
  const cam = creep(camAt(KEYS, f), f / 120, 0.05);
  const up = clamp01((f - 9) / 15);
  const roll = 87 * (1 - easeOutBack(up));
  const pos = lerp3(LIE, SIT, smooth((f - 9) / 12));
  const eyes = f < 10 ? 1 : f < 30 ? blinkAt(f, 3) * 0 : blinkAt(f, 5);
  const expr: EmreOpts["expr"] = f < 12 ? "neutral" : f < 54 ? "shock" : f < 84 ? "relief_open" : f < 100 ? "shock" : "grin";
  const grab = f >= 40;
  // phone: rests, then flies to his hand (f24-40), then he holds it (drawn on the card)
  const hand = cardPoint(SIT, cam.pos, 344, 700, [300, 931], 0, 1);
  const k = smooth((f - 24) / 16);
  const rest = PHONE_REST;
  const flying: PhonePose = { pos: lerp3(rest.pos, [hand[0], hand[1] + 0.02, hand[2] + 0.05], k), rot: [lerp(-90, -12, k), lerp(14, 0, k), lerp(0, 6, k)], scale: 1 };
  const bal = tl(10000000);
  return {
    cam, dof: { cInf: 7, focus: [-1.2, 1.1, -1.95] },
    mood: { dawn: 1, lamp: 0, stripes: 1, phoneLight: f < 40 ? 0.8 : 0 },
    duvet: smooth((f - 10) / 16),
    emre: { opts: { shirt: "tee", mode: "sit", expr, blink: eyes, glow: grab ? 1 : 0, hold: grab ? "phone" : null, headTilt: f > 54 && f < 84 ? 4 : 0, look: f >= 84 && f < 100 ? 1 : 0 },
      crop: CROPS.sitBust, pivot: [300, 931], pos, roll: f < 9 ? 87 + Math.sin(f * 0.3) * 0.7 : roll, k: 1.5, tint: ["#c6d4ea", 0.95] },
    phone: { pose: flying, lit: 1, ui: { mode: "bank", clock: "07:42", balance: bal, balanceFlash: 0.3 }, hide: grab, blur: 2 },
  };
};
const Uyanis: React.FC<{ data?: Record<string, unknown> }> = () => <RoomScene compute={compute} />;
export default Uyanis;
