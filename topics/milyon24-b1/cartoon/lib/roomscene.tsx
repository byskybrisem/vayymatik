// Room shot driver: Emre's bedroom + Emre card + the phone (3D body + DOM UI pinned to its screen) for one frame.
// Scenes only describe WHAT happens per frame (RoomFrame); camera, post chain, overlays and cleanup live here.
import React from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { CamState, Dof, GRADE_DAWN, GRADE_NIGHT, ToonShot, V3, NOINK } from "./post";
import { buildRoom, Room } from "./room";
import { EmreCard, EmreOpts, Crop, CROPS } from "./emre";
import { PhoneOverlay, PhonePose, PhoneUIProps } from "./phoneui";

export type Mood = { dawn: number; lamp: number; stripes: number; phoneLight: number; hint?: number; out?: number };
export type EmreSpec = { opts: EmreOpts; crop?: Crop; pivot?: [number, number]; pos: V3; roll?: number; scale?: number; k?: number; tint?: [string, number]; yawTo?: V3 };
export type PhoneSpec = { pose: PhonePose; lit: number; ui?: PhoneUIProps | null; blur?: number; uiOpacity?: number; hide?: boolean };
export type RoomFrame = {
  cam: CamState; dof: Dof; mood: Mood; duvet?: number;
  emre?: EmreSpec | null; phone?: PhoneSpec; exposure?: number;
};

type World = { room: Room; card: EmreCard };

export const RoomScene: React.FC<{ compute: (f: number, n: number) => RoomFrame; overlay?: (f: number, n: number, fd: RoomFrame) => React.ReactNode; width?: number; height?: number; f?: number }> = ({ compute, overlay, width, height, f: fOverride }) => {
  const cf = useCurrentFrame();
  const vc = useVideoConfig();
  const f = fOverride ?? cf, w = width ?? vc.width, h = height ?? vc.height;
  const fd = compute(f, vc.durationInFrames);
  const ph = fd.phone;
  return (
    <AbsoluteFill style={{ background: "#05080d" }}>
      <ToonShot
        width={w} height={h} f={f} cam={fd.cam} dof={fd.dof} bg="#05080d" exposure={fd.exposure}
        grade={fd.mood.dawn > 0.5 ? GRADE_DAWN : GRADE_NIGHT} bloom={{ threshold: 1.05, intensity: 0.55 }}
        build={(scene) => {
          const room = buildRoom();
          const card = new EmreCard();
          card.root.visible = false;
          room.group.add(card.root);
          room.group.userData.world = { room, card } as World;
          scene.add(room.group);
          return room.group;
        }}
        update={(root, ff, cam) => {
          const { room, card } = root.userData.world as World;
          room.setMood(fd.mood);
          room.setDuvet(fd.duvet ?? 0);
          // light stripes drift slowly across the room (never static)
          room.stripes.position.x = Math.sin(ff * 0.012) * 0.05;
          if (ph) { room.setPhone(ph.pose, ph.lit); room.phone.visible = !ph.hide; }
          const e = fd.emre;
          card.root.visible = !!e;
          if (e) {
            card.set(e.opts, e.crop ?? CROPS.full, e.pivot ?? [300, 975], e.k ?? 1.6, e.scale ?? 1);
            card.place(e.pos, e.yawTo ?? (cam.position as unknown as V3 | THREE.Vector3), e.roll ?? 0);
            card.tint(e.tint?.[0] ?? "#9fb3d6", e.tint?.[1] ?? 0.85);
          }
        }}
      />
      {ph && ph.ui && !ph.hide && <PhoneOverlay cam={fd.cam} pose={ph.pose} ui={ph.ui} w={w} h={h} blur={ph.blur ?? 0} opacity={ph.uiOpacity ?? 1} />}
      {overlay?.(f, vc.durationInFrames, fd)}
    </AbsoluteFill>
  );
};

/** light handheld-free creep: camera pushes `amt` metres along its view axis over the scene (no static holds) */
export const creep = (c: CamState, t: number, amt = 0.06): CamState => {
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const k = (amt * t) / l;
  return { ...c, pos: [c.pos[0] + d[0] * k, c.pos[1] + d[1] * k, c.pos[2] + d[2] * k] };
};
export const shake = (c: CamState, v: number, m = 0.02): CamState => ({ ...c, pos: [c.pos[0] + v * m, c.pos[1] + v * m * 0.7, c.pos[2]], roll: c.roll + v * 1.6 });

/** world position of a design-space point of an Emre card at `pos` (yaw toward `toward`, roll about the pivot) */
export const cardPoint = (pos: V3, toward: V3, dx: number, dy: number, pivot: [number, number] = [300, 975], roll = 0, scale = 1): V3 => {
  const SU = 0.00216, yaw = Math.atan2(toward[0] - pos[0], toward[2] - pos[2]);
  const lx = (dx - pivot[0]) * SU * scale, ly = (pivot[1] - dy) * SU * scale, r = (roll * Math.PI) / 180;
  const rx = lx * Math.cos(r) - ly * Math.sin(r), ry = lx * Math.sin(r) + ly * Math.cos(r);
  return [pos[0] + rx * Math.cos(yaw), pos[1] + ry, pos[2] - rx * Math.sin(yaw) + 0.01];
};
export const easeOutBack = (x: number) => { const t = Math.max(0, Math.min(1, x)) - 1, c1 = 1.70158; return 1 + (c1 + 1) * t * t * t + c1 * t * t; };
