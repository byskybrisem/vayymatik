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

export const useEarthTextureShared = (needed: boolean): THREE.Texture | null => {
    const [texture,setTexture]=useState(memo);
    const invalidate=useThree(s=>s.invalidate);
    useEffect(()=>{
        if(!needed || texture) return;
        const handle=delayRender('earth texture');
        let active=true;
        load().then(tx=>{
            if(active){setTexture(tx);invalidate();}
        }).catch(cancelRender);
        return ()=>{active=false;continueRender(handle);};
    },[needed,texture,invalidate]);
    return needed ? texture : null;
};
