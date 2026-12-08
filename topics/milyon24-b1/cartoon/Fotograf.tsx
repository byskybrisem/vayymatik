// Scene 5 "Fotograf": the message ends with a photo of the room taken while Emre slept (night-vision, from a high corner),
// then his horrified face, then the camera turns slowly to the dark window - only a faint silhouette hint across the
// street, never a clear figure. Frames: notify/photo arrives f36 ("fotograf"), "uyudugun" f93, "fotografi" f115, window turn f128+.
import React from "react";
import { RoomScene, RoomFrame, creep } from "./lib/roomscene";
import { CamState, clamp01, smooth, kick, lerp, lerp3, V3 } from "./lib/post";
import { PhonePose, countdown, Msg } from "./lib/phoneui";
import { CROPS, blinkAt, EmreOpts } from "./lib/emre";
import { RoomPhoto } from "./lib/photo";

const SIT: V3 = [-0.86, 0.58, -1.95];
const PHONE: PhonePose = { pos: [-0.86, 1.02, -1.38], rot: [-6, 0, -3] };
const T0 = 40 * 30; // countdown seconds already elapsed in story time before this scene (~40 s)

const compute = (f: number): RoomFrame => {
  const face = f >= 102 && f < 128, window_ = f >= 128;
  let cam: CamState;
  if (window_) {
    const k = smooth((f - 128) / 31);
    cam = { pos: [-0.86, 1.4, -0.1], look: lerp3([-0.86, 1.36, -1.95], [0.25, 1.55, -2.4], k), fov: lerp(38, 42, k), roll: lerp(3, -2, k) };
    cam = creep(cam, (f - 128) / 31, 0.12);
  } else if (face) {
    cam = creep({ pos: [-0.8, 1.42, -0.05], look: [-0.86, 1.36, -1.95], fov: 38, roll: -3 }, (f - 102) / 26, 0.3);
  } else {
    // phone insert: slow creep-in, a push-in on the photo when it lands
    const push = smooth((f - 36) / 30);
    cam = creep({ pos: [-0.86, lerp(1.05, 1.0, push), lerp(-1.07, -1.17, push)], look: [-0.86, lerp(1.02, 0.992, push), -1.38], fov: lerp(38, 33, push), roll: lerp(2, -2, push) }, f / 100, 0.02);
  }
  cam = { ...cam, pos: [cam.pos[0] + kick(f, 36, 0.01, 6) + kick(f, 106, 0.015, 7), cam.pos[1], cam.pos[2]] };
  const sec = Math.floor((T0 + f) / 30);
  const msgs: Msg[] = [
    { from: "them", text: "Bu para senin.", time: "07:43", pop: 1 },
    { from: "them", text: "Ama önümüzdeki 24 saat boyunca söylediğim her şeyi yapacaksın.", red: ["24 saat", "her şeyi"], time: "07:43", pop: 1 },
    { from: "them", text: "", time: "07:44", pop: (f - 36) / 8, photo: <RoomPhoto f={f} /> },
  ];
  const expr: EmreOpts["expr"] = f < 36 ? "stern" : f < 102 ? "nervous" : face ? "shock" : "shock";
  const tintK = face || window_ ? 0.85 : 0.92;
  return {
    cam, dof: face || window_ ? { cInf: 6, focus: [-0.86, 1.36, -1.95] } : { cInf: 14, focus: PHONE.pos },
    mood: window_ ? { dawn: 0.4, lamp: 0, stripes: 0.2 * (1 - smooth((f - 128) / 20)) + 0.1, phoneLight: 0, out: 0, hint: smooth((f - 134) / 20) } : { dawn: 1, lamp: 0, stripes: 1, phoneLight: 0 },
    duvet: 1,
    emre: { opts: { shirt: "tee", mode: "sit", expr, blink: blinkAt(f, 11), glow: face || window_ ? 0 : 1, look: -1 }, crop: face || window_ ? CROPS.sitFace : CROPS.sitBust, pivot: [300, 931], pos: SIT, roll: 0, k: face || window_ ? 3 : 1.5, tint: ["#c6d4ea", tintK] },
    phone: { pose: PHONE, lit: 1, hide: face || window_, ui: { mode: "chat", clock: "07:44", messages: msgs, typing: f < 30 ? f : null, countdown: countdown(86400 - sec), countdownIn: 1, countdownPulse: Math.max(0, 1 - (f % 30) / 9), listShift: 190 } },
  };
};
const Fotograf: React.FC<{ data?: Record<string, unknown> }> = () => <RoomScene compute={compute} />;
export default Fotograf;
