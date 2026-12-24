// Scene 9 "Final": the film looks at itself. Cards play the scenes of this very video; turned around they show the
// real source of those scenes (lib/sources.json is cut from the TSX files). Then the call to action, then a dive into
// the first card whose picture is frame 0 of the film (seamless loop).
// Local: Peki 8, izledigin 25, video 43, Sahnelerini 62, o 85, kodladi 88, Sen 125, yaptirirdin 144, Yorumlara 163, yaz 177.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { Img, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CamKey, GRADE_STAGE, NOINK, ToonShot, V3, camAt, clamp01, kick, lerp, project, smooth } from "./lib/post";
import { box, buildConfetti, buildCursor, canvasTex, easeInCubic, easeOutBack, glow, hash, keyLight, paint, pop } from "./lib/kit";
import { Tag } from "./lib/hud";
import SRC from "./lib/sources.json";

const NAMES = ["yapboz", "skor", "isim", "kod", "devre", "sekoya", "pankek", "fiyat"] as const;
const FILE: Record<string, string> = { yapboz: "Yapboz", skor: "Skor", isim: "Isim", kod: "Kod", devre: "Devre", sekoya: "Sekoya", pankek: "Pankek", fiyat: "Fiyat", final: "Final" };
// 3 x 3 wall, the hero card (first scene) in the middle
const SLOT = ["sekoya", "isim", "devre", "pankek", "yapboz", "skor", "kod", "final", "fiyat"];
const W = 1, H = 16 / 9, GX = 1.17, GY = 1.97;
const slot = (i: number): V3 => [((i % 3) - 1) * GX, (1 - Math.floor(i / 3)) * GY, 0];
const MONT: [number, string][] = [[0, "sekoya"], [10, "pankek"], [22, "isim"], [34, "devre"], [46, "skor"], [56, "yapboz"]];
const FOV = 40, FILL = H / 2 / Math.tan((FOV / 2) * (Math.PI / 180));
const KEYS: CamKey[] = [
  { f: 0, cam: { pos: [-0.9, 0.1, 6.6], look: [0, -0.32, 2.2], fov: FOV, roll: -4 } },
  { f: 44, cam: { pos: [0.7, 0.0, 6.0], look: [0, -0.3, 2.2], fov: FOV, roll: 2 } },
  { f: 76, cam: { pos: [-0.3, 0.0, 5.5], look: [0, -0.22, 2.2], fov: FOV, roll: 0 } },
  { f: 96, cam: { pos: [-1.6, 0.8, 8.9], look: [0, -0.15, 0], fov: FOV, roll: -3 } },
  { f: 124, cam: { pos: [1.2, 0.5, 8.8], look: [0, -0.15, 0], fov: FOV, roll: 2 } },
  { f: 190, cam: { pos: [-0.5, 0.2, 8.4], look: [0, -0.1, 0], fov: FOV, roll: -1 } },
  { f: 240, cam: { pos: [0, 0, 0.012 + FILL], look: [0, 0, 0], fov: FOV, roll: 0 } },
];
const IDEAS: [number, string, number, number, string][] = [[125, "Bana oyun yap!", 60, 330, "#ffc24b"], [133, "Sitemi tasarla", 440, 480, "#5cc8c2"], [141, "Tezimi kontrol et", 80, 630, "#ff9ab8"], [149, "Robotumu çalıştır", 380, 780, "#b9cdff"]];
const TYPED = "Claude, bana ";
const KW = /\b(const|new|for|let|return|if|of|in|void)\b/g;

const codeTex = (name: string) => canvasTex(720, 1280 * 2, (q, w, h) => {
  q.fillStyle = "#1d1533"; q.fillRect(0, 0, w, h);
  const lines = (SRC as Record<string, string[]>)[name], lh = h / 74;
  q.font = "700 25px 'JetBrains Mono', monospace"; q.textBaseline = "middle"; const cw = q.measureText("M").width;
  lines.forEach((s, i) => {
    const y = (i + 0.5) * lh; q.fillStyle = "#5b4d86"; q.fillText(String(i + 1).padStart(2), 8, y);
    const put = (t: string, at: number, col: string) => { q.fillStyle = col; q.fillText(t, 50 + at * cw, y); };
    put(s, 0, "#d9d2f2");
    for (const [re, col] of [[/\b\d+(\.\d+)?\b/g, "#ffc24b"], [KW, "#ff7a9c"], [/"[^"]*"?/g, "#7fe0c4"], [/\/\/.*/g, "#8a7bb8"]] as [RegExp, string][]) for (const m of s.matchAll(re)) { q.fillStyle = "#1d1533"; q.fillRect(50 + m.index! * cw, y - lh / 2, m[0].length * cw, lh); put(m[0], m.index!, col); }
  });
});

const Shot: React.FC<{ tex: Record<string, THREE.Texture> }> = ({ tex }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = camAt(KEYS, f), s = kick(f, 88, 0.05, 6);
  const cam = { ...c, pos: [c.pos[0] + s, c.pos[1] + s, c.pos[2]] as V3 };
  const k = height / 1920, ui = f >= 120 && f < 200 ? 1 - smooth((f - 186) / 8) : 0;
  const typed = TYPED.slice(0, Math.max(0, Math.floor((f - 166) / 1.05)));
  const a = project(c, [-W / 2, H / 2, 0.012], width, height), b = project(c, [W / 2, -H / 2, 0.012], width, height), blend = smooth((f - 229) / 11);
  return (
    <>
      <ToonShot width={width} height={height} f={f} cam={cam} bg="#141038" grade={GRADE_STAGE} lens={false} bloom={{ threshold: 1.02, intensity: 0.4 }}
        build={(scene) => {
          const g = new THREE.Group();
          const wall = canvasTex(1024, 1024, (q, w, h) => { const gr = q.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6); gr.addColorStop(0, "#5a2f9c"); gr.addColorStop(0.5, "#2b1b66"); gr.addColorStop(1, "#120d33"); q.fillStyle = gr; q.fillRect(0, 0, w, h); });
          const sky = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), glow("#ffffff", 1, { map: wall })); sky.position.z = -5; sky.layers.set(NOINK);
          const cards = SLOT.map((id, i) => {
            const q = new THREE.Group(), col = ["#ff7a45", "#ffc24b", "#5cc8c2", "#f2708f", "#fff3df", "#8fb7ff", "#ffc24b", "#ff7a45", "#5cc8c2"][i];
            q.add(box(W + 0.07, H + 0.07, 0.05, paint(col, { emissive: col, ei: 0.25 }), 0, 0, -0.022, 0.02));
            const back = codeTex(FILE[id]); back.repeat.set(1, 0.5); back.wrapT = THREE.RepeatWrapping;
            const front = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glow("#ffffff", 1, { map: id === "final" ? back : tex[id] }));
            front.position.z = 0.012; const bk = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glow("#ffffff", 1, { map: back })); bk.position.z = -0.056; bk.rotation.y = Math.PI;
            q.add(front, bk); q.userData = { id, back, front }; g.add(q); return q;
          });
          const cur = buildCursor(), rain = buildConfetti(60, 0.06), burst = buildConfetti(70, 0.07);
          g.add(sky, cur, rain, burst, keyLight("#fff3dc", 2.4, [-3, 5, 9], [0, 0, 0], 5), new THREE.HemisphereLight("#fff0ff", "#4a3a80", 1.4));
          g.userData = { sky, cards, cur, rain, burst }; scene.add(g); return g;
        }}
        update={(root, ff, camera) => {
          const u = root.userData;
          const frameOf = (t: number) => { const n = Math.floor(t / 3) % 30; return n < 16 ? n : 30 - n; };
          for (const id of NAMES) { const n = frameOf(ff + id.length * 7); tex[id].offset.set((n % 4) / 4, 1 - (Math.floor(n / 4) + 1) / 4); }
          const away = smooth((ff - 76) / 16); // hero card flies back into the wall
          (u.cards as THREE.Group[]).forEach((q, i) => {
            const hero = i === 4, p = slot(i), d = Math.hypot(p[0], p[1]), { back, front, id } = q.userData as { back: THREE.Texture; front: THREE.Mesh; id: string };
            back.offset.y = 0.5 - 0.5 * (((ff * 0.0035 + i * 0.13) % 1)); // code scrolls
            const t1 = hero ? 62 : 86 + d * 3.2, t2 = 110 + d * 2.6;
            const a1 = easeOutBack(clamp01((ff - t1) / 13), 1.2), a2 = easeOutBack(clamp01((ff - t2) / 13), 1.2);
            q.rotation.set(0, Math.PI * (a1 + a2), 0);
            const lift = Math.sin(Math.PI * clamp01((ff - t1) / 13)) + Math.sin(Math.PI * clamp01((ff - t2) / 13));
            const float = (1 - smooth((ff - 196) / 20)) * 0.03 * Math.sin(ff * 0.09 + i * 1.7);
            if (hero) { q.position.set(0, float, lerp(2.2, 0, away) + 0.35 * lift); const m = (front.material as THREE.MeshBasicMaterial); let cur = MONT[0][1], at = 0; for (const [t, n] of MONT) if (ff >= t) { cur = n; at = t; } m.map = ff >= 186 ? tex.loop : tex[cur]; const z = 1 + (ff < 62 && at > 0 ? 0.07 * Math.exp(-(ff - at) / 2.5) : 0); q.scale.setScalar(z); }
            else { const k = 1 - away, sp = 1 + 1.1 * k; q.position.set(p[0] * sp, p[1] * sp + float, 0.3 * lift - 2.2 * k); q.scale.setScalar(1); q.rotation.z = k * (hash(i, 1) - 0.5) * 0.5 + 0.0 * id.length; }
          });
          // the pointer clicks the comment field, then steps aside
          const tip = new THREE.Vector3(0.24, 0.02, -4.2), from = new THREE.Vector3(1.6, -1.6, -4.2), k1 = smooth((ff - 148) / 13), k2 = easeInCubic(clamp01((ff - 184) / 10));
          const P = from.clone().lerp(tip, k1); P.y -= k2 * 3; P.y += 0.02 * Math.sin(ff * 0.2);
          u.cur.visible = ff >= 146 && ff < 196; u.cur.position.copy(P.applyQuaternion(camera.quaternion).add(camera.position)); u.cur.quaternion.copy(camera.quaternion); const cl = ff >= 163 ? Math.exp(-(ff - 163) / 3) : 0; u.cur.scale.set(0.46, 0.46 * (1 - 0.25 * cl), 0.46);
          const dive = smooth((ff - 196) / 16); u.rain.rain(ff, { x: 2.6, y0: -4, y1: 4, z0: 0.6, z1: 2.4 }, 0.9, 84); u.rain.visible = ff >= 84 && dive < 0.6; u.burst.burst(ff, 88, [0, 0, 0.8], 5, [1, 1.2, 0.4], 2); u.burst.visible = ff >= 88 && ff < 150;
          void pop;
        }}
      />
      <Tag f={f} from={64} to={118} height={height} text="BU VİDEONUN KODU" bg="#ffc24b" fg="#1d1533" />
      {ui > 0 ? IDEAS.map(([t, s2, x, y, col]) => { const p = pop(f, t, 11) * ui; return p > 0.01 ? (
        <div key={t} style={{ position: "absolute", left: x * k, top: (y + 6 * Math.sin(f * 0.1 + t)) * k, transform: `scale(${p}) rotate(${(t % 3) - 1}deg)`, transformOrigin: "20% 100%", background: col, color: "#1d1533", border: `${6 * k}px solid #1d1533`, borderRadius: `${40 * k}px ${40 * k}px ${40 * k}px ${6 * k}px`, padding: `${16 * k}px ${30 * k}px`, font: `900 ${54 * k}px 'Inter Display', Inter, sans-serif`, whiteSpace: "nowrap", boxShadow: `0 ${10 * k}px 0 #1d1533` }}>{s2}</div>) : null; }) : null}
      {ui > 0 && f >= 152 ? (
        <div style={{ position: "absolute", left: 90 * k, top: 950 * k, width: 830 * k, height: 124 * k, boxSizing: "border-box", transform: `scale(${pop(f, 152, 11) * ui})`, background: "#fffaf2", border: `${7 * k}px solid ${f >= 163 ? "#e0663a" : "#1d1533"}`, borderRadius: 62 * k, display: "flex", alignItems: "center", padding: `0 ${40 * k}px`, font: `800 ${54 * k}px 'Inter Display', Inter, sans-serif`, color: typed ? "#1d1533" : "#9a8fb0", whiteSpace: "pre", boxShadow: `0 ${10 * k}px 0 #1d1533` }}>
          {typed || (f < 163 ? "Yorum yaz…" : "")}<span style={{ width: 6 * k, height: 62 * k, background: "#e0663a", opacity: f >= 163 && Math.floor(f / 6) % 2 === 0 ? 1 : 0 }} />
        </div>) : null}
      {blend > 0 ? <Img src={staticFile("vayy-topic/loop.jpg")} style={{ position: "absolute", left: a[0], top: a[1], width: b[0] - a[0], height: b[1] - a[1], opacity: blend }} /> : null}
    </>
  );
};

const URLS: Record<string, string> = {
  yapboz: staticFile("vayy-topic/card_yapboz.jpg"), skor: staticFile("vayy-topic/card_skor.jpg"), isim: staticFile("vayy-topic/card_isim.jpg"), kod: staticFile("vayy-topic/card_kod.jpg"),
  devre: staticFile("vayy-topic/card_devre.jpg"), sekoya: staticFile("vayy-topic/card_sekoya.jpg"), pankek: staticFile("vayy-topic/card_pankek.jpg"), fiyat: staticFile("vayy-topic/card_fiyat.jpg"), loop: staticFile("vayy-topic/loop.jpg"),
};
const Final: React.FC<{ data?: Record<string, unknown> }> = () => {
  const [tex, setTex] = useState<Record<string, THREE.Texture> | null>(null);
  const [h] = useState(() => delayRender("scene cards"));
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    Promise.all(Object.entries(URLS).map(async ([id, url]) => { const t = await loader.loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (id !== "loop") { t.repeat.set(0.25, 0.25); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return [id, t] as const; })).then((e) => { setTex(Object.fromEntries(e)); continueRender(h); });
  }, [h]);
  return tex ? <Shot tex={tex} /> : null;
};
export default Final;
