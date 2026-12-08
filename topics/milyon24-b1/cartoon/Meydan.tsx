// Scene 4 "Meydan" (task): crane over Cinarli Meydan in morning mist, insert of the phone dropping into the black bag
// ("siyah bir cantaya"), dolly to the RED BENCH ("kirmizi bankin" ~ f128-140), the bag is set under it ("birak" ~ f163).
// Frames are scene-relative (30 fps): koy f97, meydandaki f109, kirmizi f128, bankin f140, altina f152, birak f163.
import React from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, CamState, GRADE_MORNING, ToonShot, V3, camAt, clamp01, kick, lerp, lerp3, project, smooth } from "./lib/post";
import { buildSquare, Square, BENCH } from "./lib/square";
import { EmreCard, blinkAt } from "./lib/emre";
import { PhoneOverlay, PhonePose } from "./lib/phoneui";
import { box, blobShadow, toon } from "./lib/kit";

const BAG_INSERT: V3 = [-1.0, 1.0, 3.6];
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-13, 11, 19], look: [0, 1.5, -3], fov: 46, roll: -3 } },
  { f: 48, cam: { pos: [-4.5, 4.2, 10.5], look: [0.2, 1.4, -1], fov: 42, roll: 1 } },
  { f: 49, cam: { pos: [-1.05, 1.58, 2.95], look: [-1.0, 1.1, 3.6], fov: 40, roll: -3 }, cut: true },
  { f: 99, cam: { pos: [-1.0, 1.5, 3.0], look: [-1.0, 1.08, 3.6], fov: 38, roll: 2 } },
  { f: 100, cam: { pos: [-3.6, 1.55, 7.6], look: [-0.4, 1.0, 2.0], fov: 40, roll: 2 }, cut: true },
  { f: 124, cam: { pos: [-1.4, 1.1, 4.6], look: [1.4, 0.85, 0.3], fov: 38, roll: -2 } },
  { f: 142, cam: { pos: [0.5, 0.6, 3.3], look: [2.0, 0.55, 0.0], fov: 36, roll: -3 } },
  { f: 199, cam: { pos: [1.35, 0.5, 2.3], look: [2.0, 0.33, 0.1], fov: 34, roll: 1 } },
];
const emrePos = (f: number): V3 => f < 100
  ? lerp3([-9, 0, -7], [-1.3, 0, 3.0], smooth(f / 100)) as V3
  : lerp3([-1.3, 0, 3.0], [0.55, 0, 1.2], smooth((f - 100) / 52)) as V3;
const phoneAt = (f: number): PhonePose => {
  const k = smooth((f - 60) / 30); // descends into the bag f60-90
  return { pos: [BAG_INSERT[0] + 0.005, lerp(1.27, 0.93, k), BAG_INSERT[2]], rot: [0, 180, lerp(-4, 0, k)] };
};

const Meydan: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  let cam: CamState = camAt(KEYS, f);
  cam = { ...cam, pos: [cam.pos[0] + (f > 49 && f < 100 ? 0 : 0) + kick(f, 163, 0.01, 6), cam.pos[1] + kick(f, 164, 0.012, 6), cam.pos[2] - (f / 199) * 0.06] };
  const insert = f >= 49 && f < 100;
  const ep = emrePos(f);
  const walking = f < 150;
  const dof = insert ? { cInf: 15, focus: BAG_INSERT } : f < 49 ? { cInf: 0, focus: 20 } : f < 124 ? { cInf: 6, focus: ep as V3 } : { cInf: 9, focus: [2, 0.4, 0] as V3 };
  // bag set under the bench f158-176 (arc + settle)
  const k = smooth((f - 158) / 18);
  const handBag: V3 = (() => {
    const yaw = Math.atan2(cam.pos[0] - ep[0], cam.pos[2] - ep[2]), SU = 0.00216, lx = (424 - 300) * SU, ly = (975 - 733) * SU;
    return [ep[0] + lx * Math.cos(yaw), ep[1] + ly, ep[2] - lx * Math.sin(yaw) + 0.02];
  })();
  const under: V3 = [BENCH[0] + 0.1, 0.0, BENCH[2] + 0.02];
  const bagPos: V3 = f < 158 ? handBag : [lerp(handBag[0], under[0], k), lerp(handBag[1], under[1], k) + 0.35 * Math.sin(Math.PI * k) * (1 - k * 0.3), lerp(handBag[2], under[2], k)];
  const bagCentre = (p: V3): V3 => [p[0], p[1] - 0.16, p[2]];
  const bagVisible = insert || f >= 158;
  const bagP: V3 = insert ? [BAG_INSERT[0], 0.84, BAG_INSERT[2]] : bagCentre(bagPos);
  const hold = f < 62 ? "phone" : f < 158 ? "bag" : null;
  // phone UI clipped by the bag's front wall while it sinks in
  const topY = project(cam, [BAG_INSERT[0], 0.84 + 0.32 * 0.62, BAG_INSERT[2] + 0.05], width, height)[1];
  return (
    <AbsoluteFill style={{ background: "#9fb5bd" }}>
      <ToonShot
        width={width} height={height} f={f} cam={cam} dof={dof} grade={GRADE_MORNING} bg="#a9bfc6" fog={{ color: "#a9bfc6", near: 20, far: 120 }} bloom={{ threshold: 1.0, intensity: 0.7 }}
        build={(scene) => {
          const sq = buildSquare();
          const card = new EmreCard(); const sh = blobShadow(0.5, 0.3, 0.45);
          const phone = new THREE.Group(); phone.add(box(0.072, 0.155, 0.0085, toon("#0b0c10"), 0, 0, 0, 0.007), box(0.066, 0.1432, 0.002, toon("#0d1017"), 0, 0, 0.0047));
          sq.group.add(card.root, sh, phone);
          sq.group.userData.w = { sq, card, sh, phone };
          scene.add(sq.group);
          return sq.group;
        }}
        update={(root, ff, camera) => {
          const { sq, card, sh, phone } = root.userData.w as { sq: Square; card: EmreCard; sh: THREE.Object3D; phone: THREE.Group };
          sq.update(ff);
          const phaseW = (ff * 0.045) % 1;
          card.set({ shirt: "hoodie", mode: walking ? "stroll" : "stand", phase: phaseW, expr: ff < 100 ? "stern" : ff < 150 ? "stern" : "nervous", blink: blinkAt(ff, 4), hold, look: 0 }, undefined, [300, 975], 1.3);
          card.place(ep, camera.position as unknown as THREE.Vector3, 0); card.tint("#dbe6ee", 1.0);
          card.root.visible = !insert;
          sh.position.set(ep[0], 0.012, ep[2]); sh.visible = !insert;
          sq.bag.visible = bagVisible; sq.bag.position.set(...bagP); sq.bag.scale.setScalar(insert ? 0.62 : 1);
          sq.bag.rotation.z = f >= 158 ? Math.sin(Math.PI * k) * 0.5 - 0.15 * k : 0;
          phone.visible = insert; const pp = phoneAt(ff); phone.position.set(...pp.pos); phone.rotation.set(0, Math.PI, (pp.rot[2] * Math.PI) / 180);
        }}
      />
      {insert && (
        <div style={{ position: "absolute", left: 0, top: 0, width, height, clipPath: `polygon(0 0, 100% 0, 100% ${Math.max(0, topY)}px, 0 ${Math.max(0, topY)}px)` }}>
          <PhoneOverlay cam={cam} pose={phoneAt(f)} w={width} h={height} blur={0}
            ui={{ mode: "chat", clock: "07:44", messages: [{ from: "them", text: "Bu para senin.", time: "07:43", pop: 1 }], countdown: "23:59:" + String(Math.max(0, 52 - Math.floor(f / 30))).padStart(2, "0"), countdownIn: 1, listShift: 190 }} />
        </div>
      )}
    </AbsoluteFill>
  );
};
export default Meydan;
