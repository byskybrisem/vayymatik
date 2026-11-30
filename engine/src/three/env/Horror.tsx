// "In This Town" korku seti: gece kasabası, yatak odası, koridor, banyo + ayna dünyası, dijital saat, ayna yazısı, kapı.
// Tüm nesneler tohumlu/deterministik; animasyon yalnızca useCurrentFrame() ile (num/stateWeights anahtar kareleri).
// Sonraki bölümlerde yeniden kullanılabilir: kasaba (townNight), ev içi (bedroom/hallway/bathroom), karakter kıyafetleri JSON'da.
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame} from 'remotion';
import {mat} from '../core/materials';
import {num, NumKey, rng} from '../core/math';
import {Glow} from '../objects/props';

type Box = {p: [number, number, number]; s: [number, number, number]; m: THREE.Material; shadow?: boolean};
const Boxes: React.FC<{items: Box[]}> = ({items}) => (
	<>
		{items.map((b, i) => (
			<mesh key={i} position={b.p} material={b.m} castShadow={b.shadow} receiveShadow>
				<boxGeometry args={b.s} />
			</mesh>
		))}
	</>
);

const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
	const cv = document.createElement('canvas');
	cv.width = w;
	cv.height = h;
	const c = cv.getContext('2d')!;
	draw(c);
	const t = new THREE.CanvasTexture(cv);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
	return t;
};

const texCache = new Map<string, THREE.CanvasTexture>();
const cached = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
	let t = texCache.get(key);
	if (!t) {
		t = canvasTex(w, h, draw);
		texCache.set(key, t);
	}
	return t;
};

// ---------- Kasaba ----------
const House: React.FC<{p: [number, number, number]; w: number; d: number; h: number; wall: string; roof: string; lit: number; seed: number; face?: number}> = ({p, w, d, h, wall, roof, lit, seed, face = 0}) => {
	const r = useMemo(() => rng(seed), [seed]);
	const wins = useMemo(() => {
		const out: {x: number; y: number; on: boolean}[] = [];
		const cols = Math.max(2, Math.round(w / 1.3));
		const rows = Math.max(1, Math.round(h / 2.2));
		for (let ry = 0; ry < rows; ry++) for (let cx = 0; cx < cols; cx++) out.push({x: -w / 2 + (w / cols) * (cx + 0.5), y: 1.1 + ry * 2, on: r() < lit});
		return out;
	}, [w, h, lit, r]);
	return (
		<group position={p} rotation={[0, face, 0]}>
			<mesh material={mat({color: wall, rough: 0.95})} position={[0, h / 2, 0]} castShadow receiveShadow>
				<boxGeometry args={[w, h, d]} />
			</mesh>
			<mesh material={mat({color: roof, rough: 0.9})} position={[0, h + 0.9, 0]} rotation={[0, Math.PI / 4, 0]}>
				<coneGeometry args={[Math.max(w, d) * 0.78, 1.8, 4]} />
			</mesh>
			<mesh material={mat({color: '#1c1410'})} position={[w * 0.2, 0.55, d / 2 + 0.02]}>
				<boxGeometry args={[0.7, 1.1, 0.05]} />
			</mesh>
			{wins.map((wd, i) => (
				<mesh key={i} position={[wd.x, wd.y, d / 2 + 0.03]} material={wd.on ? mat({color: '#ffcf80', emissive: '#ffb347', emissiveIntensity: 1.6}) : mat({color: '#0a0e14', rough: 0.3})}>
					<boxGeometry args={[0.55, 0.7, 0.05]} />
				</mesh>
			))}
		</group>
	);
};

const Tree: React.FC<{p: [number, number, number]; s: number}> = ({p, s}) => (
	<group position={p} scale={s}>
		<mesh material={mat({color: '#1a1410'})} position={[0, 1, 0]}>
			<cylinderGeometry args={[0.1, 0.18, 2, 5]} />
		</mesh>
		{[0, 1, 2].map((i) => (
			<mesh key={i} material={mat({color: '#0d1a14'})} position={[0, 1.8 + i * 0.8, 0]}>
				<coneGeometry args={[1.2 - i * 0.3, 1.5, 6]} />
			</mesh>
		))}
	</group>
);

const Lamp: React.FC<{p: [number, number, number]; on?: number | NumKey[]}> = ({p, on = 1}) => {
	const frame = useCurrentFrame();
	const k = num(frame, on, 1);
	return (
		<group position={p}>
			<mesh material={mat({color: '#14181e'})} position={[0, 1.7, 0]}>
				<cylinderGeometry args={[0.05, 0.07, 3.4, 6]} />
			</mesh>
			<mesh material={mat({color: '#ffe2a0', emissive: '#ffcc66', emissiveIntensity: 2 * k})} position={[0, 3.45, 0]}>
				<sphereGeometry args={[0.18, 8, 6]} />
			</mesh>
			<group position={[0, 3.45, 0]}>
				<Glow color="#ffc870" size={4.2} opacity={0.55 * k} />
			</group>
		</group>
	);
};

export const TownNight: React.FC<{seed?: number; moon?: boolean; lit?: number; heroGlow?: number | NumKey[]}> = ({seed = 7, moon = true, lit = 0.28, heroGlow = 1}) => {
	const frame = useCurrentFrame();
	const hg = num(frame, heroGlow, 1);
	const houses = useMemo(() => {
		const r = rng(seed);
		const out: {p: [number, number, number]; w: number; d: number; h: number; wall: string; roof: string; seed: number; face: number}[] = [];
		const walls = ['#2a2f3a', '#323644', '#27303a', '#35302f'];
		const roofs = ['#1a1a24', '#241c1c', '#171c24'];
		for (let i = 0; i < 9; i++) {
			const z = -4 - i * 7.5;
			out.push({p: [-6.8 - r() * 1.5, 0, z], w: 4 + r() * 1.5, d: 4.5, h: 3.2 + r() * 1.4, wall: walls[i % 4], roof: roofs[i % 3], seed: seed + i, face: Math.PI / 2});
			out.push({p: [6.8 + r() * 1.5, 0, z - 3.5], w: 4 + r() * 1.5, d: 4.5, h: 3.2 + r() * 1.4, wall: walls[(i + 2) % 4], roof: roofs[(i + 1) % 3], seed: seed + 20 + i, face: -Math.PI / 2});
		}
		return out;
	}, [seed]);
	const trees = useMemo(() => {
		const r = rng(seed + 99);
		return Array.from({length: 14}, (_, i) => ({p: [(r() < 0.5 ? -1 : 1) * (5.6 + r() * 1.6), 0, -2 - i * 4.5] as [number, number, number], s: 0.9 + r() * 0.8}));
	}, [seed]);
	return (
		<group>
			<mesh material={mat({color: '#141c28', rough: 1})} position={[0, -0.02, -30]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
				<planeGeometry args={[120, 120]} />
			</mesh>
			<mesh material={mat({color: '#16191f', rough: 0.9})} position={[0, 0.0, -30]} rotation={[-Math.PI / 2, 0, 0]}>
				<planeGeometry args={[7, 90]} />
			</mesh>
			{houses.map((h, i) => (
				<House key={i} {...h} lit={lit} />
			))}
			{/* ana karakterin evi: sağda, ışıklı tek pencere */}
			<House p={[4.4, 0, -9]} w={4.6} d={4.6} h={4.4} wall="#303645" roof="#14141c" lit={0} seed={3} face={-Math.PI / 5} />
			<mesh position={[3.2, 2.6, -6.6]} rotation={[0, -Math.PI / 5, 0]} material={mat({color: '#ffd38a', emissive: '#ffae42', emissiveIntensity: 2.2 * hg})}>
				<boxGeometry args={[0.9, 1.1, 0.06]} />
			</mesh>
			{trees.map((t, i) => (
				<Tree key={i} {...t} />
			))}
			{[-3.8, 3.8].flatMap((x) => [-3, -16, -30].map((z) => <Lamp key={`${x}${z}`} p={[x, 0, z]} on={z === -16 ? [{t: 0, v: 1}, {t: 4, v: 0.2}, {t: 6, v: 1}, {t: 9, v: 0.3}, {t: 12, v: 1}] : 1} />))}
			{moon ? (
				<group position={[-14, 24, -60]}>
					<mesh>
						<sphereGeometry args={[4, 16, 12]} />
						<meshBasicMaterial color="#dfe9f5" fog={false} />
					</mesh>
					<Glow color="#9db8e0" size={30} opacity={0.5} />
				</group>
			) : null}
		</group>
	);
};

// ---------- İç mekânlar ----------
export type RoomShell = {w: number; d: number; h: number; wall: string; floor: string; baseboard?: string};
const Shell: React.FC<RoomShell & {front?: boolean; backHoles?: boolean}> = ({w, d, h, wall, floor, baseboard = '#14161c'}) => {
	const wallM = mat({color: wall, rough: 0.95});
	return (
		<group>
			<mesh material={mat({color: floor, rough: 0.5, metal: 0.05})} position={[0, -0.05, 0]} receiveShadow>
				<boxGeometry args={[w, 0.1, d]} />
			</mesh>
			<mesh material={mat({color: '#0c0f14', rough: 1})} position={[0, h + 0.05, 0]}>
				<boxGeometry args={[w, 0.1, d]} />
			</mesh>
			<mesh material={wallM} position={[-w / 2 - 0.05, h / 2, 0]} receiveShadow>
				<boxGeometry args={[0.1, h, d]} />
			</mesh>
			<mesh material={wallM} position={[w / 2 + 0.05, h / 2, 0]} receiveShadow>
				<boxGeometry args={[0.1, h, d]} />
			</mesh>
			<mesh material={mat({color: baseboard})} position={[-w / 2 + 0.02, 0.09, 0]}>
				<boxGeometry args={[0.05, 0.18, d]} />
			</mesh>
			<mesh material={mat({color: baseboard})} position={[w / 2 - 0.02, 0.09, 0]}>
				<boxGeometry args={[0.05, 0.18, d]} />
			</mesh>
		</group>
	);
};

export const Bedroom: React.FC<{blanket?: string}> = ({blanket = '#3a4a6a'}) => {
	const w = 5;
	const d = 4.4;
	const h = 2.8;
	return (
		<group>
			<Shell w={w} d={d} h={h} wall="#2b3040" floor="#2a211c" />
			<mesh material={mat({color: '#2b3040', rough: 0.95})} position={[0, h / 2, -d / 2 - 0.05]} receiveShadow>
				<boxGeometry args={[w, h, 0.1]} />
			</mesh>
			{/* pencere (sağ duvarda ay ışığı) */}
			<mesh material={mat({color: '#a9c4ff', emissive: '#7fa6ff', emissiveIntensity: 1.4})} position={[w / 2 - 0.02, 1.6, -0.4]}>
				<boxGeometry args={[0.03, 1.2, 1.0]} />
			</mesh>
			{/* yatak */}
			<Boxes
				items={[
					{p: [-0.7, 0.28, -1.0], s: [1.7, 0.35, 2.3], m: mat({color: '#3a2a20'}), shadow: true},
					{p: [-0.7, 0.56, -1.0], s: [1.6, 0.22, 2.2], m: mat({color: '#cfd5e2', rough: 0.9}), shadow: true},
					{p: [-0.7, 0.75, -0.55], s: [1.6, 0.14, 1.3], m: mat({color: blanket, rough: 0.95}), shadow: true},
					{p: [-0.7, 0.68, -1.85], s: [0.8, 0.14, 0.4], m: mat({color: '#e8ebf2', rough: 0.9})},
					{p: [-0.7, 0.9, -2.15], s: [1.8, 1.2, 0.08], m: mat({color: '#2a1f18'})},
					{p: [1.2, 0.3, -1.9], s: [0.55, 0.6, 0.5], m: mat({color: '#2a1f18'}), shadow: true},
				]}
			/>
		</group>
	);
};

export const Hallway: React.FC<{len?: number; lit?: number | NumKey[]}> = ({len = 8, lit = 1}) => {
	const frame = useCurrentFrame();
	const k = num(frame, lit, 1);
	const w = 1.8;
	const h = 2.7;
	return (
		<group>
			<Shell w={w} d={len} h={h} wall="#2a2d38" floor="#241c18" />
			<mesh material={mat({color: '#22252f'})} position={[0, h / 2, -len / 2 - 0.05]}>
				<boxGeometry args={[w, h, 0.1]} />
			</mesh>
			{/* sondaki banyo kapısı: aralık, içeriden ışık sızar */}
			<mesh material={mat({color: '#e8f2ff', emissive: '#bfe0ff', emissiveIntensity: 1.8 * k})} position={[0, 1.0, -len / 2 + 0.02]}>
				<boxGeometry args={[0.9, 2.0, 0.04]} />
			</mesh>
			<mesh material={mat({color: '#3b2b22'})} position={[-0.55, 1.05, -len / 2 + 0.1]} rotation={[0, 0.9, 0]}>
				<boxGeometry args={[0.8, 2.1, 0.05]} />
			</mesh>
			{[-1, 1].flatMap((sx) =>
				[-1.5, -3.5, -5.2].map((z) => (
					<mesh key={`${sx}${z}`} material={mat({color: '#3a2f28'})} position={[sx * (w / 2 - 0.04), 1.6, z]}>
						<boxGeometry args={[0.05, 0.6, 0.45]} />
					</mesh>
				))
			)}
		</group>
	);
};

export const Door: React.FC<{open?: number | NumKey[]; w?: number; h?: number; color?: string}> = ({open = 0, w = 0.9, h = 2.1, color = '#4a3326'}) => {
	const frame = useCurrentFrame();
	const o = num(frame, open, 0);
	return (
		<group>
			<Boxes
				items={[
					{p: [-w / 2 - 0.05, h / 2, 0], s: [0.1, h, 0.14], m: mat({color: '#1a1410'})},
					{p: [w / 2 + 0.05, h / 2, 0], s: [0.1, h, 0.14], m: mat({color: '#1a1410'})},
					{p: [0, h + 0.05, 0], s: [w + 0.2, 0.1, 0.14], m: mat({color: '#1a1410'})},
				]}
			/>
			<group position={[-w / 2, 0, 0]} rotation={[0, -o * 1.9, 0]}>
				<mesh material={mat({color})} position={[w / 2, h / 2, 0]} castShadow>
					<boxGeometry args={[w, h, 0.05]} />
				</mesh>
				<mesh material={mat({color: '#c9b27a', metal: 0.8, rough: 0.3})} position={[w - 0.1, 1.0, 0.05]}>
					<sphereGeometry args={[0.04, 8, 6]} />
				</mesh>
			</group>
		</group>
	);
};

const tileTex = () =>
	cached('tile', 256, 256, (c) => {
		c.fillStyle = '#9aa6ad';
		c.fillRect(0, 0, 256, 256);
		for (let y = 0; y < 4; y++)
			for (let x = 0; x < 4; x++) {
				c.fillStyle = (x + y) % 2 ? '#c4ced3' : '#7d8a92';
				c.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
			}
	});

/** Banyo: arka duvarda ayna boşluğu, boşluğun ardında ters (soğuk tonlu) ayna dünyası. Cam z=-d/2'de. */
export const Bathroom: React.FC<{glass?: number | NumKey[]; mirrorTint?: string; door?: number | NumKey[]; front?: boolean}> = ({glass = 0.16, mirrorTint = '#6fb8c4', door = 0, front = false}) => {
	const frame = useCurrentFrame();
	const g = num(frame, glass, 0.16);
	const w = 3.4;
	const d = 3.0;
	const h = 2.7;
	const mx0 = -0.7;
	const mx1 = 0.7;
	const my0 = 1.1;
	const my1 = 2.3;
	const wallM = mat({color: '#8d9ba3', rough: 0.9});
	const floorTex = useMemo(() => {
		const t = tileTex().clone();
		t.needsUpdate = true;
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		t.repeat.set(3, 3);
		return t;
	}, []);
	const bz = -d / 2;
	const coldM = mat({color: '#3e5560', rough: 0.9});
	const frameM = mat({color: '#2a2018', rough: 0.6});
	return (
		<group>
			<Shell w={w} d={d} h={h} wall="#8d9ba3" floor="#ffffff" baseboard="#5d6a70" />
			<mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
				<planeGeometry args={[w, d]} />
				<meshStandardMaterial map={floorTex} roughness={0.35} metalness={0.1} />
			</mesh>
			{/* arka duvar: ayna boşluğu çevresinde 4 parça */}
			<Boxes
				items={[
					{p: [(-w / 2 + mx0) / 2, h / 2, bz - 0.05], s: [mx0 + w / 2, h, 0.1], m: wallM},
					{p: [(w / 2 + mx1) / 2, h / 2, bz - 0.05], s: [w / 2 - mx1, h, 0.1], m: wallM},
					{p: [(mx0 + mx1) / 2, my0 / 2, bz - 0.05], s: [mx1 - mx0, my0, 0.1], m: wallM},
					{p: [(mx0 + mx1) / 2, (my1 + h) / 2, bz - 0.05], s: [mx1 - mx0, h - my1, 0.1], m: wallM},
					// ayna çerçevesi
					{p: [mx0 - 0.04, (my0 + my1) / 2, bz + 0.02], s: [0.08, my1 - my0 + 0.16, 0.06], m: frameM},
					{p: [mx1 + 0.04, (my0 + my1) / 2, bz + 0.02], s: [0.08, my1 - my0 + 0.16, 0.06], m: frameM},
					{p: [(mx0 + mx1) / 2, my0 - 0.04, bz + 0.02], s: [mx1 - mx0 + 0.16, 0.08, 0.06], m: frameM},
					{p: [(mx0 + mx1) / 2, my1 + 0.04, bz + 0.02], s: [mx1 - mx0 + 0.16, 0.08, 0.06], m: frameM},
					// lavabo tezgâhı + dolap
					{p: [0, 0.82, bz + 0.3], s: [1.5, 0.08, 0.55], m: mat({color: '#d8dde0', rough: 0.3}), shadow: true},
					{p: [0, 0.4, bz + 0.3], s: [1.4, 0.8, 0.5], m: mat({color: '#3a4046'}), shadow: true},
					// ayna dünyası: ters oda (soğuk)
					{p: [0, -0.05, bz - d / 2 - 0.1], s: [w, 0.1, d], m: mat({color: '#2c3b44', rough: 0.4, metal: 0.2})},
					{p: [0, h + 0.05, bz - d / 2 - 0.1], s: [w, 0.1, d], m: coldM},
					{p: [-w / 2 - 0.05, h / 2, bz - d / 2 - 0.1], s: [0.1, h, d], m: coldM},
					{p: [w / 2 + 0.05, h / 2, bz - d / 2 - 0.1], s: [0.1, h, d], m: coldM},
					{p: [0, h / 2, bz - d - 0.15], s: [w, h, 0.1], m: coldM},
					{p: [0, 0.4, bz - 0.3 - 0.1], s: [1.4, 0.8, 0.5], m: mat({color: '#243038'})},
					{p: [0, 0.82, bz - 0.3 - 0.1], s: [1.5, 0.08, 0.55], m: mat({color: '#a9bcc4', rough: 0.3})},
				]}
			/>
			{/* lavabo çanağı + musluk */}
			<mesh material={mat({color: '#f0f3f5', rough: 0.2})} position={[0, 0.88, bz + 0.3]}>
				<cylinderGeometry args={[0.22, 0.17, 0.06, 12]} />
			</mesh>
			<mesh material={mat({color: '#cfd6da', metal: 1, rough: 0.2})} position={[0, 1.0, bz + 0.12]}>
				<cylinderGeometry args={[0.025, 0.025, 0.2, 6]} />
			</mesh>
			{/* cam: yarı saydam yüzey (sis/yansıma hissi) */}
			<mesh position={[(mx0 + mx1) / 2, (my0 + my1) / 2, bz + 0.015]} material={new THREE.MeshStandardMaterial({color: mirrorTint, transparent: true, opacity: g, roughness: 0.05, metalness: 0.6, depthWrite: false})}>
				<planeGeometry args={[mx1 - mx0, my1 - my0]} />
			</mesh>
			{front ? (
				<>
					<Boxes
						items={[
							{p: [-1.2, h / 2, d / 2 + 0.05], s: [1.0, h, 0.1], m: wallM},
							{p: [1.2, h / 2, d / 2 + 0.05], s: [1.0, h, 0.1], m: wallM},
							{p: [0, h - 0.3, d / 2 + 0.05], s: [1.4, 0.6, 0.1], m: wallM},
						]}
					/>
					<mesh position={[0, 1.1, d / 2 + 0.9]} material={mat({color: '#dff0ff', emissive: '#bcd8ff', emissiveIntensity: 1.6})}>
						<boxGeometry args={[1.6, 2.4, 0.05]} />
					</mesh>
				</>
			) : null}
			{/* kapı (sol duvar, içeri açılır) */}
			<group position={[-w / 2 + 0.02, 0, 0.9]} rotation={[0, Math.PI / 2, 0]}>
				<Door open={door} />
			</group>
		</group>
	);
};

// ---------- Ayna yazısı (buğulu cama parmakla) ----------
export const MirrorText: React.FC<{lines?: string[]; progress?: number | NumKey[]; w?: number; h?: number; color?: string}> = ({lines = ["DON'T", 'LOOK', 'BEHIND.'], progress = 1, w = 1.3, h = 1.1, color = '#eaf8ff'}) => {
	const frame = useCurrentFrame();
	const p = Math.max(0, Math.min(1, num(frame, progress, 1)));
	const q = Math.round(p * 48);
	const tex = useMemo(() => {
		const key = `mt:${lines.join('|')}:${q}:${color}`;
		return cached(key, 512, 448, (c) => {
			c.clearRect(0, 0, 512, 448);
			const total = lines.reduce((a, l) => a + l.length, 0);
			let drawn = (q / 48) * total;
			c.font = '900 118px "Arial Black", Impact, sans-serif';
			c.textAlign = 'left';
			c.textBaseline = 'middle';
			c.lineJoin = 'round';
			lines.forEach((l, i) => {
				const n = Math.max(0, Math.min(l.length, drawn));
				drawn -= l.length;
				if (n <= 0) return;
				const full = c.measureText(l).width;
				const scale = Math.min(1, 470 / full);
				const part = Math.floor(n);
				const text = l.slice(0, part);
				c.save();
				c.translate(20, 70 + i * 150);
				c.rotate(-0.04 + i * 0.03);
				c.scale(scale, 1);
				c.shadowColor = color;
				c.shadowBlur = 22;
				c.fillStyle = color;
				c.fillText(text, 0, 0);
				// damlama çizgisi (kansız, buğu damlası)
				c.shadowBlur = 0;
				c.fillStyle = 'rgba(234,248,255,0.55)';
				for (let k = 0; k < Math.min(part, 4); k++) c.fillRect(30 + k * 90, 40, 5, 26 + ((k * 37) % 40));
				c.restore();
			});
		});
	}, [q, lines, color]);
	return (
		<mesh>
			<planeGeometry args={[w, h]} />
			<meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
		</mesh>
	);
};

// ---------- Dijital saat ----------
export const DigitalClock: React.FC<{text?: string | {t: number; v: string}[]; size?: number}> = ({text = '12:01 AM', size = 1}) => {
	const frame = useCurrentFrame();
	const s = typeof text === 'string' ? text : (text.filter((k) => frame >= k.t).pop() ?? text[0]).v;
	const blinkOn = Math.floor(frame / 15) % 2 === 0;
	const shown = blinkOn ? s : s.replace(':', ' ');
	const tex = useMemo(
		() =>
			cached(`clk:${shown}`, 512, 160, (c) => {
				c.fillStyle = '#120404';
				c.fillRect(0, 0, 512, 160);
				c.font = '700 112px "Courier New", monospace';
				c.textAlign = 'center';
				c.textBaseline = 'middle';
				c.shadowColor = '#ff2a10';
				c.shadowBlur = 24;
				c.fillStyle = '#ff3b22';
				c.fillText(shown, 256, 86);
			}),
		[shown]
	);
	return (
		<group scale={size}>
			<mesh material={mat({color: '#16181c', rough: 0.5})} position={[0, 0, -0.04]}>
				<boxGeometry args={[0.46, 0.18, 0.12]} />
			</mesh>
			<mesh position={[0, 0, 0.025]}>
				<planeGeometry args={[0.42, 0.13]} />
				<meshBasicMaterial map={tex} toneMapped={false} />
			</mesh>
			<group position={[0, 0, 0.1]}>
				<Glow color="#ff3b22" size={0.9} opacity={0.4} />
			</group>
		</group>
	);
};

/** Karanlık silüet gözleri (karakter kafasına yerleştirilir) */
export const GlowEyes: React.FC<{y?: number; opacity?: number | NumKey[]}> = ({y = 1.56, opacity = 1}) => {
	const frame = useCurrentFrame();
	const o = num(frame, opacity, 1);
	return (
		<group position={[0, y, 0.12]}>
			{[-0.05, 0.05].map((x) => (
				<group key={x} position={[x, 0, 0]}>
					<Glow color="#e8f4ff" size={0.12} opacity={o} />
				</group>
			))}
		</group>
	);
};
