// Dünya kesiti (TEMSİLİ): kabuk, manto, dış çekirdek, iç çekirdek; Satürn eksenine doğru ölçek dışı uzayan katı yüzey gelgiti.
// Yarıçaplar (R'ye oranla): iç çekirdek 0,19 · dış çekirdek 0,546 · manto 0,996 (PREM yaklaşık değerleri).
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {num, NumKey} from '../core/math';
import {useEarthTextureShared} from './earthTex';

export type EarthSectionProps = {
	radius?: number;
	/** katı gelgit uzaması (+x ekseni Satürn'e bakar): x ölçeği 1+e, yanlar 1−e/2. Ölçek dışı abartı. */
	deform?: number | NumKey[];
	/** Dünya'nın kendi dönüşü (rad/sn) */
	spinRate?: number;
	/** başlangıç dönüşü (rad) */
	spin0?: number;
	/** kesit kama açısı (radyan) */
	wedge?: number;
	pin?: boolean;
};

const LAYERS: {a: number; b: number; color: string; emissive: string; ei: number}[] = [
	{a: 0.996, b: 1.0, color: '#4a3a2c', emissive: '#000000', ei: 0},
	{a: 0.546, b: 0.996, color: '#b8431c', emissive: '#6a1c05', ei: 0.7},
	{a: 0.19, b: 0.546, color: '#ff9a2e', emissive: '#ff6a00', ei: 1.1},
	{a: 0.0, b: 0.19, color: '#fff0b8', emissive: '#ffd35a', ei: 1.5},
];

export const EarthSection: React.FC<EarthSectionProps> = ({radius = 1, deform = 0, spinRate = 0.4, spin0 = 0, wedge = Math.PI / 2, pin = true}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const tex = useEarthTextureShared();
	const e = num(frame, deform, 0);
	const phiL = Math.PI * 2 - wedge;
	const phiS = wedge / 2;
	const shell = useMemo(() => new THREE.MeshStandardMaterial({map: tex ?? undefined, roughness: 0.82, side: THREE.DoubleSide, emissive: '#050810', emissiveIntensity: 1}), [tex]);
	const caps = useMemo(
		() =>
			LAYERS.map((L) => {
				const g = new THREE.RingGeometry(L.a, L.b, 72, 1, -Math.PI / 2, Math.PI);
				return {g, m: new THREE.MeshStandardMaterial({color: L.color, emissive: L.emissive, emissiveIntensity: L.ei, roughness: 0.55, side: THREE.DoubleSide})};
			}),
		[],
	);
	// kama kenarları: φ'deki yarı disk, +x yönünü (-cosφ, 0, sinφ) yönüne döndür → ψ = π − φ
	const psi1 = Math.PI - phiS;
	const psi2 = Math.PI - (phiS + phiL);
	if (!tex) return null;
	return (
		<group scale={radius}>
			<group scale={[1 + e, 1 - e / 2, 1 - e / 2]}>
				<group rotation={[0, spin0 + (spinRate * frame) / fps, 0]}>
					<mesh material={shell}>
						<sphereGeometry args={[1, 96, 64, phiS, phiL]} />
					</mesh>
					{[psi1, psi2].map((psi, k) => (
						<group key={k} rotation={[0, psi, 0]}>
							{caps.map((c, i) => (
								<mesh key={i} geometry={c.g} material={c.m} />
							))}
						</group>
					))}
					{pin ? (
						<group rotation={[0, 0.9, -0.6]}>
							<mesh position={[1.04, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
								<coneGeometry args={[0.035, 0.12, 12]} />
								<meshBasicMaterial color="#ff2a3a" toneMapped={false} />
							</mesh>
							<mesh position={[1.13, 0, 0]}>
								<sphereGeometry args={[0.03, 12, 10]} />
								<meshBasicMaterial color="#ffe0e0" toneMapped={false} />
							</mesh>
						</group>
					) : null}
				</group>
			</group>
		</group>
	);
};
