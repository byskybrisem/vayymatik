// Scene 7 "Pankek": the syrup is a real particle fluid (sim/syrup.cpp), first shown as raw simulation particles,
// then a wave turns it into the finished commercial. Local frames: sivi 17, simulatorunu 24, yazip 44 (wave),
// pankek 58 (pull back to the film set), reklami 72 (clapper), cekti 89.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_DAY, NOINK, ToonShot, V3, camAt, clamp01, kick, lerp, smooth } from "./lib/post";
import { addAll, box, canvasTex, cyl, easeInCubic, easeOutBack, glow, hash, keyLight, paint, pop, shadowed, sph } from "./lib/kit";
import { Fluid, parseFluid, particles, surface } from "./lib/fluid";

// must match STACK in sim/syrup.cpp
const STACK: [number, number, number, number, number][] = [[0.05, 0.34, 0.02, 1.38, 0.16], [-0.06, 0.74, -0.03, 1.32, 0.16], [0.05, 1.14, 0.04, 1.36, 0.16], [-0.02, 1.54, 0, 1.28, 0.16]];
const WAVE = 44, CLAP = 72;
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-2.0, 3.3, 5.6], look: [0, 0.95, 0], fov: 40, roll: -4 } },
  { f: 22, cam: { pos: [1.0, 2.7, 5.9], look: [0, 0.85, 0], fov: 40, roll: 2 } },
  { f: 48, cam: { pos: [2.6, 2.4, 5.5], look: [0, 0.7, 0], fov: 40, roll: 3 } },
  { f: 76, cam: { pos: [0.4, 2.6, 11.4], look: [0, 0.75, 0], fov: 40, roll: 0 } },
  { f: 122, cam: { pos: [-1.2, 2.4, 10.0], look: [0, 0.75, 0], fov: 40, roll: -1.5 } },
];
const waveR = (f: number) => (f < WAVE ? 0 : 7.5 * easeInCubic((f - WAVE) / 16));

const pancakeGeo = (r: number, h: number, seed: number) => {
  // same outline wobble as the collider
  const pts: THREE.Vector2[] = [], rd = 0.13, H = h + 0.03; pts.push(new THREE.Vector2(0, -H));
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI * 0.5; pts.push(new THREE.Vector2(r - rd + rd * Math.cos(a), -(H - rd) + rd * Math.sin(a))); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 0.5; pts.push(new THREE.Vector2(r - rd + rd * Math.cos(a), H - rd + rd * Math.sin(a))); }
  pts.push(new THREE.Vector2(0, H));
  const g = new THREE.LatheGeometry(pts, 72), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), q = Math.hypot(x, z); if (q < 0.05) continue; const a = Math.atan2(z, x), k = (q + ((q / r) * (0.035 * Math.sin(3 * a + seed * 9) + 0.02 * Math.sin(7 * a + seed * 5)))) / q; p.setXYZ(i, x * k, p.getY(i), z * k); }
  const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) * 0.33 + p.getY(i) * 0.4, 0.5 + p.getZ(i) * 0.33 - p.getY(i) * 0.3);
  g.computeVertexNormals();
  return g;
};

const Shot: React.FC<{ fluid: Fluid }> = ({ fluid }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f), s = kick(f, CLAP, 0.09, 7) + kick(f, 106, 0.05, 6);
  const cam = { ...c, pos: [c.pos[0] + s, c.pos[1] - s, c.pos[2]] as V3, roll: c.roll + s * 6 };
  return (
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#0b1838" grade={GRADE_DAY} shadows lens={false} bloom={{ threshold: 1.0, intensity: 0.55 }}
      build={(scene) => {
        const g = new THREE.Group();
        // ---- backdrops: simulator grid and studio, the wave swaps them
        const grid = canvasTex(1024, 1024, (q, w, h) => {
          q.fillStyle = "#0c1a40"; q.fillRect(0, 0, w, h); q.strokeStyle = "#2a58a8"; q.lineWidth = 3;
          for (let i = 0; i <= 16; i++) { const p = (i * w) / 16; q.beginPath(); q.moveTo(p, 0); q.lineTo(p, h); q.moveTo(0, p); q.lineTo(w, p); q.stroke(); }
        });
        grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.repeat.set(4, 4);
        const simWall = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), glow("#ffffff", 0.75, { map: grid })); simWall.position.set(0, 4, -9);
        const simFloor = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), glow("#ffffff", 0.95, { map: grid })); simFloor.rotation.x = -Math.PI / 2; simFloor.position.y = -0.1;
        const sim = new THREE.Group(); sim.add(simWall, simFloor);
        const studio = new THREE.Group();
        const sweep = canvasTex(16, 512, (q, w, h) => { const gr = q.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ffb84d"); gr.addColorStop(0.55, "#ffd68a"); gr.addColorStop(1, "#ffe9c2"); q.fillStyle = gr; q.fillRect(0, 0, w, h); });
        const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 26), glow("#ffffff", 0.93, { map: sweep })); back.position.set(0, 8, -8.5);
        const table = cyl(5.2, 5.2, 0.3, paint("#f07b4a"), 0, -0.36, 0, 72), cloth = cyl(3.4, 3.4, 0.04, paint("#fff3df"), 0, -0.19, 0, 64);
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), paint("#f7a24a")); floor.rotation.x = -Math.PI / 2; floor.position.y = -3.4;
        studio.add(back, shadowed(table), shadowed(cloth), floor); floor.receiveShadow = true;
        // soft boxes
        const lamp = (x: number, ry: number) => {
          const q = new THREE.Group(), blk = paint("#2d2438");
          q.add(box(1.9, 2.4, 0.25, blk, 0, 0, 0, 0.08)); const face = box(1.65, 2.15, 0.05, glow("#fff6de", 2.6), 0, 0, 0.15, 0.03); q.add(face);
          q.add(cyl(0.07, 0.07, 8, blk, 0, -4.6, -0.2, 10)); q.position.set(x, 4.6, -2.6); q.rotation.set(0.25, ry, 0, "YXZ"); return q;
        };
        const L = lamp(-3.3, 0.55), Rr = lamp(3.3, -0.55); studio.add(L, Rr);
        // ---- food
        const top = canvasTex(512, 512, (q, w, h) => {
          q.fillStyle = "#e9a24a"; q.fillRect(0, 0, w, h);
          for (let i = 0; i < 90; i++) { q.fillStyle = i % 3 ? "rgba(190,108,38,0.28)" : "rgba(255,206,120,0.35)"; q.beginPath(); q.arc(hash(i, 1) * w, hash(i, 2) * h, 10 + 34 * hash(i, 3), 0, 7); q.fill(); }
        });
        const cakes = STACK.map(([x, y, z, r, h]) => {
          const q = new THREE.Group(), geo = pancakeGeo(r, h, y);
          const crust = new THREE.Mesh(geo, paint("#ffffff", { map: top }));
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.022, r + 0.022, h * 0.85, 72, 1, true), paint("#ffdc96"));
          const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(r, r, h * 2, 28), 1), new THREE.LineBasicMaterial({ color: "#59b7ff" })); wire.layers.set(NOINK);
          const ghost = new THREE.Mesh(geo, paint("#1c3f86", { emissive: "#1c3f86", ei: 0.35 }));
          const real = new THREE.Group(); real.add(crust); void rim;
          q.add(shadowed(real), wire, ghost); q.position.set(x, y, z); q.userData = { real, wire, ghost, r };
          g.add(q); return q;
        });
        const butter = box(0.68, 0.26, 0.58, paint("#ffe98a", { emissive: "#ffd84a", ei: 0.15 }), 0, 1.85, 0, 0.07); butter.rotation.y = -0.5; shadowed(butter); const butter2 = shadowed(box(0.8, 0.3, 0.68, paint("#ffe98a", { emissive: "#ffd84a", ei: 0.2 }), 0, 0, 0, 0.07));
        const plate = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.12], [1.4, -0.12], [2.0, -0.03], [2.35, 0.09], [2.62, 0.26], [2.68, 0.25], [2.4, 0.02], [2.0, -0.1], [1.4, -0.17], [0, -0.17]].map(([x, y]) => new THREE.Vector2(x, y)), 72), paint("#fdf6ea", { side: THREE.DoubleSide })); shadowed(plate);
        // ---- syrup
        const env = canvasTex(1024, 512, (q, w, h) => {
          const gr = q.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#7a4a20"); gr.addColorStop(0.5, "#4a2408"); gr.addColorStop(1, "#1a0a02"); q.fillStyle = gr; q.fillRect(0, 0, w, h);
          q.fillStyle = "#fff8e8"; for (const x of [0.12, 0.4, 0.68, 0.9]) q.fillRect(x * w, h * 0.12, w * 0.1, h * 0.22);
          q.fillStyle = "rgba(255,190,110,0.5)"; q.fillRect(0, h * 0.44, w, h * 0.05);
        });
        env.mapping = THREE.EquirectangularReflectionMapping;
        const syMat = new THREE.MeshPhongMaterial({ color: "#a84408", emissive: "#5c1c02", emissiveIntensity: 0.75, specular: "#ffffff", shininess: 160, envMap: env, reflectivity: 0.62, combine: THREE.AddOperation });
        const syrup = new THREE.Mesh(new THREE.BufferGeometry(), syMat); syrup.castShadow = true; syrup.receiveShadow = true; syrup.frustumCulled = false;
        const balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.036, 1), paint("#ffffff", { emissive: "#0a2a55", ei: 0.4 }), fluid.max); balls.frustumCulled = false; balls.layers.set(NOINK);
        balls.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(fluid.max * 3), 3);
        // ---- jug
        const jug = new THREE.Group(), steel = paint("#dfe8ee", { side: THREE.DoubleSide });
        jug.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.7, 0.12], [0.66, 0.6], [0.5, 1.05], [0.52, 1.25], [0.6, 1.35]].map(([x, y]) => new THREE.Vector2(x, y)), 40), steel));
        const lip = sph(0.24, steel, -0.62, 1.32, 0, 1.3, 0.5, 0.9); const handle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 10, 28, Math.PI), paint("#e0663a")); handle.position.set(0.58, 0.72, 0); handle.rotation.z = -Math.PI / 2;
        jug.add(lip, handle); shadowed(jug);
        const jugPivot = new THREE.Group(); jug.position.set(0.72, -1.36, 0); jugPivot.add(jug);
        // ---- clapper board
        const clap = new THREE.Group();
        const slate = canvasTex(900, 640, (q, w, h) => {
          q.fillStyle = "#2a2140"; q.fillRect(0, 0, w, h); q.fillStyle = "#fff"; q.font = "900 118px 'Inter Display', Inter"; q.textAlign = "center"; q.fillText("PANKEK", w / 2, 170); q.fillStyle = "#ffc24b"; q.fillText("REKLAMI", w / 2, 300);
          q.strokeStyle = "#6a5f88"; q.lineWidth = 6; q.beginPath(); q.moveTo(40, 370); q.lineTo(w - 40, 370); q.moveTo(w / 2, 370); q.lineTo(w / 2, h - 30); q.stroke();
          q.fillStyle = "#b9aede"; q.font = "700 54px Inter"; q.fillText("YÖNETMEN", w * 0.26, 445); q.fillText("ÇEKİM", w * 0.75, 445); q.fillStyle = "#fff"; q.font = "900 84px 'Inter Display', Inter"; q.fillText("Opus", w * 0.26, 555); q.fillText("5.6", w * 0.75, 555);
        });
        const stripes = canvasTex(900, 110, (q, w, h) => { q.fillStyle = "#fff"; q.fillRect(0, 0, w, h); q.fillStyle = "#2a2140"; for (let i = -1; i < 9; i += 2) { q.beginPath(); q.moveTo(i * 110, 0); q.lineTo(i * 110 + 110, 0); q.lineTo(i * 110 + 170, h); q.lineTo(i * 110 + 60, h); q.fill(); } });
        const body = box(2.7, 1.9, 0.12, paint("#2a2140"), 0, 0, 0, 0.04), face = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.82), paint("#ffffff", { map: slate, emissive: "#ffffff", ei: 0.05 })); face.position.z = 0.07;
        const arm = new THREE.Group(); arm.position.set(-1.33, 1.0, 0); const armB = box(2.7, 0.32, 0.12, paint("#ffffff"), 1.35, 0.17, 0, 0.03), armF = new THREE.Mesh(new THREE.PlaneGeometry(2.66, 0.3), paint("#ffffff", { map: stripes })); armF.position.set(1.35, 0.17, 0.065); arm.add(armB, armF);
        addAll(clap, body, face, arm); shadowed(clap);
        const puff = new THREE.Group(); for (let i = 0; i < 10; i++) { const m = sph(0.12, glow("#fff6de", 1.1, { transparent: true, opacity: 0.9 })); m.layers.set(NOINK); puff.add(m); } clap.add(puff);
        const ring = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), glow("#ffd27a", 1.6, { additive: true, opacity: 0.35, side: THREE.BackSide })); ring.layers.set(NOINK); ring.position.y = 1.4;
        g.add(sim, studio, butter, butter2, plate, syrup, balls, jugPivot, clap, ring, keyLight("#fff3dc", 2.5, [-4.5, 8, 6.5], [0, 1, 0], 6), new THREE.HemisphereLight("#fff2dc", "#c97a4a", 1.35));
        g.userData = { sim, studio, cakes, butter, butter2, plate, syrup, balls, jugPivot, clap, arm, puff, ring };
        scene.add(g);
        return g;
      }}
      update={(root, ff, camera, scene) => {
        const u = root.userData, R = waveR(ff), O = new THREE.Vector3(0, 1.7, 0);
        u.sim.visible = R < 6; u.studio.visible = R >= 1.6; (scene.background as THREE.Color).set(R >= 1.6 ? "#ffd27a" : "#0b1838");
        u.sim.visible = R < 1.6;
        (u.cakes as THREE.Group[]).forEach((k, i) => {
          const on = R > 0.5 + (3 - i) * 0.4, t = WAVE + 6.5 + (3 - i) * 1.2, q = ff > t ? Math.exp(-(ff - t) / 4) * Math.cos((ff - t) * 0.8) : 0;
          k.userData.real.visible = on; k.userData.wire.visible = k.userData.ghost.visible = !on;
          k.userData.real.scale.set(1 + 0.03 * q, 1 - 0.07 * q, 1 + 0.03 * q);
        });
        (u.butter.material as THREE.MeshToonMaterial).color.set(R > 0.4 ? "#ffe98a" : "#4aa0ff"); (u.plate.material as THREE.MeshToonMaterial).color.set(R > 1.6 ? "#fdf6ea" : "#1a3672");
        // ---- fluid
        const pts = particles(fluid, ff), n = pts.length / 3;
        const balls = u.balls as THREE.InstancedMesh, mat = new THREE.Matrix4(), col = new THREE.Color();
        let cnt = 0;
        if (R < 5) for (let i = 0; i < n; i++) {
          const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2]; if (Math.hypot(x - O.x, y - O.y, z - O.z) < R) continue;
          const jump = R > 0 ? Math.max(0, 1 - (Math.hypot(x - O.x, y - O.y, z - O.z) - R) / 0.5) * 0.12 : 0;
          mat.makeTranslation(x * (1 + jump), y + jump, z * (1 + jump)); balls.setMatrixAt(cnt, mat);
          const h = clamp01((y - 1.7) / 1.6), e = clamp01((1.62 - y) / 1.4); col.setHSL(lerp(lerp(0.54, 0.44, clamp01((y - 1.72) / 0.5)) + 0.45 * smooth(h), 0.12, smooth(e * 2.2)), 0.95, 0.42 + 0.16 * hash(i, 1)); balls.setColorAt(cnt, col); cnt++;
        }
        balls.count = cnt; balls.visible = cnt > 0; balls.instanceMatrix.needsUpdate = true; if (balls.instanceColor) balls.instanceColor.needsUpdate = true;
        const sy = u.syrup as THREE.Mesh; sy.visible = R > 0;
        if (R > 0) {
          const geo = surface(pts); sy.geometry.dispose(); sy.geometry = geo;
          if (R < 5) { // keep only the part the wave has reached
            const p = geo.attributes.position, idx = geo.index!, keep: number[] = [];
            for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); if (Math.hypot(p.getX(a) - O.x, p.getY(a) - O.y, p.getZ(a) - O.z) < R) keep.push(a, idx.getX(i + 1), idx.getX(i + 2)); }
            geo.setIndex(keep);
          }
        }
        u.ring.visible = R > 0 && R < 6; u.ring.scale.setScalar(Math.max(0.01, R)); (u.ring.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - clamp01(R / 6));
        // ---- jug: follows the emitter of the solver, tips back when it runs dry
        const t = ff, ex = 0.1 * Math.sin(t * 0.075) + 0.03, ez = 0.12 * Math.cos(t * 0.06), end = smooth((ff - 84) / 14);
        u.jugPivot.position.set(ex + 0.02 + end * 0.5, 4.62 + end * 0.5, ez); u.jugPivot.rotation.z = lerp(1.75, 0.5, end); u.jugPivot.visible = R > 3;
        // the butter used by the solver is buried; a fresh pat lands on the finished stack
        const bt = ff - 106; u.butter2.visible = ff >= 96; u.butter2.position.set(-0.02, 2.06 + (bt < 0 ? 2.6 * (1 - ((ff - 96) / 10) ** 2) : 0), 0.12);
        { const w = bt >= 0 ? Math.exp(-bt / 3.5) * Math.cos(bt * 0.9) : 0; u.butter2.scale.set(1 + 0.18 * w, 1 - 0.3 * w, 1 + 0.18 * w); u.butter2.rotation.set(bt < 0 ? bt * 0.12 : 0.03, -0.4, bt < 0 ? bt * 0.05 : 0.02); }
        // ---- clapper
        const inn = clamp01((ff - 60) / 9), shut = ff < CLAP - 4 ? 0 : easeInCubic((ff - CLAP + 4) / 4), after = ff - CLAP, away = smooth((ff - 100) / 14);
        u.clap.visible = ff >= 60; u.clap.position.set(lerp(4.4, 1.2, easeOutBack(inn, 1.2)) - away * 0.32, 2.75 + 0.05 * Math.sin(ff * 0.1), 1.9); u.clap.rotation.set(-0.05, -0.18, -0.07 + (after >= 0 ? 0.08 * Math.exp(-after / 4) * Math.cos(after) : 0)); u.clap.scale.setScalar(0.56);
        u.arm.rotation.z = lerp(0.62, 0, shut);
        (u.puff.children as THREE.Mesh[]).forEach((m, i) => { const q = clamp01(after / 12), a = (i / 10) * Math.PI * 2; m.visible = after >= 0 && q < 1; m.position.set(-0.2 + Math.cos(a) * (0.6 + 1.3 * q), 1.05 + Math.sin(a) * (0.1 + 0.7 * q), 0.2); m.scale.setScalar(0.4 + 1.3 * q); (m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - q); });
        void camera; void pop;
      }}
    />
  );
};

const Pankek: React.FC<{ data?: Record<string, unknown> }> = () => {
  const [fluid, setFluid] = useState<Fluid | null>(null);
  const [h] = useState(() => delayRender("syrup particles"));
  useEffect(() => { fetch(staticFile("vayy-topic/syrup.bin")).then((r) => r.arrayBuffer()).then((b) => { setFluid(parseFluid(b)); continueRender(h); }); }, [h]);
  return fluid ? <Shot fluid={fluid} /> : null;
};
export default Pankek;
