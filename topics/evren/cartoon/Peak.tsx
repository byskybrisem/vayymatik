// 6 · "Kimse sana hazır bir dünya vermedi. Sen, kendi dünyanı kurdun." Alone in the void -> a planet grows under his feet -> his worlds orbit it.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Shot, breathe, camAt, shake, useAsset } from "./lib/shot";
import { loadHero } from "./lib/hero";
import { ENV, clamp01, lerp, smooth } from "./lib/fx";
import { WIDE, buildWorld } from "./lib/world";
import { cue } from "./lib/cue";

const Peak: React.FC<{ data?: Record<string, unknown> }> = ({ data }) => {
  const f = useCurrentFrame(), { width, height, fps, durationInFrames } = useVideoConfig(), t = f / fps, d = useAsset(loadHero);
  const you = cue(data, "sen", 2.59) / fps, made = cue(data, "dünyanı", 3.31) / fps, end = cue(data, "son", durationInFrames) / fps; if (!d) return null; const S = (s: number) => s * fps;
  const cam = shake(breathe(camAt([
    { f: 0, cam: { pos: [0.62, 1.50, 1.75], look: [0, 1.40, 0], fov: 36, roll: 3 } },
    { f: S(you - 0.12), cam: { pos: [0.22, 1.32, 1.32], look: [0, 1.42, 0], fov: 36, roll: 0 }, ease: "linear" },
    { f: S(made + 0.1), cam: { pos: [-1.7, 1.5, 5.6], look: [0, 0.35, 0], fov: 45, roll: -4 }, ease: "smooth" },
    { f: S(end), cam: WIDE(0), ease: "out" },
  ], f), f, 0.004 * (1 - clamp01((t - made) / 0.5))), f, S(you), 0.03, 26);
  const roll0 = 1 - clamp01((t - made) / (end - made)); cam.roll = (cam.roll ?? 0) * roll0;
  const k = 0.14 * smooth(t / 0.5) + 0.86 * clamp01((t - you + 0.05) / 1.35), lit = smooth((t - you) / 0.9);
  return (
    <Shot width={width} height={height} f={f} cam={cam} env={ENV.dawn} envK={lerp(0.32, 0.72, lit)} bg="#04060f" bloom={0.7} exposure={1.08} dof={{ cInf: lerp(11, 3, smooth((t - you) / 0.8)), focus: [0, 1.3, 0.1] }} sun={{ pos: [-5, 6.5, 6], target: [0, lerp(0.8, -1.4, lit), 0], color: "#ffe9cf", k: lerp(1.0, 2.2, lit), size: lerp(1.2, 4.6, smooth((t - you) / 0.5)) }}
      build={(s) => { const w = buildWorld(d); w.group.userData = { w }; s.add(w.group); return w.group; }}
      update={(r, _f, c) => { (r.userData.w as ReturnType<typeof buildWorld>).update(t, k, Math.max(0, t - made + 0.25), smooth((t - you + 0.1) / 0.8), c, t > you + 0.5); }} />
  );
};
export default Peak;
