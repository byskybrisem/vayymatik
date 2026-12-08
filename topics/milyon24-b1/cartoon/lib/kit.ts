// Small three.js helpers shared by the room / square sets: stepped toon shading, rounded boxes, canvas textures,
// contact shadows. Painted-flat look follows the pinned Cartoon 3D Short skill (flat albedo + ink pass in post).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { NOINK, V3 } from "./post";

let ramp: THREE.DataTexture | null = null;
/** 3-step toon ramp: shade / mid / lit */
const rampTex = () => {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([95, 170, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  }
  return ramp;
};

export const toon = (color: string | number, o: { emissive?: string | number; ei?: number; side?: THREE.Side; map?: THREE.Texture | null; transparent?: boolean; opacity?: number } = {}) =>
  new THREE.MeshToonMaterial({ color, gradientMap: rampTex(), side: o.side ?? THREE.FrontSide, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1, map: o.map ?? null, transparent: !!o.transparent, opacity: o.opacity ?? 1 });

/** unlit colour; values above 1 (set via `hdr`) bloom */
export const glow = (color: string | number, hdr = 1, o: { side?: THREE.Side; transparent?: boolean; opacity?: number; map?: THREE.Texture | null; additive?: boolean } = {}) => {
  const m = new THREE.MeshBasicMaterial({ color, side: o.side ?? THREE.FrontSide, transparent: !!(o.transparent || o.additive), opacity: o.opacity ?? 1, map: o.map ?? null, toneMapped: true });
  m.color.multiplyScalar(hdr);
  if (o.additive) { m.blending = THREE.AdditiveBlending; m.depthWrite = false; }
  return m;
};

export const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, r = 0) => {
  const m = new THREE.Mesh(r > 0 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};
export const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 20) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  return m;
};
export const sph = (r: number, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  return m;
};
export const plane = (w: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  return m;
};

export const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

export type Rig = { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fill: THREE.DirectionalLight };
export const rig = (scene: THREE.Object3D, o: { sun: string; sunI: number; sunPos: V3; sky: string; ground: string; hemiI: number; fill?: string; fillI?: number }): Rig => {
  const sun = new THREE.DirectionalLight(o.sun, o.sunI);
  sun.position.set(...o.sunPos);
  const hemi = new THREE.HemisphereLight(o.sky, o.ground, o.hemiI);
  const fill = new THREE.DirectionalLight(o.fill ?? "#ffffff", o.fillI ?? 0);
  fill.position.set(-o.sunPos[0], o.sunPos[1] * 0.5, -o.sunPos[2]);
  scene.add(sun, hemi, fill);
  return { sun, hemi, fill };
};

/** soft ground blob (no depth write, own layer) */
export const blobShadow = (rx: number, rz: number, alpha = 0.4) => {
  const t = canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, `rgba(0,0,0,${alpha})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 1; m.layers.set(NOINK);
  return m;
};

export const addAll = (g: THREE.Object3D, ...c: THREE.Object3D[]) => { c.forEach((x) => g.add(x)); return g; };
export const rad = (d: number) => (d * Math.PI) / 180;
