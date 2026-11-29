// Gezegen: Dünya (NASA Blue Marble, kamu malı) · Ay · Satürn (halkalı). Kare tabanlı, deterministik (useFrame yok).
// Aydınlatma shader içinde: gece/gündüz terminatörü, Satürn'ün halkalarının gezegene gölgesi, gezegenin halkalara gölgesi,
// halkaların iki yüzünün farklı aydınlanması (ışık geçirgenliği) ve atmosfer parıltısı.
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {num, NumKey, V3} from '../core/math';
import {useEarthTextureShared} from './earthTex';
import {cloudTexture, moonTexture, RING_IN, RING_OUT, ringTexture, saturnTexture} from './proc';

export type PlanetBody = 'saturn' | 'earth' | 'moon';

export type PlanetProps = {
	body: PlanetBody;
	/** sahne birimi (1 birim = 1000 km önerilir) */
	radius?: number;
	/** dönme ekseni eğimi [x, z] radyan */
	tilt?: [number, number];
	/** ek dönüş (radyan), anahtar karelenebilir */
	spin?: number | NumKey[];
	/** sürekli dönüş (radyan/sn) */
	spinRate?: number;
	/** Güneş yönü (dünya ekseninde, güneşe doğru) */
	sun?: V3;
	rings?: boolean;
	atmo?: number | NumKey[];
	/** gölgeli tarafın taban aydınlığı */
	ambient?: number;
	/** okyanus gelgit kabarması: amp (yarıçapa oranla, ölçek dışı temsil), dir (Satürn yönü) */
	tide?: {amp: number | NumKey[]; dir: V3};
	/** şehir ışıkları (gece tarafı) 0..1 */
	lights?: number;
};

const bodyVert = /* glsl */ `
uniform float uSpin;
varying vec2 vUv; varying vec3 vPosL; varying vec3 vNrmL; varying vec3 vNv;
void main(){
  vUv = vec2(uv.x - uSpin / 6.28318530718, uv.y);
  vPosL = position; vNrmL = normalize(normal);
  vNv = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const bodyFrag = /* glsl */ `
uniform sampler2D uMap; uniform sampler2D uClouds; uniform sampler2D uRingTex;
uniform vec3 uSun; uniform float uRingOn; uniform float uRingIn; uniform float uRingOut;
uniform float uAmb; uniform float uAtmo; uniform vec3 uAtmoCol; uniform float uClouds_on; uniform float uSpin; uniform float uLights; uniform float uEarth;
varying vec2 vUv; varying vec3 vPosL; varying vec3 vNrmL; varying vec3 vNv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 N = normalize(vNrmL);
  float ndl = dot(N, normalize(uSun));
  float d = smoothstep(-0.10, 0.30, ndl);
  d = mix(d, max(ndl, 0.0), 0.45);
  float sh = 1.0;
  if (uRingOn > 0.5) {
    vec3 L = normalize(uSun);
    if (abs(L.y) > 1e-3) {
      float t = -vPosL.y / L.y;
      if (t > 0.0) {
        vec3 hp = vPosL + t * L;
        float k = (length(hp.xz) - uRingIn) / (uRingOut - uRingIn);
        if (k > 0.0 && k < 1.0) sh = 1.0 - texture2D(uRingTex, vec2(k, 0.5)).a * 0.93;
      }
    }
  }
  vec3 alb = texture2D(uMap, vUv).rgb;
  vec2 cuv = vec2(vUv.x - uSpin * 0.012, vUv.y);
  float cl = uClouds_on > 0.5 ? texture2D(uClouds, cuv).r : 0.0;
  alb = mix(alb, vec3(0.92, 0.94, 0.97), cl * 0.82);
  float lit = d * sh;
  vec3 amb = vec3(0.012, 0.018, 0.038) * (0.4 + uAmb * 6.0);
  vec3 col = alb * (amb + vec3(1.0, 0.97, 0.92) * lit * 1.35);
  if (uEarth > 0.5) {
    // gece tarafı: kara (yeşil/kahve baskın) üzerinde seyrek şehir ışıkları
    float land = step(alb.b * 1.05, alb.g + alb.r * 0.6) * (1.0 - cl);
    vec2 g = floor(vUv * vec2(900.0, 450.0));
    float on = step(0.93, h(g)) * land * step(0.1, vUv.y) * step(vUv.y, 0.82);
    col += vec3(1.0, 0.72, 0.38) * on * uLights * smoothstep(0.12, -0.22, ndl) * 1.6;
  }
  float fres = pow(1.0 - clamp(vNv.z, 0.0, 1.0), 3.0);
  col += uAtmoCol * fres * (0.12 + 0.88 * d) * uAtmo;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const atmoVert = /* glsl */ `
varying vec3 vNv; varying vec3 vNrmL;
void main(){ vNv = normalize(normalMatrix * normal); vNrmL = normalize(normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const atmoFrag = /* glsl */ `
uniform vec3 uSun; uniform vec3 uCol; uniform float uI;
varying vec3 vNv; varying vec3 vNrmL;
void main(){
  float I = pow(max(0.0, -vNv.z), 1.7);
  float day = smoothstep(-0.35, 0.45, dot(vNrmL, normalize(uSun)));
  gl_FragColor = vec4(uCol * I * (0.08 + 0.92 * day) * uI, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ringVert = /* glsl */ `
varying vec3 vPosL; varying vec3 vRingN; varying vec3 vVp;
void main(){
  vPosL = position;
  vRingN = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vVp = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const ringFrag = /* glsl */ `
uniform sampler2D uRingTex; uniform vec3 uSun; uniform float uRingIn; uniform float uRingOut; uniform float uAmb;
varying vec3 vPosL; varying vec3 vRingN; varying vec3 vVp;
void main(){
  float k = (length(vPosL.xz) - uRingIn) / (uRingOut - uRingIn);
  if (k < 0.0 || k > 1.0) discard;
  vec4 rt = texture2D(uRingTex, vec2(k, 0.5));
  vec3 L = normalize(uSun);
  float b = dot(vPosL, L);
  float dm = sqrt(max(dot(vPosL, vPosL) - b * b, 0.0));
  float sh = b < 0.0 ? smoothstep(0.965, 1.035, dm) : 1.0;
  float viewSide = sign(dot(vRingN, normalize(-vVp)));
  float sunSide = sign(L.y);
  float face = viewSide * sunSide > 0.0 ? 1.0 : 0.34;
  vec3 col = rt.rgb * (vec3(0.02, 0.025, 0.04) + vec3(1.0, 0.96, 0.9) * 1.25 * face * sh);
  float a = rt.a * (face < 1.0 ? 0.92 : 1.0);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const tideVert = /* glsl */ `
uniform vec3 uDir; uniform float uAmp;
varying vec3 vNv; varying vec3 vNrmL; varying float vC;
void main(){
  vec3 p = normalize(position);
  float c = dot(p, normalize(uDir));
  float s = 1.0 + uAmp * 0.5 * (3.0 * c * c - 1.0);
  vC = c;
  vNv = normalize(normalMatrix * normal); vNrmL = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p * s, 1.0);
}`;
const tideFrag = /* glsl */ `
uniform vec3 uSun; uniform float uAmp;
varying vec3 vNv; varying vec3 vNrmL; varying float vC;
void main(){
  float day = smoothstep(-0.2, 0.4, dot(vNrmL, normalize(uSun)));
  float fres = pow(1.0 - clamp(abs(vNv.z), 0.0, 1.0), 2.0);
  vec3 deep = vec3(0.02, 0.12, 0.28);
  vec3 col = deep * (0.25 + 1.4 * day) + vec3(0.25, 0.55, 0.9) * fres * (0.2 + 0.8 * day);
  float crest = smoothstep(0.55, 1.0, abs(vC));
  col += vec3(0.4, 0.8, 1.0) * crest * 0.35 * min(1.0, uAmp * 8.0);
  gl_FragColor = vec4(col, 0.46 + 0.4 * fres);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const v3 = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]).normalize();

export const Planet: React.FC<PlanetProps> = ({body, radius = 1, tilt = [0, 0], spin = 0, spinRate = 0, sun = [1, 0.2, 0.4], rings, atmo, ambient = 0.02, tide, lights = 0.8}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const earthTexAll = useEarthTextureShared();
	const earthTex = body === 'earth' ? earthTexAll : null;
	const withRings = body === 'saturn' && rings !== false;
	const a = num(frame, atmo, body === 'earth' ? 1 : body === 'saturn' ? 0.35 : 0);
	const sp = num(frame, spin, 0) + (spinRate * frame) / fps;

	const map = useMemo(() => (body === 'saturn' ? saturnTexture() : body === 'moon' ? moonTexture() : earthTex), [body, earthTex]);
	const bodyMat = useMemo(() => {
		const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
		white.needsUpdate = true;
		return new THREE.ShaderMaterial({
			vertexShader: bodyVert,
			fragmentShader: bodyFrag,
			uniforms: {
				uMap: {value: white},
				uClouds: {value: body === 'earth' ? cloudTexture() : white},
				uRingTex: {value: ringTexture()},
				uSun: {value: new THREE.Vector3(1, 0, 0)},
				uRingOn: {value: 0},
				uRingIn: {value: RING_IN},
				uRingOut: {value: RING_OUT},
				uAmb: {value: 0.02},
				uAtmo: {value: 0},
				uAtmoCol: {value: new THREE.Color(body === 'earth' ? '#5aa6ff' : '#e9d3a0')},
				uClouds_on: {value: body === 'earth' ? 1 : 0},
				uSpin: {value: 0},
				uLights: {value: 0},
				uEarth: {value: body === 'earth' ? 1 : 0},
			},
		});
	}, [body]);
	const u = bodyMat.uniforms;
	if (map) u.uMap.value = map;
	const sunL = useMemo(() => v3(sun), [sun[0], sun[1], sun[2]]);
	// güneş yönü, gezegenin eğimli çerçevesine çevrilir (halka düzlemi = yerel XZ)
	const q = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], 0, tilt[1])).invert(), [tilt[0], tilt[1]]);
	const sunLocal = sunL.clone().applyQuaternion(q);
	u.uSun.value.copy(sunLocal);
	u.uRingOn.value = withRings ? 1 : 0;
	u.uAmb.value = ambient;
	u.uAtmo.value = a;
	u.uSpin.value = sp;
	u.uLights.value = lights;

	const atmoMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: atmoVert,
				fragmentShader: atmoFrag,
				side: THREE.BackSide,
				transparent: true,
				depthWrite: false,
				blending: THREE.AdditiveBlending,
				uniforms: {uSun: {value: new THREE.Vector3(1, 0, 0)}, uCol: {value: new THREE.Color(body === 'earth' ? '#4a9bff' : '#f0d9a6')}, uI: {value: 1}},
			}),
		[body],
	);
	atmoMat.uniforms.uSun.value.copy(sunLocal);
	atmoMat.uniforms.uI.value = body === 'earth' ? 1.6 * a : 0.9 * a;

	const ringMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: ringVert,
				fragmentShader: ringFrag,
				side: THREE.DoubleSide,
				transparent: true,
				depthWrite: false,
				uniforms: {uRingTex: {value: ringTexture()}, uSun: {value: new THREE.Vector3(1, 0, 0)}, uRingIn: {value: RING_IN}, uRingOut: {value: RING_OUT}, uAmb: {value: 0.02}},
			}),
		[],
	);
	ringMat.uniforms.uSun.value.copy(sunLocal);
	const ringGeo = useMemo(() => {
		const g = new THREE.RingGeometry(RING_IN * 0.995, RING_OUT * 1.005, 256, 1);
		g.rotateX(-Math.PI / 2);
		return g;
	}, []);

	const tideMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: tideVert,
				fragmentShader: tideFrag,
				transparent: true,
				depthWrite: false,
				uniforms: {uSun: {value: new THREE.Vector3(1, 0, 0)}, uDir: {value: new THREE.Vector3(1, 0, 0)}, uAmp: {value: 0}},
			}),
		[],
	);
	const tideAmp = tide ? num(frame, tide.amp, 0) : 0;
	tideMat.uniforms.uSun.value.copy(sunL);
	if (tide) tideMat.uniforms.uDir.value.copy(v3(tide.dir));
	tideMat.uniforms.uAmp.value = tideAmp;

	if (body === 'earth' && !map) return null;
	return (
		<group rotation={[tilt[0], 0, tilt[1]]} scale={radius}>
			<mesh material={bodyMat}>
				<sphereGeometry args={[1, 128, 96]} />
			</mesh>
			{a > 0.001 ? (
				<mesh material={atmoMat} scale={body === 'earth' ? 1.09 : 1.05} renderOrder={2}>
					<sphereGeometry args={[1, 64, 48]} />
				</mesh>
			) : null}
			{tide ? (
				<group rotation={[-tilt[0], 0, -tilt[1]]}>
					<mesh material={tideMat} scale={1.006} renderOrder={3}>
						<sphereGeometry args={[1, 96, 72]} />
					</mesh>
				</group>
			) : null}
			{withRings ? <mesh geometry={ringGeo} material={ringMat} renderOrder={4} /> : null}
		</group>
	);
};
