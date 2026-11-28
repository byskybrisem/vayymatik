// Dünya kesiti: NASA Blue Marble (kamu malı) yüzey + kesit düzleminde katmanlı iç yapı (shader) + kutuptan kutba tünel.
// Ön yarım küre `open` (0→1) ile kayıp açılır; 0'da tam küre (spin = yüzey dönüşü, radyan). Tüm değerler kareye bağlıdır.
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useLoader} from '@react-three/fiber';
import {staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {num, NumKey} from '../core/math';

export type EarthCutProps = {
	R?: number;
	/** 0 kapalı küre → 1 ön yarım küre uzakta */
	open?: number | NumKey[];
	/** yüzey dönüşü (radyan) */
	spin?: number | NumKey[];
	/** tünelin yukarıdan aşağı açılma oranı 0..1 */
	tunnel?: number | NumKey[];
	/** yarı genişlik (R'ye oranla) */
	tunnelWidth?: number;
	/** katman vurgusu 0..1 */
	glowCrust?: number | NumKey[];
	glowMantle?: number | NumKey[];
	glowOuter?: number | NumKey[];
	glowInner?: number | NumKey[];
	/** tarama ışığı: y konumu (−1..1, R'ye oranla) ve şiddeti */
	scanY?: number | NumKey[];
	scanAmp?: number | NumKey[];
	/** çekirdek parlaması (merkezde) */
	coreHeat?: number | NumKey[];
	atmosphere?: number | NumKey[];
};

/** Suspense ile yüklenir: ThreeCanvas (Remotion) çözülene kadar kare almayı bekletir → doku ilk karede hazır. */
const useImageTexture = (url: string) => {
	const t = useLoader(THREE.TextureLoader, url);
	useMemo(() => {
		t.colorSpace = THREE.SRGBColorSpace;
		t.wrapS = THREE.RepeatWrapping;
		t.wrapT = THREE.ClampToEdgeWrapping;
		t.anisotropy = 8;
		t.needsUpdate = true;
	}, [t]);
	return t;
};

const DISC_VERT = /* glsl */ `
varying vec2 vP;
uniform float uR;
void main(){ vP = position.xy / uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

const DISC_FRAG = /* glsl */ `
uniform float uTime; uniform vec4 uGlow; uniform float uTunnel; uniform float uTW; uniform float uScanY; uniform float uScanAmp; uniform float uHeat;
varying vec2 vP;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(7.1,3.7); a*=0.5; } return s; }
void main(){
  vec2 p = vP; float r = length(p);
  if (r > 1.0) discard;
  const float rc = 0.962; const float rm = 0.546; const float ri = 0.19;
  float ang = atan(p.y, p.x);
  float n  = fbm(p*3.5 + vec2(uTime*0.05, -uTime*0.035));
  float n2 = fbm(p*9.0 + vec2(-uTime*0.03, uTime*0.02));
  // konveksiyon girdabı (manto)
  float sw = fbm(vec2(ang*1.6 + r*5.0 - uTime*0.12, r*7.0));
  vec3 crust  = mix(vec3(0.075,0.055,0.045), vec3(0.20,0.15,0.105), n2);
  vec3 mantle = mix(vec3(0.95,0.27,0.05), vec3(0.34,0.055,0.03), smoothstep(rm, rc, r)) * (0.55 + 0.7*sw);
  vec3 outerC = mix(vec3(1.00,0.70,0.16), vec3(0.95,0.40,0.07), smoothstep(ri, rm, r)) * (0.56 + 0.4*n2);
  vec3 innerC = mix(vec3(1.00,0.97,0.82), vec3(1.00,0.78,0.38), smoothstep(0.0, ri, r)) * (0.80 + 0.15*n);
  float bw = 0.006;
  vec3 col = mix(innerC, outerC, smoothstep(ri-bw, ri+bw, r));
  col = mix(col, mantle, smoothstep(rm-bw, rm+bw, r));
  col = mix(col, crust,  smoothstep(rc-bw, rc+bw, r));
  // katman sınırı çizgileri
  float ln = 0.0;
  ln += smoothstep(0.0045, 0.0, abs(r-rc)); ln += smoothstep(0.0045, 0.0, abs(r-rm)); ln += smoothstep(0.0045, 0.0, abs(r-ri));
  col += vec3(1.0,0.93,0.8) * ln * 0.30;
  // vurgular
  float gC = smoothstep(rc-bw, rc+bw, r) * uGlow.x;
  float gM = (1.0 - smoothstep(rc-bw, rc+bw, r)) * smoothstep(rm-bw, rm+bw, r) * uGlow.y;
  float gO = (1.0 - smoothstep(rm-bw, rm+bw, r)) * smoothstep(ri-bw, ri+bw, r) * uGlow.z;
  float gI = (1.0 - smoothstep(ri-bw, ri+bw, r)) * uGlow.w;
  float gl = gC + gM + gO + gI;
  col = col * (1.0 + 0.55*gl) + vec3(1.0,0.9,0.7) * gl * 0.10;
  // merkez ısısı
  col += vec3(1.0,0.75,0.35) * uHeat * smoothstep(0.55, 0.0, r) * 0.9;
  // tünel (kutuptan kutba)
  float revealed = smoothstep(1.0 - 2.0*uTunnel - 0.02, 1.0 - 2.0*uTunnel, p.y);
  float ax = abs(p.x);
  float slot = smoothstep(uTW, uTW - 0.004, ax) * revealed;
  vec3 slotCol = vec3(0.012,0.02,0.04) + vec3(0.0,0.45,0.85) * pow(max(0.0, 1.0 - ax/uTW), 5.0) * 0.16;
  float tk = abs(fract(p.y/0.04 + 0.5) - 0.5) * 0.04;
  float tick = smoothstep(0.0022, 0.0, tk) * smoothstep(uTW*0.95, uTW*0.35, ax);
  slotCol += vec3(0.10,0.72,1.0) * tick * 0.5;
  col = mix(col, slotCol, slot);
  float edge = smoothstep(0.0035, 0.0, abs(ax - uTW)) * revealed;
  col += vec3(0.25,0.88,1.0) * edge * 1.5;
  // tarama ışığı (katmanları sırayla aydınlatır)
  float sc = exp(-pow((p.y - uScanY) * 16.0, 2.0)) * uScanAmp;
  col += vec3(0.30,0.85,1.0) * sc * 0.32 * (0.4 + 0.6*smoothstep(1.0, 0.0, abs(p.x)));
  // kenar karartma + ince ışık
  col *= mix(1.0, 0.82, smoothstep(0.88, 1.0, r));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ATMO_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const ATMO_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity;
varying vec3 vN; varying vec3 vV;
void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 4.0); gl_FragColor = vec4(uColor * f * 1.1, f * uOpacity * 0.8); }`;

/** SphereGeometry kısmi küre UV'sini tam küre yatay koordinatına eşler */
const hemiGeometry = (R: number, phiStart: number) => {
	const g = new THREE.SphereGeometry(R, 96, 64, phiStart, Math.PI, 0, Math.PI);
	const uv = g.attributes.uv as THREE.BufferAttribute;
	for (let i = 0; i < uv.count; i++) uv.setX(i, (phiStart / (Math.PI * 2)) + uv.getX(i) * 0.5);
	return g;
};

export const EarthCut: React.FC<EarthCutProps> = ({R = 10, open = 0, spin = 0, tunnel = 0, tunnelWidth = 0.034, glowCrust = 0, glowMantle = 0, glowOuter = 0, glowInner = 0, scanY = 2, scanAmp = 0, coreHeat = 0, atmosphere = 1}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const tex = useImageTexture(staticFile('shared/earth_bmng_5400.jpg'));

	const frontGeo = useMemo(() => hemiGeometry(R, 0), [R]);
	const backGeo = useMemo(() => hemiGeometry(R, Math.PI), [R]);
	const surf = useMemo(() => new THREE.MeshStandardMaterial({roughness: 0.78, metalness: 0.0, color: '#ffffff'}), []);
	const inside = useMemo(() => new THREE.MeshStandardMaterial({color: '#7a2a10', emissive: '#a03a10', emissiveIntensity: 0.55, roughness: 0.9, side: THREE.BackSide}), []);
	const disc = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: DISC_VERT,
				fragmentShader: DISC_FRAG,
				uniforms: {uTime: {value: 0}, uR: {value: R}, uGlow: {value: new THREE.Vector4()}, uTunnel: {value: 0}, uTW: {value: tunnelWidth}, uScanY: {value: 2}, uScanAmp: {value: 0}, uHeat: {value: 0}},
			}),
		[R, tunnelWidth],
	);
	const atmo = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: ATMO_VERT,
				fragmentShader: ATMO_FRAG,
				uniforms: {uColor: {value: new THREE.Color('#58a8ff')}, uOpacity: {value: 1}},
				transparent: true,
				depthWrite: false,
				side: THREE.BackSide,
				blending: THREE.AdditiveBlending,
			}),
		[],
	);

	const o = num(frame, open, 0);
	const sp = num(frame, spin, 0);
	if (tex) {
		if (surf.map !== tex) {
			surf.map = tex;
			surf.needsUpdate = true;
		}
		// Türkiye ön yüzde: lon≈30° → u=0.583; ön orta u=0.25 → ofset 0.333. Doğuya dönüş: ofset azalır.
		tex.offset.x = 0.333 - sp / (Math.PI * 2);
	}
	const u = disc.uniforms;
	u.uTime.value = frame / fps;
	u.uGlow.value.set(num(frame, glowCrust, 0), num(frame, glowMantle, 0), num(frame, glowOuter, 0), num(frame, glowInner, 0));
	u.uTunnel.value = num(frame, tunnel, 0);
	u.uScanY.value = num(frame, scanY, 2);
	u.uScanAmp.value = num(frame, scanAmp, 0);
	u.uHeat.value = num(frame, coreHeat, 0);
	atmo.uniforms.uOpacity.value = num(frame, atmosphere, 1);

	// Ön yarım küre: yana ve geriye kayar
	const e = o * o * (3 - 2 * o);
	const fx = e * R * 2.7;
	const fz = e * R * 0.9;
	const fry = e * 0.55;

	return (
		<group>
			{/* arka yarım küre (kesitin arkasında) */}
			<mesh geometry={backGeo} material={surf} />
			<mesh geometry={backGeo} material={inside} scale={0.999} />
			{/* kesit yüzü */}
			<mesh position={[0, 0, 0.004]} material={disc} renderOrder={1}>
				<circleGeometry args={[R * 0.9995, 160]} />
			</mesh>
			{/* ön yarım küre */}
			<group position={[fx, 0, fz]} rotation={[0, fry, 0]} visible={o < 0.999}>
				<mesh geometry={frontGeo} material={surf} />
				<mesh geometry={frontGeo} material={inside} scale={0.999} />
			</group>
			{/* atmosfer parıltısı */}
			<mesh material={atmo} scale={1.045}>
				<sphereGeometry args={[R, 64, 48]} />
			</mesh>
		</group>
	);
};
