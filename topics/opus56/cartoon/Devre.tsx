// Scene 5 "Devre": a circuit board that is a motor (axial-flux style: spiral copper coils in the board, magnet disc above it).
// Shown inside a simulator volume because the design was verified in simulation only.
// Local: Simulasyonda 8, motor 32, donen 47, devre 62, karti 71, tasarladi 80.
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_STAGE, NOINK, ToonShot, V3, camAt, clamp01, kick, lerp, smooth } from "./lib/post";
import { box, canvasTex, cyl, easeInCubic, easeOutBack, glow, hash, keyLight, label, paint, pop, shadowed } from "./lib/kit";
import { Tag } from "./lib/hud";

const LAND = 28, COILS = 6, MAG = 8;
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-1.2, 5.6, 4.2], look: [0, 0.0, 0.2], fov: 42, roll: -8 } },
  { f: 26, cam: { pos: [1.8, 5.8, 9.2], look: [0, -0.35, 0], fov: 42, roll: 2 } },
  { f: 46, cam: { pos: [3.4, 4.6, 9.4], look: [0, -0.5, 0], fov: 42, roll: 3 } },
  { f: 72, cam: { pos: [-2.6, 5.4, 9.8], look: [0, -0.2, 0], fov: 42, roll: -3 } },
  { f: 115, cam: { pos: [-4.4, 6.2, 8.4], look: [0, -0.35, 0], fov: 42, roll: -1 } },
];
/** rotor angle: still until 32, then spins up to 0.42 rad per frame */
const angle = (f: number) => { const t = Math.max(0, f - 32), T = 26, w = 0.42; return t < T ? (w * t * t) / (2 * T) : (w * T) / 2 + w * (t - T); };
const speed = (f: number) => clamp01((f - 32) / 26);

const Devre: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f), s = kick(f, LAND, 0.1, 7) + (f > 46 ? 0.008 * (f % 2 ? 1 : -1) : 0);
  const cam = { ...c, pos: [c.pos[0], c.pos[1] + s, c.pos[2]] as V3 };
  return (
    <>
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#06222b" grade={GRADE_STAGE} shadows lens={false} bloom={{ threshold: 0.95, intensity: 0.8 }}
      build={(scene) => {
        const g = new THREE.Group();
        const grid = canvasTex(1024, 1024, (q, w, h) => { q.fillStyle = "#07303a"; q.fillRect(0, 0, w, h); for (let i = 0; i <= 16; i++) { const p = (i * w) / 16; q.strokeStyle = i % 4 ? "#0e5362" : "#1c8d9c"; q.lineWidth = i % 4 ? 3 : 6; q.beginPath(); q.moveTo(p, 0); q.lineTo(p, h); q.moveTo(0, p); q.lineTo(w, p); q.stroke(); } });
        grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.repeat.set(4, 4);
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), paint("#ffffff", { map: grid })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.7; floor.receiveShadow = true;
        // simulator volume
        const vol = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(6.0, 4.4, 6.0)), new THREE.LineBasicMaterial({ color: new THREE.Color("#4fe3ff").multiplyScalar(1.6) })); vol.position.y = 0.45; vol.layers.set(NOINK);
        const corners = new THREE.Group(); for (const x of [-3, 3]) for (const y of [-1.75, 2.65]) for (const z of [-3, 3]) { const m = box(0.16, 0.16, 0.16, glow("#8df3ff", 1.8), x, y, z); m.layers.set(NOINK); corners.add(m); }
        const scan = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), glow("#4fe3ff", 0.6, { additive: true, opacity: 0.1, side: THREE.DoubleSide })); scan.rotation.x = -Math.PI / 2; scan.layers.set(NOINK);
        // ---- board
        const board = new THREE.Group(), S = 5.0;
        const top = canvasTex(1400, 1400, (q, w, h) => {
          q.fillStyle = "#12805a"; q.fillRect(0, 0, w, h); q.lineCap = "round";
          for (let i = 0; i < 70; i++) { // traces run outwards from the coil ring
            const a = (i / 70) * Math.PI * 2, r0 = w * 0.44, x0 = w / 2 + Math.cos(a) * r0, y0 = h / 2 + Math.sin(a) * r0, d = 60 + 160 * hash(i, 1);
            q.strokeStyle = i % 5 ? "#1fa873" : "#58d39b"; q.lineWidth = 8; q.beginPath(); q.moveTo(x0, y0); const x1 = x0 + Math.sign(Math.cos(a)) * d * 0.5, y1 = y0 + Math.sign(Math.sin(a)) * d * 0.5; q.lineTo(x1, y1); q.lineTo(x1 + (hash(i, 2) > 0.5 ? Math.sign(Math.cos(a)) * d : 0), y1 + (hash(i, 2) > 0.5 ? 0 : Math.sign(Math.sin(a)) * d)); q.stroke();
            q.fillStyle = "#ffcf6b"; q.beginPath(); q.arc(x0, y0, 11, 0, 7); q.fill();
          }
          q.fillStyle = "#0e6b4b"; q.beginPath(); q.arc(w / 2, h / 2, w * 0.435, 0, 7); q.fill(); q.strokeStyle = "#e9fff5"; q.lineWidth = 7; q.beginPath(); q.arc(w / 2, h / 2, w * 0.435, 0, 7); q.stroke();
        });
        const slab = box(S, 0.2, S, paint("#0b5b40"), 0, 0, 0, 0.09), face = new THREE.Mesh(new THREE.PlaneGeometry(S - 0.12, S - 0.12), paint("#ffffff", { map: top })); face.rotation.x = -Math.PI / 2; face.position.y = 0.104;
        board.add(slab, face);
        const copper = Array.from({ length: COILS }, () => paint("#f08a3c", { emissive: "#ff7a20", ei: 0.15 }));
        const coils = Array.from({ length: COILS }, (_, k) => {
          const pts: THREE.Vector3[] = [], turns = 5, n = 260; // rounded wedge spiral
          for (let i = 0; i <= n; i++) { const t = (i / n) * turns * Math.PI * 2, r = lerp(1, 0.2, i / n), ct = Math.cos(t), st = Math.sin(t), p = 0.62; const u = Math.sign(ct) * Math.abs(ct) ** p * 0.66 * r, v = Math.sign(st) * Math.abs(st) ** p * 0.5 * r * (1 + 0.32 * u); pts.push(new THREE.Vector3(1.38 + u, 0.13, v * 1.12)); }
          const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 420, 0.036, 6), copper[k]); m.rotation.y = (k / COILS) * Math.PI * 2; m.userData.n = (m.geometry.index as THREE.BufferAttribute).count; m.castShadow = false; board.add(m); return m;
        });
        // parts
        const parts: THREE.Object3D[] = []; const add = (o: THREE.Object3D) => { parts.push(o); board.add(o); return o; };
        const chip = (x: number, z: number, w: number, d: number, t: string) => { const q = new THREE.Group(); q.add(box(w, 0.16, d, paint("#22202c"), 0, 0.08, 0, 0.03)); for (let i = -3; i <= 3; i++) for (const sgn of [-1, 1]) q.add(box(0.05, 0.05, 0.12, paint("#d8d3cc"), (i * w) / 8, 0.03, sgn * (d / 2 + 0.05))); const l = label(t, 0.2, "#d9f7ee", { weight: 800 }); l.rotation.x = -Math.PI / 2; l.position.y = 0.17; q.add(l); q.position.set(x, 0.1, z); return add(q); };
        chip(-1.95, -1.95, 0.72, 0.6, "MCU"); chip(1.98, -1.98, 0.6, 0.6, "PWM"); chip(-1.98, 1.98, 0.6, 0.6, "5.6");
        for (let i = 0; i < 6; i++) { const q = box(0.2, 0.11, 0.11, paint(i % 2 ? "#ffc24b" : "#f2708f"), 1.55 + (i % 3) * 0.3, 0.16, 2.05 + Math.floor(i / 3) * 0.24); add(q); }
        for (const [x, z] of [[-2.25, -0.95], [2.28, -1.0], [2.28, 1.1]]) add(cyl(0.13, 0.13, 0.34, paint("#5cc8c2"), x, 0.27, z, 18));
        const leds = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2 + 0.2, m = cyl(0.055, 0.055, 0.07, glow("#ffffff", 1), Math.cos(a) * 2.24, 0.14, Math.sin(a) * 2.24, 12); board.add(m); return m; });
        // ---- rotor
        const rotor = new THREE.Group(), hub = paint("#e8edf2"), spin = new THREE.Group();
        spin.add(cyl(0.34, 0.34, 0.26, hub, 0, 0, 0, 28), cyl(0.1, 0.1, 0.9, paint("#b8c2cc"), 0, 0.2, 0, 16));
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.07, 10, 64), hub); rim.rotation.x = Math.PI / 2; spin.add(rim);
        for (let i = 0; i < MAG; i++) { const q = new THREE.Group(), red = i % 2 === 0, m = cyl(0.36, 0.36, 0.2, paint(red ? "#ff4b3a" : "#3f86ff", { emissive: red ? "#ff4b3a" : "#3f86ff", ei: 0.2 }), 1.4, 0, 0, 28); q.add(m, box(0.8, 0.09, 0.16, hub, 0.65, 0, 0, 0.03), box(0.3, 0.07, 0.12, hub, 1.8, 0, 0)); const l = label(red ? "N" : "S", 0.36, "#ffffff", { weight: 900 }); l.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); l.position.set(1.4, 0.115, 0); q.add(l); q.rotation.y = (i / MAG) * Math.PI * 2; spin.add(q); }
        rotor.add(spin); shadowed(rotor); rotor.traverse((o) => { if (o.layers.mask === 1 << NOINK) o.castShadow = false; });
        // motion streaks
        const streak = canvasTex(1024, 1024, (q, w, h) => { q.clearRect(0, 0, w, h); q.translate(w / 2, h / 2); q.lineCap = "round"; for (let i = 0; i < 22; i++) { const r = w * (0.2 + 0.28 * hash(i, 1)), a = hash(i, 2) * 6.28, l = 0.5 + 1.2 * hash(i, 3), gr = q.createConicGradient(a, 0, 0); gr.addColorStop(0, "rgba(190,250,255,0)"); gr.addColorStop(l / 6.28, "rgba(220,255,255,0.9)"); gr.addColorStop(Math.min(1, l / 6.28 + 0.001), "rgba(190,250,255,0)"); q.strokeStyle = gr; q.lineWidth = 5 + 9 * hash(i, 4); q.beginPath(); q.arc(0, 0, r, a, a + l); q.stroke(); } });
        const blur = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.3), glow("#ffffff", 1.1, { map: streak, transparent: true, side: THREE.DoubleSide })); blur.rotation.x = -Math.PI / 2; blur.layers.set(NOINK); (blur.material as THREE.Material).depthWrite = false;
        // field arcs between board and magnets
        const arcs = Array.from({ length: 12 }, (_, i) => { const q = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.75, 0, 0), new THREE.Vector3(1.4, 1.5, 0), new THREE.Vector3(2.05, 0, 0)), 24, 0.02, 6), glow(i % 2 ? "#6ff0ff" : "#ffb45c", 2, { additive: true, opacity: 0.8 })); q.rotation.y = (i / 12) * Math.PI * 2; q.layers.set(NOINK); g.add(q); return q; });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), glow("#7ff2ff", 2.2, { additive: true, opacity: 0.8, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.layers.set(NOINK);
        shadowed(slab); face.receiveShadow = true; parts.forEach((o) => shadowed(o)); 
        g.add(floor, vol, corners, scan, board, rotor, blur, ring, keyLight("#fff1dc", 2.4, [-4, 9, 5], [0, 0, 0], 5), new THREE.HemisphereLight("#c9f6ff", "#0b3d3a", 1.35));
        g.userData = { vol, corners, scan, board, coils, copper, parts, leds, rotor, spin, blur, arcs, ring }; scene.add(g); return g;
      }}
      update={(root, ff) => {
        const u = root.userData, ex = smooth((ff - 58) / 12) * (1 - smooth((ff - 80) / 12)); // exploded view on "devre karti"
        const v = pop(ff, 0, 14); u.vol.scale.setScalar(Math.max(0.01, v)); u.corners.scale.setScalar(Math.max(0.01, v)); u.corners.position.y = 0;
        u.scan.position.y = lerp(-1.7, 2.6, (ff % 58) / 58); u.scan.visible = ff < 116;
        u.board.rotation.y = 0.25 + ff * 0.004; u.board.position.y = -0.55 - 0.35 * ex - (ff >= LAND ? 0.12 * Math.exp(-(ff - LAND) / 4) : 0);
        (u.coils as THREE.Mesh[]).forEach((m, k) => { const n = m.userData.n as number; m.geometry.setDrawRange(0, Math.floor((n * clamp01((ff + 3 - k * 2) / 14)) / 36) * 36);
          const phase = (((Math.floor(angle(ff) / 0.35) + k) % 3) + 3) % 3, on = ff > 32 ? speed(ff) * (phase === 0 ? 1 : 0.12) : 0; (u.copper[k] as THREE.MeshToonMaterial).emissiveIntensity = 0.15 + 1.9 * on; m.position.y = 0.55 * ex; });
        (u.parts as THREE.Object3D[]).forEach((o, i) => { const k = pop(ff, 6 + i * 1.1, 8); o.scale.setScalar(Math.max(0.01, k)); });
        (u.leds as THREE.Mesh[]).forEach((m, i) => { const head = (ff * 0.55) % 16, d = (((head - i) % 16) + 16) % 16, on = ff > 30 ? Math.exp(-d / 3) : 0.05; (m.material as THREE.MeshBasicMaterial).color.setRGB(0.25 + 2.4 * on, 0.35 + 1.5 * on, 0.3 + 0.5 * on); });
        const fall = ff < LAND ? 6.5 * (1 - easeInCubic((ff - 14) / (LAND - 14))) : 0.12 * Math.max(0, Math.sin((ff - LAND) * 0.7)) * Math.exp(-(ff - LAND) / 5);
        u.rotor.visible = ff > 14; u.rotor.position.y = -0.02 + fall + 1.0 * ex; u.spin.rotation.y = -angle(ff); 
        u.rotor.rotation.set(ff < LAND ? 0.25 * (1 - (ff - 14) / 14) : 0, 0, 0);
        u.blur.position.y = u.rotor.position.y + 0.17; u.blur.rotation.z = -angle(ff) * 0.6; (u.blur.material as THREE.MeshBasicMaterial).opacity = 0.75 * smooth((speed(ff) - 0.35) / 0.6); u.blur.visible = ff > 40;
        (u.arcs as THREE.Mesh[]).forEach((m, i) => { const e = Math.max(0, Math.sin(ff * 0.55 + i * 1.9)); m.visible = ff > 34 && e > 0.02; m.position.y = -0.45 - 0.2 * ex; m.rotation.y = (i / 12) * Math.PI * 2 - angle(ff) * 0.25; m.scale.set(1, 0.7 + 0.5 * e + 0.6 * ex, 1); (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * e * speed(ff); });
        const r = clamp01((ff - LAND) / 14), r2 = clamp01((ff - 88) / 16), rr = r2 > 0 ? r2 : r; u.ring.visible = rr > 0 && rr < 1; u.ring.scale.setScalar(1 + 4.5 * easeOutBack(rr, 0.1)); u.ring.position.y = -0.4; (u.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - rr) ** 2;
      }}
    />
    <Tag f={f} from={4} height={height} text="SİMÜLASYON" bg="#6ff0ff" fg="#062b34" />
    </>
  );
};
export default Devre;
