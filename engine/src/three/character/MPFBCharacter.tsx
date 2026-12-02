import React, {useLayoutEffect, useMemo} from 'react';
import {useLoader} from '@react-three/fiber';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {Box3, SkinnedMesh, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {clipTravel, createClipPlayer} from './mpfbPlayback';

const modelUrl = new URL('../../../../assets/models/human/human_mpfb_clean_anim.glb', import.meta.url).href;

export type CharacterClip = {clip: string; loop?: boolean; startFrame?: number; rootMotion?: boolean};

export const MPFBCharacter: React.FC<{animation?: CharacterClip}> = ({animation}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const gltf = useLoader(GLTFLoader, modelUrl);
	const rig = useMemo(() => {
		const model = clone(gltf.scene);
		let hasSkin = false;
		model.traverse((object) => {
			if (!(object instanceof SkinnedMesh)) return;
			hasSkin = true;
			object.castShadow = true;
			object.receiveShadow = true;
			// The rest-pose bounds do not enclose all possible bone poses.
			object.frustumCulled = false;
		});
		if (!hasSkin) throw new Error('MPFB GLB: skeletal skin missing');
		const bounds = new Box3().setFromObject(model, true);
		const center = bounds.getCenter(new Vector3());
		const height = bounds.max.y - bounds.min.y;
		if (!Number.isFinite(height) || height <= 0) throw new Error('MPFB GLB: invalid model bounds');
		return {model, offset: [-center.x, -bounds.min.y, -center.z] as const, scale: 1.8 / height};
	}, [gltf]);

	const name = animation?.clip;
	const player = useMemo(() => {
		if (name === undefined) return null;
		const clip = gltf.animations.find((candidate) => candidate.name === name);
		if (!clip || !Number.isFinite(clip.duration) || clip.duration <= 0) {
			throw new Error(`MPFB GLB: animation "${name}" is unavailable`);
		}
		return {clip, ...createClipPlayer(rig.model, clip)};
	}, [gltf, rig, name]);

	const elapsed = (frame - (animation?.startFrame ?? 0)) / fps;
	const loop = animation?.loop ?? false;
	const travel = player && animation?.rootMotion !== false ? clipTravel(player.clip, elapsed, loop) : 0;

	useLayoutEffect(() => {
		player?.sample(elapsed, loop);
	}, [player, elapsed, loop]);

	useLayoutEffect(() => () => player?.stop(), [player]);

	return (
		<group scale={rig.scale}>
			<group position={[rig.offset[0], rig.offset[1], rig.offset[2] + travel]}>
				<primitive object={rig.model} />
			</group>
		</group>
	);
};
