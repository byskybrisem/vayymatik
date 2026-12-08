// Scene 1 "Bakiye" (0-2.4 s): pitch-dark bedroom, the phone on the nightstand is already lit, the balance rolls up to
// 10.000.000,00 TL, the camera slams in on the screen and the impact shakes the frame. Emre sleeps in the background.
import React from "react";
import { RoomScene, RoomFrame, shake, creep } from "./lib/roomscene";
import { CamKey, camAt, kick, lerp, smooth, clamp01, CamState } from "./lib/post";
import { PHONE_REST } from "./lib/room";
import { PhonePose, tl } from "./lib/phoneui";
import { CROPS } from "./lib/emre";

const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-1.27, 0.7, -0.88], look: [-1.43, 0.52, -1.1], fov: 40, roll: -5 } },
  { f: 30, cam: { pos: [-1.4, 0.78, -0.9], look: [-1.43, 0.515, -1.1], fov: 38, roll: -2 } },
  { f: 72, cam: { pos: [-1.43, 0.78, -0.97], look: [-1.43, 0.5125, -1.1], fov: 36, roll: 0 } },
];
const POSE: PhonePose = { pos: PHONE_REST.pos, rot: [-90, 6, 0] };

const compute = (f: number): RoomFrame => {
  let cam = camAt(KEYS, f);
  cam = creep(cam, f / 72, 0.03);
  cam = shake(cam, kick(f, 15, 1, 8), 0.03);
  // balance: 212,40 for two frames, then a fast roll to the full amount, a slam at f15
  const t = clamp01((f - 2) / 13);
  const value = f < 2 ? 212.4 : t >= 1 ? 10000000 : 10000000 * (1 - Math.pow(1 - t, 3.2));
  const slam = f < 15 ? 1 : 1 + 0.1 * Math.max(0, 1 - (f - 15) / 6) ** 2;
  const flash = f < 15 ? 0.2 : Math.max(0.25, 1 - (f - 15) / 24);
  const pulse = 1 + 0.015 * Math.sin(f * 0.5);
  return {
    cam, dof: { cInf: f < 24 ? 12 : 9, focus: POSE.pos },
    mood: { dawn: 0, lamp: 0.45, stripes: 0, phoneLight: 1.1 },
    duvet: 0,
    emre: { opts: { shirt: "tee", mode: "sit", expr: "neutral", blink: 1, glow: 0.8 }, crop: CROPS.sitBust, pivot: [300, 931], pos: [-0.78, 0.74, -1.95], roll: 87 + Math.sin(f * 0.07) * 0.6, k: 1.5, tint: ["#8fa6d8", 0.6] },
    phone: {
      pose: POSE, lit: pulse, blur: 0,
      ui: { mode: "bank", clock: "07:42", balance: tl(value), balanceScale: slam, balanceFlash: flash },
    },
  };
};

const Bakiye: React.FC<{ data?: Record<string, unknown> }> = () => <RoomScene compute={compute} />;
export default Bakiye;
