// Emre Aksoy, the series lead (SERIES.md): 27, courier, bean head, dishevelled dark-brown hair with a forelock,
// light stubble, thick brows, mustard hoodie #d9a521, anthracite sweatpants #2f3440, white sneakers, black watch on the
// left wrist. Drawn with the upstream Pen API (lib/toon.ts) as a flat card and placed in the 3D set as a billboard.
// The same module is used by every scene and every future episode, so he never changes between shots.
import * as THREE from "three";
import { Pen, bodyFront, Outfit, Expr, FrontOpts, INK } from "./toon";
import { NOINK, V3, rnd } from "./post";

export type { Expr };
export const SU = 0.00216; // metres per design unit (upstream cast.ts), Emre ~1.68 m
export const EMRE_HOODIE: Outfit = { jacket: "#d9a521", pants: "#2f3440", boots: "#f4f1ea", hat: "hair", hair: "#33241f", skin: "#f0c8a2" };
export const EMRE_TEE: Outfit & { plain: boolean } = { ...EMRE_HOODIE, jacket: "#8a8f99", plain: true };

export type EmreOpts = {
  shirt?: "hoodie" | "tee";
  mode?: FrontOpts["mode"]; expr?: Expr; blink?: number; phase?: number; look?: number;
  tilt?: number; headTilt?: number; hold?: FrontOpts["hold"]; glow?: number; stubble?: number;
};
/** crop rectangles in design units [x, y, w, h] */
export const CROPS = {
  full: [0, 170, 600, 820] as const,
  bust: [60, 170, 480, 470] as const,
  face: [150, 180, 300, 290] as const,
  sitBust: [40, 440, 520, 500] as const,
  sitFace: [150, 450, 300, 290] as const,
};
export type Crop = readonly [number, number, number, number];

/** deterministic blink: 0 open .. 1 closed (4-frame closures every 50-95 frames) */
export const blinkAt = (f: number, seed = 1): number => {
  const period = 52 + Math.floor(rnd(seed, 3) * 44), off = Math.floor(rnd(seed, 4) * period);
  const n = (f + off) % period;
  return n < 1 ? 0.5 : n < 3 ? 1 : n < 4 ? 0.5 : 0;
};

export const drawEmre = (p: Pen, o: EmreOpts, outfit?: Outfit) => {
  const fo: FrontOpts = {
    mode: o.mode ?? "stand", expr: o.expr ?? "neutral", blink: o.blink ?? 0, phase: o.phase ?? 0, look: o.look ?? 0, tilt: o.tilt ?? 0, headTilt: o.headTilt ?? 0,
    hold: o.hold ?? null, hood: !outfit && (o.shirt ?? "hoodie") === "hoodie", stubble: o.stubble ?? 1, forelock: !outfit, glow: o.glow ?? 0, facing: 1, seed: 27, light: (-135 * Math.PI) / 180,
  };
  bodyFront(p, outfit ?? ((o.shirt ?? "hoodie") === "hoodie" ? EMRE_HOODIE : EMRE_TEE), fo);
  // thick brows read heavier than upstream's default: a second ink pass over each brow
};

const texCache = new Map<string, THREE.CanvasTexture>();
const texFor = (o: EmreOpts, crop: Crop, k: number, outfit?: Outfit): THREE.CanvasTexture => {
  const key = JSON.stringify([o, crop, k, outfit ?? 0]);
  let t = texCache.get(key);
  if (t) return t;
  const [cx, cy, cw, ch] = crop;
  const cv = document.createElement("canvas");
  cv.width = Math.round(cw * k); cv.height = Math.round(ch * k);
  const g = cv.getContext("2d")!;
  g.setTransform(k, 0, 0, k, -cx * k, -cy * k);
  drawEmre(new Pen(g), o, outfit);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  texCache.set(key, t);
  return t;
};

/** Emre as a camera-facing card. `root` is at the soles (design 300,975) unless `pivot` is set. */
export class EmreCard {
  root = new THREE.Group();   // position / yaw
  roll = new THREE.Group();   // roll about the pivot (lying down, sitting up)
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  private pivot: [number, number] = [300, 975];
  private crop: Crop = CROPS.full;
  private geos = new Map<string, THREE.PlaneGeometry>();
  constructor(private outfit?: Outfit) {
    this.mat = new THREE.MeshBasicMaterial({ transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: true });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.layers.set(NOINK);
    this.roll.add(this.mesh); this.root.add(this.roll);
  }
  /** scene tint multiplier (night is dim blue, dawn cold, etc.) */
  tint(c: string | number, k = 1) { this.mat.color.set(c).multiplyScalar(k); return this; }
  set(o: EmreOpts, crop: Crop = CROPS.full, pivot: [number, number] = [300, 975], k = 1.6, scale = 1) {
    this.crop = crop; this.pivot = pivot;
    const [cx, cy, cw, ch] = crop;
    this.mat.map = texFor(o, crop, k, this.outfit); this.mat.needsUpdate = true;
    const gk = `${cw}x${ch}`;
    let geo = this.geos.get(gk);
    if (!geo) { geo = new THREE.PlaneGeometry(cw * SU, ch * SU); this.geos.set(gk, geo); }
    this.mesh.geometry = geo;
    // the pivot (design point) sits at the roll group's origin
    this.mesh.position.set((cx + cw / 2 - pivot[0]) * SU, (pivot[1] - (cy + ch / 2)) * SU, 0);
    this.roll.scale.setScalar(scale);
    return this;
  }
  /** world position of a design-space point (after roll / yaw) */
  point(dx: number, dy: number, out = new THREE.Vector3()) {
    out.set((dx - this.pivot[0]) * SU, (this.pivot[1] - dy) * SU, 0.01);
    this.root.updateMatrixWorld(true);
    return this.roll.localToWorld(out);
  }
  place(pos: V3, yawTo?: V3 | THREE.Vector3, rollDeg = 0) {
    this.root.position.set(...pos);
    if (yawTo) { const t = yawTo as V3 | THREE.Vector3; const tx = Array.isArray(t) ? t[0] : t.x, tz = Array.isArray(t) ? t[2] : t.z; this.root.rotation.y = Math.atan2(tx - pos[0], tz - pos[2]); }
    this.roll.rotation.z = (rollDeg * Math.PI) / 180;
    return this;
  }
}

export { INK };

/** street extras (same Pen style, other outfits) */
export const SIMITCI: Outfit = { jacket: "#e8e3d6", pants: "#3d3f48", boots: "#2a2c33", hat: "cap", cap: "#f1efe6", skin: "#e9b98f" };
export const PASSERBY: Outfit = { jacket: "#4a6fa5", pants: "#2b2f3a", boots: "#2a2c33", hat: "hair", hair: "#1f1a18", skin: "#e8bd96" };
export const PASSERBY2: Outfit = { jacket: "#b05a4a", pants: "#3a3d46", boots: "#d8d4cb", hat: "hair", hair: "#6a4a32", skin: "#f0c8a2" };
