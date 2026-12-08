// Scene 6 "Karar": split screen, two futures. Top = A (gold): Emre walks to the square with the black bag.
// Bottom = B (police blue/red): Emre calls 155 in his flat. Labels pop on the voice: A ~f54 ("A: Gorevi yerine getir"),
// B ~f88 ("B: Polisi ara"); both panels dim in the last 2 s and a small "Kararini yorumlara yaz" line sits above the captions.
import React from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { CamState, GRADE_MORNING, GRADE_NIGHT, ToonShot, V3, lerp, smooth, clamp01, kick } from "./lib/post";
import { buildSquare, Square } from "./lib/square";
import { buildRoom, Room } from "./lib/room";
import { EmreCard, blinkAt, CROPS } from "./lib/emre";
import { PhoneUI } from "./lib/phoneui";
import { blobShadow } from "./lib/kit";

const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
const PW = 1080, PH = 960;

const Label: React.FC<{ letter: string; text: string; color: string; textColor: string; f: number; at: number; top: number }> = ({ letter, text, color, textColor, f, at, top }) => {
  const k = clamp01((f - at) / 9);
  if (k <= 0) return null;
  const s = k < 1 ? 0.55 + 0.6 * smooth(k) - 0.15 * Math.sin(k * Math.PI) * 0 : 1 + 0.02 * Math.sin((f - at) * 0.18);
  const over = k < 1 ? 1 + 0.12 * Math.sin(k * Math.PI) : 1;
  return (
    <div style={{ position: "absolute", left: 32, top, display: "flex", alignItems: "center", gap: 18, transform: `scale(${s * over})`, transformOrigin: "0 50%", opacity: clamp01(k * 2) }}>
      <div style={{ width: 104, height: 104, borderRadius: 52, background: color, color: textColor, fontFamily: FONT, fontWeight: 900, fontSize: 80, display: "flex", alignItems: "center", justifyContent: "center", border: "5px solid #0b0d12", boxShadow: `0 0 30px ${color}` }}>{letter}</div>
      <div style={{ background: "rgba(8,10,16,.82)", border: `4px solid ${color}`, borderRadius: 26, padding: "12px 24px", fontFamily: FONT, fontWeight: 900, fontSize: 44, color: "#fff", letterSpacing: 1, lineHeight: 1.05, boxShadow: "0 8px 30px rgba(0,0,0,.5)" }}>{text}</div>
    </div>
  );
};

const PanelA: React.FC<{ f: number }> = ({ f }) => {
  const ex = lerp(-1.9, 1.0, smooth(f / 216)), ez = 1.0;
  const cam: CamState = { pos: [ex + 0.05 - f * 0.001, 1.05, ez + 3.3 - f * 0.004], look: [ex + 0.35, 1.0, ez - 3], fov: 40, roll: -1.5 + 1.5 * Math.sin(f * 0.01) };
  return (
    <ToonShot width={PW} height={PH} f={f} cam={cam} dof={{ cInf: 10, focus: [ex, 1, ez] }} grade={GRADE_MORNING} bg="#a9bfc6" fog={{ color: "#b6c2c0", near: 22, far: 120 }} bloom={{ threshold: 1.0, intensity: 0.7 }}
      build={(scene) => {
        const sq = buildSquare(); const card = new EmreCard(); const sh = blobShadow(0.5, 0.3, 0.45);
        sq.group.add(card.root, sh); sq.group.userData.w = { sq, card, sh }; scene.add(sq.group); return sq.group;
      }}
      update={(root, ff, camera) => {
        const { sq, card, sh } = root.userData.w as { sq: Square; card: EmreCard; sh: THREE.Object3D };
        sq.update(ff, camera.position); sq.bag.visible = false;
        card.set({ shirt: "hoodie", mode: "stroll", phase: (ff * 0.06) % 1, expr: "stern", blink: blinkAt(ff, 4), hold: "bag" }, undefined, [300, 975], 1.3, 1.0);
        card.place([ex, 0, ez], camera.position as unknown as THREE.Vector3, 0); card.tint("#ffe6c0", 1.05);
        sh.position.set(ex, 0.012, ez);
      }} />
  );
};

const PanelB: React.FC<{ f: number }> = ({ f }) => {
  const cam: CamState = { pos: [-0.2 + 0.15 - f * 0.0008, 1.22, 1.55 - f * 0.002], look: [-0.2, 1.22, -0.8], fov: 40, roll: 1.5 * Math.sin(f * 0.012) };
  const flash = Math.sin(f * 0.42) > 0 ? 1 : 0;
  return (
    <ToonShot width={PW} height={PH} f={f} cam={cam} dof={{ cInf: 6, focus: [-0.2, 1.2, -0.8] }} grade={GRADE_NIGHT} bg="#05080d" bloom={{ threshold: 1.0, intensity: 0.6 }}
      build={(scene) => {
        const room = buildRoom(); const card = new EmreCard();
        const pb = new THREE.PointLight("#2f7fe0", 0, 9, 1.4), pr = new THREE.PointLight("#e0312b", 0, 9, 1.4);
        const glowM = new THREE.MeshBasicMaterial({ color: "#2f7fe0", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
        const wash = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), glowM); wash.position.set(0.1, 1.55, -3.2);
        room.group.add(card.root, pb, pr, wash); room.group.userData.w = { room, card, pb, pr, glowM }; scene.add(room.group); return room.group;
      }}
      update={(root, ff, camera) => {
        const w = root.userData.w as { room: Room; card: EmreCard; pb: THREE.PointLight; pr: THREE.PointLight; glowM: THREE.MeshBasicMaterial };
        w.room.setMood({ dawn: 0, lamp: 0.2, stripes: 0, phoneLight: 0 }); w.room.setDuvet(0); w.room.phone.visible = false;
        const on = Math.sin(ff * 0.42) > 0;
        w.pb.position.set(-0.4, 1.7, -1.4); w.pr.position.set(0.9, 1.7, -1.4);
        w.pb.intensity = on ? 7 : 1.5; w.pr.intensity = on ? 1.5 : 7;
        w.glowM.color.set(on ? "#2f7fe0" : "#e0312b"); w.glowM.opacity = 0.16;
        w.card.set({ shirt: "hoodie", mode: "stand", expr: "nervous", blink: blinkAt(ff, 6), hold: "ear", look: 0, headTilt: 2 * Math.sin(ff * 0.05) }, undefined, [300, 975], 1.5, 1.0);
        w.card.place([-0.2, 0, -0.8], camera.position as unknown as THREE.Vector3, 0); w.card.tint(on ? "#fff0e8" : "#ffe4d8", 1.05);
      }} />
  );
};

const Karar: React.FC<{ data?: Record<string, unknown> }> = () => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const dim = 1 - 0.32 * smooth((f - 158) / 22);
  const flashOn = Math.sin(f * 0.42) > 0;
  const cta = smooth((f - 130) / 10);
  return (
    <AbsoluteFill style={{ background: "#05070b" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: PW, height: PH, overflow: "hidden", filter: `brightness(${dim})` }}>
        <PanelA f={f} />
        <div style={{ position: "absolute", inset: 0, boxShadow: `inset 0 0 90px 10px rgba(242,193,78,${0.38 + 0.08 * Math.sin(f * 0.15)})`, background: "linear-gradient(180deg, rgba(242,193,78,.10), rgba(0,0,0,0) 40%)" }} />
        <Label letter="A" text="GÖREVİ YERİNE GETİR" color="#f2c14e" textColor="#0b0d12" f={f} at={54} top={50} />
      </div>
      <div style={{ position: "absolute", left: 0, top: PH, width: PW, height: PH, overflow: "hidden", filter: `brightness(${dim})` }}>
        <PanelB f={f} />
        <div style={{ position: "absolute", inset: 0, boxShadow: `inset 0 0 100px 14px ${flashOn ? "rgba(47,127,224,.4)" : "rgba(224,49,43,.4)"}` }} />
        <Label letter="B" text="POLİSİ ARA" color="#2f7fe0" textColor="#ffffff" f={f} at={88} top={50} />
        {f >= 60 && (
          <div style={{ position: "absolute", right: 36, top: 230, width: 270, height: 585, transform: `rotate(5deg)`, opacity: clamp01((f - 60) / 10) }}>
            <div style={{ transform: "scale(0.5)", transformOrigin: "0 0", boxShadow: "0 0 60px rgba(47,127,224,.55)", borderRadius: 54 }}>
              <PhoneUI mode="dial" clock="07:51" dial={{ digits: "155", calling: f }} bright={1} />
            </div>
          </div>
        )}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: PH - 3, height: 6, background: "#0b0d12" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: PH - 1, height: 2, background: "linear-gradient(90deg,#f2c14e,#ffffff,#2f7fe0)", opacity: 0.8 }} />
      {cta > 0 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 924, textAlign: "center", opacity: cta, transform: `translateY(${(1 - cta) * 16}px)` }}>
          <span style={{ display: "inline-block", background: "rgba(8,10,16,.8)", border: "3px solid rgba(255,255,255,.55)", borderRadius: 40, padding: "12px 34px", fontFamily: FONT, fontWeight: 800, fontSize: 36, color: "#fff" }}>Kararını yorumlara yaz 👇</span>
        </div>
      )}
    </AbsoluteFill>
  );
};
export default Karar;
