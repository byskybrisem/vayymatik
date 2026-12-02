// BU ŞEHİRDE · S1 B2 "Son Yolcu" — gece istasyonu dünyası (özgün). Upstream Cartoon 3D Short motorunun
// gerçek parçalarını kullanır (MIT, mromidev/claude-animated-shorts): toon.ts karakter çizimi, cast.ts kart havuzu,
// shade.ts iki tonlu ışık, ink.ts çizgi geçişi, lensblur.ts alan derinliği, bloom + tone map + grade.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, noInkFallback, NOINK } from "../bridge/ink";
import { LensBlur } from "../bridge/lensblur";
import { GradeEffect } from "../bridge/grade";
import { TONE, CHAR, twoTone, untone } from "../bridge/shade";
import { Pool, Actor } from "../bridge/cast";
import { Pen, bodyFront, Outfit, Expr } from "../bridge/toon";

export const FPS = 30;
export type V3 = [number, number, number];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const FLOOR = 1.0; // peron yüzeyi

// ---------------------------------------------------------------- canvas dokuları
class Cv {
  cv: HTMLCanvasElement; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; last = "";
  constructor(public w: number, public h: number) {
    this.cv = document.createElement("canvas"); this.cv.width = w; this.cv.height = h;
    this.g = this.cv.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
  }
  draw(key: string, fn: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    if (key === this.last) return;
    this.last = key; fn(this.g, this.w, this.h); this.tex.needsUpdate = true;
  }
}
const FONT = '"DejaVu Sans", "Liberation Sans", Arial, sans-serif';
const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
};
// yedi segment rakam
const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g", " ": "" };
export const digits = (g: CanvasRenderingContext2D, text: string, x: number, y: number, cw: number, ch: number, on: string, off: string | null) => {
  const t = cw * 0.16, gap = cw * 0.34;
  let cx = x;
  for (const c of text) {
    if (c === ":") {
      g.fillStyle = on; g.fillRect(cx + gap * 0.3, y + ch * 0.28, t, t); g.fillRect(cx + gap * 0.3, y + ch * 0.64, t, t); cx += gap; continue;
    }
    const s = SEG[c] ?? "";
    const rects: Record<string, [number, number, number, number]> = {
      a: [cx + t, y, cw - 2 * t, t], g: [cx + t, y + ch / 2 - t / 2, cw - 2 * t, t], d: [cx + t, y + ch - t, cw - 2 * t, t],
      f: [cx, y + t, t, ch / 2 - t * 1.25], b: [cx + cw - t, y + t, t, ch / 2 - t * 1.25],
      e: [cx, y + ch / 2 + t * 0.25, t, ch / 2 - t * 1.25], c: [cx + cw - t, y + ch / 2 + t * 0.25, t, ch / 2 - t * 1.25],
    };
    for (const k of "abcdefg") {
      if (s.includes(k)) { g.fillStyle = on; g.fillRect(...rects[k]); }
      else if (off) { g.fillStyle = off; g.fillRect(...rects[k]); }
    }
    cx += cw + t * 1.1;
  }
};
const tiles = (g: CanvasRenderingContext2D, w: number, h: number, base: string, grout: string, n: number, seed: number) => {
  g.fillStyle = grout; g.fillRect(0, 0, w, h);
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < Math.round(h / s); j++) {
    const v = (hash(i * 31 + j, seed) - 0.5) * 22;
    const c = new THREE.Color(base); c.offsetHSL(0, 0, v / 255);
    g.fillStyle = "#" + c.getHexString(); g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
  }
};

// ---------------------------------------------------------------- malzemeler
const MATS = new Map<string, THREE.Material>();
export const lam = (c: string) => {
  let m = MATS.get(c);
  if (!m) { m = twoTone(new THREE.MeshLambertMaterial({ color: c })); MATS.set(c, m); }
  return m as THREE.MeshLambertMaterial;
};
const lamTex = (cv: Cv, rx = 1, ry = 1, col = "#ffffff") => {
  cv.tex.wrapS = cv.tex.wrapT = THREE.RepeatWrapping; cv.tex.repeat.set(rx, ry);
  return twoTone(new THREE.MeshLambertMaterial({ map: cv.tex, color: col }));
};
export const glow = (r: number, g: number, b: number, map?: THREE.Texture | null, extra: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), map: map ?? null, ...extra });
const bx = (parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, shadow = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
};
const plane = (parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, x: number, y: number, z: number, ry = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
};
const poolTex = (() => {
  const c = new Cv(128, 128);
  c.draw("p", (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.45, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  return c.tex;
})();
/** zemine seren ışık havuzu: toplamalı karışım, mürekkep yok */
const pool = (parent: THREE.Object3D, x: number, z: number, r: number, col: [number, number, number], y = FLOOR + 0.02) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: poolTex, color: new THREE.Color(...col), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.layers.set(NOINK); parent.add(m); return m;
};

// ---------------------------------------------------------------- saat
export class Clock {
  g = new THREE.Group(); hh: THREE.Group; mm: THREE.Group; ss: THREE.Group; face: Cv;
  constructor(parent: THREE.Object3D, r: number, x: number, y: number, z: number, ry: number, lit = 1.7, withSeconds = true) {
    this.face = new Cv(512, 512);
    this.face.draw("f", (g, w, h) => {
      g.fillStyle = "#1b1e2c"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#f3ecd8"; g.beginPath(); g.arc(w / 2, h / 2, w * 0.45, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2, big = i % 5 === 0, r0 = w * (big ? 0.35 : 0.395), r1 = w * 0.425;
        g.strokeStyle = "#1b1e2c"; g.lineWidth = big ? 9 : 3;
        g.beginPath(); g.moveTo(w / 2 + Math.sin(a) * r0, h / 2 - Math.cos(a) * r0); g.lineTo(w / 2 + Math.sin(a) * r1, h / 2 - Math.cos(a) * r1); g.stroke();
      }
      g.fillStyle = "#1b1e2c"; g.font = `bold 52px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
      for (const n of [12, 3, 6, 9]) { const a = (n / 12) * Math.PI * 2; g.fillText(String(n), w / 2 + Math.sin(a) * w * 0.29, h / 2 - Math.cos(a) * w * 0.29); }
    });
    this.face.tex.center.set(0.5, 0.5); this.face.tex.rotation = Math.PI / 2;
    this.g.position.set(x, y, z); this.g.rotation.y = ry; parent.add(this.g);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.09, 40), [lam("#1b1e2c"), glow(lit, lit, lit * 0.93, this.face.tex), lam("#1b1e2c")]);
    disc.rotation.x = Math.PI / 2; disc.castShadow = true; this.g.add(disc);
    const hand = (len: number, w: number, d: number, col: string, mat?: THREE.Material) => {
      const grp = new THREE.Group(); grp.position.z = 0.06 + d;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.025), mat ?? lam(col)); m.position.y = len * 0.38; grp.add(m);
      this.g.add(grp); return grp;
    };
    this.hh = hand(r * 0.55, r * 0.075, 0, "#1b1e2c"); this.mm = hand(r * 0.82, r * 0.05, 0.02, "#1b1e2c");
    this.ss = hand(r * 0.9, r * 0.018, 0.04, "#d63a2f", glow(2.0, 0.25, 0.2)); this.ss.visible = withSeconds;
  }
  /** çift yüzlü saat: arka yüz (aynı konum, ters bakan ikinci saat) */
  pair?: Clock;
  set(h: number, m: number, s = 0) {
    this.pair?.set(h, m, s);
    this.ss.rotation.z = -(s / 60) * Math.PI * 2;
    this.mm.rotation.z = -((m + s / 60) / 60) * Math.PI * 2;
    this.hh.rotation.z = -(((h % 12) + m / 60) / 12) * Math.PI * 2;
  }
}

// ---------------------------------------------------------------- karakterler
const SK = ["#ffe2c2", "#f5c9a0", "#ecd0b6", "#c99067"];
const o = (jacket: string, pants: string, skin: number, hair: string, extra: Partial<Outfit> = {}): Outfit =>
  ({ jacket, pants, boots: "#2a2530", skin: SK[skin], hat: "hair", hair, ...extra });
export const CASTING: Record<string, { o: Outfit; seed: number }> = {
  mert: { o: o("#2e8f9c", "#2f3550", 1, "#9a5a2e", { boots: "#f1efe6" }), seed: 3 },
  bro: { o: o("#e8b236", "#3a3447", 1, "#2b1b14", { hat: "cap", cap: "#d94b3d" }), seed: 5 },
  p0: { o: o("#8c3b4a", "#2c3040", 0, "#3b2a22"), seed: 1 }, p1: { o: o("#5d7a3a", "#3b3f52", 3, "#1c1614"), seed: 2 },
  p2: { o: o("#7b5ac9", "#2a2d3c", 2, "#8a5a3a"), seed: 4 }, p3: { o: o("#b5653f", "#33384a", 0, "#d6b36a", { build: "stout" }), seed: 6 },
  p4: { o: o("#3f6fb5", "#2c3040", 3, "#16110f", { hat: null }), seed: 7 }, p5: { o: o("#d9a441", "#3b3f52", 1, "#4a2f22"), seed: 1 },
  p6: { o: o("#c25a7a", "#2f3550", 2, "#2a1c18"), seed: 3 }, p7: { o: o("#2f5f6a", "#3a3447", 0, "#7a5230", { build: "stout" }), seed: 5 },
  p8: { o: o("#9aa0b4", "#2c3040", 3, "#201713"), seed: 2 }, p9: { o: o("#d86b3a", "#33384a", 1, "#3b2a22"), seed: 4 },
  p10: { o: o("#5a8fc2", "#2a2d3c", 0, "#a67c52", { build: "kid", hat: "cap", cap: "#e2c93c" }), seed: 6 },
  p11: { o: o("#6b4f8a", "#3b3f52", 2, "#1c1614"), seed: 7 },
};
export type CharSt = {
  x: number; z: number; y?: number; scale?: number; expr?: Expr; mode?: "stand" | "stroll"; phase?: number; look?: number;
  tilt?: number; headTilt?: number; wave?: number; flip?: boolean; blinkAt?: number;
};
const tier = (d: number): [number, number, number] => d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];
const q = (v: number, n = 40) => Math.round(v * n) / n;

// ---------------------------------------------------------------- dünya
export class Station {
  root = new THREE.Group();
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  clockHang: Clock; clockWall: Clock; towers: Clock[] = [];
  board: Cv; boardMat: THREE.MeshBasicMaterial;
  monitor: Cv; timer: Cv; noteTex: Cv; noteGlow: THREE.Mesh;
  trainG = new THREE.Group(); tail: THREE.Mesh[] = [];
  letA: THREE.Mesh; letB: THREE.Mesh; btnPulse: THREE.Mesh; btnMat: THREE.MeshBasicMaterial; doorPool: THREE.Mesh; btnPool: THREE.Mesh; doorSign: THREE.Mesh;
  skyMat: THREE.ShaderMaterial; fog = new THREE.Fog("#101028", 20, 260);
  private actors: Actor[] = []; private pl = new Pool(); private want: { id: string; st: CharSt }[] = [];
  private tags: THREE.Mesh[] = []; private tagTex = new Map<string, Cv>(); private tagWant: { x: number; y: number; z: number; text: string; s: number; col: [number, number, number]; flip: number }[] = [];
  private insertBase: THREE.Mesh; private insertGlow: THREE.Mesh; insBase: Cv; insGlow: Cv;
  private headlight: THREE.Mesh;

  constructor() {
    const R = this.root;
    // gökyüzü
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: untone("#3a2a5e") }, c1: { value: untone("#161a45") }, c2: { value: untone("#05071a") } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0)); vec3 c = mix(c0, c1, smoothstep(0.0, 0.16, el)); c = mix(c, c2, smoothstep(0.12, 0.7, el)); gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), this.skyMat);
    sky.renderOrder = -1; sky.frustumCulled = false; sky.layers.set(NOINK); R.add(sky);
    untone("#1f1a46", this.fog.color);

    // ışıklar (twoTone yalnız ilk yönlü ışığı okur: ay)
    this.hemi = new THREE.HemisphereLight("#7f90d8", "#201a38", 0.4);
    this.sun = new THREE.DirectionalLight("#9db6ff", 2.0);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    R.add(this.hemi, this.sun, this.sun.target);
    TONE.uLitCol.value.set(1.0, 1.0, 1.4); TONE.uShadeCol.value.set(0.24, 0.25, 0.42); TONE.uShadeLift.value.set(0.06, 0.07, 0.16);
    TONE.uLambert.value = 0.35; TONE.uSideK.value = 0.84; TONE.uTerm.value = 0.2; TONE.uBounce.value.set(0, 0, 0); TONE.uSat.value = 1.12;
    CHAR.uCharTint.value.set(1.0, 0.97, 1.0); CHAR.uCharShade.value = 0.82; CHAR.uGrad.value = 0.07; CHAR.uBodyGrad.value = 0.2; CHAR.uSideTint.value.set(0.88, 0.9, 1.0);

    // peron, ray, yan duvar
    const conc = new Cv(256, 256);
    conc.draw("c", (g, w, h) => { g.fillStyle = "#58586a"; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${hash(i) > 0.5 ? "255,255,255" : "0,0,0"},0.05)`; g.fillRect(hash(i, 1) * w, hash(i, 2) * h, 20 + hash(i, 3) * 40, 6 + hash(i, 4) * 14); } g.strokeStyle = "#3d3d4c"; g.lineWidth = 3; g.strokeRect(0, 0, w, h); });
    bx(R, lamTex(conc, 28, 1.6), 90, 1.0, 4.9, 0, 0.5, 2.45);
    bx(R, lam("#e0b02c"), 90, 0.014, 0.5, 0, FLOOR + 0.007, 0.34, 0, false);
    bx(R, lam("#d4cdb8"), 90, 0.05, 0.1, 0, FLOOR + 0.012, 0.08, 0, false);
    bx(R, lam("#2a2830"), 140, 0.22, 3.9, 0, 0.11, -2.4); // balast
    const rail = lam("#8c92a4");
    for (const s of [-1, 1]) bx(R, rail, 140, 0.1, 0.1, 0, 0.27, -2.4 + s * 0.72);
    const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.1, 2.3), lam("#4a3a30"), 150), mtx = new THREE.Matrix4();
    for (let i = 0; i < 150; i++) { mtx.makeTranslation(-70 + i * 0.94, 0.25, -2.4); sl.setMatrixAt(i, mtx); }
    sl.receiveShadow = true; R.add(sl);
    bx(R, lam("#1a1a24"), 400, 0.1, 140, 0, -0.05, -75); // zemin
    const tl = new Cv(256, 256); tl.draw("t", (g, w, h) => tiles(g, w, h, "#2f7078", "#cfd8dc", 8, 2));
    bx(R, lamTex(tl, 36, 3), 90, 5.2, 0.3, 0, FLOOR + 2.6, 5.15);
    bx(R, lam("#1f4147"), 90, 0.9, 0.34, 0, FLOOR + 0.45, 5.13);
    bx(R, lam("#263045"), 90, 0.3, 7.2, 0, 6.35, 1.6);   // tavan/saçak
    bx(R, lam("#353a4e"), 90, 0.28, 6.2, 0, 4.75, 2.0);   // tente
    // direkler, lambalar, ışık havuzları
    for (let i = -7; i <= 7; i++) {
      const x = i * 6;
      bx(R, lam("#3e4560"), 0.36, 3.75, 0.36, x, FLOOR + 1.88, 0.95);
      const cool = i % 3 === 0;
      const lc: [number, number, number] = cool ? [1.4, 1.9, 2.4] : [3.0, 2.2, 1.35];
      bx(R, glow(...lc), 2.6, 0.1, 0.45, x + 3, 4.52, 2.4, 0, false);
      pool(R, x + 3, 2.2, 4.4, cool ? [0.14, 0.2, 0.28] : [0.32, 0.2, 0.09]);
    }
    // asma işaret
    const sg = new Cv(512, 160);
    sg.draw("s", (g, w, h) => { g.fillStyle = "#14507a"; g.fillRect(0, 0, w, h); g.fillStyle = "#ffffff"; g.font = `bold 92px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("PERON 2", w / 2, h / 2 + 4); });
    for (const x of [-12, 12]) { bx(R, lam("#222"), 0.05, 0.5, 0.05, x, 4.3, 1.8); plane(R, glow(1.3, 1.3, 1.3, sg.tex), 2.4, 0.75, x, 3.82, 1.8); plane(R, glow(1.3, 1.3, 1.3, sg.tex), 2.4, 0.75, x, 3.82, 1.795, Math.PI); }
    // posterler (ışıklı panolar)
    const poster = (x: number, seed: number) => {
      const c = new Cv(256, 384);
      c.draw("p", (g, w, h) => {
        const cols = ["#d94b3d", "#3d8fd9", "#e8b236", "#59b36b", "#9a5bd9"]; g.fillStyle = cols[seed % 5]; g.fillRect(0, 0, w, h);
        g.fillStyle = "rgba(255,255,255,0.85)"; g.beginPath(); g.arc(w / 2, h * 0.38, 70, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(20,20,40,0.8)"; g.fillRect(24, h * 0.72, w - 48, 14); g.fillRect(24, h * 0.8, (w - 48) * 0.6, 14);
      });
      bx(R, lam("#1b1d2a"), 1.45, 2.1, 0.12, x, FLOOR + 1.7, 5.0); plane(R, glow(1.1, 1.1, 1.1, c.tex), 1.25, 1.88, x, FLOOR + 1.7, 4.935, Math.PI);
    };
    [-16, -11, -8.2, 8.5, 12, 15.5].forEach((x, i) => poster(x, i));
    // bank, çöp kutusu, otomat
    for (const x of [-9.5, 8.0, 14.0, -19]) { bx(R, lam("#7a5a3c"), 2.0, 0.12, 0.55, x, FLOOR + 0.5, 4.3); bx(R, lam("#7a5a3c"), 2.0, 0.55, 0.1, x, FLOOR + 0.85, 4.62); bx(R, lam("#222"), 0.1, 0.5, 0.5, x - 0.9, FLOOR + 0.25, 4.3); bx(R, lam("#222"), 0.1, 0.5, 0.5, x + 0.9, FLOOR + 0.25, 4.3); }
    bx(R, lam("#2a4a6a"), 1.2, 2.1, 0.8, -13.5, FLOOR + 1.05, 4.5); plane(R, glow(1.5, 1.2, 1.6), 0.9, 1.3, -13.5, FLOOR + 1.3, 4.09, Math.PI);
    pool(R, -13.5, 3.4, 2.2, [0.25, 0.14, 0.3]);
    // saatler
    this.clockHang = new Clock(R, 0.75, 1.8, 3.65, 0.95, 0, 1.9); bx(R, lam("#2c3248"), 0.08, 0.5, 0.08, 1.8, 4.35, 0.95);
    this.clockHang.g.add(new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.05, 8, 40), lam("#2c3248")));
    this.clockHang.pair = new Clock(R, 0.75, 1.8, 3.65, 0.95, Math.PI, 1.9);
    this.clockWall = new Clock(R, 0.8, 0, FLOOR + 3.0, 4.95, Math.PI, 1.7);
    // pano (kalkış)
    this.board = new Cv(1024, 256);
    this.boardMat = glow(1.6, 1.6, 1.6, this.board.tex);
    bx(R, lam("#16161e"), 3.3, 0.9, 0.12, -2.8, FLOOR + 3.55, 4.9);
    plane(R, this.boardMat, 3.1, 0.78, -2.8, FLOOR + 3.55, 4.835, Math.PI);
    // GÜVENLİK ODASI kapısı (sağda)
    const ds = new Cv(512, 128);
    ds.draw("d", (g, w, h) => { g.fillStyle = "#14683a"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.font = `bold 58px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("GÜVENLİK ODASI", w / 2, h / 2 + 3); });
    bx(R, lam("#2a3a38"), 1.7, 2.55, 0.2, 4, FLOOR + 1.28, 4.95);
    bx(R, lam("#46666a"), 1.3, 2.3, 0.12, 4, FLOOR + 1.15, 4.82);
    plane(R, glow(0.7, 2.4, 2.0), 0.9, 0.5, 4, FLOOR + 1.7, 4.75, Math.PI); // kapı camı
    this.doorSign = plane(R, glow(1.5, 1.8, 1.5, ds.tex), 1.7, 0.42, 4, FLOOR + 2.85, 4.845, Math.PI);
    this.doorPool = pool(R, 4, 3.6, 3.4, [0.0, 0.5, 0.36]);
    const mkLetter = (ch: string, col: string) => {
      const c = new Cv(256, 256);
      c.draw(ch, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = `bold 190px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 9; g.strokeStyle = "#12060a"; g.strokeText(ch, w / 2, h / 2 + 8); g.fillStyle = col; g.fillText(ch, w / 2, h / 2 + 8); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: c.tex, transparent: true, depthWrite: false, depthTest: false, color: new THREE.Color(2.6, 2.6, 2.6), fog: false }));
      m.renderOrder = 20; m.layers.set(NOINK); m.visible = false; m.rotation.y = Math.PI; R.add(m); return m;
    };
    this.letA = mkLetter("A", "#ff6a4a"); this.letA.position.set(-4, 4.5, 4.6);
    this.letB = mkLetter("B", "#5affb4"); this.letB.position.set(4, 4.5, 4.6);
    // KIRMIZI ACİL DURUM düğmesi (solda) + not + zamanlayıcı
    const hz = new Cv(128, 128);
    hz.draw("h", (g, w, h) => { g.fillStyle = "#e8b236"; g.fillRect(0, 0, w, h); g.fillStyle = "#1a1a1a"; for (let i = -2; i < 8; i++) { g.beginPath(); g.moveTo(i * 28, 0); g.lineTo(i * 28 + 14, 0); g.lineTo(i * 28 + 14 + h, h); g.lineTo(i * 28 + h, h); g.fill(); } });
    bx(R, lamTex(hz, 1, 1), 0.95, 1.15, 0.14, -4, FLOOR + 1.3, 4.9);
    bx(R, lam("#7a1717"), 0.62, 0.62, 0.12, -4, FLOOR + 1.35, 4.8);
    this.btnMat = glow(1.7, 0.1, 0.08);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.16, 28), this.btnMat); cap.rotation.x = Math.PI / 2; cap.position.set(-4, FLOOR + 1.35, 4.7); cap.castShadow = true; R.add(cap);
    this.btnPulse = cap;
    this.btnPool = pool(R, -4, 3.8, 3.2, [0.5, 0.04, 0.03]);
    const es = new Cv(512, 128);
    es.draw("e", (g, w, h) => { g.fillStyle = "#b3181c"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.font = `bold 66px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("ACİL DURUM", w / 2, h / 2 + 3); });
    plane(R, glow(1.4, 1.4, 1.4, es.tex), 1.5, 0.38, -4, FLOOR + 2.3, 4.825, Math.PI);
    this.timer = new Cv(512, 192);
    bx(R, lam("#101018"), 1.5, 0.62, 0.1, -4, FLOOR + 2.85, 4.9);
    plane(R, glow(1.5, 1.5, 1.5, this.timer.tex), 1.4, 0.52, -4, FLOOR + 2.85, 4.845, Math.PI);
    this.noteTex = new Cv(768, 480);
    bx(R, lam("#e6dfc6"), 0.62, 0.4, 0.02, -4, FLOOR + 0.35, 4.87, 0.03);
    this.noteGlow = plane(R, glow(1.15, 1.12, 1.0, this.noteTex.tex), 0.58, 0.36, -4, FLOOR + 0.35, 4.858, Math.PI + 0.03);
    bx(R, lam("#d9c36b"), 0.2, 0.06, 0.03, -4.1, FLOOR + 0.57, 4.86, 0.2);
    // güvenlik monitörü (peronda)
    this.monitor = new Cv(768, 512);
    bx(R, lam("#1a1a24"), 0.22, 1.2, 0.22, 2.5, FLOOR + 0.6, 3.4);
    bx(R, lam("#1a1a24"), 1.9, 1.34, 0.22, 2.5, FLOOR + 1.85, 3.4);
    plane(R, glow(1.45, 1.5, 1.5, this.monitor.tex), 1.72, 1.15, 2.5, FLOOR + 1.85, 3.285, Math.PI);
    pool(R, 2.5, 2.4, 2.4, [0.1, 0.18, 0.22]);
    // şehir silüeti + saat kuleleri
    const win = new Cv(128, 256);
    win.draw("w", (g, w, h) => { g.fillStyle = "#111428"; g.fillRect(0, 0, w, h); for (let y = 6; y < h - 6; y += 12) for (let x = 6; x < w - 6; x += 12) { const r = hash(x * 3 + y, 7); if (r > 0.52) { g.fillStyle = r > 0.9 ? "#8fd0ff" : r > 0.72 ? "#ffe2a0" : "#ffb86b"; g.fillRect(x, y, 6, 7); } } });
    for (let i = 0; i < 90; i++) {
      const w = 7 + hash(i, 1) * 14, h = 14 + hash(i, 2) * 50, d = 8 + hash(i, 3) * 12;
      const x = -170 + hash(i, 4) * 340, z = -52 - hash(i, 5) * 110;
      const t = win.tex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 10, h / 20);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.8, 1.8, 1.8) }));
      m.position.set(x, h / 2, z); R.add(m);
    }
    for (const [x, h] of [[-34, 62], [18, 78], [64, 55]] as [number, number][]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(12, h, 12), lam("#2b2f4a")); t.position.set(x, h / 2, -58); t.castShadow = false; R.add(t);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(9, 14, 4), lam("#3a2f4a")); roof.rotation.y = Math.PI / 4; roof.position.set(x, h + 7, -58); R.add(roof);
      this.towers.push(new Clock(R, 4.2, x, h - 12, -51.8, 0, 2.0, false));
    }
    // tren
    R.add(this.trainG);
    const body = lam("#b8423c"), band = lam("#e9e2d2"), dark = lam("#2a2630");
    for (let c = 0; c < 4; c++) {
      const cx = -c * 16.6, car = new THREE.Group(); car.position.x = cx; this.trainG.add(car);
      bx(car, body, 16, 3.1, 2.9, 0, 2.15, -2.4); bx(car, band, 16.02, 0.5, 2.92, 0, 1.6, -2.4); bx(car, dark, 15, 0.3, 2.4, 0, 0.55, -2.4);
      bx(car, dark, 15.2, 0.22, 2.2, 0, 3.8, -2.4);
      for (let w = 0; w < 7; w++) for (const s of [-1, 1]) bx(car, glow(2.5, 2.1, 1.4), 1.5, 1.0, 0.04, -6.6 + w * 2.2, 2.6, -2.4 + s * 1.46, 0, false);
    }
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.12), glow(3.0, 0.2, 0.15)); t.position.set(-4 * 16.6 + 8.1 + 0.0, 1.0, -2.4 + s * 0.9); this.trainG.add(t); this.tail.push(t); }
    this.headlight = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.2), glow(4, 3.6, 2.8)); this.headlight.position.set(1.0, 1.1, -2.4); this.headlight.visible = false; R.add(this.headlight);
    // ekran içi kamera ekleri (el bileği)
    this.insBase = new Cv(720, 1280); this.insGlow = new Cv(720, 1280);
    this.insertBase = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.insBase.tex, color: new THREE.Color(1.2, 1.2, 1.2), depthTest: false, fog: false }));
    this.insertGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.insGlow.tex, transparent: true, depthTest: false, depthWrite: false, fog: false, color: new THREE.Color(3.2, 3.2, 3.2) }));
    for (const m of [this.insertBase, this.insertGlow]) { m.visible = false; m.layers.set(NOINK); m.renderOrder = 10; R.add(m); }
    this.insertGlow.renderOrder = 11;
    this.setBoard("03:16", "KALKIŞ  PERON 2");
  }

  setBoard(time: string, label: string) {
    this.board.draw(time + label, (g, w, h) => {
      g.fillStyle = "#0b0c10"; g.fillRect(0, 0, w, h); g.fillStyle = "#ffb43a"; g.font = `bold 150px ${FONT}`; g.textBaseline = "middle"; g.textAlign = "left"; g.fillText(time, 30, h * 0.47);
      g.font = `bold 52px ${FONT}`; g.fillText(label, 470, h * 0.6);
    });
  }
  setTimer(text: string, urgent = false) {
    this.timer.draw(text + urgent, (g, w, h) => { g.fillStyle = "#0b0508"; g.fillRect(0, 0, w, h); digits(g, text, 46, 28, 66, 136, urgent ? "#ff5a3a" : "#ff2d2d", "#2a0d0f"); });
  }
  /** elle yazılmış not (progress 0..1, soldan sağa belirir) */
  setNote(progress: number) {
    const p = Math.round(clamp01(progress) * 60);
    this.noteTex.draw("n" + p, (g, w, h) => {
      g.fillStyle = "#efe7cd"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(120,100,60,${0.03 + hash(i) * 0.04})`; g.fillRect(hash(i, 1) * w, hash(i, 2) * h, 18, 3); }
      g.save(); g.beginPath(); g.rect(0, 0, w * (p / 60) + 4, h); g.clip();
      g.fillStyle = "#1a2a8c"; g.textBaseline = "alphabetic"; g.textAlign = "left";
      const lines = ["Bu düğmeye", "daha önce bastın."];
      lines.forEach((ln, li) => {
        // harf genişliği, çizimle aynı fontla ölçülür; satır tuvale sığacak şekilde ölçeklenir
        const fs = (i: number) => 1 + hash(i + li * 40, 5) * 0.12;
        const fontOf = (i: number, base: number) => `italic bold ${base * fs(i)}px "DejaVu Serif", Georgia, serif`;
        const widthAt = (base: number) => { let tot = 0; for (let i = 0; i < ln.length; i++) { g.font = fontOf(i, base); tot += g.measureText(ln[i]).width + base * 0.03; } return tot; };
        const room = w - 100 - li * 20;
        const base = Math.min(84, 84 * room / widthAt(84));
        let x = 50 + li * 20; const y = 170 + li * 150;
        for (let i = 0; i < ln.length; i++) {
          g.font = fontOf(i, base); const adv = g.measureText(ln[i]).width + base * 0.03;
          g.save(); g.translate(x, y + (hash(i + li * 40, 3) - 0.5) * 10); g.rotate((hash(i + li * 40, 4) - 0.5) * 0.12); g.fillText(ln[i], 0, 0); g.restore();
          x += adv;
        }
      });
      g.restore();
    });
  }
  setBtn(glowK: number) { this.btnMat.color.setRGB(1.7 * glowK, 0.1 * glowK, 0.08 * glowK); this.btnPool.visible = glowK > 0.05; (this.btnPool.material as THREE.MeshBasicMaterial).color.setRGB(0.5 * glowK, 0.04, 0.03); }
  setLetters(a: number, b: number) { for (const [m, k] of [[this.letA, a], [this.letB, b]] as [THREE.Mesh, number][]) { m.visible = k > 0.01; m.scale.set(1.4 * k, 1.4 * k, 1); } }
  setDoor(k: number) { (this.doorPool.material as THREE.MeshBasicMaterial).color.setRGB(0.0, 0.5 * k, 0.36 * k); }
  setTrain(headX: number, headlight = false) {
    this.trainG.position.x = headX; this.trainG.visible = headX > -400;
    this.headlight.visible = headlight; this.headlight.position.x = headX + 8.4;
  }
  /** x → tren başının ilk konumu; yükselen hız (m/s) */
  static trainHead(t: number) { const v0 = 22, a = 14, vmax = 40, tm = (vmax - v0) / a; return t < tm ? 20.5 + v0 * t + (a * t * t) / 2 : 20.5 + v0 * tm + (a * tm * tm) / 2 + vmax * (t - tm); }

  char(id: string, st: CharSt) { this.want.push({ id, st }); }
  tag(x: number, y: number, z: number, text: string, s = 1, col: [number, number, number] = [3.0, 0.7, 0.35], flip = 0) { this.tagWant.push({ x, y, z, text, s, col, flip }); }
  /** ekrana yapışık el çizimi ek: draw(base, glow) */
  insert(on: boolean) { this.insertBase.visible = this.insertGlow.visible = on; }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private tagMesh(i: number) {
    while (this.tags.length <= i) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false }));
      m.layers.set(NOINK); m.renderOrder = 6; this.root.add(m); this.tags.push(m);
    }
    return this.tags[i];
  }

  /** kare sonunda: karakterleri ve etiketleri kameraya göre yerleştir, dokuları üret */
  finish(cam: THREE.PerspectiveCamera, f: number) {
    const used: Actor[] = []; let ai = 0;
    for (const { id, st } of this.want) {
      const c = CASTING[id]; if (!c) continue;
      const y = st.y ?? FLOOR, sc = st.scale ?? 0.82;
      const d = cam.position.distanceTo(new THREE.Vector3(st.x, y + 1.2, st.z)) / sc;
      const [w, h, k] = tier(d);
      const idx = Object.keys(CASTING).indexOf(id);
      const bl = (f + idx * 23 + Math.floor(hash(idx, 9) * 40)) % 78;
      const blink = bl < 4 ? [0.5, 1, 1, 0.5][bl] : 0;
      const mode = st.mode ?? "stand";
      const opts = { mode, phase: q(st.phase ?? 0), expr: st.expr ?? "neutral", look: st.look ?? 0, blink, tilt: q(st.tilt ?? 0), headTilt: q(st.headTilt ?? 0), wave: st.wave === undefined ? undefined : q(st.wave), light: -2.2, seed: c.seed };
      const key = `${id}|${JSON.stringify(opts)}`;
      const a = this.actor(ai++); used.push(a);
      a.r = this.pl.req(key, w, h, k, (p: Pen) => bodyFront(p, c.o, opts as never));
      a.mesh.position.set(st.x, y, st.z);
      a.mesh.rotation.set(0, Math.atan2(cam.position.x - st.x, cam.position.z - st.z), 0);
      a.mesh.scale.set(st.flip ? -sc : sc, sc, sc);
      a.mesh.visible = true;
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    this.pl.flush(); for (const a of used) a.bind();
    // etiketler
    let ti = 0;
    for (const t of this.tagWant) {
      let cv = this.tagTex.get(t.text);
      if (!cv) {
        cv = new Cv(320, 128); this.tagTex.set(t.text, cv);
        cv.draw(t.text, (g, w, h) => { g.fillStyle = "#12060a"; rr(g, 4, 4, w - 8, h - 8, 22); g.fill(); g.strokeStyle = "#ff6a3a"; g.lineWidth = 6; rr(g, 4, 4, w - 8, h - 8, 22); g.stroke(); digits(g, t.text, 52, 26, 40, 76, "#ff7a3a", null); });
      }
      const m = this.tagMesh(ti++), mat = m.material as THREE.MeshBasicMaterial;
      mat.map = cv.tex; mat.color.setRGB(...t.col); mat.needsUpdate = true;
      m.position.set(t.x, t.y, t.z); m.quaternion.copy(cam.quaternion);
      const fl = Math.abs(Math.cos(t.flip * Math.PI));
      m.scale.set(t.s, t.s * Math.max(0.05, fl), 1); m.visible = true;
    }
    for (let i = ti; i < this.tags.length; i++) this.tags[i].visible = false;
    this.want = []; this.tagWant = [];
    // ek düzlemi kameraya yapıştır
    for (const m of [this.insertBase, this.insertGlow]) {
      if (!m.visible) continue;
      const dist = 0.6, hgt = 2 * dist * Math.tan((cam.fov * Math.PI) / 360), wid = hgt * cam.aspect;
      m.quaternion.copy(cam.quaternion); m.position.copy(cam.position).add(new THREE.Vector3(0, 0, -dist).applyQuaternion(cam.quaternion)); m.scale.set(wid, hgt, 1);
    }
  }
}

// ---------------------------------------------------------------- kamera
export type Key = { f: number; p: V3; l: V3; fov?: number; roll?: number; cut?: boolean };
/** anahtarlar arası smootherstep; cut:true → o anahtar bir sert kesme; her bekleme sürünür */
export const camAt = (keys: Key[], f: number) => {
  let i = 0; while (i < keys.length - 1 && f >= keys[i + 1].f) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  if (a === b || b.cut) {
    const c = clamp01((f - a.f) / 90) * 0.03;
    const dir = [a.l[0] - a.p[0], a.l[1] - a.p[1], a.l[2] - a.p[2]];
    return { p: [a.p[0] + dir[0] * c, a.p[1] + dir[1] * c, a.p[2] + dir[2] * c] as V3, l: a.l, fov: a.fov ?? 40, roll: a.roll ?? 0 };
  }
  const t = smooth((f - a.f) / Math.max(1, b.f - a.f)), L = (x: V3, y: V3): V3 => [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)];
  return { p: L(a.p, b.p), l: L(a.l, b.l), fov: lerp(a.fov ?? 40, b.fov ?? 40, t), roll: lerp(a.roll ?? 0, b.roll ?? 0, t) };
};

// ---------------------------------------------------------------- sahne kabuğu
export type Ctx = {
  w: Station; f: number; t: number; beats: number[]; data: Record<string, unknown>;
  camera: (keys: Key[]) => void;
  dof: (cInf: number, focus?: V3) => void;
};
type SceneFn = (c: Ctx) => void;
const GRADE_NIGHT = {
  ky: [0, 0.075, 0.23, 0.5, 0.77, 0.92, 1], sat: [1.0, 1.1, 1.15] as [number, number, number],
  tintS: [0.035, -0.012] as [number, number], tintM: [0.012, 0] as [number, number], tintH: [0, 0.006] as [number, number], vig: [0.3, 0.38] as [number, number],
};
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.55, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass, set = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => set(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};
const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const Inner: React.FC<{ fn: SceneFn; data: Record<string, unknown> }> = ({ fn, data }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new Station(), []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera), lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }), bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), grade: new GradeEffect(GRADE_NIGHT, 1),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={4}>
      {[<primitive key="ink" object={fx.ink} dispose={null} />, <primitive key="pre" object={fx.lens.pre} dispose={null} />, <primitive key="lens" object={fx.lens.main} dispose={null} />,
        <primitive key="bloom" object={fx.bloom} dispose={null} />, <primitive key="tone" object={fx.tone} dispose={null} />, <primitive key="grade" object={fx.grade} dispose={null} />]}
    </EffectComposer>
  ), [fx]);
  const cam = camera as THREE.PerspectiveCamera;
  const dofState = { cInf: 0, focus: undefined as V3 | undefined };
  let look: V3 = [0, 1.5, 0];
  const ctx: Ctx = {
    w: world, f, t: f / FPS, beats: ((data.beats as number[]) ?? []), data,
    camera: (keys) => {
      const c = camAt(keys, f); look = c.l;
      cam.position.set(...c.p); cam.fov = c.fov; cam.up.set(Math.sin((c.roll * Math.PI) / 180), Math.cos((c.roll * Math.PI) / 180), 0);
      cam.lookAt(...c.l); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    },
    dof: (cInf, focus) => { dofState.cInf = cInf; dofState.focus = focus; },
  };
  fn(ctx);
  // ay ışığı: bakış noktasına bağlı, gölge kutusu odağa sığar
  const dist = cam.position.distanceTo(new THREE.Vector3(...look)), Rr = THREE.MathUtils.clamp(dist * 1.2 + 6, 10, 55);
  world.sun.position.set(look[0] - 22, look[1] + 45, look[2] - 28); world.sun.target.position.set(...look);
  const sc = world.sun.shadow.camera; sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 5; sc.far = 160; sc.updateProjectionMatrix();
  world.finish(cam, f);
  noInkFallback(world.root);
  cam.getWorldDirection(fwd); fpt.set(...(dofState.focus ?? look));
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd)); fx.lens.cInf = dofState.cInf;
  return (<><primitive object={world.root} dispose={null} />{post}</>);
};

export const defineScene = (fn: SceneFn) => ({ data }: { data: Record<string, unknown> }) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#05060f" }}>
      <ThreeCanvas width={width} height={height} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance" }} camera={{ fov: 40, near: 0.1, far: 900 }}>
        <Inner fn={fn} data={data} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export { FLOOR, Pen, bodyFront };
