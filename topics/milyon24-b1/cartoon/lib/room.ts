// Emre's one-room flat (SERIES.md, location 1): single bed along the back wall, nightstand with lamp and the cracked
// phone, blinds window onto the street (opposite block with bay windows), motorbike poster, courier jacket and helmet on
// the door hooks. Night = sodium street-lamp orange, dawn = cold teal stripes through the blinds.
// Units: metres. x right, y up, +z toward the camera (back wall at z = -2.4, bed head at the left wall x = -1.85).
import * as THREE from "three";
import { NOINK, V3 } from "./post";
import { box, canvasTex, cyl, glow, plane, rad, sph, toon, addAll } from "./kit";
import { PhonePose, phoneMatrix } from "./phoneui";

export const BED = { x0: -1.8, x1: 0.2, z0: -2.4, z1: -1.45, top: 0.5 };
export const PHONE_REST: PhonePose = { pos: [-1.43, 0.5125, -1.1], rot: [-90, 14, 0] };
export const WINDOW = { x0: -0.5, x1: 0.7, y0: 0.95, y1: 2.15, z: -2.4 };

/** the view out of the window: dawn sky, opposite apartment block with cumba bays, one dark window with a hint of a figure */
const outsideTex = (dawn: number, hint: boolean) => canvasTex(512, 512, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h);
  if (dawn > 0.5) { sky.addColorStop(0, "#27425c"); sky.addColorStop(0.55, "#4c7690"); sky.addColorStop(1, "#9db7bd"); }
  else { sky.addColorStop(0, "#0b1522"); sky.addColorStop(0.6, "#16273a"); sky.addColorStop(1, "#2b3d52"); }
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // minaret + distant roofs
  g.fillStyle = dawn > 0.5 ? "#35566d" : "#0e1925";
  g.fillRect(40, 250, 18, 160); g.beginPath(); g.moveTo(36, 250); g.lineTo(49, 205); g.lineTo(62, 250); g.fill();
  g.beginPath(); g.arc(120, 330, 46, Math.PI, 0); g.fill(); g.fillRect(74, 330, 92, 80);
  // opposite building
  const wall = dawn > 0.5 ? "#7d7566" : "#2a2f3a";
  g.fillStyle = wall; g.fillRect(190, 90, 330, 430);
  g.fillStyle = dawn > 0.5 ? "#5e564c" : "#1a1f29"; g.fillRect(180, 80, 350, 22);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const x = 215 + c * 100, y = 125 + r * 95;
    const lit = (r * 3 + c) % 5 === 1 && dawn <= 0.5;
    g.fillStyle = dawn > 0.5 ? "#5a6c78" : "#0f1620"; g.fillRect(x - 5, y - 5, 70, 80);
    g.fillStyle = lit ? "#ffb25a" : dawn > 0.5 ? "#a9c4cf" : "#162232"; g.fillRect(x, y, 60, 70);
    if (r === 1 && c === 2 && hint) { // the dark window: a faint silhouette only, never a clear figure
      g.fillStyle = "#070b10"; g.fillRect(x, y, 60, 70);
      g.fillStyle = "#12171f"; g.beginPath(); g.ellipse(x + 30, y + 26, 11, 14, 0, 0, 7); g.fill(); g.fillRect(x + 14, y + 38, 32, 32);
    }
    if (r > 0) { g.fillStyle = dawn > 0.5 ? "#6b6358" : "#222833"; g.fillRect(x - 12, y + 66, 84, 12); } // cumba shelf
  }
  // street lamp glow (night)
  if (dawn <= 0.5) { const gr = g.createRadialGradient(90, 470, 4, 90, 470, 130); gr.addColorStop(0, "rgba(255,178,90,.9)"); gr.addColorStop(1, "rgba(255,178,90,0)"); g.fillStyle = gr; g.fillRect(0, 340, 260, 172); }
});

const posterTex = () => canvasTex(256, 360, (g, w, h) => {
  g.fillStyle = "#14161d"; g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#f26b2a"); gr.addColorStop(1, "#b0174a"); g.fillStyle = gr; g.fillRect(14, 14, w - 28, h - 120);
  g.strokeStyle = "#14161d"; g.lineWidth = 9; g.lineCap = "round";
  g.beginPath(); g.arc(70, 190, 34, 0, 7); g.stroke(); g.beginPath(); g.arc(186, 190, 34, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(70, 190); g.lineTo(110, 150); g.lineTo(150, 150); g.lineTo(186, 190); g.moveTo(110, 150); g.lineTo(100, 124); g.lineTo(128, 124); g.stroke();
  g.fillStyle = "#e9e4d8"; g.font = "800 38px Inter, sans-serif"; g.fillText("KURYE", 30, h - 64); g.fillStyle = "#f2c14e"; g.fillRect(30, h - 48, 120, 8);
});

export type Room = {
  group: THREE.Group;
  pillow: THREE.Mesh; duvet: THREE.Group; nightstand: THREE.Mesh;
  phone: THREE.Group; phoneScreen: THREE.Mesh;
  lampGlow: THREE.Mesh; stripes: THREE.Group; outNight: THREE.Mesh; outDawn: THREE.Mesh; hint: THREE.Mesh;
  lights: { hemi: THREE.HemisphereLight; key: THREE.DirectionalLight; fill: THREE.DirectionalLight; lamp: THREE.PointLight; phone: THREE.PointLight };
  setMood: (m: { dawn: number; lamp: number; stripes: number; phoneLight: number; hint?: number; out?: number }) => void;
  setDuvet: (slide: number) => void;
  setPhone: (pose: PhonePose, lit: number) => void;
};

export const buildRoom = (): Room => {
  const g = new THREE.Group();
  const wallM = toon("#93a4ad"), wallBack = toon("#9aabb3"), floorM = toon("#70503a"), trim = toon("#cfc8bb");
  // shell
  g.add(box(4.2, 0.08, 4.6, floorM, 0.1, -0.04, -0.2));
  g.add(box(4.2, 0.08, 4.6, toon("#505a64"), 0.1, 2.64, -0.2));
  // back wall around the window opening
  const W = WINDOW, bz = W.z - 0.05;
  g.add(box(W.x0 + 2.1, 2.6, 0.1, wallBack, (W.x0 - 2.1) / 2, 1.3, bz));
  g.add(box(2.1 - W.x1, 2.6, 0.1, wallBack, (W.x1 + 2.1) / 2, 1.3, bz));
  g.add(box(W.x1 - W.x0, W.y0, 0.1, wallBack, (W.x0 + W.x1) / 2, W.y0 / 2, bz));
  g.add(box(W.x1 - W.x0, 2.6 - W.y1, 0.1, wallBack, (W.x0 + W.x1) / 2, (W.y1 + 2.6) / 2, bz));
  g.add(box(0.1, 2.6, 4.6, wallM, -1.9, 1.3, -0.2));      // left wall (bed head)
  g.add(box(0.1, 2.6, 4.6, wallM, 2.1, 1.3, -0.2));       // right wall (door)
  g.add(box(4.2, 0.12, 0.04, trim, 0.1, 0.06, -2.34));    // skirting
  // window frame, glass, view, blinds
  const fx = (W.x0 + W.x1) / 2, fw = W.x1 - W.x0, fh = W.y1 - W.y0, fy = (W.y0 + W.y1) / 2;
  const frame = new THREE.Group();
  frame.add(box(fw + 0.12, 0.06, 0.1, trim, fx, W.y1 + 0.03, bz), box(fw + 0.12, 0.08, 0.14, trim, fx, W.y0 - 0.04, bz + 0.03),
    box(0.06, fh, 0.1, trim, W.x0 - 0.03, fy, bz), box(0.06, fh, 0.1, trim, W.x1 + 0.03, fy, bz), box(0.04, fh, 0.08, trim, fx, fy, bz));
  g.add(frame);
  const outNight = plane(7.5, 5.6, glow("#ffffff", 1, { map: outsideTex(0, false) }), fx, fy + 0.4, -3.5);
  const outDawn = plane(7.5, 5.6, glow("#ffffff", 1, { map: outsideTex(1, false), transparent: true, opacity: 0 }), fx, fy + 0.4, -3.49);
  const hint = plane(7.5, 5.6, glow("#ffffff", 1, { map: outsideTex(0, true), transparent: true, opacity: 0 }), fx, fy + 0.4, -3.48);
  g.add(outNight, outDawn, hint);
  outNight.layers.set(NOINK); outDawn.layers.set(NOINK); hint.layers.set(NOINK);
  const blindM = toon("#c9c2b4");
  for (let i = 0; i < 17; i++) {
    const s = box(fw - 0.04, 0.026, 0.012, blindM, fx, W.y1 - 0.08 - i * 0.062, bz + 0.05);
    s.rotation.x = rad(-24);
    g.add(s);
  }
  g.add(box(fw, 0.05, 0.05, trim, fx, W.y1 - 0.02, bz + 0.05));
  // bed
  const bedW = BED.x1 - BED.x0, bedD = BED.z1 - BED.z0, bcx = (BED.x0 + BED.x1) / 2, bcz = (BED.z0 + BED.z1) / 2;
  g.add(box(bedW, 0.32, bedD, toon("#5a4636"), bcx, 0.17, bcz));
  g.add(box(0.1, 0.95, bedD, toon("#5a4636"), BED.x0 + 0.04, 0.5, bcz)); // headboard
  g.add(box(bedW - 0.1, 0.17, bedD - 0.06, toon("#e9e6e0"), bcx, 0.42, bcz, 0.04)); // mattress + sheet
  const pillow = box(0.52, 0.12, 0.36, toon("#f0eee9"), -1.5, 0.57, -1.95, 0.05);
  g.add(pillow);
  // duvet: lumpy navy slab that can slide down
  const duvet = new THREE.Group();
  const dm = toon("#233a6e");
  duvet.add(box(1.5, 0.15, 0.96, dm, 0, 0, 0, 0.06), box(1.5, 0.05, 0.1, toon("#2d4a8c"), 0, 0.085, 0.43, 0.02), box(0.5, 0.18, 0.7, dm, 0.28, 0.03, -0.02, 0.07));
  g.add(duvet);
  // nightstand + lamp + props
  const nm = toon("#8a6a4c");
  const nightstand = box(0.5, 0.5, 0.45, nm, -1.5, 0.25, -1.18);
  g.add(nightstand, box(0.46, 0.02, 0.01, toon("#4a3a2c"), -1.5, 0.3, -0.955), box(0.46, 0.02, 0.01, toon("#4a3a2c"), -1.5, 0.15, -0.955));
  g.add(cyl(0.05, 0.07, 0.04, toon("#2a2d36"), -1.7, 0.52, -1.3), cyl(0.012, 0.012, 0.26, toon("#2a2d36"), -1.7, 0.66, -1.3));
  const lampGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.17, 20, 1, true), new THREE.MeshBasicMaterial({ color: "#ffb25a", side: THREE.DoubleSide, toneMapped: true }));
  lampGlow.position.set(-1.7, 0.86, -1.3); g.add(lampGlow);
  g.add(cyl(0.035, 0.03, 0.09, toon("#bcd6e4"), -1.28, 0.545, -1.3), box(0.2, 0.025, 0.14, toon("#7d3a2e"), -1.3, 0.512, -1.27, 0.008), box(0.17, 0.02, 0.12, toon("#2f6a58"), -1.3, 0.535, -1.27, 0.008));
  // phone: body, screen glass (UI is a DOM overlay in the shot), camera bump, crack seen as a pale line
  const phone = new THREE.Group();
  const body = box(0.072, 0.155, 0.0085, toon("#0b0c10"), 0, 0, 0, 0.007);
  const phoneScreen = plane(0.066, 0.1432, glow("#3a5f9a", 1.0), 0, 0, 0.0047);
  phone.add(body, phoneScreen);
  g.add(phone);
  // poster, door, jacket + helmet
  g.add(plane(0.62, 0.88, toon("#ffffff", { map: posterTex() }), -1.84, 1.5, -0.7)); (g.children[g.children.length - 1] as THREE.Mesh).rotation.y = Math.PI / 2;
  g.add(box(0.06, 2.0, 0.9, toon("#4a5560"), 2.04, 1.0, 0.5), box(0.05, 0.04, 0.04, toon("#c9c2b4"), 1.99, 1.0, 0.05));
  g.add(box(0.5, 0.62, 0.12, toon("#1f6f6a"), 1.95, 1.45, -0.45, 0.04), box(0.5, 0.05, 0.125, toon("#d8dfe0"), 1.95, 1.5, -0.45), sph(0.17, toon("#e9e4d8"), 1.93, 1.88, -0.45, 1, 0.9, 1.05));
  // shelf with books on the right of the window, bike-lock, clutter
  g.add(box(0.5, 0.04, 0.22, nm, 1.45, 1.35, -2.25), box(0.05, 0.22, 0.17, toon("#b3472e"), 1.32, 1.46, -2.25), box(0.05, 0.26, 0.17, toon("#2d5b86"), 1.38, 1.48, -2.25), box(0.05, 0.2, 0.17, toon("#d9a521"), 1.44, 1.45, -2.25));
  g.add(box(1.0, 0.04, 0.62, nm, 1.3, 0.72, -1.95), box(0.04, 0.72, 0.58, toon("#51412f"), 0.82, 0.36, -1.95), box(0.04, 0.72, 0.58, toon("#51412f"), 1.78, 0.36, -1.95)); // desk
  g.add(box(0.36, 0.02, 0.25, toon("#aeb4bf"), 1.2, 0.755, -2.0), box(0.36, 0.22, 0.01, toon("#2c3140"), 1.2, 0.87, -2.12));
  const rug = box(1.7, 0.012, 1.1, toon("#4b2f3f"), 0.5, 0.006, -0.3); g.add(rug);

  // light stripes through the blinds (floor, bed, left wall) - additive pale teal parallelograms that drift
  const stripes = new THREE.Group();
  const sm = glow("#8fc4e0", 1, { additive: true, opacity: 0.2, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const w = 0.07, x = W.x0 + 0.08 + i * 0.13;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.1), sm); fl.rotation.x = -Math.PI / 2; fl.position.set(x + 0.2, 0.016, -1.1); fl.rotation.z = rad(-6);
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.95), sm); bd.rotation.x = -Math.PI / 2; bd.position.set(x - 0.45, 0.67, bcz); bd.visible = x - 0.45 < BED.x1 && x - 0.45 > BED.x0;
    stripes.add(fl, bd);
  }
  for (let i = 0; i < 9; i++) { // blind-slat light bands falling across the back wall left of the window
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.05), sm);
    wl.position.set(-1.15, 0.95 + i * 0.17, -2.385); wl.rotation.z = rad(9);
    stripes.add(wl);
  }
  stripes.children.forEach((c) => { c.renderOrder = 2; });
  g.add(stripes);

  const lights = {
    hemi: new THREE.HemisphereLight("#7aa6c8", "#2b2230", 0.3),
    key: new THREE.DirectionalLight("#ff9a4a", 0.5),   // from behind the window: sodium orange at night, cold teal at dawn
    fill: new THREE.DirectionalLight("#6a86b8", 0.2),  // soft cool fill from the camera side
    lamp: new THREE.PointLight("#ffb25a", 0, 6, 1.6),
    phone: new THREE.PointLight("#8fb4ff", 0, 1.2, 2),
  };
  lights.key.position.set(0.1, 1.8, -3.4); lights.key.target.position.set(-0.6, 0.3, 0);
  lights.fill.position.set(2.5, 1.8, 2.5);
  lights.lamp.position.set(-1.7, 0.9, -1.3);
  g.add(lights.hemi, lights.key, lights.key.target, lights.fill, lights.lamp, lights.phone);

  const room: Room = {
    group: g, pillow, duvet, nightstand, phone, phoneScreen, lampGlow, stripes, outNight, outDawn, hint, lights,
    setMood: (m) => {
      (outDawn.material as THREE.MeshBasicMaterial).opacity = m.out ?? m.dawn;
      (hint.material as THREE.MeshBasicMaterial).opacity = m.hint ?? 0;
      sm.opacity = 0.3 * m.stripes; stripes.visible = m.stripes > 0.01;
      lights.lamp.intensity = 0.5 * m.lamp;
      (lampGlow.material as THREE.MeshBasicMaterial).color.set("#ffb25a").multiplyScalar(0.18 + 0.8 * m.lamp);
      lights.hemi.intensity = 0.42 + 1.0 * m.dawn; lights.hemi.color.set(m.dawn > 0.5 ? "#c8dde8" : "#5f86c4");
      lights.key.intensity = 0.3 + 0.05 * m.dawn + 0.9 * m.stripes; lights.key.color.set(m.dawn > 0.5 ? "#b3d6ee" : "#ff9a4a");
      lights.fill.intensity = 0.4 + 0.55 * m.dawn;
      lights.phone.intensity = 0.11 * m.phoneLight;
    },
    setDuvet: (slide) => { // 0 = pulled up over the sleeper, 1 = thrown down at the foot
      duvet.position.set(-0.55 + 0.7 * slide, 0.62 - 0.05 * slide, -1.93 + 0.22 * slide);
      duvet.rotation.z = rad(-6 * slide);
    },
    setPhone: (pose, lit) => {
      const m = phoneMatrix(pose);
      phone.matrix.copy(m); phone.matrixAutoUpdate = false; phone.matrixWorldNeedsUpdate = true;
      (phoneScreen.material as THREE.MeshBasicMaterial).color.set("#0d1017").multiplyScalar(0.6 + 0.4 * lit);
      lights.phone.position.set(pose.pos[0], pose.pos[1] + 0.12, pose.pos[2] + 0.1);
    },
  };
  room.setMood({ dawn: 0, lamp: 1, stripes: 0, phoneLight: 1 });
  room.setDuvet(0); room.setPhone(PHONE_REST, 1);
  return room;
};

export const roomPresets = {
  /** hook: pitch dark room, sodium lamp outside, phone glow */
  night: { dawn: 0, lamp: 0.5, stripes: 0, phoneLight: 1 },
  /** morning: cold teal stripes */
  dawn: { dawn: 1, lamp: 0.0, stripes: 1, phoneLight: 0.6 },
};
export { addAll };
