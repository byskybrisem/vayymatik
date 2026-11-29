import React from 'react';
import {interpolate, OffthreadVideo, staticFile, useCurrentFrame} from 'remotion';
import {FONTS} from '../lib/theme';
import {trUpper} from '../lib/tr';

type Label = {text: string; from: number; to: number; x: number; y: number; tone?: 'cyan' | 'amber' | 'red' | 'green' | 'white'; size?: number};

const TONES: Record<string, string> = {cyan: '#5fe3ff', amber: '#ffb347', red: '#ff5a4d', green: '#5dff9a', white: '#e8eef5'};

// Blender klibi + isteğe bağlı kısa teknik etiketler (x,y ekran oranı 0-1; from/to sahne karesi).
export const Cinematic: React.FC<{src: string; labels?: Label[]}> = ({src, labels}) => {
	const frame = useCurrentFrame();
	return (
		<div style={{position: 'absolute', inset: 0}}>
			<OffthreadVideo src={staticFile(src)} muted style={{width: '100%', height: '100%'}} />
			{(labels ?? []).map((l, i) => {
				if (frame < l.from || frame > l.to) return null;
				const a = interpolate(frame, [l.from, l.from + 8, l.to - 8, l.to], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
				const tone = TONES[l.tone ?? 'cyan'];
				return (
					<div
						key={i}
						data-safe="tag"
						style={{
							position: 'absolute',
							left: `${l.x * 100}%`,
							top: `${l.y * 100}%`,
							transform: `translate(-50%, ${(1 - a) * 14 - 50}%)`,
							opacity: a,
							display: 'flex',
							alignItems: 'center',
							gap: 10,
							fontFamily: FONTS.ui,
							fontWeight: 700,
							fontSize: l.size ?? 40,
							letterSpacing: 2.5,
							color: '#fff',
							background: 'rgba(4,10,18,0.62)',
							border: `2px solid ${tone}`,
							borderRadius: 10,
							padding: '8px 16px',
							whiteSpace: 'nowrap',
							boxShadow: `0 0 18px ${tone}55`,
						}}
					>
						<span style={{width: 12, height: 12, borderRadius: 6, background: tone, display: 'inline-block'}} />
						{trUpper(l.text)}
					</div>
				);
			})}
		</div>
	);
};
