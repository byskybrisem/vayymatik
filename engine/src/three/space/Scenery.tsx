// Uzay sahneleri için yardımcılar: yıldız alanı + Samanyolu bandı, gelgit kuvveti okları, kütle kümesi (95 Dünya),
// Dünya–Satürn ortak kütle merkezi yörüngesi. Hepsi kare tabanlı ve tohumlu (deterministik).
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {useThree} from '@react-three/fiber';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {clamp01} from '../../lib/anim';
import {easeFn, num, NumKey, rng, V3} from '../core/math';
import {glowTexture} from '../core/textures';
import {Planet} from './Planet';
import {useEarthTextureShared} from './earthTex';

/** Yıldız alanı: kamerayı izler (sonsuz uzaklık hissi). density ≈ 1 → ~5000 yıldız. */
export const Stars: React.FC<{density?: number; milky?: number; seed?: number; size?: number}> = ({density = 1, milky = 1, seed = 3, size = 2.4}) => {
	const camera = useThree((s) => s.camera);
	const pts = useMemo(() => {
		const r = rng(seed);
		const n = Math.floor(2600 * density);
		const m = Math.floor(3400 * density * (milky > 0 ? 1 : 0));
		const pos = new Float32Array((n + m) * 3);
		const col = new Float32Array((n + m) * 3);
		const nm = new THREE.Vector3(0.28, 0.88, 0.38).normalize();
		const u = new THREE.Vector3().crossVectors(nm, new THREE.Vector3(0, 0, 1)).normalize();
		const w = new THREE.Vector3().crossVectors(nm, u).normalize();
		const tints: [number, number, number][] = [[0.78, 0.86, 1], [1, 1, 1], [1, 0.9, 0.78], [1, 0.8, 0.6]];
		for (let i = 0; i < n + m; i++) {
			let d: THREE.Vector3;
			let b: number;
			if (i < n) {
				const z = r() * 2 - 1;
				const a = r() * Math.PI * 2;
				const s = Math.sqrt(1 - z * z);
				d = new THREE.Vector3(s * Math.cos(a), z, s * Math.sin(a));
				b = 0.25 + Math.pow(r(), 3.5) * 1.6;
			} else {
				const a = r() * Math.PI * 2;
				const g = (r() + r() + r() - 1.5) * 0.28; // gauss benzeri bant kalınlığı
				d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)).addScaledVector(nm, g).normalize();
				b = 0.1 + Math.pow(r(), 2) * 0.42 * milky;
			}
			pos.set([d.x * 800, d.y * 800, d.z * 800], i * 3);
			const t = tints[Math.floor(r() * tints.length)];
			col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('color', new THREE.BufferAttribute(col, 3));
		const m2 = new THREE.PointsMaterial({map: glowTexture(), vertexColors: true, size, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false});
		const p = new THREE.Points(g, m2);
		p.frustumCulled = false;
		p.renderOrder = -9;
		return p;
	}, [density, milky, seed, size]);
	pts.position.copy(camera.position);
	return <primitive object={pts} />;
};

const arrowGeo = () => {
	const shaft = new THREE.CylinderGeometry(0.045, 0.045, 0.62, 8);
	shaft.translate(0, 0.31, 0);
	const head = new THREE.ConeGeometry(0.13, 0.38, 12);
	head.translate(0, 0.62 + 0.19, 0);
	const g = mergeGeometries([shaft, head]);
	g.translate(0, -0.5, 0); // ok merkezde
	return g;
};

/** Gelgit kuvveti alanı: a ∝ 3(p·ŝ)ŝ − p. Satürn eksenindeki iki uçta dışa, yanlarda içe doğru oklar. growth 0→1. */
export const TideArrows: React.FC<{radius?: number; dir: V3; growth?: number | NumKey[]; count?: number; shell?: number; len?: number; color?: string; tilt?: [number, number]; thick?: number}> = ({radius = 1, dir, growth = 1, count = 56, shell = 1.3, len = 0.24, thick = 0.1, color = '#ffb24a', tilt = [0, 0]}) => {
	const frame = useCurrentFrame();
	const g = num(frame, growth, 1);
	const im = useMemo(() => {
		const m = new THREE.MeshBasicMaterial({color, toneMapped: false});
		const mesh = new THREE.InstancedMesh(arrowGeo(), m, count);
		mesh.frustumCulled = false;
		return mesh;
	}, [count, color]);
	const s = useMemo(() => new THREE.Vector3(dir[0], dir[1], dir[2]).normalize(), [dir[0], dir[1], dir[2]]);
	const pts = useMemo(() => {
		const out: THREE.Vector3[] = [];
		const ga = Math.PI * (3 - Math.sqrt(5));
		for (let i = 0; i < count; i++) {
			const y = 1 - (i / (count - 1)) * 2;
			const r = Math.sqrt(1 - y * y);
			out.push(new THREE.Vector3(Math.cos(i * ga) * r, y, Math.sin(i * ga) * r));
		}
		return out;
	}, [count]);
	const d = new THREE.Object3D();
	const up = new THREE.Vector3(0, 1, 0);
	pts.forEach((p, i) => {
		const a = s.clone().multiplyScalar(3 * p.dot(s)).sub(p); // gelgit ivmesi yönü
		const mag = a.length();
		const L = g * len * mag * radius;
		d.position.copy(p).multiplyScalar(radius * shell);
		d.quaternion.setFromUnitVectors(up, a.clone().normalize());
		d.scale.set(radius * thick * Math.min(1, g * 3), Math.max(1e-4, L), radius * thick * Math.min(1, g * 3));
		d.updateMatrix();
		im.setMatrixAt(i, d.matrix);
	});
	im.instanceMatrix.needsUpdate = true;
	return (
		<group rotation={[-tilt[0], 0, -tilt[1]]}>
			<primitive object={im} />
		</group>
	);
};

/** n adet Dünya: FCC kafes dizilimi, uzaktan sırayla gelip kümelenir (Satürn'ün kütlesi ≈ 95 Dünya kütlesi). */
export const MassCluster: React.FC<{count?: number; radius?: number; from?: number; dur?: number; seed?: number}> = ({count = 95, radius = 1, from = 0, dur = 60, seed = 9}) => {
	const frame = useCurrentFrame();
	const tex = useEarthTextureShared();
	const im = useMemo(() => {
		const m = new THREE.MeshStandardMaterial({map: tex ?? undefined, roughness: 0.75, metalness: 0});
		const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 40, 28), m, count);
		mesh.frustumCulled = false;
		return mesh;
	}, [count, tex]);
	const targets = useMemo(() => {
		const sp = 2.04;
		const all: THREE.Vector3[] = [];
		for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) for (let z = -5; z <= 5; z++) if ((x + y + z) % 2 === 0) all.push(new THREE.Vector3(x, y * 1.0, z).multiplyScalar(sp / Math.SQRT2));
		all.sort((a, b) => a.length() - b.length() || a.x - b.x || a.y - b.y);
		return all.slice(0, count);
	}, [count]);
	const starts = useMemo(() => {
		const r = rng(seed);
		return targets.map(() => {
			const a = r() * Math.PI * 2;
			const z = r() * 2 - 1;
			const s = Math.sqrt(1 - z * z);
			return {dir: new THREE.Vector3(s * Math.cos(a), z, s * Math.sin(a)), delay: r() * 0.55, spin: r() * 6, rate: 0.4 + r()};
		});
	}, [targets, seed]);
	const d = new THREE.Object3D();
	targets.forEach((t, i) => {
		const st = starts[i];
		// merkeze yakın olanlar önce gelir
		const order = i / count;
		const delay = (order * 0.6 + st.delay * 0.4) * 0.7;
		const k = easeFn('out')(clamp01(((frame - from) / dur - delay) / 0.3));
		const kk = Math.min(1, k);
		const p = t.clone().multiplyScalar(radius).addScaledVector(st.dir, (1 - kk) * 90 * radius);
		d.position.copy(p);
		d.rotation.set(0.3, st.spin + frame * 0.02 * st.rate, 0);
		d.scale.setScalar(kk <= 0 ? 1e-4 : radius);
		d.updateMatrix();
		im.setMatrixAt(i, d.matrix);
	});
	im.instanceMatrix.needsUpdate = true;
	return <primitive object={im} />;
};

/** Dünya–Satürn ortak kütle merkezi sistemi. 1 birim = 1000 km, merkezler arası 384,4 birim, kütle oranı 95,16.
 *  Barycenter orijinde; Satürn yalnızca ≈4,0 birimlik küçük bir daire çizer (Satürn yarıçapı 60,27). */
export const BaryOrbit: React.FC<{th0?: number; omega?: number; sun?: V3; saturnTilt?: [number, number]; trail?: number; path?: number | NumKey[]; marker?: number | NumKey[]}> = ({th0 = 0, omega = 0.2, sun = [0.7, 0.35, 0.6], saturnTilt = [0.12, 0.46], trail = 1.6, path = 1, marker = 1}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const D = 384.4;
	const ratio = 95.16;
	const aE = (D * ratio) / (ratio + 1);
	const aS = D / (ratio + 1);
	const th = th0 + (omega * frame) / fps;
	const earth: V3 = [aE * Math.cos(th), 0, aE * Math.sin(th)];
	const sat: V3 = [-aS * Math.cos(th), 0, -aS * Math.sin(th)];
	const pathOp = num(frame, path, 1);
	const mk = num(frame, marker, 1);

	const orbit = useMemo(() => {
		const pts: number[] = [];
		for (let i = 0; i <= 256; i++) pts.push(Math.cos((i / 256) * Math.PI * 2) * aE, 0, Math.sin((i / 256) * Math.PI * 2) * aE);
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
		return new THREE.Line(g, new THREE.LineBasicMaterial({color: '#7fb8ff', transparent: true, opacity: 0.3, toneMapped: false, depthWrite: false}));
	}, [aE]);
	(orbit.material as THREE.LineBasicMaterial).opacity = 0.32 * pathOp;

	const tr = useMemo(() => {
		const n = 90;
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
		g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
		const l = new THREE.Line(g, new THREE.LineBasicMaterial({vertexColors: true, transparent: true, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending}));
		l.frustumCulled = false;
		return l;
	}, []);
	{
		const pa = tr.geometry.attributes.position as THREE.BufferAttribute;
		const ca = tr.geometry.attributes.color as THREE.BufferAttribute;
		const n = pa.count;
		for (let i = 0; i < n; i++) {
			const a = th - (1 - i / (n - 1)) * trail;
			pa.setXYZ(i, aE * Math.cos(a), 0.2, aE * Math.sin(a));
			const f = Math.pow(i / (n - 1), 1.6);
			ca.setXYZ(i, 0.4 * f, 0.75 * f, 1.0 * f);
		}
		pa.needsUpdate = true;
		ca.needsUpdate = true;
	}
	const mat = useMemo(() => new THREE.SpriteMaterial({map: glowTexture(), color: '#ffe9a8', transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false}), []);
	mat.opacity = mk;
	const satPath = useMemo(() => {
		const pts: number[] = [];
		for (let i = 0; i <= 64; i++) pts.push(Math.cos((i / 64) * Math.PI * 2) * aS, 0, Math.sin((i / 64) * Math.PI * 2) * aS);
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
		return new THREE.Line(g, new THREE.LineBasicMaterial({color: '#ffd98a', transparent: true, opacity: 0.9, toneMapped: false, depthTest: false}));
	}, [aS]);
	(satPath.material as THREE.LineBasicMaterial).opacity = 0.9 * mk;
	return (
		<group>
			<primitive object={orbit} />
			<primitive object={tr} />
			<group position={sat}>
				<Planet body="saturn" radius={60.268} tilt={saturnTilt} sun={sun} spinRate={0.18} />
			</group>
			<group position={earth}>
				<Planet body="earth" radius={6.371} tilt={[0, 0.41]} sun={sun} spinRate={0.5} atmo={1} />
			</group>
			{mk > 0.01 ? (
				<group renderOrder={20}>
					<primitive object={satPath} />
					<sprite material={mat} scale={[16, 16, 1]} renderOrder={21} />
				</group>
			) : null}
		</group>
	);
};
