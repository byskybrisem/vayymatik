// "Cinarli Meydan": the neighbourhood square of the series (SERIES.md, location 2). Cobbles, a big plane tree, the RED
// BENCH in the middle, a simit cart, tram rails + stop, cumba (bay window) apartment blocks all round, a minaret far away,
// pigeons, sodium street lamps and the morning mist. Metres, +z toward the viewer, bench at BENCH.
import * as THREE from "three";
import { NOINK, V3, rnd } from "./post";
import { box, canvasTex, cyl, glow, plane, rad, sph, toon } from "./kit";
import { EmreCard, SIMITCI, PASSERBY, PASSERBY2, blinkAt } from "./emre";

export const BENCH: V3 = [2, 0, 0];
const RED = "#e0312b";

const cobbleTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = "#7e8588"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = 0.82 + 0.3 * rnd(x * 7 + 3, y * 5 + 1), o = (y % 2) * 16;
    g.fillStyle = `rgb(${Math.round(126 * v)},${Math.round(132 * v)},${Math.round(136 * v)})`;
    g.fillRect(x * 32 + o - 14, y * 32 + 1, 29, 29);
  }
  g.strokeStyle = "rgba(30,40,46,.5)"; g.lineWidth = 2;
  for (let y = 0; y <= 16; y++) { g.beginPath(); g.moveTo(0, y * 32); g.lineTo(w, y * 32); g.stroke(); }
});

const facadeTex = (wall: string, seed: number, floors = 5) => canvasTex(384, 640, (g, w, h) => {
  g.fillStyle = wall; g.fillRect(0, 0, w, h);
  const shade = g.createLinearGradient(0, 0, 0, h); shade.addColorStop(0, "rgba(255,255,255,.08)"); shade.addColorStop(1, "rgba(0,0,0,.2)");
  g.fillStyle = shade; g.fillRect(0, 0, w, h);
  const fh = h / (floors + 0.9);
  for (let r = 0; r < floors; r++) for (let c = 0; c < 3; c++) {
    const x = 36 + c * 118, y = 24 + r * fh + (r === floors - 1 ? 0 : 0), lit = rnd(seed * 31 + r, c) < 0.22;
    g.fillStyle = "#33404a"; g.fillRect(x - 5, y - 5, 66, fh * 0.62 + 10);
    g.fillStyle = lit ? "#ffb25a" : rnd(seed + r, c * 3) < 0.5 ? "#7f9aa8" : "#5b7686"; g.fillRect(x, y, 56, fh * 0.62);
    g.fillStyle = "rgba(20,30,36,.5)"; g.fillRect(x + 26, y, 4, fh * 0.62);
    if (r >= 1) { g.fillStyle = "#2f3a42"; g.fillRect(x - 10, y + fh * 0.62 + 4, 76, 7); }
    if (rnd(seed + c, r) < 0.28) { g.fillStyle = rnd(seed, r + c) < 0.5 ? "#a63a35" : "#d9a521"; g.fillRect(x + 4, y + fh * 0.3, 48, fh * 0.3); }
  }
  g.fillStyle = "#2c3238"; g.fillRect(0, h - fh * 0.9, w, fh * 0.9);
  g.fillStyle = "#c9a45c"; g.fillRect(40, h - fh * 0.8, 120, fh * 0.55); g.fillStyle = "#1e252b"; g.fillRect(190, h - fh * 0.8, 70, fh * 0.8);
});

const WALLS = ["#c9bda6", "#b9a08a", "#a9b3b0", "#cdb89a", "#9fa7ad", "#bfae9c"];
const building = (x: number, z: number, w: number, hgt: number, yaw: number, v: number) => {
  const g = new THREE.Group();
  const floors = Math.round(hgt / 3.2);
  const side = toon(WALLS[v % 6]);
  const front = toon("#ffffff", { map: facadeTex(WALLS[v % 6], v + 1, floors) });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, 9), [side, side, toon("#4a4f55"), side, front, side]);
  body.position.y = hgt / 2; g.add(body);
  g.add(box(w + 0.6, 0.5, 9.6, toon("#59514b"), 0, hgt + 0.15, 0)); // cornice
  // cumba bays on floors 2-4
  for (let i = 0; i < 2; i++) {
    const cx = (i ? 1 : -1) * w * 0.22, cum = new THREE.Group();
    cum.add(box(2.4, 6.2, 1.1, toon("#8e6a4c"), 0, 0, 0), box(2.6, 0.3, 1.25, toon("#3f342c"), 0, 3.2, 0), box(2.6, 0.3, 1.25, toon("#3f342c"), 0, -3.1, 0));
    for (let k = 0; k < 2; k++) cum.add(box(1.7, 1.4, 0.05, glow(rnd(v, k + i) < 0.3 ? "#ffb25a" : "#6f8fa0", 1), 0, -1.3 + k * 2.6, 0.58));
    cum.position.set(cx, 7.4, 5.0); g.add(cum);
  }
  g.position.set(x, 0, z); g.rotation.y = yaw;
  return g;
};

export const makeBag = () => {
  // black duffel / sports bag: rounded body, zipper seam with a metal pull, two carry handles, faint sheen
  const g = new THREE.Group(), m = toon("#272a33", { emissive: "#161821", ei: 1 }), dark = toon("#16171d", { emissive: "#0c0d11" }), metal = toon("#c9ccd2", { emissive: "#6a6d73", ei: 0.5 });
  const W = 0.34, D = 0.16, H = 0.32, t = 0.015;
  g.add(box(W, 0.02, D, m, 0, 0.01, 0, 0.008), box(W, H, t, m, 0, H / 2, D / 2, 0.007), box(W, H, t, m, 0, H / 2, -D / 2, 0.007), box(t, H, D, dark, W / 2, H / 2, 0, 0.007), box(t, H, D, dark, -W / 2, H / 2, 0, 0.007));
  // rounded end caps (duffel look) and rim bulge
  for (const s of [-1, 1]) g.add(box(0.04, H * 0.9, D * 1.02, dark, s * (W / 2 + 0.012), H * 0.46, 0, 0.018));
  // zipper tapes + teeth along the top rim (front and back) and metal pull
  const rim = toon("#2c2e36"), teeth = toon("#9aa0aa");
  for (const z of [D / 2, -D / 2]) g.add(box(W * 0.98, 0.02, 0.02, rim, 0, H, z, 0.005), box(W * 0.9, 0.006, 0.022, teeth, 0, H + 0.004, z));
  const pull = new THREE.Group(); pull.add(box(0.026, 0.03, 0.01, metal, 0, 0, 0, 0.003), box(0.012, 0.045, 0.008, metal, 0, -0.035, 0.002, 0.003));
  pull.position.set(0.06, H + 0.01, D / 2 + 0.014); g.add(pull);
  // front pocket + stripe
  g.add(box(W * 0.62, H * 0.42, 0.006, dark, 0, H * 0.4, D / 2 + 0.01, 0.004), box(W * 0.6, 0.008, 0.007, toon("#4a4d58"), 0, H * 0.62, D / 2 + 0.013));
  // two carry handles (arches)
  const hm = toon("#101114");
  for (const s of [-1, 1]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.013, 8, 20, Math.PI), hm);
    arc.position.set(0, H, s * (D / 2 - 0.004)); g.add(arc);
    g.add(box(0.05, 0.03, 0.02, dark, -0.1, H + 0.005, s * (D / 2)), box(0.05, 0.03, 0.02, dark, 0.1, H + 0.005, s * (D / 2)));
  }
  // sheen: pale additive streak down the upper front
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(0.1, H * 0.7), glow("#aab4c8", 1, { additive: true, opacity: 0.1 }));
  sheen.position.set(-0.09, H * 0.52, D / 2 + 0.017); sheen.rotation.z = rad(16); sheen.layers.set(NOINK); g.add(sheen);
  return g;
};

const mosque = () => {
  const g = new THREE.Group(), stone = toon("#c9d2d3"), domeM = toon("#8c9faa"), trim = toon("#aeb9bc");
  g.add(cyl(7.6, 8.0, 14, stone, 0, 7, 0, 32), cyl(7.9, 7.9, 0.6, trim, 0, 14.2, 0, 32));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7.4, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeM); dome.position.y = 14.4; g.add(dome);
  g.add(cyl(0.12, 0.12, 3, trim, 0, 23, 0), sph(0.3, toon("#d9b84a", { emissive: "#6a5518" }), 0, 24.6, 0));
  const cres = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 8, 20, Math.PI * 1.5), toon("#d9b84a", { emissive: "#6a5518" })); cres.position.set(0, 25.3, 0); cres.rotation.z = rad(-30); g.add(cres);
  for (const [x, z] of [[-6.2, 6.6], [6.2, 6.6], [-8.6, 0], [8.6, 0]]) { const d = new THREE.Mesh(new THREE.SphereGeometry(3.0, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeM); d.position.set(x, 11.6, z); g.add(d, cyl(3.0, 3.1, 5.5, stone, x, 8.8, z, 20)); }
  for (const x of [-12, 12]) { // two pencil minarets with balconies
    g.add(cyl(0.85, 1.15, 34, stone, x, 17, 2, 18), cyl(1.7, 1.7, 0.5, trim, x, 25, 2, 18), cyl(1.3, 1.3, 0.35, trim, x, 29, 2, 18), cyl(1.0, 1.0, 0.3, trim, x, 33.4, 2, 18));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.05, 6, 16), domeM); cone.position.set(x, 37, 2); g.add(cone, sph(0.2, toon("#d9b84a"), x, 40.2, 2));
  }
  return g;
};

const kiosk = (g: THREE.Group, x: number, z: number) => {
  // cay ocagi: small tea kiosk with striped awning, hand-lettered sign (no brand), stools and a tulip-glass tray
  const k = new THREE.Group();
  k.add(box(2.8, 2.2, 1.8, toon("#9a7a58"), 0, 1.1, 0), box(3.2, 0.14, 2.3, toon("#4a3a2c"), 0, 2.25, 0.1));
  for (let i = 0; i < 8; i++) { const a = box(0.4, 0.06, 1.1, toon(i % 2 ? "#e8e2d4" : "#b8322c"), -1.4 + 0.2 + i * 0.4, 2.0 - 0.0, 1.35); a.rotation.x = rad(18); k.add(a); }
  k.add(box(2.5, 0.12, 0.6, toon("#6b5238"), 0, 1.05, 0.95), box(1.0, 1.0, 0.04, glow("#ffb25a", 1.2), -0.7, 1.55, 0.92));
  const sign = canvasTex(512, 128, (c, w, h) => { c.fillStyle = "#17503b"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e8e2d4"; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = "#f4efe2"; c.font = "bold 74px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("ÇAY OCAĞI", w / 2, h / 2 + 4); });
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), glow("#ffffff", 1, { map: sign })); sp.position.set(0, 2.55, 1.02); sp.layers.set(NOINK); k.add(sp);
  for (let i = 0; i < 3; i++) k.add(cyl(0.22, 0.2, 0.4, toon("#6b4a2e"), -1.0 + i * 1.0, 0.2, 2.5, 12), cyl(0.5, 0.5, 0.05, toon("#a9482f"), -1.0 + i * 1.0, 0.43, 2.5, 14));
  k.position.set(x, 0, z); k.rotation.y = rad(12); g.add(k);
};

const pigeon = (s: number) => {
  const g = new THREE.Group(), body = toon("#7a8794"), neck = toon("#4f6a82");
  g.add(sph(0.09, body, 0, 0.12, 0, 1.2, 0.9, 0.9), sph(0.05, neck, 0.1, 0.18, 0), box(0.03, 0.012, 0.012, toon("#e6a046"), 0.16, 0.18, 0), box(0.14, 0.03, 0.08, toon("#5d6a76"), -0.1, 0.13, 0));
  const wing = box(0.1, 0.012, 0.16, toon("#606d7a"), -0.02, 0.15, 0); g.add(wing); g.userData.wing = wing;
  g.userData.s = s;
  return g;
};

export type Square = {
  group: THREE.Group; bench: THREE.Group; bag: THREE.Group; pigeons: THREE.Group[]; mist: THREE.Mesh[]; lampGlows: THREE.Mesh[];
  tree: THREE.Group;
  update: (f: number, camPos?: THREE.Vector3) => void;
};

export const buildSquare = (): Square => {
  const g = new THREE.Group();
  const ct = cobbleTex(); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(26, 26);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), toon("#ffffff", { map: ct }));
  ground.rotation.x = -Math.PI / 2; g.add(ground);
  g.add(box(10, 0.02, 7, toon("#8d9aa0"), 2, 0.012, 0.5)); // pale paving patch under the bench
  // tram rails + sleepers
  for (const z of [-8.3, -9.75]) g.add(box(120, 0.07, 0.07, toon("#2c3036"), 0, 0.05, z));
  for (let i = -30; i < 30; i++) g.add(box(0.2, 0.05, 1.8, toon("#4a423a"), i * 2, 0.03, -9.0));
  // buildings
  const ring: [number, number, number, number, number][] = [];
  for (let i = 0, x = -34; x < 36; i++) { const w = 8 + rnd(i, 1) * 4; ring.push([x + w / 2, -21, w, 14 + Math.floor(rnd(i, 2) * 3) * 3.2, 0]); x += w + 0.4; }
  for (let i = 0, z = -16; z < 14; i++) { const w = 8 + rnd(i + 20, 1) * 4; ring.push([-26, z + w / 2, w, 14 + Math.floor(rnd(i + 20, 2) * 3) * 3.2, Math.PI / 2]); z += w + 0.4; }
  for (let i = 0, z = -16; z < 14; i++) { const w = 8 + rnd(i + 40, 1) * 4; ring.push([26, z + w / 2, w, 14 + Math.floor(rnd(i + 40, 2) * 3) * 3.2, -Math.PI / 2]); z += w + 0.4; }
  ring.forEach(([x, z, w, h, yaw], i) => g.add(building(x, z, w, h, yaw, i)));
  // mosque skyline: dome + two minarets, far and fogged
  const mq = mosque(); mq.position.set(5, 6, -40); g.add(mq);
  // plane tree
  const tree = new THREE.Group();
  const bark = toon("#8a8574"), leaf = [toon("#56745a"), toon("#668a5e"), toon("#4a6a55")];
  tree.add(cyl(0.55, 0.8, 6.5, bark, 0, 3.25, 0));
  for (let i = 0; i < 4; i++) { const b = cyl(0.18, 0.3, 3.2, bark, Math.cos(i * 1.6) * 1.2, 7, Math.sin(i * 1.6) * 1.0); b.rotation.z = Math.cos(i * 1.6) * 0.7; b.rotation.x = Math.sin(i * 1.6) * 0.7; tree.add(b); }
  for (let i = 0; i < 12; i++) tree.add(sph(2.2 + rnd(i, 5) * 1.4, leaf[i % 3], Math.cos(i * 2.1) * 3.3, 8.2 + rnd(i, 3) * 2.6, Math.sin(i * 2.1) * 3.0, 1, 0.8, 1));
  tree.position.set(-4.5, 0, -3); g.add(tree);
  // red bench
  const bench = new THREE.Group();
  const redM = toon(RED, { emissive: "#5a0a08", ei: 0.5 }), iron = toon("#23262c");
  for (let i = 0; i < 3; i++) bench.add(box(1.9, 0.04, 0.12, redM, 0, 0.47, 0.17 - i * 0.14, 0.01));
  for (let i = 0; i < 3; i++) { const b = box(1.9, 0.12, 0.035, redM, 0, 0.7 + i * 0.15, -0.21 - i * 0.04, 0.01); b.rotation.x = rad(-14); bench.add(b); }
  for (const s of [-1, 1]) bench.add(box(0.06, 0.46, 0.55, iron, s * 0.82, 0.23, 0), box(0.06, 0.55, 0.06, iron, s * 0.82, 0.74, -0.3));
  bench.position.set(...BENCH); g.add(bench);
  // simit cart
  const cart = new THREE.Group();
  cart.add(box(1.9, 0.8, 0.95, toon("#a8352c"), 0, 0.55, 0), box(1.9, 0.9, 0.95, glow("#a9d0e0", 1, { transparent: true, opacity: 0.35 }), 0, 1.4, 0));
  for (let i = 0; i < 9; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), toon("#d99a3a")); t.position.set(-0.75 + (i % 5) * 0.37, 1.1 + Math.floor(i / 5) * 0.4, 0); cart.add(t); }
  for (const s of [-1, 1]) cart.add(cyl(0.3, 0.3, 0.08, toon("#2a2d33"), s * 0.7, 0.3, 0.5)), (cart.children[cart.children.length - 1] as THREE.Mesh).rotation.x = Math.PI / 2;
  const um = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.5, 8), toon("#d9a521")); um.position.set(0, 2.5, 0); cart.add(um, cyl(0.03, 0.03, 1.2, iron, 0, 1.9, 0));
  cart.position.set(6.8, 0, -2.2); cart.rotation.y = rad(-20); g.add(cart);
  kiosk(g, -9.5, 1.6);
  // tram stop
  const stop = new THREE.Group();
  stop.add(box(3.2, 0.12, 1.4, toon("#3b4249"), 0, 2.5, 0), box(0.1, 2.5, 0.1, iron, -1.5, 1.25, 0.6), box(0.1, 2.5, 0.1, iron, 1.5, 1.25, 0.6), box(3.0, 1.9, 0.05, glow("#8fb6c4", 1, { transparent: true, opacity: 0.3 }), 0, 1.3, -0.6), box(2.0, 0.07, 0.4, toon("#6b5238"), 0, 0.5, -0.35));
  stop.add(box(0.5, 0.5, 0.05, toon("#2f7fe0"), 1.9, 2.3, 0.6), cyl(0.04, 0.04, 2.6, iron, 1.9, 1.3, 0.6));
  stop.position.set(-9, 0, -6.2); g.add(stop);
  // street lamps with sodium bulbs
  const lampGlows: THREE.Mesh[] = [], halos: THREE.Mesh[] = [];
  const haloTex = canvasTex(128, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,190,110,.95)"); gr.addColorStop(0.35, "rgba(255,170,90,.3)"); gr.addColorStop(1, "rgba(255,160,80,0)"); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  [[3.4, -0.8], [-7, 3], [12, -4], [-14, -4.5], [9, 9]].forEach(([x, z], i) => {
    g.add(cyl(0.06, 0.09, 4.2, iron, x, 2.1, z));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), glow("#ffb25a", 2.6)); bulb.position.set(x, 4.35, z); g.add(bulb); lampGlows.push(bulb);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true }));
    halo.position.set(x, 4.35, z); halo.layers.set(NOINK); halos.push(halo); g.add(halo);
    g.add(cyl(0.25, 0.1, 0.18, iron, x, 4.55, z));
    if (i === 0) { const pl = new THREE.PointLight("#ffb25a", 5, 9, 1.6); pl.position.set(x, 3.8, z + 0.4); g.add(pl); }
  });
  // pigeons
  const pigeons: THREE.Group[] = [];
  for (let i = 0; i < 9; i++) { const p = pigeon(i); p.position.set(-3 + rnd(i, 1) * 8, 0, 1.5 + rnd(i, 2) * 5); p.rotation.y = rnd(i, 3) * 6.28; p.userData.base = p.position.clone(); g.add(p); pigeons.push(p); }
  // street extras: simit seller at his cart, a commuter at the tram stop, one more walking along the rails
  const people = [
    { card: new EmreCard(SIMITCI), pos: [5.5, 0, -1.4] as V3, mode: "stand" as const, seed: 11 },
    { card: new EmreCard(PASSERBY), pos: [-9.6, 0, -5.2] as V3, mode: "stand" as const, seed: 12 },
    { card: new EmreCard(PASSERBY2), pos: [-14, 0, -3.6] as V3, mode: "stroll" as const, seed: 13 },
  ];
  people.forEach((q) => g.add(q.card.root));
  // morning mist: soft translucent cards at several depths
  const mt = canvasTex(256, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(200,222,228,.9)"); gr.addColorStop(1, "rgba(200,222,228,0)"); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  const mist: THREE.Mesh[] = [];
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14 + rnd(i, 4) * 10, 3 + rnd(i, 5) * 2), new THREE.MeshBasicMaterial({ map: mt, transparent: true, opacity: 0.17, depthWrite: false, toneMapped: true }));
    m.position.set(-24 + rnd(i, 1) * 48, 0.6 + rnd(i, 2) * 1.2, -14 + rnd(i, 3) * 28); m.layers.set(NOINK); g.add(m); mist.push(m);
  }
  // lights
  const hemi = new THREE.HemisphereLight("#9fc6dc", "#46606e", 1.15);
  const sun = new THREE.DirectionalLight("#ffd0a0", 1.15); sun.position.set(-16, 8, 8);
  const fill = new THREE.DirectionalLight("#6f98b8", 0.35); fill.position.set(14, 6, 16);
  g.add(hemi, sun, fill);
  const bag = makeBag(); bag.visible = false; g.add(bag);

  const sq: Square = {
    group: g, bench, bag, pigeons, mist, lampGlows, tree,
    update: (f, camPos) => {
      mist.forEach((m, i) => { m.position.x += 0; m.position.x = ((-24 + rnd(i, 1) * 48 + f * (0.012 + 0.01 * rnd(i, 6)) + 60) % 48) - 24; });
      pigeons.forEach((p, i) => {
        const base = p.userData.base as THREE.Vector3, wing = p.userData.wing as THREE.Mesh;
        const to = i % 3 === 0 ? 70 + i * 14 : 1e9, t = Math.max(0, (f - to) / 60); // every third pigeon bursts into flight
        if (t > 0) {
          const e = Math.min(t, 1.4), dir = i % 2 ? 1 : -1;
          p.position.set(base.x + dir * e * 5.5, 0.1 + e * e * 4.2, base.z - e * 3.2);
          p.rotation.y = dir > 0 ? 0 : Math.PI; wing.rotation.x = Math.sin(f * 1.3 + i) * 1.0; wing.scale.z = 1.9; p.visible = t < 1.4;
          p.children[1].position.y = 0.18; return;
        }
        const peck = Math.max(0, Math.sin(f * 0.35 + i * 2.1)), hop = Math.max(0, Math.sin(f * 0.09 + i * 1.7)) ** 8;
        p.position.y = 0.05 * hop; p.children[1].position.y = 0.18 - 0.07 * peck; p.children[1].position.x = 0.1 + 0.03 * peck;
        p.rotation.y += Math.sin(f * 0.02 + i) * 0.004;
      });
      const cp = camPos ?? new THREE.Vector3(0, 2, 20);
      halos.forEach((h, i) => { h.lookAt(cp); (h.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.06 * Math.sin(f * 0.2 + i); });
      people.forEach((q, i) => {
        const walk = q.mode === "stroll", ph = walk ? Math.floor(((f * 0.045) % 1) * 12) / 12 : 0;
        const pos: V3 = walk ? [q.pos[0] + f * 0.05, 0, q.pos[2]] : q.pos;
        q.card.set({ mode: q.mode, phase: ph, expr: i === 0 ? "smile" : "neutral", blink: blinkAt(f, q.seed), look: 0, headTilt: walk ? 0 : 2 * Math.sin(f * 0.04 + i), shirt: "hoodie" }, undefined, [300, 975], 1.2, 0.97);
        q.card.place([pos[0], pos[1] + (walk ? 0 : 0.01 * Math.sin(f * 0.1 + i)), pos[2]], cp, 0);
        q.card.tint("#d9e4ea", 1.0);
      });
      lampGlows.forEach((b, i) => (b.material as THREE.MeshBasicMaterial).color.set("#ffb25a").multiplyScalar(2.3 + 0.2 * Math.sin(f * 0.2 + i)));
    },
  };
  return sq;
};
