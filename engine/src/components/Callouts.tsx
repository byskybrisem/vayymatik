// 3D noktaya bağlı etiketler: kamera yolundan ekran konumu hesaplanır, çizgi + nokta + etiket çizilir.
import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import {ease, prog} from '../lib/anim';
import {colorOf, FONTS, useBrand} from '../lib/theme';
import {trUpper} from '../lib/tr';

export type CalloutSpec = {
	text: string;
	sub?: string;
	/** sahne koordinatı */
	anchor: [number, number, number];
	from: number;
	dur: number;
	/** etiketin çapadan piksel ofseti */
	dx?: number;
	dy?: number;
	align?: 'left' | 'right' | 'center';
	color?: string;
	size?: number;
	noLine?: boolean;
	/** true: çapanın y'si karakterin y'sine eklenir */
	follow?: boolean;
};

const Callout: React.FC<{c: CalloutSpec; project: (p: [number, number, number], follow?: boolean) => [number, number]}> = ({c, project}) => {
	const frame = useCurrentFrame();
	const brand = useBrand();
	const f = frame - c.from;
	if (f < 0 || f > c.dur) return null;
	const inP = prog(f, 0, 10, ease.out);
	const outP = prog(f, c.dur - 7, 7, ease.in);
	const op = inP * (1 - outP);
	const [ax, ay] = project(c.anchor, c.follow);
	const lx = ax + (c.dx ?? 0);
	const ly = ay + (c.dy ?? 0);
	const col = colorOf(brand, c.color ?? 'gold');
	const size = c.size ?? 62;
	const lineP = prog(f, 0, 12, ease.out);
	const pulse = 1 + 0.5 * Math.sin(f * 0.25);
	const al = c.align ?? 'left';
	const tx = al === 'left' ? '0%' : al === 'right' ? '-100%' : '-50%';
	return (
		<div style={{position: 'absolute', inset: 0, pointerEvents: 'none', opacity: op}}>
			{!c.noLine ? (
				<svg width={1080} height={1920} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
					<line x1={ax} y1={ay} x2={ax + (lx - ax) * lineP} y2={ay + (ly - ay) * lineP} stroke={col} strokeWidth={4} strokeLinecap="round" opacity={0.95} />
					<circle cx={ax} cy={ay} r={9} fill={col} />
					<circle cx={ax} cy={ay} r={9 + 12 * pulse} fill="none" stroke={col} strokeWidth={3} opacity={0.5 / pulse} />
				</svg>
			) : null}
			<div
				data-safe="callout"
				style={{
					position: 'absolute',
					left: Math.max(70, Math.min(950, lx)),
					top: ly,
					transform: `translate(${tx}, -50%) translateY(${interpolate(inP, [0, 1], [18, 0])}px)`,
					background: 'rgba(4,8,18,0.66)',
					borderLeft: `7px solid ${col}`,
					borderRadius: 14,
					padding: '8px 22px 12px 20px',
					boxShadow: '0 14px 40px rgba(0,0,0,0.5)',
					whiteSpace: 'pre',
				}}
			>
				<div style={{fontFamily: FONTS.display, fontSize: size, lineHeight: 1.05, letterSpacing: 1, color: col, textShadow: '0 4px 16px rgba(0,0,0,0.85)'}}>{trUpper(c.text)}</div>
				{c.sub ? <div style={{fontFamily: FONTS.sans, fontWeight: 800, fontSize: Math.round(size * 0.42), color: '#E6EDF5', letterSpacing: 1.5, marginTop: 2}}>{trUpper(c.sub)}</div> : null}
			</div>
		</div>
	);
};

export const Callouts: React.FC<{items: CalloutSpec[]; project: (p: [number, number, number], follow?: boolean) => [number, number]}> = ({items, project}) => (
	<>
		{items.map((c, i) => (
			<Callout key={i} c={c} project={project} />
		))}
	</>
);
