import {AnimationMixer, LoopOnce, type AnimationClip, type Object3D} from 'three';

export const clipTravel = (clip: AnimationClip, seconds: number, loop: boolean) => {
	const speed = clip.userData?.groundSpeedMetersPerSecond;
	if (typeof speed !== 'number' || !Number.isFinite(speed) || speed <= 0) return 0;
	const elapsed = Math.max(0, seconds);
	return speed * (loop ? elapsed : Math.min(elapsed, clip.duration));
};

export const createClipPlayer = (model: Object3D, clip: AnimationClip) => {
	const mixer = new AnimationMixer(model);
	const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
	action.clampWhenFinished = true;

	return {
		sample(seconds: number, loop: boolean) {
			const elapsed = Math.max(0, seconds);
			const time = loop ? elapsed % clip.duration : Math.min(elapsed, clip.duration);
			// Reset even after reaching the end; Remotion may render frames out of order.
			action.reset().play();
			mixer.setTime(time);
		},
		stop() {
			action.stop();
		},
	};
};
