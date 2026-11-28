// Tünel hareketi (tek doğruluk kaynağı): karakter, kamera takibi, ok/HUD hepsi aynı fonksiyondan beslenir.
// Faz 1 (tFall→tFar): kusursuz tünelde kütle çekimi merkeze çeker → basit harmonik hareket y = A·cos(θ).
//   Merkezde hız en yüksek, merkezden sonra yerçekimi ters yönde çeker → yavaşlar → karşı uca varınca hız ≈ 0.
// Faz 2 (tFar→): zaman hızlandırılmış salınım. İdeal: sönümsüz. Gerçek: hava direnci + sürtünme → üstel sönüm, merkeze yakın durur.
// Tüm zamanlar saniye (JSON'da TIME_KEYS dışı adlar: Python hattı bunları kareye ÇEVİRMEZ).
import React, {createContext, useContext} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';

export type MotionSpec = {
	/** Dünya yarıçapı (sahne birimi) */
	R: number;
	/** Başlangıç/bitiş durağında gövde merkezinin yüzeyden ek mesafesi */
	stand?: number;
	tFall: number;
	tFar: number;
	/** Faz 2 salınım periyodu (sn, hızlandırılmış zaman) */
	swingPeriod: number;
	/** Gerçek karakterin sönümünün başladığı an (sn) */
	dampFrom: number;
	/** Sönüm zaman sabiti (sn) */
	dampTau: number;
};

export type MotionState = {
	/** gerçek konum (y, sahne birimi; +yukarı) */
	y: number;
	/** sönümsüz ideal konum */
	yIdeal: number;
	/** 0..1 normalize hız (o fazdaki en yüksek hıza göre) */
	speed: number;
	/** +1 yukarı, −1 aşağı hareket */
	vdir: number;
	/** yerçekimi: işaret = ekranda yönü (+ yukarı), büyüklük 0..1 */
	g: number;
	/** 0 durağan, 1 faz 1, 2 faz 2 */
	phase: 0 | 1 | 2;
	/** merkez geçişine göre −1 (öncesi) … +1 (sonrası), sigmoid; HUD için */
	centerness: number;
};

const amp = (m: MotionSpec) => m.R + (m.stand ?? 0.5);

const yAt = (t: number, m: MotionSpec, ideal: boolean) => {
	const A = amp(m);
	if (t <= m.tFall) return A;
	if (t <= m.tFar) return A * Math.cos((Math.PI * (t - m.tFall)) / (m.tFar - m.tFall));
	const tau = t - m.tFar;
	const a = ideal || t < m.dampFrom ? 1 : Math.exp(-(t - m.dampFrom) / m.dampTau);
	return -A * a * Math.cos((2 * Math.PI * tau) / m.swingPeriod);
};

export const motionAt = (t: number, m: MotionSpec): MotionState => {
	const A = amp(m);
	const y = yAt(t, m, false);
	const yIdeal = yAt(t, m, true);
	const dt = 0.02;
	const v = (yAt(t + dt, m, false) - yAt(t - dt, m, false)) / (2 * dt);
	let speed = 0;
	let phase: 0 | 1 | 2 = 0;
	if (t > m.tFall && t <= m.tFar) {
		phase = 1;
		const w = Math.PI / (m.tFar - m.tFall);
		speed = Math.min(1, Math.abs(v) / (A * w));
	} else if (t > m.tFar) {
		phase = 2;
		const w = (2 * Math.PI) / m.swingPeriod;
		speed = Math.min(1, Math.abs(v) / (A * w));
	}
	const g = phase === 0 ? 0 : -Math.sign(y) * Math.min(1, Math.abs(y) / A);
	return {y, yIdeal, speed, vdir: v >= 0 ? 1 : -1, g, phase, centerness: 1 - 2 / (1 + Math.exp(-y / 0.6))};
};

type Ctx = {spec: MotionSpec; at: (frame: number) => MotionState} | null;
const MotionCtx = createContext<Ctx>(null);

export const MotionProvider: React.FC<{spec?: MotionSpec; children: React.ReactNode}> = ({spec, children}) => {
	const {fps} = useVideoConfig();
	if (!spec) return <>{children}</>;
	const at = (frame: number) => motionAt(frame / fps, spec);
	return <MotionCtx.Provider value={{spec, at}}>{children}</MotionCtx.Provider>;
};

export const useMotion = () => {
	const c = useContext(MotionCtx);
	const frame = useCurrentFrame();
	return c ? {spec: c.spec, state: c.at(frame), at: c.at} : null;
};

/** Sürekli [tFall..] eğrisi çizimi için (grafik) */
export const sampleCurve = (m: MotionSpec, t0: number, t1: number, n: number, ideal: boolean) =>
	Array.from({length: n + 1}, (_, i) => {
		const t = t0 + ((t1 - t0) * i) / n;
		return {t, y: yAt(t, m, ideal) / amp(m)};
	});
