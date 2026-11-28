// Sinematik kamera: anahtar karelerden Catmull-Rom yolu, global yumuşatma, odak hedefi, FOV (dolly-zoom),
// yatış (roll) ve el kamerası titreşimi. Tüm değerler kareye bağlı → geri sarılabilir, deterministik.
import React from 'react';
import {useThree} from '@react-three/fiber';
import {useCurrentFrame} from 'remotion';
import {noise2D} from '@remotion/noise';
import * as THREE from 'three';
import {catmull, easeFn, V3} from '../core/math';
import {clamp01, lerp} from '../../lib/anim';
import {useMotion} from '../physics/motion';

/** f: karakter takibi ağırlığı (0 sabit, 1 = konum/hedef y'si karakterin y'sine eklenir) */
export type CamKey = {t: number; pos: V3; target: V3; fov?: number; roll?: number; f?: number};
export type CameraSpec = {
	keys: CamKey[];
	/** Tüm yol boyunca hız eğrisi (varsayılan 'cine': yumuşak kalkış/iniş) */
	ease?: string;
	/** El kamerası titreşimi (metre) */
	shake?: number;
	/** 'pchip': aşırı salınımsız tekdüze kübik (zaman duyarlı); varsayılan 'catmull' */
	interp?: 'catmull' | 'pchip';
	/** Yol ölçeği / ofseti: aynı hareketi başka sahnede yeniden kullanmak için */
	offset?: V3;
};

const pchipAt = (ts: number[], vs: number[], x: number) => {
	const n = ts.length;
	if (x <= ts[0]) return vs[0];
	if (x >= ts[n - 1]) return vs[n - 1];
	let i = 0;
	while (i < n - 2 && x > ts[i + 1]) i++;
	const h = ts.slice(0, -1).map((t, j) => ts[j + 1] - t);
	const d = h.map((hh, j) => (vs[j + 1] - vs[j]) / Math.max(1e-9, hh));
	const slope = (j: number) => {
		if (j === 0) return d[0];
		if (j === n - 1) return d[n - 2];
		if (d[j - 1] * d[j] <= 0) return 0;
		const w1 = 2 * h[j] + h[j - 1];
		const w2 = h[j] + 2 * h[j - 1];
		return (w1 + w2) / (w1 / d[j - 1] + w2 / d[j]);
	};
	const m0 = slope(i);
	const m1 = slope(i + 1);
	const s = (x - ts[i]) / h[i];
	const s2 = s * s;
	const s3 = s2 * s;
	return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * h[i] * m0 + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * h[i] * m1;
};

export const sample = (keys: CamKey[], frame: number, e: (x: number) => number, interp: 'catmull' | 'pchip' = 'catmull') => {
	if (interp === 'pchip' && keys.length > 1) {
		const t0 = keys[0].t;
		const t1 = keys[keys.length - 1].t;
		const T = t0 + e(clamp01((frame - t0) / Math.max(1, t1 - t0))) * (t1 - t0);
		const ts = keys.map((k) => k.t);
		const P = (get: (k: CamKey) => number) => pchipAt(ts, keys.map(get), T);
		return {
			pos: [P((k) => k.pos[0]), P((k) => k.pos[1]), P((k) => k.pos[2])] as V3,
			target: [P((k) => k.target[0]), P((k) => k.target[1]), P((k) => k.target[2])] as V3,
			fov: P((k) => k.fov ?? 35),
			roll: P((k) => k.roll ?? 0),
			f: P((k) => k.f ?? 0),
		};
	}
	const n = keys.length;
	if (n === 1) return {pos: keys[0].pos, target: keys[0].target, fov: keys[0].fov ?? 35, roll: keys[0].roll ?? 0, f: keys[0].f ?? 0};
	const t0 = keys[0].t;
	const t1 = keys[n - 1].t;
	const T = t0 + e(clamp01((frame - t0) / Math.max(1, t1 - t0))) * (t1 - t0);
	let i = 0;
	while (i < n - 2 && T > keys[i + 1].t) i++;
	const a = keys[i];
	const b = keys[i + 1];
	const u = clamp01((T - a.t) / Math.max(1e-6, b.t - a.t));
	const k0 = keys[Math.max(0, i - 1)];
	const k3 = keys[Math.min(n - 1, i + 2)];
	return {
		pos: catmull(k0.pos, a.pos, b.pos, k3.pos, u),
		target: catmull(k0.target, a.target, b.target, k3.target, u),
		fov: lerp(a.fov ?? 35, b.fov ?? 35, u),
		roll: lerp(a.roll ?? 0, b.roll ?? 0, u),
		f: lerp(a.f ?? 0, b.f ?? 0, u),
	};
};

export const CameraRig: React.FC<{spec: CameraSpec}> = ({spec}) => {
	const frame = useCurrentFrame();
	const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
	const s = sample(spec.keys, frame, easeFn(spec.ease ?? 'cine'), spec.interp);
	const mo = useMotion();
	const yF = (mo?.state.y ?? 0) * s.f;
	s.pos = [s.pos[0], s.pos[1] + yF, s.pos[2]];
	s.target = [s.target[0], s.target[1] + yF, s.target[2]];
	const sh = spec.shake ?? 0.012;
	const o = spec.offset ?? [0, 0, 0];
	const jx = noise2D('camx', frame * 0.035, 0) * sh;
	const jy = noise2D('camy', frame * 0.035, 3) * sh;
	// Render öncesi senkron güncelleme (ThreeCanvas her karede yeniden çizer)
	camera.position.set(s.pos[0] + o[0] + jx, s.pos[1] + o[1] + jy, s.pos[2] + o[2]);
	camera.up.set(Math.sin(s.roll), Math.cos(s.roll), 0);
	camera.lookAt(s.target[0] + o[0] + jx * 0.5, s.target[1] + o[1] + jy * 0.5, s.target[2] + o[2]);
	if (camera.fov !== s.fov) {
		camera.fov = s.fov;
		camera.updateProjectionMatrix();
	}
	return null;
};
