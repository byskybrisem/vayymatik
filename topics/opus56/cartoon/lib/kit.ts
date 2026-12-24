// Small three.js helpers shared by the room / square sets: stepped toon shading, rounded boxes, canvas textures,
// contact shadows. Painted-flat look follows the pinned Cartoon 3D Short skill (flat albedo + ink pass in post).
import * as THREE from "three";
import glyphData from "./glyphs.json";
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

// ---------------- toon upgrades for this topic ----------------
let ramp4: THREE.DataTexture | null = null;
const rampSoft = () => {
  if (!ramp4) {
    ramp4 = new THREE.DataTexture(new Uint8Array([118, 172, 224, 255]), 4, 1, THREE.RedFormat);
    ramp4.minFilter = ramp4.magFilter = THREE.NearestFilter; ramp4.needsUpdate = true;
  }
  return ramp4;
};
/** 4-step toon with a gentle floor: the default surface of this film */
export const paint = (color: string | number, o: { map?: THREE.Texture | null; ei?: number; emissive?: string | number; side?: THREE.Side; transparent?: boolean; opacity?: number } = {}) =>
  new THREE.MeshToonMaterial({ color, gradientMap: rampSoft(), map: o.map ?? null, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1 });

export const shadowed = <T extends THREE.Object3D>(o: T, cast = true, receive = true): T => {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = cast; m.receiveShadow = receive; } });
  return o;
};
/** key light with a fitted soft shadow camera */
export const keyLight = (color: string, intensity: number, pos: V3, target: V3, half: number, map = 2048) => {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.set(...pos); l.target.position.set(...target);
  l.castShadow = true; l.shadow.mapSize.set(map, map);
  const c = l.shadow.camera; c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 0.5; c.far = 80;
  l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.radius = 5;
  const g = new THREE.Group(); g.add(l, l.target);
  return Object.assign(g, { light: l });
};

export const easeOutBack = (x: number, s = 1.70158) => { const t = Math.max(0, Math.min(1, x)) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
export const easeInCubic = (x: number) => Math.pow(Math.max(0, Math.min(1, x)), 3);
export const easeInOut = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** 0 before f0, springy settle to 1 afterwards */
export const pop = (f: number, f0: number, len = 12) => (f < f0 ? 0 : easeOutBack((f - f0) / len, 2.2));
export const hash = (n: number, k = 0) => { const x = Math.sin(n * 127.1 + k * 311.7 + 17.3) * 43758.5453; return x - Math.floor(x); };

// ---------------- extruded type (Inter Display Black outlines, SIL OFL) ----------------

type Glyph = { w: number; c: (string | number)[][] };
const GLYPHS = (glyphData as unknown as { glyphs: Record<string, Glyph> }).glyphs;
const glyphGeo = new Map<string, THREE.ExtrudeGeometry>();
const glyphShapes = (ch: string): THREE.Shape[] => {
  const sp = new THREE.ShapePath();
  for (const c of GLYPHS[ch].c) {
    const n = c.slice(1) as number[];
    if (c[0] === "M") sp.moveTo(n[0], n[1]);
    else if (c[0] === "L") sp.lineTo(n[0], n[1]);
    else if (c[0] === "C") sp.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5]);
  }
  // CFF outer contours run counter-clockwise
  return sp.toShapes(true);
};
/** one mesh per letter (centred on its own cell) so words can be animated letter by letter; cap height ~0.73 em */
export const text3d = (s: string, size: number, depth: number, front: THREE.Material, side: THREE.Material, tracking = -0.01) => {
  const g = new THREE.Group();
  let x = 0;
  const letters: THREE.Mesh[] = [];
  for (const ch of s) {
    const gl = GLYPHS[ch];
    if (!gl) throw new Error(`glyph ${ch}`);
    if (gl.c.length) {
      const key = `${ch}|${(depth / size).toFixed(3)}`;
      let geo = glyphGeo.get(key);
      if (!geo) {
        geo = new THREE.ExtrudeGeometry(glyphShapes(ch), { depth: depth / size, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.012, bevelSegments: 2, curveSegments: 8 });
        geo.translate(-gl.w / 2, -0.364, 0);
        glyphGeo.set(key, geo);
      }
      const m = new THREE.Mesh(geo, [front, side]);
      m.scale.setScalar(size);
      m.position.set((x + gl.w / 2) * size, 0, 0);
      m.userData.home = m.position.clone();
      letters.push(m); g.add(m);
    }
    x += gl.w + tracking;
  }
  const w = (x - tracking) * size;
  for (const m of letters) { m.position.x -= w / 2; (m.userData.home as THREE.Vector3).x -= w / 2; }
  g.userData.letters = letters; g.userData.width = w; g.userData.size = size;
  return g;
};
/** letters spring in one after the other */
export const popLetters = (g: THREE.Object3D, f: number, f0: number, stagger = 1.5, len = 12, rise = 0.5) => {
  const size = g.userData.size as number;
  (g.userData.letters as THREE.Mesh[]).forEach((m, i) => {
    const k = pop(f, f0 + i * stagger, len), h = m.userData.home as THREE.Vector3;
    m.visible = k > 0.001;
    m.scale.setScalar(Math.max(0.001, size * k));
    m.position.set(h.x, h.y - (1 - k) * rise * size, h.z);
  });
};

// ---------------- jigsaw ----------------
/** edge from (0,0) to (1,0); sign > 0 bulges to the left of travel, < 0 to the right, 0 straight */
const EDGE: [number, number][][] = [
  [[0.36, 0]],
  [[0.42, 0.0], [0.4, 0.06], [0.385, 0.1]],
  [[0.33, 0.22], [0.42, 0.27], [0.5, 0.27]],
  [[0.58, 0.27], [0.67, 0.22], [0.615, 0.1]],
  [[0.6, 0.06], [0.58, 0.0], [0.64, 0]],
  [[1, 0]],
];
const pieceGeoCache = new Map<string, THREE.ExtrudeGeometry>();
/** sig = signs of bottom, right, top, left edges as seen from inside (+1 tab outwards, -1 blank, 0 border) */
export const pieceGeo = (sig: [number, number, number, number], depth = 0.16) => {
  const key = sig.join() + depth;
  const hit = pieceGeoCache.get(key);
  if (hit) return hit;
  const sh = new THREE.Shape();
  const corners: [number, number][] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  sh.moveTo(...corners[0]);
  for (let e = 0; e < 4; e++) {
    const [ax, ay] = corners[e], [bx, by] = corners[(e + 1) % 4];
    const dx = bx - ax, dy = by - ay, nx = dy, ny = -dx; // outward normal for a counter-clockwise outline
    const P = ([t, n]: [number, number]): [number, number] => [ax + dx * t + nx * n * sig[e], ay + dy * t + ny * n * sig[e]];
    if (!sig[e]) { sh.lineTo(bx, by); continue; }
    for (const s of EDGE) {
      if (s.length === 1) sh.lineTo(...P(s[0]));
      else sh.bezierCurveTo(...P(s[0]), ...P(s[1]), ...P(s[2]));
    }
  }
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.016, bevelOffset: -0.02, bevelSegments: 2, curveSegments: 6 });
  geo.translate(0, 0, -depth);
  pieceGeoCache.set(key, geo);
  return geo;
};
const sgn = (a: number, b: number, k: number) => (hash(a * 13 + b * 71, k) > 0.5 ? 1 : -1);
/** signs of cell (i,j) in a cols x rows sheet; `has` limits neighbours for free-form sheets */
export const pieceSig = (i: number, j: number, cols: number, rows: number, seed = 1, has?: (i: number, j: number) => boolean): [number, number, number, number] => {
  const ok = has ?? ((a: number, b: number) => a >= 0 && b >= 0 && a < cols && b < rows);
  return [
    ok(i, j - 1) ? -sgn(i, j - 1, seed) : 0,
    ok(i + 1, j) ? sgn(i, j, seed + 5) : 0,
    ok(i, j + 1) ? sgn(i, j, seed) : 0,
    ok(i - 1, j) ? -sgn(i - 1, j, seed + 5) : 0,
  ];
};
/** a full picture puzzle: unit cells scaled by `cell`, origin at the sheet's centre, picture mapped across it */
export const picturePuzzle = (cols: number, rows: number, cell: number, tex: THREE.Texture, side: THREE.Material, seed = 1) => {
  const front = paint("#ffffff", { map: tex });
  const pieces: THREE.Mesh[] = [];
  const g = new THREE.Group();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const geo = pieceGeo(pieceSig(i, j, cols, rows, seed)).clone();
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let k = 0; k < p.count; k++) uv.setXY(k, (i + 0.5 + p.getX(k)) / cols, (j + 0.5 + p.getY(k)) / rows);
    const m = new THREE.Mesh(geo, [front, side]);
    m.scale.setScalar(cell);
    m.userData = { i, j, home: new THREE.Vector3((i - (cols - 1) / 2) * cell, (j - (rows - 1) / 2) * cell, 0) };
    m.position.copy(m.userData.home);
    pieces.push(m); g.add(m);
  }
  return { group: g, pieces, front };
};

// ---------------- the hero: a mouse pointer ----------------
/** tip at the origin, body hangs down-right, faces +z */
export const buildCursor = (body = "#fffaf2", side = "#e0663a") => {
  const s = new THREE.Shape();
  const pts: [number, number][] = [[0, 0], [0, -1.02], [0.235, -0.8], [0.385, -1.15], [0.56, -1.075], [0.41, -0.735], [0.72, -0.72]];
  s.moveTo(...pts[0]); pts.slice(1).forEach((p) => s.lineTo(...p)); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3 });
  const m = new THREE.Mesh(geo, [paint(body, { emissive: "#ffffff", ei: 0.12 }), paint(side, { emissive: side, ei: 0.25 })]);
  const g = new THREE.Group(); g.add(m);
  return shadowed(g, true, false);
};

/** glowing comet behind a moving point; `at(f)` must be a pure function of the frame */
export const buildTrail = (n = 16, color = "#ff9a4d", r = 0.13) => {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(r, 10, 8);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, glow(color, 1.5 - (0.5 * i) / n, { transparent: true, opacity: 0.95 * (1 - (0.75 * i) / n) }));
    m.layers.set(NOINK); g.add(m);
  }
  return Object.assign(g, {
    pose: (f: number, at: (f: number) => THREE.Vector3 | V3, step = 0.6, show = true) => {
      g.children.forEach((m, i) => {
        const p = at(f - (i + 1) * step); const v = p instanceof THREE.Vector3 ? p : new THREE.Vector3(...p);
        m.position.copy(v); m.scale.setScalar(1 - (0.8 * i) / n); m.visible = show;
      });
    },
  });
};

// ---------------- confetti (jigsaw-piece shaped) ----------------
export const CONFETTI = ["#ff7a45", "#ffc24b", "#fff3df", "#5cc8c2", "#f2708f", "#8fb7ff"];
export const buildConfetti = (n: number, size: number, colors = CONFETTI) => {
  const g = new THREE.Group();
  const geos = [pieceGeo([1, -1, 1, -1], 0.08), pieceGeo([-1, 1, -1, 1], 0.08), pieceGeo([1, 1, -1, -1], 0.08)];
  const mats = colors.map((c) => paint(c, { emissive: c, ei: 0.18, side: THREE.DoubleSide }));
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geos[i % 3], mats[i % mats.length]);
    m.userData.s = size * (0.6 + 0.8 * hash(i, 3));
    m.layers.set(NOINK); // edge-on flakes would turn into black slivers
    g.add(m);
  }
  return Object.assign(g, {
    /** ballistic burst from `o` at frame f0 with drag; v in units/s */
    burst: (f: number, f0: number, o: V3, v: number, spread: V3 = [1, 1, 1], grav = 5, fps = 30) => {
      const t = (f - f0) / fps;
      g.children.forEach((m, i) => {
        m.visible = t >= 0;
        if (t < 0) return;
        const a = hash(i, 1) * Math.PI * 2, z = hash(i, 2) * 2 - 1, r = Math.sqrt(1 - z * z), sp = v * (0.45 + 0.75 * hash(i, 4));
        const drag = 1.6, k = (1 - Math.exp(-drag * t)) / drag;
        m.position.set(o[0] + r * Math.cos(a) * sp * spread[0] * k, o[1] + (r * Math.sin(a) * spread[1] + 0.35) * sp * k - grav * 0.5 * t * t * 0.55, o[2] + z * sp * spread[2] * k);
        m.rotation.set(t * (3 + 8 * hash(i, 5)), t * (2 + 9 * hash(i, 6)), hash(i, 7) * 6 + t * 3);
        m.scale.setScalar(m.userData.s as number);
      });
    },
    /** steady rain inside a box, seamless in time */
    rain: (f: number, box3: { x: number; y0: number; y1: number; z0: number; z1: number }, speed = 1.6, from = 0, fps = 30) => {
      const H = box3.y1 - box3.y0;
      g.children.forEach((m, i) => {
        const t = (f - from) / fps;
        const y = box3.y1 + hash(i, 11) * H - t * speed * (0.7 + 0.6 * hash(i, 12));
        const w = y > box3.y1 ? y : box3.y1 - ((box3.y1 - y) % H);
        m.visible = f >= from && w <= box3.y1;
        m.position.set((hash(i, 13) * 2 - 1) * box3.x + Math.sin(t * 1.7 + i) * 0.25, w, box3.z0 + hash(i, 14) * (box3.z1 - box3.z0));
        m.rotation.set(t * (1 + 4 * hash(i, 5)) + i, t * (1 + 5 * hash(i, 6)), i + t * 1.5);
        m.scale.setScalar(m.userData.s as number);
      });
    },
  });
};

/** flat label: crisp canvas text on a transparent plane (Inter Display / JetBrains Mono) */
export const label = (s: string, h: number, color: string, o: { font?: string; weight?: number; px?: number; bg?: string; pad?: number; hdr?: number; radius?: number; stroke?: string } = {}) => {
  const px = o.px ?? 120, font = `${o.weight ?? 800} ${px}px ${o.font ?? "'Inter Display', Inter, sans-serif"}`;
  const probe = document.createElement("canvas").getContext("2d")!; probe.font = font;
  const pad = (o.pad ?? 0.25) * px, w = Math.ceil(probe.measureText(s).width + pad * 2), H = Math.ceil(px * 1.18 + (o.bg ? pad : 0));
  const t = canvasTex(w, H, (g) => {
    if (o.bg) { g.fillStyle = o.bg; g.beginPath(); g.roundRect(0, 0, w, H, (o.radius ?? 0.28) * px); g.fill(); }
    g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
    if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = px * 0.14; g.lineJoin = "round"; g.strokeText(s, w / 2, H / 2 + px * 0.04); }
    g.fillStyle = color; g.fillText(s, w / 2, H / 2 + px * 0.04);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry((h * w) / H, h), glow("#ffffff", o.hdr ?? 1, { map: t, transparent: true, side: THREE.DoubleSide }));
  m.layers.set(NOINK); m.renderOrder = 5; (m.material as THREE.Material).depthWrite = false;
  m.userData.width = (h * w) / H;
  return m;
};
