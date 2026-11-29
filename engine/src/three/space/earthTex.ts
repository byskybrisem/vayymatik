// Dünya dokusu (NASA Blue Marble, kamu malı; assets/LICENSES.md) — tek yükleme, delayRender ile kare öncesi beklenir.
import {useEffect, useState} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {cancelRender, continueRender, delayRender, staticFile} from 'remotion';

let memo: THREE.Texture | null = null;
let pending: Promise<THREE.Texture> | null = null;

const load = (): Promise<THREE.Texture> => {
	if (memo) return Promise.resolve(memo);
	if (!pending) {
		pending = new Promise((resolve, reject) => {
			new THREE.TextureLoader().load(
				staticFile('shared/earth_bmng_5400.jpg'),
				(tx) => {
					tx.colorSpace = THREE.SRGBColorSpace;
					tx.wrapS = THREE.RepeatWrapping;
					tx.anisotropy = 8;
					tx.minFilter = THREE.LinearMipmapLinearFilter;
					tx.needsUpdate = true;
					memo = tx;
					resolve(tx);
				},
				undefined,
				reject,
			);
		});
	}
	return pending;
};

// paket yüklenirken dokuyu hemen çekmeye başla: sahne bağlanana dek hazır olur (ilk çizimde doku mevcut)
if (typeof window !== 'undefined') void load();

export const useEarthTextureShared = (): THREE.Texture | null => {
	const [t, setT] = useState<THREE.Texture | null>(memo);
	const invalidate = useThree((st) => st.invalidate);
	// delayRender ilk çizimde alınır: Remotion kareyi doku gelene dek bekletir
	const [handle] = useState<number | null>(() => (memo ? null : delayRender('earth texture')));
	useEffect(() => {
		if (handle === null) return;
		load()
			.then((tx) => {
				setT(tx);
				// React yeniden çizsin + R3F bir sonraki rAF'ta tuvale yazsın; ardından kareyi serbest bırak
				const raf = (n: number) => (n <= 0 ? continueRender(handle) : requestAnimationFrame(() => raf(n - 1)));
				raf(4);
				setTimeout(() => undefined, 0);
			})
			.catch((e) => cancelRender(e));
	}, [handle]);
	// doku gelince tuvali açıkça yeniden çizdir (frameloop=demand)
	useEffect(() => {
		if (t) invalidate();
	}, [t, invalidate]);
	return t;
};
