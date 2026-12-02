import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {clipTravel, createClipPlayer} from '../engine/src/three/character/mpfbPlayback.ts';

const require = createRequire(new URL('../engine/package.json', import.meta.url));
const locate = (path) => pathToFileURL(require.resolve(path)).href;
const {AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3} = await import(locate('three/src/Three.js'));
const {GLTFLoader} = await import(locate('three/addons/loaders/GLTFLoader.js'));
const {clone} = await import(locate('three/addons/utils/SkeletonUtils.js'));
const data = await readFile(new URL('../assets/models/human/human_mpfb_clean_anim.glb', import.meta.url));
const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
const first = clone(gltf.scene);
const second = clone(gltf.scene);
const bone = first.getObjectByName('upperarm01R');
assert(bone?.isBone);
const other = second.getObjectByName(bone.name);
assert.notEqual(bone, other);
const rest = bone.quaternion.clone();
const raised = rest.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.6));
const clip = new AnimationClip('arm-test', 1, [
	new QuaternionKeyframeTrack(`${bone.name}.quaternion`, [0, 1], [...rest.toArray(), ...raised.toArray()]),
]);
const player = createClipPlayer(first, clip);
const closeTo = (q, expected) => assert(1 - Math.abs(q.dot(expected)) < 1e-6);
player.sample(0.5, false);
const middle = bone.quaternion.clone();
assert(middle.angleTo(rest) > 0.2);
player.sample(9, false);
closeTo(bone.quaternion, raised);
player.sample(0.5, false);
closeTo(bone.quaternion, middle);
player.sample(1.5, true);
closeTo(bone.quaternion, middle);
player.sample(-1, false);
closeTo(bone.quaternion, rest);
closeTo(other.quaternion, rest);
player.stop();
console.log('PASS: real MPFB bone, independent skeletons, looping and out-of-order seek');

assert(gltf.animations.some(({name}) => name === 'idle'));
const gesture = gltf.animations.find(({name}) => name === 'gesture_right_arm');
assert(gesture);
const gesturePlayer = createClipPlayer(first, gesture);
gesturePlayer.sample(0, false);
const start = bone.quaternion.clone();
const elbow = first.getObjectByName('lowerarm01R');
assert(elbow?.isBone);
const elbowStart = elbow.quaternion.clone();
gesturePlayer.sample(29 / 30, false);
assert(bone.quaternion.angleTo(start) > 1);
assert(elbow.quaternion.angleTo(elbowStart) > 0.8);
gesturePlayer.sample(0, false);
closeTo(bone.quaternion, start);
closeTo(elbow.quaternion, elbowStart);
gesturePlayer.stop();
console.log('PASS: exported gesture binds to both MPFB arm bones and seeks back to start');

const grip = gltf.animations.find(({name}) => name === 'grip_right');
assert(grip);
const gripPlayer = createClipPlayer(first, grip);
const wrist = first.getObjectByName('wristR');
assert(wrist?.isBone);
const fingertips = [2, 3, 4, 5].map((finger) => first.getObjectByName(`finger${finger}-3R`));
assert(fingertips.every((tip) => tip?.isBone));
const distances = () => fingertips.map((tip) =>
	tip.getWorldPosition(new Vector3()).distanceTo(wrist.getWorldPosition(new Vector3())));
gripPlayer.sample(0, false);
const open = distances();
gripPlayer.sample(29 / 30, false);
assert(distances().every((distance, i) => distance < open[i] * 0.85));
gripPlayer.sample(0, false);
assert(distances().every((distance, i) => Math.abs(distance - open[i]) < 1e-6));
gripPlayer.stop();
console.log('PASS: exported grip brings all four finger joints closer to the wrist and releases');

const fullGrip = gltf.animations.find(({name}) => name === 'grip_full_right');
assert(fullGrip);
const fullGripPlayer = createClipPlayer(first, fullGrip);
const thumb = first.getObjectByName('finger1-3R');
assert(thumb?.isBone);
fullGripPlayer.sample(0, false);
const wristRest = wrist.quaternion.clone();
const thumbDistance = () => thumb.getWorldPosition(new Vector3()).distanceTo(wrist.getWorldPosition(new Vector3()));
const thumbOpen = thumbDistance();
fullGripPlayer.sample(29 / 30, false);
assert(wrist.quaternion.angleTo(wristRest) > 0.2);
assert(thumbDistance() < thumbOpen * 0.8);
fullGripPlayer.sample(0, false);
closeTo(wrist.quaternion, wristRest);
assert(Math.abs(thumbDistance() - thumbOpen) < 1e-6);
fullGripPlayer.stop();
console.log('PASS: full grip moves the wrist and curls the thumb, then returns to rest');

const walk = gltf.animations.find(({name}) => name === 'walk');
assert(walk);
assert.equal(walk.userData.groundSpeedMetersPerSecond, 0.84);
const walker = createClipPlayer(first, walk);
for (const [name, startFrame] of [['footR', 0], ['footL', 20], ['footR', 40]]) {
	const foot = first.getObjectByName(name);
	assert(foot?.isBone);
	const sample = (frame) => {
		const elapsed = frame / 30;
		walker.sample(elapsed, true);
		const position = foot.getWorldPosition(new Vector3());
		position.z += clipTravel(walk, elapsed, true);
		return position;
	};
	const planted = sample(startFrame);
	for (let frame = startFrame + 1; frame <= startFrame + 22; frame++) {
		assert(sample(frame).distanceTo(planted) < 1e-3, `${name} slipped at frame ${frame}`);
	}
}
assert.equal(clipTravel(walk, -1, true), 0);
assert.equal(clipTravel(walk, 10, false), 0.84 * walk.duration);
assert.equal(clipTravel(gesture, 10, true), 0);
walker.stop();
console.log('PASS: matching walk travel keeps both stance feet planted across a loop');
