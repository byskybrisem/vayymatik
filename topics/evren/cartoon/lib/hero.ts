// The hero: loads the sculpted parts (public/hero.bin, made by sculpt/sculpt.py), builds a jointed rig with two-bone IK,
// blinking lids, moving eyes, brows and a smile morph. Metres, feet at y=0, faces +Z. His left side is +X.
import * as THREE from "three";
import { staticFile } from "remotion";
import { HAIR_ENV, noiseTex } from "./noise";
import { lacquer, mesh, neon, pbr, rbox, rnd, smooth } from "./mat";

type PartMeta = { n: number; scale: number; pos: number[]; nor: number[]; col: number[]; idx: number[]; smile?: number[] };
export type HeroData = { parts: Record<string, THREE.BufferGeometry>; eye: number[] };
export const loadHero = async (): Promise<HeroData> => {
  const [j, b] = await Promise.all([fetch(staticFile("vayy-topic/hero.json")).then((r) => r.json()), fetch(staticFile("vayy-topic/hero.bin")).then((r) => r.arrayBuffer())]);
  const parts: Record<string, THREE.BufferGeometry> = {};
  for (const [k, m] of Object.entries(j.parts as Record<string, PartMeta>)) {
    const g = new THREE.BufferGeometry(), P = new Int16Array(b, m.pos[0], m.pos[1]), v = new Float32Array(P.length), c8 = new Uint8Array(b, m.col[0], m.col[1]), c = new Float32Array(c8.length);
    for (let i = 0; i < v.length; i++) { v[i] = (P[i] * m.scale) / 32767; const q = c8[i] / 255; c[i] = q * q; }
    g.setAttribute("position", new THREE.BufferAttribute(v, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(b, m.nor[0], m.nor[1]), 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, m.idx[0], m.idx[1]), 1));
    if (m.smile) { const S = new Int16Array(b, m.smile[0], m.smile[1]), s = new Float32Array(S.length); for (let i = 0; i < s.length; i++) s[i] = (S[i] * 0.08) / 32767; g.morphAttributes.position = [new THREE.BufferAttribute(s, 3)]; g.morphTargetsRelative = true; }
    parts[k] = g;
  }
  return { parts, eye: j.eye };
};

// ---- materials: skin with pore micro-relief, warm subsurface wrap and grazing fuzz; hair with anisotropic-like sheen; pebbled leather ----
const NOISE = /* glsl */ `uniform highp sampler3D uNoise;
vec4 nz(vec3 p){return texture(uNoise,p/32.);}`; // baked value noise: x = height, yzw = gradient (32-cell tile)
const patch = (m: THREE.MeshStandardMaterial, o: { bump: number; freq: number; freq2?: number; fuzz?: string; wrap?: string; roughVar?: number }) => {
  m.vertexColors = true; m.color.set("#fff");
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseTex() }; s.uniforms.uFuzz = { value: new THREE.Color(o.fuzz ?? "#000") }; s.uniforms.uWrap = { value: new THREE.Color(o.wrap ?? "#000") };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vObj;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vObj; uniform vec3 uFuzz; uniform vec3 uWrap;${NOISE}
`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ float px=length(fwidth(vObj)); float fade=1.-smoothstep(.25,.9,px*${(o.freq2 ?? o.freq).toFixed(1)}); if(fade>.01){ vec3 g=(nz(vObj*${o.freq.toFixed(1)}).yzw-.5)*${(4 * 0.35 * o.freq / (o.freq2 ?? o.freq)).toFixed(3)}${o.freq2 ? `+(nz(vObj*${o.freq2.toFixed(1)}).yzw-.5)*.7` : ""}; vec3 gv=normalMatrixF*g; normal=normalize(normal-${o.bump.toFixed(3)}*fade*(gv-normal*dot(gv,normal))); } }`)
      .replace("varying vec3 vObj;", "varying vec3 vObj; uniform mat3 normalMatrixF;")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+${(o.roughVar ?? 0).toFixed(2)}*(nz(vObj*${(o.freq * 0.13).toFixed(1)}).x-.5),.08,1.);\n${o.wrap ? "float hairy=1.-smoothstep(.035,.16,dot(vColor.rgb,vec3(.333))); roughnessFactor=mix(roughnessFactor,.96,hairy);" : ""}`)
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\n${o.wrap ? "material.specularF90*=1.-.85*hairy; material.specularColor*=1.-.7*hairy;" : ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n{ float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); totalEmissiveRadiance+=uFuzz*fr*diffuseColor.rgb; }`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float nl=dot(normal,directionalLights[0].direction); float w=saturate((nl+.42)/1.42)-saturate(nl); reflectedLight.directDiffuse+=uWrap*w*directionalLights[0].color*diffuseColor.rgb*.32; }
#endif`);
    s.uniforms.normalMatrixF = { value: new THREE.Matrix3() }; m.userData.u = s.uniforms;
  };
  m.customProgramCacheKey = () => JSON.stringify(o); return m;
};
/** strands: the ambient (soft-box) part is evaluated per vertex, a strand is only a few pixels wide; lights and shadows stay per pixel */
const strandMat = (spec: string, shin: number, rim: number) => {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, specular: spec, shininess: shin }); m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, HAIR_ENV);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vEnv; uniform vec3 hAmb,hGround,hKey,hRimA,hRimB; uniform float hK;")
      .replace("#include <project_vertex>", `#include <project_vertex>
{ vec3 n=normalize(mat3(modelMatrix)*objectNormal); vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz; vec3 e=normalize(cameraPosition-wp);
vec3 kd=normalize(vec3(-6.,7.,8.)), ra=normalize(vec3(-10.,3.,-7.)), rb=normalize(vec3(10.,3.,-7.));
vec3 d=mix(hGround,hAmb,smoothstep(-.6,.8,n.y))+hKey*(.09*max(dot(n,kd),0.)+.03*max(dot(n,normalize(vec3(9.,3.,6.))),0.))+hRimA*.06*max(dot(n,ra)*.8+.2,0.)+hRimB*.06*max(dot(n,rb)*.8+.2,0.);
vec3 sp=hKey*.10*pow(max(dot(n,normalize(kd+e)),0.),14.)+(hRimA*pow(max(dot(n,normalize(ra+e)),0.),9.)+hRimB*pow(max(dot(n,normalize(rb+e)),0.),9.))*.14+hAmb*.25*pow(1.-max(dot(n,e),0.),3.);
vEnv=hK*(d*color.rgb+sp*${rim.toFixed(3)}*(.35+.65*clamp(dot(color.rgb,vec3(30.)),0.,1.))); }`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vEnv;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vEnv;");
  }; m.customProgramCacheKey = () => "strand" + spec + shin + rim; return m;
};
/** flat rounded rectangle with 0..1 UVs (phone display) */
export const roundRect = (w: number, h: number, r: number) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, 1.5 * Math.PI, false); const g = new THREE.ShapeGeometry(s, 16), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; };
export type HandShape = "handHold" | "handOpen" | "handRelax" | "handPoint";
export type ArmPose = { to: THREE.Vector3Tuple; elbow: THREE.Vector3Tuple; /** hand direction: finger dir + palm normal, body space */ fingers: THREE.Vector3Tuple; palm: THREE.Vector3Tuple; shape: HandShape };
export type LegPose = { foot: THREE.Vector3Tuple; yaw?: number; pitch?: number; knee?: THREE.Vector3Tuple };
export type Pose = { hip?: THREE.Vector3Tuple; hipRot?: THREE.Vector3Tuple; spine?: THREE.Vector3Tuple; neck?: THREE.Vector3Tuple; armR: ArmPose; armL: ArmPose; legR?: LegPose; legL?: LegPose; look?: [number, number]; blink?: number; smile?: number; brow?: number; squint?: number };

const HS = 0.405; // head units -> metres
const L1 = 0.235, L2 = 0.205 + 0.012, T1 = 0.335, T2 = 0.285, FOOT = 0.085, HIPY = T1 + T2 + FOOT - 0.012;
const v = (a: THREE.Vector3Tuple) => new THREE.Vector3(...a);
const basis = (o: THREE.Object3D, down: THREE.Vector3, front: THREE.Vector3) => { const y = down.clone().normalize().negate(), x = new THREE.Vector3().crossVectors(y, front).normalize(), z = new THREE.Vector3().crossVectors(x, y); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };

export class Hero {
  root = new THREE.Group(); hips = new THREE.Group(); spine = new THREE.Group(); neck = new THREE.Group(); head = new THREE.Group();
  phone: THREE.Group; screen: THREE.Mesh; private eyes: THREE.Object3D[] = []; private lids: THREE.Object3D[] = []; private brows: THREE.Mesh[] = []; private morphs: THREE.Mesh[] = [];
  private fur: THREE.Mesh[] = []; private limb: Record<string, THREE.Object3D> = {}; private hands: Record<string, Record<HandShape, THREE.Mesh>> = {}; private mats: THREE.MeshStandardMaterial[] = []; screenMat: THREE.MeshBasicMaterial;
  constructor(d: HeroData, o: { screenTex?: THREE.Texture } = {}) {
    const g = d.parts, reg = (m: THREE.MeshStandardMaterial) => { this.mats.push(m); return m; };
    const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p);
    const skin = reg(patch(phys({ roughness: 0.44 }), { bump: 0.16, freq: 95, freq2: 210, fuzz: "#b0785a", wrap: "#c8452a", roughVar: 0.22 }));
    const handSkin = reg(patch(phys({ roughness: 0.5 }), { bump: 0.14, freq: 260, freq2: 620, fuzz: "#b0785a", wrap: "#c8452a", roughVar: 0.2 }));
    const hair = strandMat("#2a211c", 20, 0.17), stubble = strandMat("#0b0908", 14, 0.05);
    const leather = reg(patch(phys({ roughness: 0.42 }), { bump: 0.42, freq: 210, freq2: 520, fuzz: "#403a30", roughVar: 0.25 }));
    const black = reg(patch(phys({ roughness: 0.29 }), { bump: 0.40, freq: 200, freq2: 480, fuzz: "#30343f", roughVar: 0.25 }));
    const cloth = reg(patch(phys({ roughness: 0.86 }), { bump: 0.30, freq: 420, freq2: 900, fuzz: "#6a7090" }));
    const shoe = reg(patch(phys({ roughness: 0.5 }), { bump: 0.12, freq: 300 }));
    const M = (k: string, m: THREE.Material) => { const q = new THREE.Mesh(g[k], m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; if (["beard", "fade", "lash", "browL", "browR", "zip"].includes(k)) q.castShadow = false; if (k === "beard" || k === "fade" ) this.fur.push(q); if (g[k].morphAttributes.position) { q.morphTargetInfluences = [0]; this.morphs.push(q); } return q; };
    // head
    const H = this.head; H.scale.setScalar(HS); H.position.set(0, 0.80 * HS - 0.075, 0.10 * HS - 0.012);
    H.add(M("head", skin), M("beard", stubble), M("fade", stubble), M("scalp", stubble), M("curls", hair), M("lash", stubble)); H.children.forEach((q, i) => (q.renderOrder = i ? -2 : 0));
    for (const k of ["browL", "browR"]) { const b = M(k, stubble); b.renderOrder = -2; this.brows.push(b); H.add(b); }
    const eyeM = phys({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, vertexColors: true, envMapIntensity: 1.1 }); const [EX, EY, EZ, ER] = d.eye;
    const lidGeo = new THREE.SphereGeometry(ER + 0.0075, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.42); const lc = new Float32Array(lidGeo.attributes.position.count * 3), sc = new THREE.Color("#a96f50"); for (let i = 0; i < lc.length; i += 3) lc.set([sc.r, sc.g, sc.b], i); lidGeo.setAttribute("color", new THREE.BufferAttribute(lc, 3));
    for (const s of [1, -1]) { const e = new THREE.Mesh(g.eye, eyeM); e.position.set(EX * s, EY, EZ); e.receiveShadow = true; H.add(e); this.eyes.push(e); const l = new THREE.Mesh(lidGeo, skin); l.position.copy(e.position); l.receiveShadow = true; H.add(l); this.lids.push(l); }
    // earbud
    const bud = new THREE.Group(), w = lacquer("#f7f7f8", { rough: 0.25 }); bud.add(mesh(new THREE.SphereGeometry(0.030, 24, 16), w, [0, 0, 0]), mesh(new THREE.CapsuleGeometry(0.0135, 0.085, 8, 16), w, [0.012, -0.052, 0.016], [0.22, 0, 0.12]));
    for (const s of [1, -1]) { const b = bud.clone(); b.position.set(0.412 * s, -0.028, 0.004); if (s < 0) b.scale.x = -1; H.add(b); }
    // body
    this.root.add(this.hips); this.hips.add(M("hips", cloth), this.spine); this.spine.position.y = 0.055; this.spine.add(M("jacket", leather), M("collar", leather), M("shirt", cloth), M("zip", pbr("#6d717c", { metal: 1, rough: 0.35 })), this.neck); this.neck.position.set(0, 0.505, -0.012); this.neck.add(H);
    for (const s of ["R", "L"] as const) {
      const k = s === "L" ? 1 : -1; const ua = new THREE.Group(), fa = new THREE.Group(), ha = new THREE.Group(), th = new THREE.Group(), sh = new THREE.Group(), ft = new THREE.Group();
      ua.add(M("upperarm", black)); fa.add(M("forearm", black)); th.add(M("thigh", cloth)); sh.add(M("shin", cloth)); ft.add(M("shoe", shoe)); this.hands[s] = {} as never;
      for (const h of ["handHold", "handOpen", "handRelax", "handPoint"] as HandShape[]) { const q = M(h, handSkin); q.scale.set(s === "R" ? 0.98 : -0.98, 0.98, 0.98); q.visible = false; ha.add(q); this.hands[s][h] = q; }
      this.spine.add(ua, fa, ha); this.root.add(th, sh, ft); Object.assign(this.limb, { ["ua" + s]: ua, ["fa" + s]: fa, ["ha" + s]: ha, ["th" + s]: th, ["sh" + s]: sh, ["ft" + s]: ft }); ua.position.set(0.200 * k, 0.395, -0.005);
    }
    // phone (child of the right hand by default)
    this.phone = new THREE.Group(); this.screenMat = o.screenTex ? new THREE.MeshBasicMaterial({ map: o.screenTex }) : neon("#7fd4ff", 1.6);
    const metal = pbr("#3a3d48", { metal: 1, rough: 0.28 }); this.phone.add(mesh(rbox(0.084, 0.172, 0.0095, 0.0046, 4), metal)); this.screen = mesh(rbox(0.078, 0.166, 0.002, 0.001, 2), this.screenMat, [0, 0, 0.0046], [0, 0, 0], false);
    if (o.screenTex) this.screen = mesh(roundRect(0.078, 0.166, 0.0085), this.screenMat, [0, 0, 0.0052], [0, 0, 0], false); this.phone.add(this.screen);
    const cam = mesh(rbox(0.036, 0.036, 0.004, 0.002, 3), lacquer("#2b2e38"), [0.019, 0.060, -0.0058]); this.phone.add(cam); for (const [x, y] of [[0.028, 0.069], [0.028, 0.051], [0.011, 0.060]]) this.phone.add(mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.004, 24), lacquer("#07080c", { rough: 0.05 }), [x, y, -0.0085], [Math.PI / 2, 0, 0]));
    this.phone.scale.setScalar(1.12); this.phone.position.set(0.004, -0.135, 0.0275); this.phone.rotation.set(-0.13, 0, 0.04); this.limb.haR.add(this.phone);
  }
  private ik(a: THREE.Object3D, b: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3, l1: number, l2: number, front: number) {
    const d = to.clone().sub(from); let L = d.length(); const mx = (l1 + l2) * 0.999; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } const u = d.clone().normalize(), c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), h = l1 * Math.sqrt(Math.max(0, 1 - c * c));
    const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize(), mid = from.clone().addScaledVector(u, l1 * c).addScaledVector(p, h), end = from.clone().add(d);
    a.position.copy(from); b.position.copy(mid); basis(a, mid.clone().sub(from), p.clone().multiplyScalar(front)); basis(b, end.clone().sub(mid), p.clone().multiplyScalar(front)); return end;
  }
  set(p: Pose) {
    const hp = p.hip ?? [0, 0, 0]; this.hips.position.set(hp[0], HIPY + hp[1], hp[2]); this.hips.rotation.set(...(p.hipRot ?? [0, 0, 0])); this.spine.rotation.set(...(p.spine ?? [0, 0, 0])); this.neck.rotation.set(...(p.neck ?? [0, 0, 0])); this.root.updateMatrixWorld(true);
    for (const s of ["R", "L"] as const) {
      const k = s === "L" ? 1 : -1, a = s === "L" ? p.armL : p.armR, sh = new THREE.Vector3(0.200 * k, 0.395, -0.005), end = this.ik(this.limb["ua" + s], this.limb["fa" + s], sh, v(a.to), v(a.elbow), L1, L2, -1), ha = this.limb["ha" + s];
      ha.position.copy(end); basis(ha, v(a.fingers), v(a.palm)); for (const [n, q] of Object.entries(this.hands[s])) q.visible = n === a.shape; if (s === "R") this.phone.visible = a.shape === "handHold";
      const l = (s === "L" ? p.legL : p.legR) ?? { foot: [0.095 * k, 0, 0] as THREE.Vector3Tuple }; const hj = new THREE.Vector3(0.092 * k, -0.01, 0).applyMatrix4(this.hips.matrix), an = new THREE.Vector3(l.foot[0], l.foot[1] + FOOT, l.foot[2]);
      const e = this.ik(this.limb["th" + s], this.limb["sh" + s], hj, an, v(l.knee ?? [0.12 * k, 0, 1]), T1, T2, 1), ft = this.limb["ft" + s]; ft.position.copy(e); ft.rotation.set(l.pitch ?? 0, l.yaw ?? 0.16 * k, 0, "YXZ");
    }
    const [lx, ly] = p.look ?? [0, 0]; for (const e of this.eyes) e.rotation.set(-ly, lx, 0);
    const bl = Math.max(p.blink ?? 0, 0), sq = p.squint ?? 0; for (const l of this.lids) l.rotation.x = -0.32 + sq * 0.35 - ly * 0.35 + bl * (1.30 - sq * 0.35 + ly * 0.35);
    const br = p.brow ?? 0; this.brows.forEach((b, i) => { b.position.set(0, br * 0.028, br * 0.004); b.rotation.z = (i ? -1 : 1) * br * 0.02; }); for (const m of this.morphs) m.morphTargetInfluences![0] = p.smile ?? 0;
  }
  /** strand density for wide shots (strands are stored in random order, the skin tint carries the rest) */
  density(k: number) { for (const q of this.fur) q.geometry.setDrawRange(0, Math.floor((q.geometry.index!.count / 36) * k) * 36); }
  /** call once per frame after set(): feeds the bump shader */
  sync(cam: THREE.Camera) { this.root.updateMatrixWorld(true); this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).userData.u !== undefined || m.isMesh && this.mats.includes(m.material as never)) m.onBeforeRender = (_r, _s, c, _g, mat) => { const u = (mat as THREE.Material).userData.u; if (u) { u.normalMatrixF.value.copy(m.normalMatrix); (mat as THREE.ShaderMaterial).uniformsNeedUpdate = true; } }; }); void cam; }
}
/** natural blinking: 1 = shut. ~every 2.7 s, 0.18 s long; `t` seconds */
export const blink = (t: number, seed = 1) => { let b = 0; for (let i = 0; i < 14; i++) { const c = i * 2.7 + 0.5 + 1.5 * rnd(seed, i), d = Math.abs(t - c) / 0.10; if (d < 1) b = Math.max(b, smooth(1 - d)); } return b; };
export const armRest = (s: 1 | -1, sway = 0): ArmPose => ({ to: [0.262 * s, -0.035, 0.045 + sway], elbow: [0.5 * s, 0, -1], fingers: [0.05 * s, -1, 0.10], palm: [-1 * s, 0, 0.25], shape: "handRelax" });
export const armPhone: ArmPose = { to: [-0.075, 0.245, 0.285], elbow: [-0.7, -1, -0.2], fingers: [0.42, 0.9, 0.12], palm: [0.12, 0.28, -1], shape: "handHold" };
