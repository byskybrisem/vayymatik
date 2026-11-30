// Demiryolu mühendisliği nesneleri (özgün, koddan): çelik tekerlek (konik tabanlı flanşlı profil), ray, kauçuk lastik kesiti
// (yük altında şekil değiştirir, ısı rengi), tekerlek takımı (konik profille kendini ortalama), yük treni, enerji akışı.
// Her şey useCurrentFrame ile sürülür; hız (m/s) anahtar karelerinden kare kare entegre edilir.
// Zaman anahtarları (t/from/to/dur/at/start/end/out) saniye yazılır, Python hattı kareye çevirir.
import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {num, NumKey, rng} from '../core/math';

const GAUGE = 1.435;
const RAIL_X = 0.7175;

// ---------- paylaşılan önbellekler ----------
const mats = new Map<string, THREE.MeshStandardMaterial>();
const M = (color: string, rough = 0.4, metal = 0.8, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
	const k = JSON.stringify([color, rough, metal, extra]);
	let m = mats.get(k);
	if (!m) {
		m = new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, ...extra});
		mats.set(k, m);
	}
	return m;
};
const glow = new Map<string, THREE.MeshBasicMaterial>();
const GL = (color: string, opacity = 1) => {
	const k = color + opacity;
	let m = glow.get(k);
	if (!m) {
		m = new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending});
		glow.set(k, m);
	}
	return m;
};

/** Hız anahtarlarından (m/s) kare kare toplam yol (m). */
const travelled = (frame: number, fps: number, speed: number | NumKey[] | undefined) => {
	if (typeof speed === 'number') return (speed * frame) / fps;
	let d = 0;
	for (let f = 0; f < frame; f++) d += num(f, speed, 0) / fps;
	return d;
};

// ---------- ortam haritası (metal yansımaları için) ----------
export const RailEnv: React.FC<{intensity?: number}> = ({intensity = 0.55}) => {
	const gl = useThree((s) => s.gl);
	const scene = useThree((s) => s.scene);
	// Eşzamanlı kurulum (useEffect değil): ilk karede de yansıma olsun.
	const tex = useMemo(() => {
		const pm = new THREE.PMREMGenerator(gl);
		const t = pm.fromScene(new RoomEnvironment(), 0.04).texture;
		pm.dispose();
		return t;
	}, [gl]);
	scene.environment = tex;
	(scene as unknown as {environmentIntensity: number}).environmentIntensity = intensity;
	return null;
};

// ---------- tekerlek profili ----------
type WheelDims = {R: number; W: number; taper: number};
const wheelGeos = new Map<string, {rim: THREE.BufferGeometry; web: THREE.BufferGeometry; hub: THREE.BufferGeometry; bolt: THREE.BufferGeometry}>();
const getWheelGeo = ({R, W, taper}: WheelDims) => {
	const key = `${R}|${W}|${taper}`;
	let g = wheelGeos.get(key);
	if (g) return g;
	// Lathe: (yarıçap, eksen) — eksen a=0 iç yüz (flanş tarafı) → a=W dış yüz.
	const t0 = 0.045;
	const drop = taper * (W - t0);
	const pts = [
		[R - 0.075, 0],
		[R + 0.018, 0],
		[R + 0.032, 0.012],
		[R + 0.034, 0.022],
		[R + 0.02, 0.034],
		[R + 0.004, t0],
		[R - drop, W - 0.008],
		[R - drop - 0.012, W],
		[R - 0.075, W],
		[R - 0.075, 0],
	].map(([r, a]) => new THREE.Vector2(r, a));
	const rim = new THREE.LatheGeometry(pts, 96);
	rim.rotateZ(-Math.PI / 2); // eksen → +X
	const web = new THREE.CylinderGeometry(R - 0.07, R - 0.07, 0.03, 64);
	web.rotateZ(Math.PI / 2);
	web.translate(W * 0.5, 0, 0);
	const hub = new THREE.CylinderGeometry(0.125, 0.125, W * 0.9, 40);
	hub.rotateZ(Math.PI / 2);
	hub.translate(W * 0.5, 0, 0);
	const bolt = new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10);
	bolt.rotateZ(Math.PI / 2);
	g = {rim, web, hub, bolt};
	wheelGeos.set(key, g);
	return g;
};

const WheelMesh: React.FC<{angle: number; R: number; W: number; taper: number; mirror?: boolean; worn?: number}> = ({angle, R, W, taper, mirror, worn = 0}) => {
	const g = getWheelGeo({R, W, taper});
	const steel = M('#9aa4b0', 0.34 + worn * 0.1, 0.92);
	const dark = M('#8e97a2', 0.5, 0.55);
	const hubM = M('#c2cad3', 0.38, 0.85);
	const bolts = useMemo(() => Array.from({length: 8}, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 0.075, Math.sin((i / 8) * Math.PI * 2) * 0.075] as const), []);
	return (
		<group scale={[mirror ? -1 : 1, 1, 1]} rotation={[angle, 0, 0]}>
			<mesh geometry={g.rim} material={steel} castShadow receiveShadow />
			<mesh geometry={g.web} material={dark} castShadow />
			<mesh geometry={g.hub} material={hubM} castShadow />
			{bolts.map(([y, z], i) => (
				<mesh key={i} geometry={g.bolt} material={M('#c8d0d8', 0.3, 1)} position={[W * 0.95 + 0.008, y, z]} />
			))}
		</group>
	);
};

/** Tek çelik tekerlek, rayın üstünde. contactX: ray merkezine göre tekerlek konumu. */
export const SteelWheel: React.FC<{
	R?: number;
	W?: number;
	taper?: number;
	speed?: number | NumKey[];
	a0?: number;
	railX?: number;
	contact?: boolean;
	contactSize?: number | NumKey[];
}> = ({R = 0.46, W = 0.15, taper = 0.05, speed = 8, a0 = 0.08, railX = RAIL_X, contact = false, contactSize = 1}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const ang = -travelled(frame, fps, speed) / R;
	const cy = R - taper * (a0 - 0.045);
	const cs = num(frame, contactSize, 1);
	return (
		<group position={[railX - a0, cy, 0]}>
			<WheelMesh angle={ang} R={R} W={W} taper={taper} />
			{contact ? (
				<mesh position={[a0, -cy + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, cs, 1]} material={GL('#7fe3ff', 0.95)}>
					<circleGeometry args={[0.05, 28]} />
				</mesh>
			) : null}
			{contact ? (
				<mesh position={[a0, -cy + 0.012, 0]} scale={0.022 * Math.min(1.4, cs)} material={GL('#aef0ff', 0.95)}>
					<sphereGeometry args={[1, 12, 12]} />
				</mesh>
			) : null}
		</group>
	);
};

// ---------- ray ----------
let railGeoCache: THREE.BufferGeometry | null = null;
const railGeo = (L: number) => {
	if (railGeoCache && (railGeoCache.userData.L as number) === L) return railGeoCache;
	const s = new THREE.Shape();
	// UIC60'a benzer kesit (m): baş / gövde / ayak. Üst yüzey y=0.
	s.moveTo(-0.034, 0);
	s.lineTo(0.034, 0);
	s.lineTo(0.036, -0.012);
	s.lineTo(0.03, -0.04);
	s.lineTo(0.009, -0.052);
	s.lineTo(0.009, -0.14);
	s.lineTo(0.075, -0.158);
	s.lineTo(0.075, -0.172);
	s.lineTo(-0.075, -0.172);
	s.lineTo(-0.075, -0.158);
	s.lineTo(-0.009, -0.14);
	s.lineTo(-0.009, -0.052);
	s.lineTo(-0.03, -0.04);
	s.lineTo(-0.036, -0.012);
	s.closePath();
	const g = new THREE.ExtrudeGeometry(s, {depth: L, bevelEnabled: false});
	g.translate(0, 0, -L / 2);
	g.userData.L = L;
	railGeoCache = g;
	return g;
};

let gravelTex: THREE.CanvasTexture | null = null;
const getGravel = () => {
	if (gravelTex) return gravelTex;
	const c = document.createElement('canvas');
	c.width = c.height = 512;
	const x = c.getContext('2d') as CanvasRenderingContext2D;
	x.fillStyle = '#4a4640';
	x.fillRect(0, 0, 512, 512);
	const r = rng(77);
	for (let i = 0; i < 5200; i++) {
		const v = 50 + Math.floor(r() * 80);
		x.fillStyle = `rgb(${v + 6},${v + 2},${v - 6})`;
		const s = 2 + r() * 7;
		x.beginPath();
		x.ellipse(r() * 512, r() * 512, s, s * (0.5 + r() * 0.5), r() * 3, 0, 7);
		x.fill();
	}
	const t = new THREE.CanvasTexture(c);
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
	gravelTex = t;
	return t;
};

let asphaltTex: THREE.CanvasTexture | null = null;
const getAsphalt = () => {
	if (asphaltTex) return asphaltTex;
	const c = document.createElement('canvas');
	c.width = c.height = 512;
	const x = c.getContext('2d') as CanvasRenderingContext2D;
	x.fillStyle = '#2b2d31';
	x.fillRect(0, 0, 512, 512);
	const r = rng(91);
	for (let i = 0; i < 9000; i++) {
		const v = 36 + Math.floor(r() * 50);
		x.fillStyle = `rgb(${v},${v},${v + 3})`;
		x.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
	}
	const t = new THREE.CanvasTexture(c);
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.colorSpace = THREE.SRGBColorSpace;
	asphaltTex = t;
	return t;
};

/** Zemin + traversler + raylar; zemin dokusu hıza göre kayar (kamera/tekerlek sabit kalır). */
export const RailTrack: React.FC<{
	speed?: number | NumKey[];
	length?: number;
	rails?: boolean;
	ground?: 'gravel' | 'asphalt';
	width?: number;
	center?: number;
}> = ({speed = 8, length = 60, rails = true, ground = 'gravel', width = 14, center = 0}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const d = travelled(frame, fps, speed);
	const tex = useMemo(() => {
		const base = ground === 'gravel' ? getGravel() : getAsphalt();
		const t = base.clone();
		t.needsUpdate = true;
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		return t;
	}, [ground]);
	const tile = 3; // m başına doku tekrarı
	tex.repeat.set(width / tile, length / tile);
	tex.offset.set(0, (d / tile) % 1);
	const spacing = 0.6;
	const n = Math.ceil(length / spacing);
	const sleepers = useMemo(() => Array.from({length: n}, (_, i) => i), [n]);
	const rg = railGeo(length);
	return (
		<group position={[center, 0, 0]}>
			<mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.178, 0]} receiveShadow>
				<planeGeometry args={[width, length]} />
				<meshStandardMaterial map={tex} roughness={0.95} metalness={0} />
			</mesh>
			{rails
				? sleepers.map((i) => {
						let z = ((i * spacing + d) % (n * spacing)) - (n * spacing) / 2;
						if (z > length / 2) z -= n * spacing;
						return (
							<mesh key={i} position={[0, -0.172 - 0.0, z]} receiveShadow castShadow>
								<boxGeometry args={[2.6, 0.02, 0.26]} />
								<meshStandardMaterial color="#7a766f" roughness={0.9} metalness={0} />
							</mesh>
						);
				  })
				: null}
			{rails
				? [-RAIL_X, RAIL_X].map((x) => <mesh key={x} geometry={rg} position={[x, 0, 0]} material={M('#a9b2bd', 0.28, 0.95)} castShadow receiveShadow />)
				: null}
		</group>
	);
};

// ---------- kauçuk lastik kesiti ----------
const TIRE_N = 160;
const heatColor = (h: number): [number, number, number] => {
	// koyu kauçuk → turuncu → sarı-beyaz (yalnız şematik ısı rengi)
	const c0 = [0.035, 0.035, 0.04];
	const c1 = [0.95, 0.32, 0.06];
	const c2 = [1, 0.82, 0.3];
	const k = Math.min(1, Math.max(0, h));
	if (k < 0.55) {
		const p = k / 0.55;
		return [c0[0] + (c1[0] - c0[0]) * p, c0[1] + (c1[1] - c0[1]) * p, c0[2] + (c1[2] - c0[2]) * p];
	}
	const p = (k - 0.55) / 0.45;
	return [c1[0] + (c2[0] - c1[0]) * p, c1[1] + (c2[1] - c1[1]) * p, c1[2] + (c2[2] - c1[2]) * p];
};

const RINGS: {off: number; kind: 'rubber' | 'steel' | 'bore'; w: number}[] = [
	{off: 0, kind: 'rubber', w: 1},
	{off: 0.03, kind: 'rubber', w: 1},
	{off: 0.042, kind: 'steel', w: 0.7},
	{off: 0.054, kind: 'rubber', w: 0.95},
	{off: 0.12, kind: 'rubber', w: 0.65},
	{off: -1, kind: 'bore', w: 0.35},
];

const buildTire = (R: number, ri: number, d: number, spin: number, heat: number, half: number, flexView: number) => {
	const pos: number[] = [];
	const col: number[] = [];
	const idx: number[] = [];
	const phiC = Math.acos((R - d) / R);
	const ringPts = (spec: (typeof RINGS)[number], x: number) => {
		const P: number[] = [];
		const C: number[] = [];
		for (let i = 0; i <= TIRE_N; i++) {
			const phi = -Math.PI + (i / TIRE_N) * Math.PI * 2; // 0 = en alt
			let y: number;
			let z: number;
			let h = 0;
			if (spec.kind === 'bore') {
				y = -ri * Math.cos(phi);
				z = ri * Math.sin(phi);
			} else {
				const rr = R - spec.off;
				y = -rr * Math.cos(phi);
				z = rr * Math.sin(phi);
				const flat = -(R - d) + spec.off;
				if (y < flat) y = flat;
				const e = Math.abs(Math.abs(phi) - phiC);
				z *= 1 + 0.075 * flexView * Math.exp(-(e * e) / 0.07);
			}
			// ısı: temas bölgesinde yoğun, yan duvarda içe doğru sönümlü
			h = heat * Math.exp(-(phi * phi) / 0.5) * spec.w;
			let rgb: [number, number, number];
			if (spec.kind === 'steel') rgb = [0.62 + h * 0.3, 0.66 - h * 0.1, 0.72 - h * 0.4];
			else if (spec.kind === 'bore') rgb = [0.07, 0.07, 0.08];
			else {
				const band = spec.off < 0.05 && Math.sin((phi + spin) * 26) > 0.55 ? 0.5 : 1;
				const base = heatColor(h);
				rgb = [base[0] * band, base[1] * band, base[2] * band];
			}
			P.push(x, y, z);
			C.push(rgb[0], rgb[1], rgb[2]);
		}
		return {P, C};
	};
	const strip = (a: {P: number[]; C: number[]}, b: {P: number[]; C: number[]}) => {
		const base = pos.length / 3;
		pos.push(...a.P, ...b.P);
		col.push(...a.C, ...b.C);
		const n = TIRE_N + 1;
		for (let i = 0; i < TIRE_N; i++) idx.push(base + i, base + n + i, base + i + 1, base + i + 1, base + n + i, base + n + i + 1);
	};
	const front = RINGS.map((r) => ringPts(r, half));
	const back = RINGS.map((r) => ringPts(r, -half));
	for (let i = 0; i < RINGS.length - 1; i++) {
		strip(front[i], front[i + 1]);
		strip(back[i], back[i + 1]);
	}
	strip(front[0], back[0]); // sırt (tread) yüzeyi
	strip(front[RINGS.length - 1], back[RINGS.length - 1]); // iç delik
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	g.setIndex(idx);
	g.computeVertexNormals();
	return g;
};

const heatDots = (seed: number, n: number) => {
	const r = rng(seed);
	return Array.from({length: n}, () => ({a: (r() - 0.5) * 1.3, ph: r(), sp: 0.7 + r() * 0.8, x: (r() - 0.5) * 0.2, s: 0.012 + r() * 0.016}));
};

/** Kauçuk tekerlek kesiti: load 0→1 ile ezilir, heat ile ısı rengi + yükselen ısı noktaları. */
export const RubberTire: React.FC<{
	R?: number;
	speed?: number | NumKey[];
	load?: number | NumKey[];
	heat?: number | NumKey[];
	squash?: number;
	contact?: boolean;
}> = ({R = 0.46, speed = 6, load = 1, heat = 0, squash = 0.2, contact = true}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const ang = -travelled(frame, fps, speed) / R;
	const l = num(frame, load, 1);
	const h = num(frame, heat, 0);
	const d = R * squash * l;
	const geo = useMemo(() => buildTire(R, R * 0.58, d, ang, h, 0.11, l), [R, d, ang, h, l]);
	useEffect(() => () => geo.dispose(), [geo]);
	const dots = useMemo(() => heatDots(11, 26), []);
	const phiC = Math.acos((R - d) / R);
	const patchLen = Math.max(0.02, R * Math.sin(phiC));
	return (
		<group position={[0, R - d, 0]}>
			<mesh geometry={geo} castShadow receiveShadow>
				<meshStandardMaterial vertexColors roughness={0.82} metalness={0.02} side={THREE.DoubleSide} />
			</mesh>
			<mesh rotation={[0, 0, Math.PI / 2]} material={M('#8f99a5', 0.35, 0.9)}>
				<cylinderGeometry args={[R * 0.5, R * 0.5, 0.2, 48]} />
			</mesh>
			<mesh rotation={[0, 0, Math.PI / 2]} material={M('#59616b', 0.5, 0.85)}>
				<cylinderGeometry args={[R * 0.14, R * 0.14, 0.34, 24]} />
			</mesh>
			{l > 0.03 ? (
				<mesh position={[0.115, d, 0]} rotation={[0, Math.PI / 2, 0]} material={GL('#7fe3ff', 0.75)}>
					<torusGeometry args={[R + 0.004, 0.0045, 6, 120]} />
				</mesh>
			) : null}
			{contact ? (
				<mesh position={[0, -(R - d) + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.12, patchLen, 1]} material={GL('#ff8a2a', 0.85 * Math.min(1, 0.3 + h))}>
					<circleGeometry args={[1, 40]} />
				</mesh>
			) : null}
			{h > 0.02
				? dots.map((p, i) => {
						const u = ((frame / fps) * p.sp + p.ph) % 1;
						const a = p.a * 0.8;
						const rr = R * (0.9 + u * 0.7);
						const y = -Math.cos(a) * rr * (1 - 0.3 * u) + u * 0.5;
						const z = Math.sin(a) * rr + Math.sin(u * 6 + i) * 0.04;
						return (
							<mesh key={i} position={[p.x, y, z]} scale={p.s * (1 - u) * (0.4 + h)} material={GL(u < 0.5 ? '#ff9a3a' : '#ff5a1a', Math.min(1, h) * (1 - u))}>
								<sphereGeometry args={[1, 8, 8]} />
							</mesh>
						);
				  })
				: null}
		</group>
	);
};

// ---------- konik profil: tekerlek takımı ----------
/** Yanal sapma y(ts)=A e^{-ts/tau} cos(omega ts) (başlangıç `start`); yaw = -y'/v → kendiliğinden ortalanma. */
export const WheelSet: React.FC<{
	R?: number;
	W?: number;
	taper?: number;
	a0?: number;
	v?: number;
	A?: number;
	tau?: number;
	omega?: number;
	start?: number;
	rings?: boolean;
}> = ({R = 0.46, W = 0.2, taper = 0.5, a0 = 0.11, v = 7, A = 0.045, tau = 1.6, omega = 3.2, start = 0, rings = true}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const ts = Math.max(0, (frame - start) / fps);
	const e = Math.exp(-ts / tau);
	const y = A * e * Math.cos(omega * ts);
	const dy = A * e * (-Math.cos(omega * ts) / tau - omega * Math.sin(omega * ts));
	const yaw = -dy / v;
	const ang = -((v * frame) / fps) / R;
	const t0 = 0.045;
	// sağ tekerlek sağa kayınca teması iç tarafa (büyük yarıçap) kayar
	const rR = R - taper * (a0 - y - t0);
	const rL = R - taper * (a0 + y - t0);
	const cy = R - taper * (a0 - t0);
	return (
		<group position={[y, cy, 0]} rotation={[0, yaw, 0]}>
			<group position={[RAIL_X - a0, 0, 0]}>
				<WheelMesh angle={ang} R={R} W={W} taper={taper} />
			</group>
			<group position={[-(RAIL_X - a0), 0, 0]}>
				<WheelMesh angle={ang} R={R} W={W} taper={taper} mirror />
			</group>
			<mesh rotation={[0, 0, Math.PI / 2]} material={M('#5c646e', 0.45, 0.85)} castShadow>
				<cylinderGeometry args={[0.065, 0.065, GAUGE + 0.5, 28]} />
			</mesh>
			{rings
				? [
						{x: RAIL_X - y, r: rR, c: rR >= rL ? '#ffb23a' : '#4fd8ff'},
						{x: -RAIL_X - y, r: rL, c: rL > rR ? '#ffb23a' : '#4fd8ff'},
				  ].map((o, i) => (
						<mesh key={i} position={[o.x + y, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={GL(o.c, 0.95)}>
							<torusGeometry args={[o.r + 0.006, 0.007, 8, 72]} />
						</mesh>
				  ))
				: null}
		</group>
	);
};

// ---------- yük treni ----------
const WAGON_COLORS = ['#c8472b', '#2b6fb3', '#d9a21b', '#3b8f6a', '#8a4fb3', '#b8c0c8'];

/** Ağır yük treni (n vagon): vagon yükü kutu/konteyner; tekerlekler hıza bağlı döner. Tren +Z'de uzar, -Z'ye gider. */
export const FreightTrain: React.FC<{
	n?: number;
	speed?: number | NumKey[];
	R?: number;
	z0?: number;
	sway?: number;
}> = ({n = 5, speed = 8, R = 0.46, z0 = 0, sway = 0.004}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const ang = -travelled(frame, fps, speed) / R;
	const L = 3.4;
	const wagons = useMemo(() => Array.from({length: n}, (_, i) => i), [n]);
	const bob = Math.sin(frame * 0.35) * sway;
	return (
		<group position={[0, bob, z0]}>
			{wagons.map((i) => {
				const z = i * (L + 0.25);
				const c = WAGON_COLORS[i % WAGON_COLORS.length];
				return (
					<group key={i} position={[0, 0, z]}>
						{[-1.15, 1.15].map((az) => (
							<group key={az} position={[0, R, az]}>
								{[-1, 1].map((s) => (
									<group key={s} position={[s * (RAIL_X - 0.08), 0, 0]}>
										<WheelMesh angle={ang} R={R} W={0.15} taper={0.05} mirror={s < 0} />
									</group>
								))}
							</group>
						))}
						{[-1.15, 1.15].map((az) => (
							<mesh key={az} position={[0, R, az]} material={M('#2a2f36', 0.6, 0.7)} castShadow>
								<boxGeometry args={[1.25, 0.12, 0.26]} />
							</mesh>
						))}
						<mesh position={[0, 2 * R + 0.2, 0]} material={M('#2e343c', 0.55, 0.7)} castShadow receiveShadow>
							<boxGeometry args={[2.1, 0.12, L]} />
						</mesh>
						<mesh position={[0, 2 * R + 1.06, 0]} material={M(c, 0.5, 0.35)} castShadow receiveShadow>
							<boxGeometry args={[2.0, 1.6, L - 0.2]} />
						</mesh>
						{[0.55, 1.1].map((o) => (
							<mesh key={o} position={[0, 2 * R + 0.28 + o, (L - 0.2) / 2 + 0.002]} material={M('#1a1d22', 0.7, 0.4)}>
								<boxGeometry args={[1.9, 0.03, 0.01]} />
							</mesh>
						))}
					</group>
				);
			})}
		</group>
	);
};

// ---------- enerji akışı (temsili, sayısal değil) ----------
/** Ray boyunca akan parçacıklar: smooth=true → akıcı mavi çizgiler; false → dağınık turuncu ısı kayıpları. */
export const EnergyFlow: React.FC<{
	count?: number;
	speed?: number;
	smooth?: boolean;
	seed?: number;
	span?: number;
	x?: number;
	y?: number;
	opacity?: number | NumKey[];
}> = ({count = 40, speed = 6, smooth = true, seed = 5, span = 18, x = 0, y = 0.3, opacity = 1}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const o = num(frame, opacity, 1);
	const pts = useMemo(() => {
		const r = rng(seed);
		return Array.from({length: count}, () => ({u: r(), dx: (r() - 0.5) * 1.6, dy: r() * 1.1, w: r(), ph: r() * 6}));
	}, [count, seed]);
	if (o <= 0.01) return null;
	return (
		<group position={[x, y, 0]}>
			{pts.map((p, i) => {
				const u = (p.u - (frame / fps) * (speed / span)) % 1;
				const z = ((u + 1) % 1) * span - span / 2;
				const jitter = smooth ? 0 : Math.sin(frame * 0.4 + p.ph) * 0.12;
				const rise = smooth ? 0 : ((frame / fps) * 0.8 + p.w) % 1;
				return (
					<mesh
						key={i}
						position={[p.dx * (smooth ? 0.5 : 1) + jitter, smooth ? 0.1 + p.dy * 0.3 : p.dy * 0.4 + rise * 0.6, z]}
						scale={smooth ? [0.012, 0.012, 0.9 + p.w * 0.9] : [0.04, 0.04, 0.04].map((s) => s * (1 - rise * 0.6)) as [number, number, number]}
						material={GL(smooth ? '#53d8ff' : '#ff7a2a', (smooth ? 0.85 : 0.8 * (1 - rise)) * o)}
					>
						<sphereGeometry args={[1, 8, 8]} />
					</mesh>
				);
			})}
		</group>
	);
};
