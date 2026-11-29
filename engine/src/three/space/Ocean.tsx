// Kıyı şehri su baskını (TEMSİLİ): çok dalgalı okyanus yüzeyi + ilerleyen su cephesi (surge), sığ suda köpük, kıyı duvarı.
// Gerçek dalga yüksekliği/süresi iddiası yoktur; yükseklikler anlatım amaçlı, ölçek dışıdır. Tamamı kare tabanlı shader.
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {num, NumKey, V3} from '../core/math';

export type OceanProps = {
	/** taban su seviyesi (m), cadde = 0 */
	level?: number | NumKey[];
	/** dalga genliği çarpanı (m) */
	amp?: number | NumKey[];
	/** su cephesinin ilerlemesi: seviye artışı (m) ve cephenin z konumu (kıyıdan şehre doğru azalır) */
	surge?: number | NumKey[];
	front?: number | NumKey[];
	/** kıyı duvarının z konumu; z > quay deniz, z < quay karadır */
	quay?: number;
	half?: number;
	sunDir?: V3;
	sky?: string;
	deep?: string;
	fogColor?: string;
	fogFar?: number;
	size?: number;
};

const vert = /* glsl */ `
uniform float uT; uniform float uAmp; uniform float uLevel; uniform float uSurge; uniform float uFront; uniform float uQuay; uniform float uHalf;
varying vec3 vW; varying vec2 vSlope; varying float vDepth; varying float vCrest; varying float vFront;
const int N = 5;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float x = wp.x; float z = wp.z;
  float inland = (z < uQuay && abs(x) < uHalf) ? 1.0 : 0.0;
  float gy = inland > 0.5 ? 0.0 : -40.0;
  float prof = smoothstep(uFront - 4.0, uFront + 30.0, z);
  float bump = uSurge * 0.55 * exp(-pow((z - uFront - 7.0) / 9.0, 2.0)) * inland;
  float wl = uLevel + uSurge * prof + bump;
  float dep = wl - gy;
  float k_[N]; float a_[N]; float ph_[N]; float w_[N];
  k_[0]=0.075; a_[0]=1.0;  ph_[0]=0.35;
  k_[1]=0.115; a_[1]=0.62; ph_[1]=1.25;
  k_[2]=0.165; a_[2]=0.38; ph_[2]=-0.55;
  k_[3]=0.245; a_[3]=0.22; ph_[3]=2.3;
  k_[4]=0.36;  a_[4]=0.12; ph_[4]=-1.7;
  float y = 0.0; float dx = 0.0; float dz = 0.0; float crest = 0.0;
  float mask = smoothstep(0.0, 3.0, dep);
  for (int i = 0; i < N; i++) {
    float k = k_[i]; vec2 d = vec2(cos(ph_[i]), sin(ph_[i]));
    float w = sqrt(9.81 * k);
    float p = k * dot(d, vec2(x, z)) - w * uT;
    float A = uAmp * a_[i] * mask;
    y += A * sin(p); dx += A * k * d.x * cos(p); dz += A * k * d.y * cos(p);
    crest += A * (0.5 + 0.5 * sin(p));
  }
  float wy = wl + y;
  if (dep < 0.0) wy = gy - 0.6;
  vW = vec3(x, wy, z);
  vSlope = vec2(dx, dz);
  vDepth = dep + y;
  vCrest = crest / max(0.001, uAmp * 2.34 * max(mask, 0.001));
  vFront = exp(-pow((z - uFront - 3.0) / 11.0, 2.0)) * inland;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const frag = /* glsl */ `
uniform float uT; uniform float uQuay; uniform vec3 uSky; uniform vec3 uDeep; uniform vec3 uSun; uniform vec3 uFog; uniform float uFogFar;
varying vec3 vW; varying vec2 vSlope; varying float vDepth; varying float vCrest; varying float vFront;
float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 q = vW.xz;
  // ince dalgacıklar
  float r1 = vn(q * 0.55 + vec2(uT * 0.9, uT * 0.4)); float r2 = vn(q * 1.3 - vec2(uT * 0.6, uT * 0.8));
  vec3 N = normalize(vec3(-vSlope.x + (r1 - 0.5) * 0.07, 1.0, -vSlope.y + (r2 - 0.5) * 0.07));
  vec3 V = normalize(cameraPosition - vW);
  float F = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 4.5);
  vec3 R = reflect(-V, N);
  vec3 skyC = mix(uSky * 0.55, uSky * 1.25, smoothstep(0.0, 0.55, R.y));
  float glow = pow(max(dot(R, normalize(uSun)), 0.0), 7.0);
  vec3 sunC = vec3(1.0, 0.82, 0.55);
  skyC += sunC * pow(max(dot(R, normalize(uSun)), 0.0), 16.0) * 0.22 + sunC * pow(max(dot(R, normalize(uSun)), 0.0), 260.0) * 2.4;
  bool inland = vW.z < uQuay;
  vec3 shallow = inland ? vec3(0.17, 0.16, 0.12) : vec3(0.05, 0.22, 0.27);
  float dd = clamp(vDepth / 6.0, 0.0, 1.0);
  vec3 body = mix(shallow, uDeep, dd);
  vec3 col = mix(body, skyC, F);
  // köpük: dalga tepeleri, su cephesi, sığ kenar
  float n = vn(q * 0.9 + vec2(uT * 0.5, -uT * 0.3)) * 0.6 + vn(q * 2.6 + vec2(-uT, uT * 0.4)) * 0.4;
  float foam = smoothstep(0.84, 1.0, vCrest + (n - 0.5) * 0.3);
  foam += vFront * smoothstep(0.35, 0.9, n + 0.35) * 1.1;
  foam += smoothstep(1.1, 0.0, vDepth) * smoothstep(0.25, 0.85, n + 0.15) * (inland ? 1.0 : 0.0);
  foam = clamp(foam, 0.0, 1.0);
  col = mix(col, vec3(0.86, 0.9, 0.93) * (0.35 + 0.9 * (0.4 + 0.6 * max(N.y, 0.0))) , foam * 0.88);
  float alpha = clamp(0.5 + vDepth * 0.35, 0.5, 0.97);
  alpha = max(alpha, foam);
  float dist = length(cameraPosition - vW);
  float f = clamp(dist / uFogFar, 0.0, 1.0); f = f * f;
  col = mix(col, uFog, f);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const Ocean: React.FC<OceanProps> = ({level = -2, amp = 0.4, surge = 0, front = 120, quay = 250, half = 250, sunDir = [0.2, 0.35, -1], sky = '#1d2b4d', deep = '#06202e', fogColor = '#0a1226', fogFar = 1400, size = 3200}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: vert,
				fragmentShader: frag,
				transparent: true,
				depthWrite: true,
				polygonOffset: true,
				polygonOffsetFactor: -1,
				polygonOffsetUnits: -2,
				uniforms: {
					uT: {value: 0},
					uAmp: {value: 0.4},
					uLevel: {value: -2},
					uSurge: {value: 0},
					uFront: {value: 100},
					uQuay: {value: 250},
					uHalf: {value: 250},
					uSky: {value: new THREE.Color()},
					uDeep: {value: new THREE.Color()},
					uSun: {value: new THREE.Vector3()},
					uFog: {value: new THREE.Color()},
					uFogFar: {value: 1400},
				},
			}),
		[],
	);
	const u = mat.uniforms;
	u.uT.value = frame / fps;
	u.uAmp.value = num(frame, amp, 0.4);
	u.uLevel.value = num(frame, level, -2);
	u.uSurge.value = num(frame, surge, 0);
	u.uFront.value = num(frame, front, 120);
	u.uQuay.value = quay;
	u.uHalf.value = half;
	u.uSky.value.set(sky);
	u.uDeep.value.set(deep);
	u.uSun.value.set(sunDir[0], sunDir[1], sunDir[2]);
	u.uFog.value.set(fogColor);
	u.uFogFar.value = fogFar;
	const wall = useMemo(() => new THREE.MeshStandardMaterial({color: '#2b303a', roughness: 0.9, metalness: 0.1}), []);
	return (
		<group>
			<mesh material={mat} position={[0, 0, quay + size * 0.28]} rotation={[-Math.PI / 2, 0, 0]} frustumCulled={false} renderOrder={6}>
				<planeGeometry args={[size, size, 360, 360]} />
			</mesh>
			{/* kıyı duvarı + iki yan duvar */}
			<mesh material={wall} position={[0, -6, quay + 0.6]}>
				<boxGeometry args={[half * 2 + 4, 12, 1.2]} />
			</mesh>
			<mesh material={wall} position={[half + 0.6, -6, 0]}>
				<boxGeometry args={[1.2, 12, quay * 2]} />
			</mesh>
			<mesh material={wall} position={[-half - 0.6, -6, 0]}>
				<boxGeometry args={[1.2, 12, quay * 2]} />
			</mesh>
		</group>
	);
};
