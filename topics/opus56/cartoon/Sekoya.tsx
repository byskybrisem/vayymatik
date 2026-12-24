// Scene 6 "Sekoya": ONE uninterrupted camera flight along -z: forest -> bark -> wood cells -> cellulose -> carbon atom.
// No cuts and no cross-fades; every world sits further down the same axis. Local: sekoyadan 24, atoma 43, inen 55, satir 88/99, kodla 109, cizdi 119.
import React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { GRADE_STAGE, NOINK, ToonShot, V3, clamp01, lerp, smooth } from "./lib/post";
import { box, canvasTex, cyl, easeInCubic, glow, hash, paint, pop, sph } from "./lib/kit";
import { Tag } from "./lib/hud";

const AY = 8;                                              // flight axis height
const Z: [number, number][] = [[0, 41], [14, 27], [28, 13], [41, 4.2], [47, -1.5], [64, -27], [84, -58], [100, -66.6], [149, -65.4]];
/** monotone cubic through the keys: speed never drops to zero in the middle of the flight */
const camZ = (f: number) => {
  let i = 0; while (i < Z.length - 2 && f > Z[i + 1][0]) i++;
  const d = (a: number) => (a < 0 || a >= Z.length - 1 ? 0 : (Z[a + 1][1] - Z[a][1]) / (Z[a + 1][0] - Z[a][0]));
  const m = (k: number) => { const a = d(k - 1), b = d(k); return k === 0 ? b : k === Z.length - 1 ? b : a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const [x0, y0] = Z[i], [x1, y1] = Z[i + 1], h = x1 - x0, t = clamp01((f - x0) / h), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m(i + 1);
};
const ATOM = -76;
const STOPS: [number, string][] = [[41, "#ffd98a"], [16, "#e8b45c"], [6, "#c08a3a"], [3, "#3f6b22"], [-10, "#2f6b2a"], [-24, "#0f5a52"], [-34, "#1b2c78"], [-58, "#241a5e"], [-80, "#150f3d"]];
const colAt = (z: number) => { let i = 0; while (i < STOPS.length - 2 && z < STOPS[i + 1][0]) i++; return new THREE.Color(STOPS[i][1]).lerp(new THREE.Color(STOPS[i + 1][1]), clamp01((STOPS[i][0] - z) / (STOPS[i][0] - STOPS[i + 1][0]))); };

const tint = (g: THREE.BufferGeometry, c: THREE.Color) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
const vpaint = (ei = 0) => { const m = paint("#ffffff", { emissive: "#ffffff", ei }); m.vertexColors = true; return m; };
const flat = (g: THREE.BufferGeometry) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute("uv"); return q; };

const furrow = (a: number, y: number) => { const w = a * 13 + 0.5 * Math.sin(y * 0.55 + a * 3) + 0.25 * Math.sin(y * 1.7 + a * 7); return Math.pow(Math.abs(Math.sin(w)), 0.55); };
/** trunk with real bark ridges; `gap` removes the entrance window facing +z */
const trunk = (r: number, h: number, seg: number, rows: number, gap: boolean, y0 = -2) => {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], dark = new THREE.Color("#5e2412"), lit = new THREE.Color("#c8643a"), hi = new THREE.Color("#e58a55");
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, y = y0 + (j / rows) * h, k = furrow(a, y), flare = 1 + 0.55 * Math.exp(-(y - y0) / 3.2) - 0.25 * ((y - y0) / h), q = r * flare * (0.9 + 0.12 * k);
    pos.push(Math.sin(a) * q, y, Math.cos(a) * q); const c = dark.clone().lerp(k > 0.88 ? hi : lit, clamp01(k * 1.15 - 0.15)); col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const a = ((i + 0.5) / seg) * Math.PI * 2, aa = a > Math.PI ? a - Math.PI * 2 : a, y = y0 + ((j + 0.5) / rows) * h;
    if (gap && Math.hypot(aa / 0.42, (y - AY) / 2.3) < 1) continue;
    const p = j * (seg + 1) + i; idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
const CODE = ["const camZ = (f) => {", "  let i = 0;", "  while (f > Z[i + 1][0]) i++;", "  return glide(Z, i, f);", "};", "for (let k = 0; k < 6; k++)", "  shell.add(electron(k));", "trunk(3, 64, 220, 120);"];

const Sekoya: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const z = camZ(f), up = 1 - smooth(f / 30), inn = smooth((f - 40) / 10), end = smooth((f - 84) / 20);
  const swX = (1 - end) * inn * 0.55 * Math.sin(f * 0.13), swY = (1 - end) * inn * 0.45 * Math.cos(f * 0.11);
  const px = lerp(3.4, 0, smooth(f / 34)) + swX + end * 1.3 * Math.sin((f - 84) * 0.028), py = lerp(3.2, AY, smooth(f / 34)) + swY + end * (0.6 + 0.5 * Math.sin((f - 84) * 0.02));
  // the look target slides ahead of the camera and settles on the nucleus
  const ahead: V3 = [lerp(px * 0.35, 0.2, up), lerp(AY, 9.5, up) + (1 - end) * swY * 0.4, lerp(z - 12, 0, up)], fin: V3 = [0.15, AY - 1.35, ATOM];
  const cam = { pos: [px, py, z] as V3, look: [lerp(ahead[0], fin[0], end), lerp(ahead[1], fin[1], end), lerp(ahead[2], fin[2], end)] as V3, fov: lerp(50, 62, inn * (1 - end)) - 8 * end, roll: lerp(-5, 0, smooth(f / 34)) + inn * (1 - end) * 38 * Math.sin((f - 40) * 0.05) };
  return (
    <>
    <ToonShot width={width} height={height} f={f} cam={cam} bg="#ffd98a" fog={{ color: "#ffd98a", near: 20, far: 90 }} grade={GRADE_STAGE} lens={false} bloom={{ threshold: 0.95, intensity: 0.75 }}
      build={(scene) => {
        const g = new THREE.Group();
        // ================= 1. forest
        const forest = new THREE.Group();
        const hero = new THREE.Mesh(trunk(3, 64, 220, 130, true), vpaint(0.06)); forest.add(hero);
        const small = trunk(1, 64, 40, 30, false), others: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, x = s * (6.5 + 20 * hash(i, 1)), zz = 20 - i * 2.1; if (Math.abs(x) < 6 + (zz > 10 ? 2 : 0)) continue; const k = 0.8 + 1.5 * hash(i, 2), q = small.clone(); q.scale(k, 1, k); q.rotateY(hash(i, 3) * 6); q.translate(x, 0, zz); others.push(q.toNonIndexed()); }
        forest.add(new THREE.Mesh(mergeGeometries(others), vpaint(0.05)));
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), paint("#7a9a3a")); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -2, -20); forest.add(ground);
        const path = new THREE.Mesh(new THREE.PlaneGeometry(5, 50), paint("#c99a5c")); path.rotation.x = -Math.PI / 2; path.position.set(2.6, -1.98, 26); forest.add(path);
        const ferns: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 130; i++) { const x = (hash(i, 31) - 0.5) * 46, zz = 38 - 44 * hash(i, 32); if (Math.hypot(x, zz) < 5.6 || Math.abs(x - 2.6) < 2.7) continue; const c = new THREE.Color(["#4f8f3a", "#6fae45", "#3a7a45", "#93bf4a"][i % 4]), s = 0.5 + 0.8 * hash(i, 33);
          for (let k = 0; k < 6; k++) { const leaf = new THREE.ConeGeometry(0.16, 1.5, 4); leaf.scale(1, 1, 0.35); leaf.translate(0, 0.75, 0); leaf.rotateX(0.95); leaf.rotateY((k / 6) * Math.PI * 2 + i); leaf.scale(s, s, s); leaf.translate(x, -2, zz); ferns.push(tint(flat(leaf), c)); } }
        forest.add(new THREE.Mesh(mergeGeometries(ferns), vpaint(0.08)));
        // a hiker for scale
        const man = new THREE.Group(); man.add(cyl(0.12, 0.1, 0.5, paint("#2d3f78"), 0, 0.25, 0, 12), cyl(0.17, 0.15, 0.5, paint("#ff7a45"), 0, 0.72, 0, 14), sph(0.15, paint("#f0b98d"), 0, 1.12, 0), box(0.26, 0.36, 0.18, paint("#ffc24b"), 0, 0.78, 0.2, 0.04)); man.position.set(2.7, -1.95, 8.2); man.scale.setScalar(1.05); forest.add(man);
        const ray = canvasTex(64, 256, (q, w, h) => { const a = q.createLinearGradient(0, 0, w, 0); a.addColorStop(0, "#000"); a.addColorStop(0.5, "#fff"); a.addColorStop(1, "#000"); q.fillStyle = a; q.fillRect(0, 0, w, h); q.globalCompositeOperation = "multiply"; const b = q.createLinearGradient(0, 0, 0, h); b.addColorStop(0, "#fff"); b.addColorStop(1, "#000"); q.fillStyle = b; q.fillRect(0, 0, w, h); });
        for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 46), glow("#ffe6a0", 0.8, { additive: true, opacity: 0.3, map: ray })); m.position.set(-13 + i * 5.2, 15, 9 - i * 2.5); m.rotation.z = -0.42; m.layers.set(NOINK); forest.add(m); }
        const crowns: THREE.BufferGeometry[] = []; for (let i = 0; i < 44; i++) { const q = new THREE.IcosahedronGeometry(2.2 + 2.4 * hash(i, 41), 1), a = hash(i, 42) * 6.28, r = 9 + 18 * hash(i, 43); q.scale(1.5, 0.6, 1.2); q.translate(Math.cos(a) * r, 27 + 14 * hash(i, 44), Math.sin(a) * r * 0.7 - 4); crowns.push(tint(flat(q), new THREE.Color(["#5d9440", "#7db04a", "#47803f"][i % 3]))); }
        forest.add(new THREE.Mesh(mergeGeometries(crowns), vpaint(0.1)));
        // ================= 2. bark plates that part in front of the camera
        const bark = new THREE.Group(), bc = ["#dd9468", "#cc7d50", "#e8a87c", "#bd6c42"];
        for (let j = 0; j < 8; j++) for (let i = 0; i < 7; i++) {
          const a = (i - 3 + (j % 2) * 0.5) * 0.155, y = AY + (j - 3.5) * 0.72, h = 0.9 + 0.35 * hash(i * 9 + j, 2); if (Math.hypot(a / 0.55, (y - AY) / 3) > 1.05) continue;
          const m = box(0.5 + 0.12 * hash(j * 7 + i, 1), h, 0.42, paint(bc[Math.floor(hash(i + j * 11, 3) * 4)]), 0, 0, 0, 0.09); m.userData = { a, y, r: 3.02 + 0.16 * hash(i * 3 + j, 5), rz: (hash(i + j * 5, 6) - 0.5) * 0.24 }; bark.add(m);
        }
        // ================= 3. wood cells: honeycomb tunnel
        const hex = (R: number) => { const s = new THREE.Shape(); for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; if (k) s.lineTo(Math.cos(a) * R, Math.sin(a) * R); else s.moveTo(Math.cos(a) * R, Math.sin(a) * R); } return s; };
        const wallG = (() => { const s = hex(0.56); const p = hex(0.42); s.holes.push(p); return flat(new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false })); })();
        const capG = flat(new THREE.CircleGeometry(0.5, 6, Math.PI / 6)), nucG = flat(new THREE.IcosahedronGeometry(0.17, 1));
        const walls: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], nuc: THREE.BufferGeometry[] = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), fwd = new THREE.Vector3(0, 0, 1);
        const NA = 18, dz = 0.84;
        for (let j = 0; j < 37; j++) for (let i = 0; i < NA; i++) {
          const zz = 2.6 - j * dz, a = ((i + (j % 2) * 0.5) / NA) * Math.PI * 2, r = 2.78 + 0.35 * Math.sin(j * 0.5), n = new THREE.Vector3(Math.cos(a), Math.sin(a), 0), t = clamp01((2 - zz) / 30);
          const c = new THREE.Color("#ff9a45").lerp(new THREE.Color("#8fd14f"), clamp01(t * 2)).lerp(new THREE.Color("#35c9a8"), clamp01(t * 2 - 1)); c.offsetHSL(0, 0, (hash(j * 19 + i, 1) - 0.5) * 0.1);
          Q.setFromUnitVectors(fwd, n); P.set(Math.cos(a) * r, AY + Math.sin(a) * r, zz); M.compose(P, Q, new THREE.Vector3(1, 1, 1));
          walls.push(tint(wallG.clone().applyMatrix4(M), c)); const dk = c.clone().multiplyScalar(0.42);
          P.addScaledVector(n, 0.62); Q.setFromUnitVectors(fwd, n.clone().negate()); M.compose(P, Q, new THREE.Vector3(1, 1, 1)); caps.push(tint(capG.clone().applyMatrix4(M), dk));
          if (hash(j * 31 + i, 2) > 0.35) { P.addScaledVector(n, -0.28); P.x += (hash(j + i * 3, 4) - 0.5) * 0.2; P.z += (hash(j + i * 5, 5) - 0.5) * 0.25; M.compose(P, Q, new THREE.Vector3(1, 1, 1)); nuc.push(tint(nucG.clone().applyMatrix4(M), new THREE.Color(hash(i + j * 3, 6) > 0.5 ? "#ffd84a" : "#f2708f"))); }
        }
        const cells = new THREE.Group(); cells.add(new THREE.Mesh(mergeGeometries(walls), vpaint(0.12)), new THREE.Mesh(mergeGeometries(caps), vpaint(0.25)), new THREE.Mesh(mergeGeometries(nuc), vpaint(0.35)));
        // ================= 4. cellulose: chains of glucose rings
        const at: THREE.BufferGeometry[] = [], bond: THREE.BufferGeometry[] = [], CC = new THREE.Color("#5a6fd8"), OO = new THREE.Color("#ff4f45"), HH = new THREE.Color("#f4f7ff"), BB = new THREE.Color("#b9c4ff");
        const ball = (p: THREE.Vector3, r: number, c: THREE.Color) => { const q = new THREE.IcosahedronGeometry(r, 2); q.translate(p.x, p.y, p.z); at.push(tint(flat(q), c)); };
        const link = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a), q = new THREE.CylinderGeometry(0.07, 0.07, d.length(), 7); Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); M.compose(a.clone().add(b).multiplyScalar(0.5), Q, new THREE.Vector3(1, 1, 1)); q.applyMatrix4(M); bond.push(tint(flat(q), BB)); };
        for (let s = 0; s < 9; s++) {
          const a = (s / 9) * Math.PI * 2 + 0.2, R = s % 3 === 0 ? 2.5 : 3.9 + hash(s, 1), tw = hash(s, 2) * 6; let prev: THREE.Vector3 | null = null;
          for (let k = 0; k < 9; k++) {
            const zz = -30.5 - k * 3.7 - hash(s, 3) * 2, rr = R * (1 + 0.12 * Math.sin(k)), O = new THREE.Vector3(Math.cos(a + k * 0.09) * rr, AY + Math.sin(a + k * 0.09) * rr, zz), E = new THREE.Euler(0.5 * Math.sin(k + s), Math.PI / 2 + 0.3 * Math.cos(k), tw + k * 0.8);
            const v = Array.from({ length: 6 }, (_, i) => { const b = (i / 6) * Math.PI * 2; return new THREE.Vector3(Math.cos(b) * 0.85, Math.sin(b) * 0.85, i % 2 ? 0.16 : -0.16).applyEuler(E).add(O); });
            v.forEach((p, i) => { ball(p, i === 1 ? 0.27 : 0.3, i === 1 ? OO : CC); link(p, v[(i + 1) % 6]); if (i !== 1 && i !== 0 && i !== 3) { const o = p.clone().add(p.clone().sub(O).multiplyScalar(0.72)); ball(o, i % 2 ? 0.24 : 0.16, i % 2 ? OO : HH); link(p, o); } });
            if (prev) { const mid = prev.clone().add(v[0]).multiplyScalar(0.5); ball(mid, 0.27, OO); link(prev, mid); link(mid, v[0]); } prev = v[3];
          }
        }
        const mol = new THREE.Group(); mol.add(new THREE.Mesh(mergeGeometries(at), vpaint(0.14)), new THREE.Mesh(mergeGeometries(bond), vpaint(0.1)));
        // ================= 5. carbon atom, shells drawn with lines of code
        const atom = new THREE.Group(); atom.position.set(0, AY, ATOM);
        const nucleus = new THREE.Group(), pr = paint("#ff6a3a", { emissive: "#ff5a20", ei: 0.45 }), ne = paint("#ffd27a", { emissive: "#ffb84a", ei: 0.35 });
        for (let i = 0; i < 12; i++) { const y = 1 - (2 * (i + 0.5)) / 12, r = Math.sqrt(1 - y * y), a = i * 2.39996; nucleus.add(sph(0.36, i % 2 ? pr : ne, Math.cos(a) * r * 0.52, y * 0.52, Math.sin(a) * r * 0.52)); }
        atom.add(nucleus);
        const shell = (R: number, h: number, off: number, col: string, tilt: V3) => {
          const strip = canvasTex(4096, 96, (q, w, H) => { q.clearRect(0, 0, w, H); q.font = "800 66px 'JetBrains Mono', monospace"; q.textBaseline = "middle"; let x = 10, k = off; while (x < w - 40) { const t = CODE[k % CODE.length].trim(); q.fillStyle = [col, "#ffffff", "#ffd27a"][k % 3]; q.fillText(t, x, H / 2); x += q.measureText(t).width + 60; k++; } });
          const grp = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 128, 1, true), glow("#ffffff", 1.35, { map: strip, transparent: true, side: THREE.DoubleSide })); (m.material as THREE.Material).depthWrite = false; m.layers.set(NOINK);
          const tor = new THREE.Mesh(new THREE.TorusGeometry(R, 0.014, 6, 128), glow(col, 1.6)); tor.rotation.x = Math.PI / 2; tor.layers.set(NOINK); grp.add(m, tor); grp.rotation.set(...tilt); atom.add(grp);
          const el = (n: number) => Array.from({ length: n }, () => { const e = sph(0.13, glow("#9ff4ff", 2.2)); e.layers.set(NOINK); grp.add(e); return e; });
          grp.userData = { m, R, el }; return grp;
        };
        const s1 = shell(1.45, 0.26, 0, "#7ff0ff", [0.5, 0, 0.3]), s2 = shell(2.45, 0.34, 2, "#ff9ac0", [0.42, 0, -0.62]), s3 = shell(2.45, 0.34, 5, "#a9ff9a", [0.42, 0, 0.72]);
        const e1 = s1.userData.el(2), e2 = s2.userData.el(2), e3 = s3.userData.el(2);
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), glow("#ff8a50", 1, { additive: true, opacity: 0.8, map: canvasTex(256, 256, (q, w, h) => { const a = q.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); a.addColorStop(0, "#ffd0a0"); a.addColorStop(0.25, "#a04a28"); a.addColorStop(1, "#000"); q.fillStyle = a; q.fillRect(0, 0, w, h); }) })); halo.position.z = -1.2; halo.layers.set(NOINK); atom.add(halo);
        // dust streaming past sells the speed everywhere
        const dust = new THREE.Group(); const dg = new THREE.SphereGeometry(0.035, 6, 5); for (let i = 0; i < 150; i++) { const m = new THREE.Mesh(dg, glow("#fff2c4", 1.4)); const a = hash(i, 51) * 6.28, r = 0.8 + 3 * hash(i, 52); m.position.set(Math.cos(a) * r, AY + Math.sin(a) * r, 36 - 116 * hash(i, 53)); m.layers.set(NOINK); dust.add(m); }
        const sun = new THREE.DirectionalLight("#fff0d0", 2.3); sun.position.set(-6, 14, 16);
        const head = new THREE.PointLight("#ffe9c8", 26, 30, 1.6);
        g.add(forest, bark, cells, mol, atom, dust, sun, head, new THREE.HemisphereLight("#fff3dc", "#5a4a6a", 1.35));
        g.userData = { forest, bark, cells, mol, atom, nucleus, s1, s2, s3, e: [e1, e2, e3], dust, head, halo }; for (const o of [atom, dust]) o.traverse((q) => { const m = (q as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m && !Array.isArray(m) && m.type === "MeshBasicMaterial") m.fog = false; }); scene.add(g); return g;
      }}
      update={(root, ff, camera, scene) => {
        const u = root.userData, zz = camera.position.z, c = colAt(zz); (scene.background as THREE.Color).copy(c); const fog = scene.fog as THREE.Fog; fog.color.copy(c);
        const inside = clamp01((5 - zz) / 5); fog.near = lerp(26, 5, inside); fog.far = lerp(110, 30, inside);
        u.forest.visible = zz > 0.6; u.bark.visible = zz > -0.5; u.cells.visible = zz < 7.5 && zz > -34; u.mol.visible = zz < 4; u.atom.visible = zz < -28;
        const open = easeInCubic(clamp01((ff - 31) / 11));
        (u.bark.children as THREE.Mesh[]).forEach((m) => { const { a, y, r, rz } = m.userData as { a: number; y: number; r: number; rz: number }; const x = Math.sin(a) * r, dy = y - AY, d = Math.hypot(x, dy) || 0.2, k = open * (2.6 + 0.8 / (0.4 + d)); m.position.set(x + (x / d) * k, y + (dy / d) * k, Math.cos(a) * r + open * 0.7); m.rotation.set(-(dy / d) * open * 1.1, a + (x / d) * open * 1.1, rz); });
        u.cells.rotation.z = 0; u.head.position.set(camera.position.x, camera.position.y + 0.3, zz - 1.5); u.head.intensity = 26 * inside;
        u.nucleus.rotation.set(ff * 0.05, ff * 0.07, 0); const pu = 1 + 0.05 * Math.sin(ff * 0.4); u.nucleus.scale.setScalar(pu);
        ([u.s1, u.s2, u.s3] as THREE.Group[]).forEach((s, i) => { const k = pop(ff, [84, 95, 106][i], 14); s.visible = k > 0; s.scale.setScalar(Math.max(0.01, k)); const m = s.userData.m as THREE.Mesh; m.rotation.y = ff * [0.035, -0.028, 0.022][i];
          (u.e[i] as THREE.Mesh[]).forEach((e, n) => { const a = ff * [0.2, -0.16, 0.13][i] + n * Math.PI, R = s.userData.R as number; e.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); }); });
        u.halo.quaternion.copy(camera.quaternion);
      }}
    />
    <Tag f={f} from={3} to={29} height={height} text="SEKOYA" sub="90 m" />
    <Tag f={f} from={46} to={64} height={height} text="HÜCRE" sub="0,03 mm" />
    <Tag f={f} from={66} to={87} height={height} text="MOLEKÜL" sub="1 nm" />
    <Tag f={f} from={90} height={height} text="ATOM" sub="0,1 nm" />
    </>
  );
};
export default Sekoya;
