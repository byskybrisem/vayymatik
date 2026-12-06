// The "Ölüler Treni": an old train with open windows, a lit interior and frozen passengers.
// Local frame: nose at z = 0, cars trail toward -z; the whole train slides along z by zOff(t).
import * as THREE from "three";
import { Ctx, Frame, box, cyl, plane, lam, glow, tex, hash, folk, WHO, Who, front, side, blinkAt } from "./night";
import { Place, CamInfo } from "../bridge/cast";

export const TX = -6.0;            // train centre line (rails at -6.7 / -5.3)
const HALF = 1.4;                  // half width
const FLOOR = -0.05;               // car floor ≈ platform height
const WIN_LO = 0.85, WIN_HI = 2.05; // window opening (platform side)
export const CAB = 4.2;            // cab length
export const CAR = 13.0;           // car pitch
const NCAR = 4, NWIN = 5;
export const carZ0 = (i: number) => -CAB - i * CAR;               // front end of car i (local)
export const winZ = (i: number, k: number) => carZ0(i) - 1.35 - k * 2.45; // window centre (local)

/** Passenger slots: [car, window, dx, dz]. The double (Mert) stands at car 1 window 2. */
export const DOUBLE: [number, number] = [1, 2];
const SLOTS: [number, number, number, number][] = [];
for (let i = 0; i < NCAR; i++) for (let k = 0; k < NWIN; k++) {
  if (i === DOUBLE[0] && k === DOUBLE[1]) continue;
  if (hash(i * 7 + k, 3) < 0.28) continue;
  SLOTS.push([i, k, (hash(i * 7 + k, 5) - 0.5) * 0.5, (hash(i * 7 + k, 6) - 0.5) * 0.5]);
}
export const doubleZ = winZ(DOUBLE[0], DOUBLE[1]);
const GHOST = "#a9bccf";

export const ghostTrain = (ctx: Ctx, zOff: (t: number) => number, o: { lights?: (t: number) => number } = {}) => {
  const g = new THREE.Group(); ctx.root.add(g);
  const skin = tex(512, 256, (c) => {
    c.fillStyle = "#2f4846"; c.fillRect(0, 0, 512, 256);
    c.fillStyle = "#6b3a2a"; c.fillRect(0, 150, 512, 14); c.fillStyle = "#b9a66a"; c.fillRect(0, 166, 512, 4);
    for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(${hash(i, 1) > 0.5 ? "60,30,20" : "0,0,0"},${hash(i, 2) * 0.16})`; c.fillRect(hash(i, 3) * 512, hash(i, 4) * 256, 2 + hash(i, 5) * 22, 1 + hash(i, 6) * 6); }
    for (let i = 0; i < 40; i++) { c.fillStyle = "rgba(80,40,20,0.22)"; c.fillRect(hash(i, 7) * 512, 170, 2, 20 + hash(i, 8) * 70); } // rust streaks
  });
  skin.wrapS = skin.wrapT = THREE.RepeatWrapping;
  const body = lam("#ffffff", { map: skin });
  const dark = lam("#161b24"), frame = lam("#1e2a2c");
  const inner = tex(256, 128, (c) => {
    c.fillStyle = "#cdbf86"; c.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 8; i++) { c.fillStyle = "#6f5f3a"; c.fillRect(i * 32 + 4, 66, 24, 40); c.fillStyle = "#8a7a4c"; c.fillRect(i * 32 + 4, 60, 24, 8); } // seat backs
    c.fillStyle = "rgba(60,50,30,0.35)"; c.fillRect(0, 0, 256, 18);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(40,30,20,${hash(i, 9) * 0.12})`; c.fillRect(hash(i, 1) * 256, hash(i, 2) * 128, 6, 3); }
  });
  inner.wrapS = THREE.RepeatWrapping; inner.repeat.set(3, 1);
  const wallIn = new THREE.MeshLambertMaterial({ map: inner, emissive: "#ffffff", emissiveMap: inner, emissiveIntensity: 0.55, side: THREE.DoubleSide });
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 1.9) });
  const floorM = lam("#3a3428");
  const H = (lo: number, hi: number) => [(lo + hi) / 2, hi - lo] as const;
  const xs = TX + HALF; // platform-side face
  for (let i = 0; i < NCAR; i++) {
    const z0 = carZ0(i), L = CAR - 0.6, zc = z0 - L / 2;
    const [ly, lh] = H(-1.0, WIN_LO), [uy, uh] = H(WIN_HI, 2.95);
    box(g, body, xs, ly - lh / 2, zc, 0.12, lh, L);                       // lower panel
    box(g, body, xs, uy - uh / 2, zc, 0.12, uh, L);                       // upper panel
    let prev = z0;
    for (let k = 0; k <= NWIN; k++) {                                     // pillars between windows
      const next = k < NWIN ? winZ(i, k) + 0.75 : z0 - L;
      const w = prev - next; if (w > 0.01) box(g, frame, xs, WIN_LO, prev - w / 2, 0.14, WIN_HI - WIN_LO, w);
      if (k < NWIN) prev = winZ(i, k) - 0.75;
    }
    for (let k = 0; k < NWIN; k++) { box(g, frame, xs + 0.02, WIN_LO - 0.04, winZ(i, k), 0.18, 0.06, 1.6, 0, false); box(g, frame, xs + 0.02, WIN_HI - 0.02, winZ(i, k), 0.18, 0.06, 1.6, 0, false); }
    box(g, body, TX - HALF, -1.0, zc, 0.12, 3.95, L);                    // far side (outer)
    plane(g, wallIn, TX - HALF + 0.08, 1.0, zc, L, 2.0, 0, Math.PI / 2);  // lit far wall with seats
    plane(g, floorM, TX, FLOOR, zc, 2.7, L, -Math.PI / 2);
    plane(g, lam("#2b2a22"), TX, 2.88, zc, 2.7, L, Math.PI / 2);         // ceiling
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, L * 0.9), strip); s.position.set(TX, 2.84, zc); g.add(s);
    box(g, dark, TX, 2.95, zc, 3.0, 0.22, L);                            // roof
    for (const e of [z0, z0 - L]) box(g, body, TX, -1.0, e, 2.8, 3.95, 0.14); // end walls
    box(g, dark, TX, -1.25, zc, 2.4, 0.4, L - 1);                         // underframe
    for (const dz of [-1.6, -L + 1.6]) for (const dx of [-0.75, 0.75]) { const w = cyl(g, dark, TX + dx * 1.0, -1.05, z0 + dz, 0.42, 0.18, 14); w.rotation.z = Math.PI / 2; }
  }
  // cab: blunt old nose, dark windscreen, one big lamp + two low headlights
  box(g, body, TX, -1.0, -CAB / 2, 2.8, 3.95, CAB - 0.2);
  box(g, dark, TX, 1.2, -0.02, 2.2, 0.9, 0.1);
  box(g, body, TX, 2.95, -CAB / 2, 3.0, 0.24, CAB);
  const hl = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.4, 4.6) });
  const lamps: THREE.Mesh[] = [];
  for (const [dx, y, r] of [[-0.85, 0.15, 0.2], [0.85, 0.15, 0.2], [0, 2.55, 0.28]] as const) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), hl); m.position.set(TX + dx, y, 0.12); g.add(m); lamps.push(m); }
  const beam = glow(g, "#fff1cf", TX, 1.0, 0.6, 6.5, 0.85);
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.5, 0.35) });
  const zEnd = carZ0(NCAR - 1) - CAR + 0.6;
  for (const dx of [-0.9, 0.9]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), tail); m.position.set(TX + dx, 0.3, zEnd - 0.1); g.add(m); }
  glow(g, "#ff3a2a", TX, 0.4, zEnd - 0.4, 3.2, 0.7);
  const fill = new THREE.PointLight("#e8dca0", 18, 9, 1.5); fill.position.set(TX + 0.4, 2.2, carZ0(DOUBLE[0]) - CAR / 2); g.add(fill);
  return (fr: Frame) => {
    g.position.z = zOff(fr.t);
    const k = o.lights ? o.lights(fr.t) : 1;
    wallIn.emissiveIntensity = 0.55 * k; strip.color.setRGB(2.6 * k, 2.7 * k, 1.9 * k); fill.intensity = 18 * k;
    beam.material.opacity = 0.85;
  };
};

/** Passengers in the windows. turn: 0 = all in profile facing the direction of travel (+z),
 *  1 = all heads turned to the platform. The double always faces the platform. */
export const passengers = (out: Place[], cam: CamInfo, t: number, f: number, zOff: number, turn: boolean, o: { doubleExpr?: "neutral" | "smile_closed" | "stern"; snap?: number } = {}) => {
  SLOTS.forEach(([i, k, dx, dz], n) => {
    const who: Who = folk(n + 3), x = TX - 0.25 + dx, z = winZ(i, k) + dz + zOff;
    if (turn) {
      const lid = o.snap !== undefined && f - o.snap < 3 ? [1, 1, 0.5][Math.max(0, f - o.snap)] : 0;
      out.push(front(cam, who, x, FLOOR, z, { mode: "stand", expr: "neutral", blink: lid, look: 0 }, 0.95, false, GHOST));
    } else out.push(side(cam, who, x, FLOOR, z, { mode: "stand", expr: "neutral", blink: 0 }, 0.95, true, GHOST));
  });
  out.push(front(cam, WHO.mert, TX - 0.2, FLOOR, doubleZ + zOff, { mode: "stand", expr: o.doubleExpr ?? "neutral", blink: 0, look: 0 }, 0.95, false, "#c3d2e2"));
};
