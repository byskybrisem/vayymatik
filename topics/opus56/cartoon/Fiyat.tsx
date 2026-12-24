// Scene 8 "Fiyat": a swing tag. The model name flips from 5.5 to 5.6 while the price does not move.
// Local: mi 21, Opus 29, bes nokta bes 40-55, ile 62, ayni 65 (stamp).
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_DAY, NOINK, ToonShot, V3, camAt, clamp01, kick, lerp, smooth } from "./lib/post";
import { box, buildConfetti, canvasTex, easeInCubic, easeOutBack, glow, keyLight, paint, shadowed } from "./lib/kit";

const FLIP = 40, STAMP = 65;
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [2.0, -0.6, 9.4], look: [0, -0.3, 0], fov: 40, roll: 5 } },
  { f: 26, cam: { pos: [-1.2, 0.0, 13.0], look: [0, -1.55, 0], fov: 40, roll: -2 } },
  { f: 60, cam: { pos: [0.9, -0.2, 12.4], look: [0, -1.5, 0], fov: 40, roll: 1 } },
  { f: 90, cam: { pos: [0.1, -0.3, 13.0], look: [0, -1.55, 0], fov: 40, roll: 0 } },
];
const Fiyat: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f), s = kick(f, STAMP, 0.16, 8);
  const cam = { ...c, pos: [c.pos[0] + s, c.pos[1] - s, c.pos[2]] as V3, roll: c.roll + s * 5 };
  return (
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#d95a34" grade={GRADE_DAY} shadows lens={false} bloom={{ threshold: 1.05, intensity: 0.4 }}
      build={(scene) => {
        const g = new THREE.Group();
        const pat = canvasTex(1024, 1024, (q, w, h) => { q.fillStyle = "#e0663a"; q.fillRect(0, 0, w, h); q.fillStyle = "#e97548"; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { q.beginPath(); q.arc((i + (j % 2) * 0.5) * (w / 6) + 40, (j + 0.5) * (h / 6), 34, 0, 7); q.fill(); } });
        pat.wrapS = pat.wrapT = THREE.RepeatWrapping; pat.repeat.set(5, 5);
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), paint("#ffffff", { map: pat })); wall.position.z = -1.6; wall.receiveShadow = true;
        const swing = new THREE.Group(); swing.position.set(0, 5.6, 0);
        const cord = paint("#fff3df"); for (const x of [-0.09, 0.09]) { const l = box(0.05, 3.6, 0.05, cord, x, -1.8, 0); swing.add(l); }
        // tag body with a real hole
        const sh = new THREE.Shape(), W = 2.35, T = -3.2, Bt = -8.0, K = 0.75; sh.moveTo(-W, Bt + 0.3); sh.quadraticCurveTo(-W, Bt, -W + 0.3, Bt); sh.lineTo(W - 0.3, Bt); sh.quadraticCurveTo(W, Bt, W, Bt + 0.3); sh.lineTo(W, T - K); sh.lineTo(W - K, T); sh.lineTo(-W + K, T); sh.lineTo(-W, T - K); sh.closePath();
        const hole = new THREE.Path(); hole.absarc(0, T - 0.42, 0.2, 0, Math.PI * 2, true); sh.holes.push(hole);
        const tag = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 16 }), [paint("#fffaf2"), paint("#d9c3a0")]); swing.add(tag);
        const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 10, 28), paint("#ffc24b")); ringM.position.set(0, T - 0.42, 0.18); swing.add(ringM);
        const price = canvasTex(1000, 620, (q, w) => {
          q.clearRect(0, 0, w, 620); q.textAlign = "center"; q.textBaseline = "middle"; q.fillStyle = "#3a2550";
          q.font = "900 200px 'Inter Display', Inter"; q.fillText("$4", w * 0.27, 130); q.fillText("$20", w * 0.73, 130);
          q.font = "800 78px 'Inter Display', Inter"; q.fillStyle = "#d9481c"; q.fillText("giriş", w * 0.27, 275); q.fillText("çıkış", w * 0.73, 275);
          q.fillStyle = "#e3d2b4"; q.fillRect(w / 2 - 4, 50, 8, 270);
          q.fillStyle = "#6d6679"; q.font = "700 62px 'Inter Display', Inter"; q.fillText("1 milyon token başına", w / 2, 400);
        });
        const pr = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.666), glow("#ffffff", 1, { map: price, transparent: true })); pr.position.set(0, -6.62, 0.21); swing.add(pr);
        // flip card with the model name
        const name = (t: string, bg: string) => canvasTex(1000, 300, (q, w, h) => { q.fillStyle = bg; q.fillRect(0, 0, w, h); q.fillStyle = "#fffaf2"; q.textAlign = "center"; q.textBaseline = "middle"; q.font = "900 208px 'Inter Display', Inter"; q.fillText(t, w / 2, h / 2 + 10); });
        const flip = new THREE.Group(); flip.position.set(0, -4.62, 0.36);
        const fA = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.23), glow("#ffffff", 1, { map: name("Opus 5.5", "#7b7490") })), fB = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.23), glow("#ffffff", 1, { map: name("Opus 5.6", "#d9481c") })); fA.position.z = 0.061; fB.position.z = -0.061; fB.rotation.x = Math.PI;
        flip.add(box(4.2, 1.33, 0.12, paint("#3a2550"), 0, 0, 0, 0.05), fA, fB); swing.add(flip);
        shadowed(swing); pr.castShadow = fA.castShadow = fB.castShadow = false;
        // stamp + its print
        const print = canvasTex(1100, 360, (q, w, h) => { q.clearRect(0, 0, w, h); q.strokeStyle = q.fillStyle = "#1f8a5b"; q.lineWidth = 24; q.beginPath(); q.roundRect(20, 20, w - 40, h - 40, 50); q.stroke(); q.textAlign = "center"; q.textBaseline = "middle"; q.font = "900 176px 'Inter Display', Inter"; q.fillText("AYNI FİYAT", w / 2, h / 2 + 10); });
        const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.342), glow("#ffffff", 1, { map: print, transparent: true })); pm.position.set(0, -7.42, 0.24); pm.rotation.z = 0.07; swing.add(pm);
        const stamp = new THREE.Group(), wd = paint("#8d5126"); stamp.add(box(4.2, 1.5, 0.5, wd, 0, 0, 0.25, 0.08), box(4.2, 1.5, 0.14, paint("#1f8a5b"), 0, 0, 0, 0.03));
        const hd = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.0, 6, 18), paint("#ffc24b")); hd.rotation.x = Math.PI / 2; hd.position.z = 1.3; stamp.add(hd); shadowed(stamp);
        const conf = buildConfetti(80, 0.16);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 56), glow("#fff3c4", 2, { additive: true, opacity: 0.8 })); ring.layers.set(NOINK);
        g.add(wall, swing, stamp, conf, ring, keyLight("#fff3dc", 2.6, [-4, 5, 11], [0, -0.6, 0], 6.5), new THREE.HemisphereLight("#fff2e0", "#a8452a", 1.35));
        g.userData = { swing, flip, stamp, pm, conf, ring }; scene.add(g); return g;
      }}
      update={(root, ff) => {
        const u = root.userData, d = clamp01(ff / 12);
        const hit = ff >= STAMP ? 0.09 * Math.exp(-(ff - STAMP) / 9) * Math.sin((ff - STAMP) * 0.55) : 0;
        u.swing.position.y = 5.6 + 7 * (1 - easeOutBack(d, 1.1)); u.swing.rotation.set(-hit, 0.16 * Math.sin(ff * 0.11) * Math.exp(-ff / 60), 0.2 * Math.cos(ff * 0.17) * Math.exp(-ff / 24));
        const q = clamp01((ff - FLIP) / 14); u.flip.rotation.x = -Math.PI * easeOutBack(q, 1.3); u.flip.position.z = 0.36 + 0.7 * Math.sin(Math.PI * q);
        const a = clamp01((ff - (STAMP - 13)) / 9), z = ff < STAMP - 4 ? lerp(7, 3.2, smooth(a)) : ff < STAMP ? lerp(3.2, 0.3, easeInCubic((ff - STAMP + 4) / 4)) : lerp(0.3, 9, smooth((ff - STAMP - 2) / 9));
        u.stamp.visible = ff >= STAMP - 13 && ff < STAMP + 11; u.stamp.position.set(0 + 2.4 * smooth((ff - STAMP - 2) / 9), -1.82 - 1.5 * smooth((ff - STAMP - 2) / 9), z); u.stamp.rotation.set(0, 0.5 * (1 - a), 0.07);
        u.pm.visible = ff >= STAMP;
        u.conf.burst(ff, STAMP, [0, -1.6, 0.7], 11, [1, 1, 0.6], 5);
        const r = clamp01((ff - STAMP) / 14); u.ring.visible = r > 0 && r < 1; u.ring.position.set(0, -1.8, 0.5); u.ring.scale.setScalar(1 + 6 * r); (u.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - r) ** 2;
      }}
    />
  );
};
export default Fiyat;
