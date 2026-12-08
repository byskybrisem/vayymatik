// The night-vision "photo" of Emre's room taken while he slept: a second small render of the same room set from a high
// corner, green and grainy. Used as the attachment bubble of the unknown sender's message.
import React from "react";
import * as THREE from "three";
import { ToonShot, GRADE_NIGHT, V3 } from "./post";
import { buildRoom, Room } from "./room";
import { EmreCard, CROPS } from "./emre";
import type { GradeParams } from "../../bridge/grade";

const GRADE_NV: GradeParams = { ky: [0, 0.1, 0.3, 0.62, 0.84, 0.95, 1], sat: [0.25, 0.3, 0.3], tintS: [-0.05, -0.06], tintM: [-0.03, -0.05], tintH: [-0.02, -0.03], vig: [0.45, 0.3] };

export const PHOTO_W = 410, PHOTO_H = 300;

export const RoomPhoto: React.FC<{ f: number; scale?: number }> = ({ f, scale = 2 }) => {
  const w = PHOTO_W * scale, h = PHOTO_H * scale;
  const cam = { pos: [2.0, 2.45, 1.7] as V3, look: [-0.9, 0.55, -1.9] as V3, fov: 62, roll: -2 + Math.sin(f * 0.02) * 0.2 };
  return (
    <div style={{ position: "relative", width: PHOTO_W, height: PHOTO_H, overflow: "hidden", borderRadius: 14, background: "#000" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: `scale(${1 / scale})`, transformOrigin: "0 0", filter: "brightness(1.5) contrast(1.15) sepia(0.55) hue-rotate(62deg) saturate(1.5)" }}>
        <ToonShot width={w} height={h} f={f} cam={cam} grade={GRADE_NV} bg="#02060a" bloom={false} grain={0.05}
          build={(scene) => {
            const room = buildRoom(), card = new EmreCard();
            room.group.add(card.root); room.group.userData.w = { room, card }; scene.add(room.group);
            return room.group;
          }}
          update={(root, ff, camera) => {
            const { room, card } = root.userData.w as { room: Room; card: EmreCard };
            room.setMood({ dawn: 0, lamp: 0.2, stripes: 0, phoneLight: 0.5 });
            room.lights.hemi.intensity = 1.1; room.lights.fill.intensity = 0.8; room.lights.key.intensity = 0.9;
            room.setDuvet(0); room.phone.visible = true;
            card.set({ shirt: "tee", mode: "sit", expr: "neutral", blink: 1 }, CROPS.sitBust, [300, 931], 1.4);
            card.place([-0.8, 0.74, -1.95], camera.position as unknown as THREE.Vector3, 87); card.tint("#ffffff", 1);
          }} />
      </div>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)" }} />
      <div style={{ position: "absolute", left: 14, top: 10, color: "#9cff9c", fontFamily: "Inter, sans-serif", fontWeight: 700, fontSize: 20, letterSpacing: 2, opacity: 0.85 }}>03:17:42</div>
      <div style={{ position: "absolute", right: 14, top: 14, width: 12, height: 12, borderRadius: 6, background: "#ff3b30", opacity: f % 30 < 15 ? 0.95 : 0.2 }} />
    </div>
  );
};
export { GRADE_NIGHT };
