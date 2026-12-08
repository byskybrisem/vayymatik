// Scene 3 "Mesaj": insert shots of the phone (banner from "Bilinmeyen Numara", two messages, typing dots, then the
// red 24:00:00 countdown that starts ticking on "yirmi dort saat") alternating with tense close-ups of Emre's face.
// Timeline in frames (30 fps, scene starts 0.15 s before "telefonuna"): banner ~f22 ("mesaj"), bubble 1 f64 ("Bu para
// senin."), bubble 2 f98 ("Ama..."), countdown f121 ("yirmi"), then it ticks once per second.
import React from "react";
import { RoomScene, RoomFrame, creep } from "./lib/roomscene";
import { CamState, clamp01, smooth, kick, V3 } from "./lib/post";
import { PhonePose, countdown, Msg } from "./lib/phoneui";
import { CROPS, blinkAt, EmreOpts } from "./lib/emre";

const SIT: V3 = [-0.86, 0.58, -1.95];
const PHONE: PhonePose = { pos: [-0.86, 1.02, -1.38], rot: [-6, 0, -3] };
const FACES: [number, number][] = [[34, 62], [140, 172]];
const inFace = (f: number) => FACES.findIndex(([a, b]) => f >= a && f < b);

const phoneCam = (f: number, i: number): CamState => ({ pos: [-0.86 + 0.02 * Math.sin(i * 2.1), 1.05, -1.07], look: [-0.86, 1.02, -1.38], fov: 38, roll: i % 2 ? 4 : -3 });
const compute = (f: number): RoomFrame => {
  const fi = inFace(f);
  const face = fi >= 0;
  const seg = face ? fi : f < 34 ? 0 : f < 140 ? 1 : 2;
  const t0 = face ? FACES[fi][0] : f < 34 ? 0 : f < 140 ? 62 : 172, len = face ? FACES[fi][1] - FACES[fi][0] : f < 34 ? 34 : f < 140 ? 78 : 54;
  const lt = (f - t0) / len;
  let cam: CamState = face
    ? creep({ pos: [-0.86 + (fi ? 0.12 : -0.1), 1.0, 0.25], look: [-0.86 + (fi ? -0.05 : 0.05), 1.0, -1.95], fov: 50, roll: fi ? -3 : 3 }, lt, 0.25)
    : creep(phoneCam(f, seg), lt, 0.1);
  cam = { ...cam, pos: [cam.pos[0] + kick(f, 121, 0.012, 6), cam.pos[1], cam.pos[2]] };
  const sec = f < 121 ? 0 : Math.floor((f - 121) / 30) + 1;
  const hasCd = f >= 121;
  const cdIn = clamp01((f - 121) / 6);
  const msgs: Msg[] = [
    { from: "them", text: "Bu para senin.", time: "07:43", pop: (f - 64) / 7 },
    { from: "them", text: "Ama önümüzdeki 24\u00a0saat boyunca söylediğim her\u00a0şeyi yapacaksın.", red: ["24\u00a0saat", "her\u00a0şeyi"], time: "07:43", pop: (f - 98) / 7 },
  ];
  const typing = (f >= 78 && f < 98) || (f >= 44 && f < 64) ? f : null;
  const bannerY = f < 20 ? 0 : f < 28 ? smooth((f - 20) / 8) : f < 34 ? 1 : 1;
  const chat = f >= 34;
  const expr: EmreOpts["expr"] = f < 100 ? "nervous" : f < 140 ? "stern" : f < 156 ? "shock" : "nervous";
  return {
    cam, dof: face ? { cInf: 14, focus: [-0.86, 1.3, -1.95] } : { cInf: 15, focus: PHONE.pos },
    mood: { dawn: 1, lamp: 0, stripes: 1, phoneLight: 0 }, duvet: 1,
    emre: { opts: { shirt: "tee", mode: "sit", expr, blink: blinkAt(f, 8), glow: 1, look: f < 100 ? -1 : 0, stubble: 1 }, crop: CROPS.sitBust, pivot: [300, 931], pos: SIT, roll: 0, k: face ? 2.4 : 1.5, tint: ["#c6d4ea", 0.92] },
    phone: { pose: PHONE, lit: 1, hide: face, blur: 0,
      ui: chat ? { mode: "chat", clock: "07:43", messages: msgs, typing: typing, countdown: hasCd ? countdown(86400 - sec) : null, countdownIn: cdIn, countdownPulse: hasCd ? Math.max(0, 1 - ((f - 121) % 30) / 9) : 0, listShift: 190 * smooth((f - 121) / 8) }
        : { mode: "lock", clock: "07:42", banner: { text: "Bilinmeyen Numara", sub: "1 yeni mesaj", y: bannerY } } },
  };
};
// blind light: soft slanted bands drifting across wall and Emre in the face shots (DOM overlay, screen blend)
const bands = (f: number) => inFace(f) >= 0 && (
  <div style={{ position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "screen", opacity: 0.55,
    backgroundImage: "repeating-linear-gradient(172deg, rgba(150,200,225,0) 0px, rgba(150,200,225,0) 46px, rgba(150,200,225,0.2) 46px, rgba(150,200,225,0.2) 84px)",
    backgroundPosition: `0px ${(f * 0.8) % 130}px` }} />
);
const Mesaj: React.FC<{ data?: Record<string, unknown> }> = () => <RoomScene compute={compute} overlay={(f) => bands(f)} />;
export default Mesaj;
