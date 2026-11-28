// Tünel HUD'u (DOM/SVG): hız göstergesi, yerçekimi oku, konum çubuğu, hız çizgileri ve ideal-gerçek grafiği.
// Her şey motion.tsx durumundan türer → sayı yok, yalnızca göreli gösterim ("uydurma değer verme" kuralı).
import React from 'react';
import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {ease, prog} from '../lib/anim';
import {FONTS} from '../lib/theme';
import {MotionSpec, motionAt, sampleCurve} from '../three/physics/motion';

export type HudSpec = {
	/** her bileşen: görünme aralığı (kare; TIME_KEYS ile çevrilir) */
	gauge?: {from: number; to: number};
	gravity?: {from: number; to: number};
	minimap?: {from: number; to: number};
	streaks?: {from: number; to: number};
	graph?: {from: number; to: number; t0: number; t1: number};
};

const win = (frame: number, w?: {from: number; to: number}) => {
	if (!w || frame < w.from || frame > w.to) return 0;
	return prog(frame - w.from, 0, 10, ease.out) * (1 - prog(frame - w.to + 8, 0, 8, ease.in));
};

const hash = (i: number) => {
	const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
	return x - Math.floor(x);
};

const Gauge: React.FC<{speed: number; op: number; peak: boolean; frame: number}> = ({speed, op, peak, frame}) => {
	const cx = 150;
	const cy = 150;
	const r = 118;
	const a = Math.PI * (1 - speed); // π (sol) → 0 (sağ)
	const nx = cx + Math.cos(a) * (r - 14);
	const ny = cy - Math.sin(a) * (r - 14);
	const arc = (t: number) => `${cx + Math.cos(Math.PI * (1 - t)) * r} ${cy - Math.sin(Math.PI * (1 - t)) * r}`;
	const hot = `hsl(${interpolate(speed, [0, 1], [190, 12])}, 95%, 58%)`;
	const pk = peak ? 0.6 + 0.4 * Math.sin(frame * 0.7) : 0;
	return (
		<div style={{position: 'absolute', left: 70, top: 300, width: 300, height: 215, opacity: op, background: 'rgba(4,8,18,0.55)', borderRadius: 24, border: '2px solid rgba(255,255,255,0.14)'}}>
			<svg width={300} height={215} viewBox="0 0 300 215" style={{overflow: 'visible'}}>
				<path d={`M ${arc(0)} A ${r} ${r} 0 0 1 ${arc(1)}`} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={18} strokeLinecap="round" />
				<path d={`M ${arc(0)} A ${r} ${r} 0 0 1 ${arc(Math.max(0.001, speed))}`} fill="none" stroke={hot} strokeWidth={16} strokeLinecap="round" style={{filter: `drop-shadow(0 0 ${10 + pk * 14}px ${hot})`}} />
				{Array.from({length: 11}, (_, i) => {
					const t = i / 10;
					const x1 = cx + Math.cos(Math.PI * (1 - t)) * (r + 14);
					const y1 = cy - Math.sin(Math.PI * (1 - t)) * (r + 14);
					const x2 = cx + Math.cos(Math.PI * (1 - t)) * (r + 24);
					const y2 = cy - Math.sin(Math.PI * (1 - t)) * (r + 24);
					return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.45)" strokeWidth={3} />;
				})}
				<line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#fff" strokeWidth={7} strokeLinecap="round" style={{filter: 'drop-shadow(0 0 8px rgba(255,255,255,0.8))'}} />
				<circle cx={cx} cy={cy} r={13} fill="#fff" />
				<text x={cx} y={cy + 56} textAnchor="middle" fontFamily={FONTS.display} fontSize={peak ? 40 : 56} fill={peak ? '#FFC83D' : '#fff'} letterSpacing={3}>
					{peak ? 'EN YÜKSEK HIZ' : 'HIZ'}
				</text>
			</svg>
		</div>
	);
};

const Gravity: React.FC<{g: number; op: number}> = ({g, op}) => {
	const mag = Math.abs(g);
	const up = g > 0;
	const L = 36 + mag * 130;
	const cx = 150;
	const cy = 120;
	const y2 = up ? cy - L / 2 : cy + L / 2;
	const y1 = up ? cy + L / 2 : cy - L / 2;
	const head = 34;
	const hy = up ? y2 + head : y2 - head;
	return (
		<div style={{position: 'absolute', left: 660, top: 300, width: 300, height: 215, opacity: op, background: 'rgba(4,8,18,0.55)', borderRadius: 24, border: '2px solid rgba(255,255,255,0.14)'}}>
			<svg width={300} height={215} viewBox="0 0 300 215" style={{overflow: 'visible'}}>
				<line x1={cx} y1={y1} x2={cx} y2={hy} stroke="#46d9ff" strokeWidth={14} strokeLinecap="round" opacity={0.35 + mag * 0.65} style={{filter: 'drop-shadow(0 0 12px #46d9ff)'}} />
				<polygon points={`${cx},${y2} ${cx - 30},${hy} ${cx + 30},${hy}`} fill="#46d9ff" opacity={0.35 + mag * 0.65} style={{filter: 'drop-shadow(0 0 12px #46d9ff)'}} />
				<circle cx={cx} cy={cy} r={5} fill="#fff" opacity={0.7} />
				<text x={cx} y={cy + 100} textAnchor="middle" fontFamily={FONTS.display} fontSize={44} fill="#fff" letterSpacing={3}>
					YERÇEKİMİ
				</text>
			</svg>
		</div>
	);
};

const Minimap: React.FC<{y: number; op: number; A: number}> = ({y, op, A}) => {
	const top = 560;
	const H = 560;
	const cy = top + H / 2;
	const py = cy - (y / A) * (H / 2);
	return (
		<div style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, opacity: op, pointerEvents: 'none'}}>
			<svg width={1080} height={1920} style={{position: 'absolute', inset: 0}}>
				<rect x={914} y={top} width={8} height={H} rx={4} fill="rgba(255,255,255,0.22)" />
				<circle cx={918} cy={cy} r={16} fill="none" stroke="#FFC83D" strokeWidth={4} />
				<circle cx={918} cy={top} r={7} fill="#fff" opacity={0.7} />
				<circle cx={918} cy={top + H} r={7} fill="#fff" opacity={0.7} />
				<circle cx={918} cy={py} r={13} fill="#46d9ff" style={{filter: 'drop-shadow(0 0 12px #46d9ff)'}} />
			</svg>
		</div>
	);
};

const Streaks: React.FC<{speed: number; vdir: number; op: number; frame: number}> = ({speed, vdir, op, frame}) => {
	const lines = Array.from({length: 22}, (_, i) => {
		const side = i % 2 ? 1 : -1;
		const x = side < 0 ? 18 + hash(i) * 150 : 912 + hash(i + 40) * 150;
		const len = 120 + hash(i + 7) * 360;
		const spd = 24 + hash(i + 3) * 40;
		const y = (((hash(i + 11) * 2400 - vdir * frame * spd * (0.4 + speed)) % 2400) + 2400) % 2400 - 240;
		return <rect key={i} x={x} y={y} width={3 + hash(i + 5) * 3} height={len} rx={2} fill="#bfefff" opacity={0.15 + hash(i) * 0.35} />;
	});
	return (
		<div style={{position: 'absolute', inset: 0, opacity: op * Math.pow(speed, 1.6), pointerEvents: 'none'}}>
			<svg width={1080} height={1920} style={{position: 'absolute', inset: 0}}>{lines}</svg>
		</div>
	);
};

const Graph: React.FC<{spec: MotionSpec; w: {from: number; to: number; t0: number; t1: number}; t: number; op: number}> = ({spec, w, t, op}) => {
	const X0 = 80;
	const X1 = 930;
	const Y0 = 345;
	const H = 220;
	const mid = Y0 + H / 2;
	const sx = (tt: number) => X0 + ((tt - w.t0) / (w.t1 - w.t0)) * (X1 - X0);
	const sy = (v: number) => mid - v * (H / 2) * 0.92;
	const ideal = sampleCurve(spec, w.t0, w.t1, 120, true);
	const real = sampleCurve(spec, w.t0, w.t1, 120, false).filter((p) => p.t <= t);
	const path = (pts: {t: number; y: number}[]) => pts.map((p, i) => `${i ? 'L' : 'M'} ${sx(p.t).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ');
	const cur = motionAt(t, spec);
	const A = spec.R + (spec.stand ?? 0.5);
	return (
		<div style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, opacity: op, pointerEvents: 'none'}}>
			<svg width={1080} height={1920} style={{position: 'absolute', inset: 0}}>
				<rect x={X0 - 24} y={Y0 - 56} width={X1 - X0 + 48} height={H + 112} rx={22} fill="rgba(4,8,18,0.66)" stroke="rgba(255,255,255,0.14)" strokeWidth={2} />
				<line x1={X0} y1={mid} x2={X1} y2={mid} stroke="rgba(255,255,255,0.28)" strokeWidth={2} strokeDasharray="6 8" />
				<path d={path(ideal)} fill="none" stroke="#46d9ff" strokeWidth={5} strokeDasharray="14 10" opacity={0.95} />
				<path d={path(real)} fill="none" stroke="#FFB020" strokeWidth={8} strokeLinecap="round" style={{filter: 'drop-shadow(0 0 10px rgba(255,176,32,0.8))'}} />
				<circle cx={sx(t)} cy={sy(cur.y / A)} r={11} fill="#FFB020" />
				<circle cx={sx(t)} cy={sy(cur.yIdeal / A)} r={8} fill="none" stroke="#46d9ff" strokeWidth={4} />
				<text x={X0} y={Y0 - 18} fontFamily={FONTS.display} fontSize={44} fill="#46d9ff" letterSpacing={2}>İDEAL</text>
				<text x={X1} y={Y0 - 18} textAnchor="end" fontFamily={FONTS.display} fontSize={44} fill="#FFB020" letterSpacing={2}>GERÇEK</text>
				<text x={(X0 + X1) / 2} y={Y0 + H + 40} textAnchor="middle" fontFamily={FONTS.sans} fontWeight={800} fontSize={26} fill="#E6EDF5" letterSpacing={2}>KONUM · ZAMAN</text>
			</svg>
		</div>
	);
};

export const TunnelHud: React.FC<{spec: MotionSpec; hud: HudSpec}> = ({spec, hud}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const t = frame / fps;
	const st = motionAt(t, spec);
	const A = spec.R + (spec.stand ?? 0.5);
	const peak = st.phase === 1 && st.speed > 0.985;
	return (
		<>
			{win(frame, hud.streaks) > 0 ? <Streaks speed={st.speed} vdir={st.vdir} op={win(frame, hud.streaks)} frame={frame} /> : null}
			{win(frame, hud.gauge) > 0 ? <Gauge speed={st.speed} op={win(frame, hud.gauge)} peak={peak} frame={frame} /> : null}
			{win(frame, hud.gravity) > 0 ? <Gravity g={st.g} op={win(frame, hud.gravity)} /> : null}
			{win(frame, hud.minimap) > 0 ? <Minimap y={st.y} A={A} op={win(frame, hud.minimap)} /> : null}
			{hud.graph && win(frame, hud.graph) > 0 ? <Graph spec={spec} w={hud.graph} t={t} op={win(frame, hud.graph)} /> : null}
		</>
	);
};
