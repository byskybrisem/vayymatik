// Tünel sahnesi nesneleri: düşen kâşif (özgün stilize astronot), yerçekimi okları, şok halkası, kesik çizgili yol, yıldızlar.
// Konum/yön tamamen motion.tsx'ten gelir (kareye bağlı, deterministik).
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {clamp01} from '../../lib/anim';
import {mat} from '../core/materials';
import {num, NumKey, rng, V3} from '../core/math';
import {glowTexture} from '../core/textures';
import {useMotion} from '../physics/motion';

const G = {
	helmet: new THREE.SphereGeometry(0.2, 24, 16),
	visor: new THREE.SphereGeometry(0.145, 20, 14),
	torso: new THREE.CapsuleGeometry(0.17, 0.3, 6, 14),
	pack: new THREE.BoxGeometry(0.27, 0.36, 0.14),
	arm: new THREE.CapsuleGeometry(0.058, 0.26, 5, 10),
	leg: new THREE.CapsuleGeometry(0.075, 0.3, 5, 10),
	boot: new THREE.BoxGeometry(0.13, 0.09, 0.19),
	belt: new THREE.TorusGeometry(0.175, 0.03, 8, 20),
	pad: new THREE.SphereGeometry(0.085, 12, 8),
	strip: new THREE.BoxGeometry(0.2, 0.025, 0.02),
	plane: new THREE.PlaneGeometry(1, 1),
	cone: new THREE.ConeGeometry(0.075, 0.17, 3),
	box: new THREE.BoxGeometry(1, 1, 1),
	ring: new THREE.RingGeometry(0.93, 1, 72),
};

const SUIT = '#EEF2F6';
const RED = '#E8112D';
const DARK = '#1A2233';

/** Düşen kâşif. Boy ≈ 0.6 sahne birimi (scale ile). `ghost` = sönümsüz ideal salınımı gösteren saydam iz. */
export const Faller: React.FC<{ghost?: boolean; scale?: number; spread?: number | NumKey[]; beacon?: number | NumKey[]; beaconSize?: number | NumKey[]; size?: number | NumKey[]; z?: number}> = ({ghost = false, scale = 0.6, spread, beacon = 0.8, beaconSize = 1.9, size = 1, z = 0.28}) => {
	const frame = useCurrentFrame();
	const m = useMotion();
	const st = m?.state;
	const y = st ? (ghost ? st.yIdeal : st.y) : 0;
	const phase = st?.phase ?? 0;
	const sp = st?.speed ?? 0;
	// ayakları merkeze dönük: y>0 → 0, y<0 → π (merkezden geçerken yumuşak takla)
	const k = clamp01((0.7 - y) / 1.4);
	const rotZ = Math.PI * (k * k * (3 - 2 * k));
	const spreadV = spread === undefined ? (phase === 0 ? 0 : clamp01(0.55 + sp * 0.6)) : num(frame, spread, 0);
	const fl = Math.sin(frame * 0.33) * 0.16 * spreadV * (0.35 + sp);
	const fl2 = Math.sin(frame * 0.27 + 1.3) * 0.12 * spreadV * (0.35 + sp);
	const armA = 0.1 + spreadV * 2.35 + fl;
	const legA = 0.03 + spreadV * 0.36 + fl2;
	const m_ = (c: string, extra?: object) =>
		ghost ? mat({color: '#52D8FF', emissive: '#52D8FF', emissiveIntensity: 0.9, transparent: true, opacity: 0.38, rough: 0.5}) : mat({color: c, rough: 0.5, ...(extra ?? {})});
	const suit = m_(SUIT);
	const red = m_(RED);
	const dark = m_(DARK);
	const visor = ghost ? suit : mat({color: '#2fd0ff', emissive: '#33d6ff', emissiveIntensity: 1.5, rough: 0.12, metal: 0.4});
	const trailMat = useMemo(() => new THREE.MeshBasicMaterial({map: glowTexture(), color: '#8fe8ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false}), []);
	const beaconMat = useMemo(() => new THREE.SpriteMaterial({map: glowTexture(), color: '#7fe6ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false}), []);
	trailMat.opacity = ghost ? 0 : clamp01(sp * 1.1) * 0.8;
	beaconMat.opacity = num(frame, beacon, 0.8) * (ghost ? 0.5 : 1);
	const trailL = 0.6 + sp * 5.5;
	const trailDir = st ? -st.vdir : 1;
	const bs = num(frame, beaconSize, 1.9);
	return (
		<group position={[0, y, z]}>
			<sprite material={beaconMat} scale={[bs, bs, 1]} />
			{!ghost && phase > 0 ? <mesh geometry={G.plane} material={trailMat} position={[0, (trailDir * trailL) / 2 + trailDir * 0.12, -0.05]} scale={[0.5, trailL, 1]} /> : null}
			<group rotation={[0, 0, rotZ]} scale={scale * num(frame, size, 1)}>
				<group position={[0, -0.45, 0]}>
					{/* kask + vizör */}
					<mesh geometry={G.helmet} material={suit} position={[0, 0.78, 0]} castShadow />
					<mesh geometry={G.visor} material={visor} position={[0, 0.78, 0.095]} scale={[1.05, 0.82, 0.75]} />
					{/* gövde */}
					<mesh geometry={G.torso} material={suit} position={[0, 0.4, 0]} castShadow />
					<mesh geometry={G.belt} material={red} position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 1.4]} />
					<mesh geometry={G.strip} material={red} position={[0, 0.5, 0.17]} />
					<mesh geometry={G.pack} material={dark} position={[0, 0.42, -0.19]} />
					{ghost ? null : <mesh geometry={G.strip} material={visor} position={[0, 0.5, -0.265]} />}
					{/* kollar */}
					<group position={[0.225, 0.58, 0]} rotation={[0, 0, armA]}>
						<mesh geometry={G.pad} material={red} position={[0, 0.01, 0]} />
						<mesh geometry={G.arm} material={suit} position={[0, -0.17, 0]} />
					</group>
					<group position={[-0.225, 0.58, 0]} rotation={[0, 0, -(armA * 0.94 - fl * 1.6)]}>
						<mesh geometry={G.pad} material={red} position={[0, 0.01, 0]} />
						<mesh geometry={G.arm} material={suit} position={[0, -0.17, 0]} />
					</group>
					{/* bacaklar */}
					<group position={[0.09, 0.17, 0]} rotation={[0, 0, legA]}>
						<mesh geometry={G.leg} material={suit} position={[0, -0.2, 0]} />
						<mesh geometry={G.boot} material={red} position={[0, -0.4, 0.03]} />
					</group>
					<group position={[-0.09, 0.17, 0]} rotation={[0, 0, -(legA * 1.05 - fl2)]}>
						<mesh geometry={G.leg} material={suit} position={[0, -0.2, 0]} />
						<mesh geometry={G.boot} material={red} position={[0, -0.4, 0.03]} />
					</group>
				</group>
			</group>
		</group>
	);
};

/** Yerçekimi okları: tünel kenarlarında merkeze doğru akan üçgenler. Boyut/opaklık |g| ile; merkezden geçince yön tersine döner. */
export const GravArrows: React.FC<{x?: number; z?: number; count?: number; color?: string}> = ({x = 0.68, z = 0.25, count = 5, color = '#46d9ff'}) => {
	const frame = useCurrentFrame();
	const m = useMotion();
	const st = m?.state;
	const mats = useMemo(() => [0, 1].map(() => new THREE.MeshBasicMaterial({color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false})), [color]);
	if (!st || st.phase === 0) return null;
	const mag = Math.abs(st.g);
	const dir = Math.sign(st.g) || 1; // + yukarı
	const spacing = 0.5;
	const flow = ((frame * 0.035 * (0.4 + mag)) % 1) * spacing * dir;
	mats.forEach((mm) => (mm.opacity = clamp01(mag * 1.6) * 0.9));
	const items: React.ReactNode[] = [];
	for (let side = 0; side < 2; side++) {
		for (let i = -count; i <= count; i++) {
			const yy = st.y + i * spacing + flow;
			const edge = clamp01(1 - Math.abs(yy - st.y) / (count * spacing));
			items.push(
				<mesh key={`${side}-${i}`} geometry={G.cone} material={mats[side]} position={[(side ? -x : x), yy, z]} rotation={[0, 0, dir > 0 ? 0 : Math.PI]} scale={[0.5 + mag * 0.5, (0.5 + mag * 0.7) * edge, 1]} />,
			);
		}
	}
	return <group>{items}</group>;
};

/** Genişleyen şok halkası (merkez geçişi) — at/dur kare */
export const Shock: React.FC<{at?: number; dur?: number; size?: number; color?: string; y?: number; z?: number}> = ({at = 0, dur = 30, size = 6, color = '#ffe2a8', y = 0, z = 0.35}) => {
	const frame = useCurrentFrame();
	const m = useMemo(() => new THREE.MeshBasicMaterial({color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide}), [color]);
	const k = clamp01((frame - at) / Math.max(1, dur));
	if (frame < at || k >= 1) return null;
	const e = 1 - Math.pow(1 - k, 3);
	m.opacity = (1 - k) * 0.9;
	return <mesh geometry={G.ring} material={m} position={[0, y, z]} scale={[0.2 + e * size, 0.2 + e * size, 1]} />;
};

/** Kesik çizgili yol (+ isteğe bağlı ✕): "karşı taraftan uzaya fırlayamazsın" */
export const Dashes: React.FC<{p0?: V3; p1?: V3; count?: number; color?: string; width?: number; opacity?: number | NumKey[]; cross?: boolean; reveal?: number | NumKey[]}> = ({p0 = [0, 0, 0], p1 = [0, -5, 0], count = 10, color = '#ff4b5c', width = 0.12, opacity = 1, cross = true, reveal = 1}) => {
	const frame = useCurrentFrame();
	const o = num(frame, opacity, 1);
	const rv = num(frame, reveal, 1);
	const mm = useMemo(() => new THREE.MeshBasicMaterial({color, transparent: true, depthWrite: false, toneMapped: false}), [color]);
	mm.opacity = o;
	const items: React.ReactNode[] = [];
	for (let i = 0; i < count; i++) {
		const t0 = i / count;
		if (t0 > rv) break;
		const a = [p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0, p0[2] + (p1[2] - p0[2]) * t0];
		const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) / count;
		items.push(<mesh key={i} geometry={G.box} material={mm} position={[a[0], a[1] - len * 0.3, a[2]]} scale={[width, len * 0.55, width * 0.4]} />);
	}
	const showCross = cross && rv > 0.95;
	return (
		<group>
			{items}
			{showCross ? (
				<group position={p1}>
					<mesh geometry={G.box} material={mm} rotation={[0, 0, Math.PI / 4]} scale={[width * 1.6, 1.3, width * 0.4]} />
					<mesh geometry={G.box} material={mm} rotation={[0, 0, -Math.PI / 4]} scale={[width * 1.6, 1.3, width * 0.4]} />
				</group>
			) : null}
		</group>
	);
};

/** Yıldız kubbesi (tohumlu nokta bulutu) */
export const Stars: React.FC<{count?: number; radius?: number; seed?: number; size?: number; opacity?: number | NumKey[]}> = ({count = 1500, radius = 300, seed = 5, size = 1.6, opacity = 0.9}) => {
	const frame = useCurrentFrame();
	const pts = useMemo(() => {
		const r = rng(seed);
		const pos = new Float32Array(count * 3);
		const col = new Float32Array(count * 3);
		for (let i = 0; i < count; i++) {
			const u = r() * 2 - 1;
			const a = r() * Math.PI * 2;
			const s = Math.sqrt(1 - u * u);
			pos[i * 3] = Math.cos(a) * s * radius;
			pos[i * 3 + 1] = u * radius;
			pos[i * 3 + 2] = Math.sin(a) * s * radius;
			const b = 0.35 + r() * 0.65;
			const tint = r();
			col[i * 3] = b * (tint > 0.8 ? 1 : 0.85);
			col[i * 3 + 1] = b * 0.92;
			col[i * 3 + 2] = b * (tint < 0.3 ? 1 : 0.95);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('color', new THREE.BufferAttribute(col, 3));
		const m = new THREE.PointsMaterial({size, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false});
		const p = new THREE.Points(g, m);
		p.frustumCulled = false;
		return p;
	}, [count, radius, seed, size]);
	(pts.material as THREE.PointsMaterial).opacity = num(frame, opacity, 0.9);
	return <primitive object={pts} />;
};
