// 7 · "Ve bu... daha ilk bölüm." The whole universe is on the phone in his hand; the camera swings round to the first frame of the film (loop).
import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Shot, buildEnv, hairEnv, useAsset } from "./lib/shot";
import { Hero, armPhone, armRest, blink, loadHero } from "./lib/hero";
import { ENV, Sparks, clamp01, lerp, rnd, smooth } from "./lib/fx";
import { WIDE, buildWorld } from "./lib/world";
import { buildSpace } from "./lib/sets";

const SW = 0.078 * 1.12, SH = 0.166 * 1.12, FOV0 = 62;
const Final: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame(), { width, height, fps, durationInFrames } = useVideoConfig(), t = f / fps, d = useAsset(loadHero), left = (f - durationInFrames) / fps; if (!d) return null;
  const T = durationInFrames / fps, out = smooth((t - 0.10) / 1.5), u = clamp01((t - 0.10) / (T - 0.12));
  return (
    <Shot width={width} height={height} f={f} cam={{ pos: [0, 1.3, 0.1], look: [0, 1.2, 0.3], fov: 50 }} env={ENV.night} envK={0.30} bg="#04050d" bloom={lerp(0.7, 0.55, out)} bloomThreshold={1} exposure={lerp(1.08, 1.12, out)} dof={{ cInf: lerp(0, 13, smooth((t - 0.5) / 1.2)), focus: [lerp(-0.03, 0, smooth(u * 2 - 1)), lerp(1.2, 1.43, smooth(u * 2 - 0.9)), lerp(0.26, 0.12, smooth(u * 2 - 0.9))] }} sun={{ pos: [-2.2, 3, 3.4], target: [0, 1.2, 0], color: "#ffe9d2", k: 0.55, size: 1.1 }}
      build={(s) => {
        const rt = new THREE.WebGLRenderTarget(1080, 2298, { type: THREE.HalfFloatType, samples: 4 }), inner = new THREE.Scene(), icam = new THREE.PerspectiveCamera(46, SW / SH, 0.05, 600), w = buildWorld(d), sun = new THREE.DirectionalLight("#ffe9cf", 2.2);
        sun.position.set(-5, 5.1, 6); sun.target.position.set(0, -1.4, 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0004; const o = sun.shadow.camera; o.left = o.bottom = -4.6; o.right = o.top = 4.6; o.near = 0.1; o.far = 60; o.updateProjectionMatrix(); inner.background = new THREE.Color("#04060f"); inner.add(w.group, sun, sun.target);
        const h = new Hero(d, { screenTex: rt.texture }), g = new THREE.Group(), space = buildSpace(3), glow = new THREE.PointLight("#8fd0ff", 0.09, 3, 2), rim = new THREE.PointLight("#8a5cff", 3, 6, 2), dust = new Sparks(160, ["#9fd8ff", "#ffffff"], 1.6, 0.0035); space.group.position.z = -4; rim.position.set(0.9, 2.0, -0.9); g.add(h.root, space.group, glow, rim, dust.mesh);
        const st = { frame: -1, t: 0 }; h.screen.onBeforeRender = (gl) => { if (st.frame === st.t) return; st.frame = st.t; const old = gl.getRenderTarget(); inner.environment = buildEnv(gl as THREE.WebGLRenderer, ENV.dawn); inner.environmentIntensity = 0.72; hairEnv(ENV.dawn, 0.72); gl.setRenderTarget(rt); gl.clear(); gl.render(inner, icam); gl.setRenderTarget(old); hairEnv(ENV.night, 0.30); };
        g.userData = { h, w, icam, rt, space, glow, dust, st }; s.add(g); return g;
      }}
      update={(r, _f, c) => {
        const { h, w, icam, rt, space, glow, dust, st } = r.userData as { h: Hero; w: ReturnType<typeof buildWorld>; icam: THREE.PerspectiveCamera; rt: THREE.WebGLRenderTarget; space: ReturnType<typeof buildSpace>; glow: THREE.PointLight; dust: Sparks; st: { frame: number; t: number } };
        st.t = f; const res = out < 0.35 ? 1080 : 540, rh = Math.round((res * SH) / SW); if (rt.width !== res) rt.setSize(res, rh);
        const W = WIDE(t); icam.position.set(...W.pos); icam.lookAt(...W.look); icam.fov = (360 / Math.PI) * Math.atan(Math.tan((W.fov * Math.PI) / 360) * (SH / (SW * (1920 / 1080)))); icam.updateProjectionMatrix(); icam.updateMatrixWorld(true); w.update(t + 4.66, 1, 1.5 + t, 1, icam, true);
        const q = left, br = Math.sin(q * 1.9) * 0.012, sway = Math.sin(q * 0.9) * 0.012; // ends on the pose of Hook at t = 0
        h.set({ hipRot: [0, sway, 0], spine: [0.05 + br * 0.6, sway, 0], neck: [0.24, 0.04, -0.03], armR: { ...armPhone, to: [-0.055, 0.262 + br * 0.4, 0.285] }, armL: armRest(1, br), look: [-0.08, -0.30], blink: Math.max(0, blink(t, 21) * (t < T - 0.5 ? 1 : 0)), smile: lerp(0.35, 0.1, smooth((u - 0.7) / 0.3)), brow: 0, squint: 0.35 }); h.sync(c); h.screenMat.color.setScalar(lerp(1, 1.25, out)); space.update(left, 0.10);
        h.root.updateMatrixWorld(true); const C = new THREE.Vector3(), Q = new THREE.Quaternion(); h.screen.getWorldPosition(C); h.screen.getWorldQuaternion(Q); const N = new THREE.Vector3(0, 0, 1).applyQuaternion(Q), U = new THREE.Vector3(0, 1, 0).applyQuaternion(Q); glow.position.copy(C).addScaledVector(N, 0.06); glow.intensity = 0.085;
        dust.set((i, o) => { o.set((rnd(i, 1) - 0.5) * 1.6, 0.9 + ((rnd(i, 2) + left * 0.03 + 1) % 1) * 1.0, -0.35 - 1.2 * rnd(i, 3)); return 0.5 + 0.5 * Math.sin(left * 1.5 + i); });
        const cam = c as THREE.PerspectiveCamera, d0 = (SH * ((SW * 1920) / 1080 / SH)) / 2 / Math.tan((FOV0 * Math.PI) / 360), p0 = C.clone().addScaledVector(N, d0);
        const path = new THREE.CatmullRomCurve3([p0, p0.clone().add(new THREE.Vector3(0.16, 0.05, 0.0)), new THREE.Vector3(0.62, 1.42, 0.10), new THREE.Vector3(0.66, 1.42, 0.62), new THREE.Vector3(0.16, 1.47, 0.86)], false, "centripetal"), e = lerp(smooth(u), u, 0.15), L = C.clone().lerp(new THREE.Vector3(0.02, 1.33, 0.16), smooth((e - 0.12) / 0.4)).lerp(new THREE.Vector3(0.015, 1.462, 0.1), smooth((e - 0.55) / 0.45));
        path.getPoint(e, cam.position); cam.up.copy(U).lerp(new THREE.Vector3(0, 1, 0), smooth(e / 0.35)).normalize(); cam.lookAt(L); cam.up.set(0, 1, 0); cam.rotateZ(((-4 * smooth((e - 0.6) / 0.4)) * Math.PI) / 180); cam.fov = e < 0.45 ? lerp(FOV0, 40, smooth(e / 0.45)) : lerp(40, 23, smooth((e - 0.45) / 0.55)); cam.near = 0.01; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      }} />
  );
};
export default Final;
