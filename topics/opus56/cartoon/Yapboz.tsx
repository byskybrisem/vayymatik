// Scene 1 "Yapboz" (hook): the pointer finishes a jigsaw. Local frames: yapbozu 16, cozdu 52 (last piece slams),
// Fareyle 63 (close-up on the pointer), tek basina 80-86 (pull back). Frame 0 is also the last frame of the film (loop).
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_DAY, NOINK, ToonShot, V3, camAt, clamp01, kick, lerp, smooth } from "./lib/post";
import { buildConfetti, buildCursor, buildTrail, canvasTex, easeInCubic, easeOutBack, glow, hash, keyLight, paint, picturePuzzle, shadowed } from "./lib/kit";
import { paintBay } from "./lib/picture";

const COLS = 5, ROWS = 7, SLAM = 52;
const home = (i: number, j: number): V3 => [i - 2, j - 3, 0];
const LAST: [number, number] = [3, 4];
// 17 loose pieces, serpentine order so the pointer sweeps instead of jumping; the last one is held back for the slam
const LOOSE: [number, number][] = [[0, 1], [1, 1], [3, 0], [4, 1], [4, 2], [2, 2], [1, 3], [0, 3], [0, 5], [1, 6], [2, 5], [4, 6], [4, 5], [2, 4], [4, 3], [3, 3]];
const land = (n: number) => 4 + n * 2.15;
const orderOf = (i: number, j: number) => LOOSE.findIndex(([a, b]) => a === i && b === j);
const PTS = [new THREE.Vector3(1.6, -2.6, 0.9), ...LOOSE.map(([i, j]) => new THREE.Vector3(...home(i, j)).setZ(0.55))];
const PATH = new THREE.CatmullRomCurve3(PTS, false, "centripetal");
const hole = new THREE.Vector3(...home(...LAST));

/** position of the held (last) piece */
const heldPos = (f: number): THREE.Vector3 => {
  const a = new THREE.Vector3(4.6, 1.6, 0.6), up = hole.clone().add(new THREE.Vector3(0.25, 0.1, 2.1));
  if (f < 38) return a;
  if (f < 48) return a.clone().lerp(up, smooth((f - 38) / 10));
  if (f < SLAM) return up.clone().lerp(hole, easeInCubic((f - 48) / (SLAM - 48)));
  return hole.clone();
};
const cursorPos = (f: number): THREE.Vector3 => {
  const sweep = (q: number) => PATH.getPoint(clamp01((q - 0) / (land(LOOSE.length - 1) - 0)));
  if (f < 37) return sweep(f);
  if (f < 41) return sweep(37).lerp(heldPos(41).add(new THREE.Vector3(0, 0, 0.12)), smooth((f - 37) / 4));
  if (f < SLAM + 5) return heldPos(f).add(new THREE.Vector3(0, 0, 0.12));
  const k = smooth((f - SLAM - 5) / 14), out = new THREE.Vector3(0.35, 0.35, 2.4);
  const p = hole.clone().setZ(0.12).lerp(out, k);
  p.y += 0.12 * Math.sin((f - SLAM) * 0.16) * k;
  return p;
};
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-1.5, -5.6, 11.2], look: [0.05, -0.5, 0], fov: 38, roll: -5 } },
  { f: 36, cam: { pos: [0.6, -4.6, 10.6], look: [0.35, 0.35, 0], fov: 38, roll: 2 } },
  { f: 51, cam: { pos: [1.7, -3.0, 7.4], look: [0.95, 0.55, 0.2], fov: 38, roll: 4 } },
  { f: 60, cam: { pos: [1.3, -3.4, 8.4], look: [0.7, 0.3, 0.3], fov: 38, roll: 2 } },
  { f: 76, cam: { pos: [-1.5, -4.4, 6.6], look: [0.55, -0.35, 1.8], fov: 38, roll: -5 } },
  { f: 100, cam: { pos: [-0.3, -5.2, 14.6], look: [0, -0.75, 0], fov: 38, roll: 0 } },
  { f: 116, cam: { pos: [0.1, -5.0, 14.1], look: [0, -0.75, 0], fov: 38, roll: 1 } },
];

const Yapboz: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f), s = kick(f, SLAM, 0.12, 9);
  const cam = { ...c, pos: [c.pos[0] + s, c.pos[1] - s * 0.6, c.pos[2]] as V3, roll: c.roll + s * 5 };
  return (
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#1d6f6a" grade={GRADE_DAY} shadows lens={false} bloom={{ threshold: 1.0, intensity: 0.6 }}
      build={(scene) => {
        const g = new THREE.Group();
        const mat = canvasTex(1024, 1024, (q, w, h) => {
          q.fillStyle = "#1f7a73"; q.fillRect(0, 0, w, h);
          q.strokeStyle = "#2f8f86"; q.lineWidth = 5;
          for (let i = 0; i <= 8; i++) { const p = (i * w) / 8; q.beginPath(); q.moveTo(p, 0); q.lineTo(p, h); q.moveTo(0, p); q.lineTo(w, p); q.stroke(); }
          q.fillStyle = "#49a89d"; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { q.beginPath(); q.arc((i * w) / 8, (j * h) / 8, 9, 0, 7); q.fill(); }
        });
        mat.wrapS = mat.wrapT = THREE.RepeatWrapping; mat.repeat.set(6, 6);
        const table = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), paint("#ffffff", { map: mat })); table.position.z = -0.2; table.receiveShadow = true;
        const pz = picturePuzzle(COLS, ROWS, 1, paintBay(), paint("#e9cfa6"), 3);
        shadowed(pz.group);
        // the rest of the box: neutral pieces lying around the board
        const extra = new THREE.Group();
        const spare = picturePuzzle(4, 4, 0.8, canvasTex(8, 8, (q) => { q.fillStyle = "#d9b98c"; q.fillRect(0, 0, 8, 8); }), paint("#e9cfa6"), 9);
        spare.pieces.slice(0, 14).forEach((m, k) => { const a = (k / 14) * Math.PI * 2 + 0.3; m.position.set(Math.cos(a) * (5.9 + 0.8 * hash(k, 1)), Math.sin(a) * (7.2 + hash(k, 2) * 1.2), -0.05 + 0.02 * k); m.rotation.z = hash(k, 3) * 6; extra.add(m); });
        shadowed(extra);
        const cur = buildCursor(); cur.scale.setScalar(1.25);
        const trail = buildTrail(18, "#ff9a4d", 0.15);
        const conf = shadowed(buildConfetti(70, 0.17), false, false);
        const flash = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), glow("#ffe2a8", 2.2, { additive: true, opacity: 0.9 })); flash.layers.set(NOINK);
        const sheen = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 16), glow("#fff2d0", 0.55, { additive: true, opacity: 0.5, map: canvasTex(64, 8, (q, w, h) => { const gr = q.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#000"); gr.addColorStop(0.5, "#fff"); gr.addColorStop(1, "#000"); q.fillStyle = gr; q.fillRect(0, 0, w, h); }) }));
        sheen.layers.set(NOINK); sheen.rotation.z = -0.5;
        g.add(table, pz.group, extra, cur, trail, conf, flash, sheen, keyLight("#fff1dc", 2.6, [-5, 6, 12], [0, 0, 0], 8.5), new THREE.HemisphereLight("#dff4ff", "#3b7f7a", 1.25));
        g.userData = { pz, cur, trail, conf, flash, sheen };
        scene.add(g);
        return g;
      }}
      update={(root, ff) => {
        const { pz, cur, trail, conf, flash, sheen } = root.userData;
        for (const m of pz.pieces as THREE.Mesh[]) {
          const { i, j, home: h } = m.userData as { i: number; j: number; home: THREE.Vector3 };
          const n = orderOf(i, j), last = i === LAST[0] && j === LAST[1];
          let p = h.clone(), rz = 0;
          if (last) {
            p = heldPos(ff); rz = ff < 38 ? 0.7 : 0.7 * (1 - smooth((ff - 38) / 11));
          } else if (n >= 0) {
            const t = land(n), a = hash(n, 21) * 6.28, from = new THREE.Vector3(Math.cos(a) * 3.9, Math.sin(a) * 4.9, 0.02);
            const k = clamp01((ff - (t - 11)) / 11);
            const fly = smooth(k);
            p = from.lerp(h, fly); p.z += 1.7 * Math.sin(Math.PI * fly) * (1 - 0.2 * k);
            rz = (1 - fly) * (2 + 3 * hash(n, 22));
            if (ff >= t) p.z -= 0.09 * Math.exp(-(ff - t) / 2.2) * Math.cos((ff - t) * 1.4);
          }
          // shock wave through the finished board
          const d = Math.hypot(h.x - hole.x, h.y - hole.y), w = ff - SLAM - d * 2.4;
          if (w > 0) p.z += 0.62 * Math.sin(w * 0.55) * Math.exp(-w / 6.5) * (d < 0.1 ? 0 : 1);
          m.position.copy(p); m.rotation.set(0, 0, rz);
        }
        const p = cursorPos(ff), v = cursorPos(ff + 0.7).sub(cursorPos(ff - 0.7));
        cur.position.copy(p);
        const click = Math.exp(-Math.max(0, ff - SLAM) / 4) * (ff >= SLAM ? 1 : 0), click2 = ff >= 66 ? Math.exp(-(ff - 66) / 3.5) : 0;
        cur.rotation.set(0.35 + v.y * 0.25, THREE.MathUtils.clamp(v.x * 0.35, -0.7, 0.7) + (ff > 60 ? 0.2 * Math.sin((ff - 60) * 0.09) : 0), THREE.MathUtils.clamp(-v.x * 0.3, -0.5, 0.5) + 0.1);
        const big = lerp(1.25, 1.7, smooth((ff - 57) / 14)) * lerp(1, 0.82, smooth((ff - 78) / 20));
        cur.scale.set(big * (1 + 0.18 * click), big * (1 - 0.25 * click - 0.22 * click2), big);
        trail.pose(ff, cursorPos, 0.55, ff < SLAM + 22);
        conf.burst(ff, SLAM, [hole.x, hole.y, 0.4], 9, [1, 1, 0.9], 3);
        flash.position.set(hole.x, hole.y, 0.25); const r = clamp01((ff - SLAM) / 16); flash.visible = r > 0 && r < 1; flash.scale.setScalar(0.4 + 7 * easeOutBack(r, 0.2)); (flash.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - r) ** 2;
        sheen.position.set(lerp(-8, 8, clamp01((ff - 84) / 24)), 0, 0.2); sheen.visible = ff > 84 && ff < 108;
      }}
    />
  );
};
export default Yapboz;
