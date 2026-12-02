// Ekran içi çizimler: güvenlik monitöründeki kardeş ve el bileği ekranı. (özgün, upstream toon çizimi ile)
import { Pen, bodyFront } from "../bridge/toon";
import { CASTING, Station, digits, hash } from "./kit";

/** güvenlik kamerası görüntüsü: reveal 0 = parazit, 1 = kardeş net; talk = ağız hareketi */
export const drawMonitor = (w: Station, f: number, reveal: number, talk: boolean, hud = "03:17") => {
  const key = `m${f}`;
  w.monitor.draw(key, (g, W, H) => {
    g.fillStyle = "#0c1a1a"; g.fillRect(0, 0, W, H);
    // oda: soğuk yeşil gri duvar + dolap
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#2c4a48"); gr.addColorStop(1, "#18292b"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = "#101c1e"; g.fillRect(40, 60, 150, 330); g.fillRect(W - 170, 90, 130, 300);
    if (reveal > 0.02) {
      g.save(); g.globalAlpha = Math.min(1, reveal);
      const k = 1.5; g.translate(W / 2 - 300 * k, 215 - 309 * k); g.scale(k, k);
      const expr = talk ? (Math.floor(f / 4) % 2 ? "relief_open" : "neutral") : "pained";
      const c = CASTING.bro; bodyFront(new Pen(g), c.o, { mode: "stand", expr, look: 0, blink: 0, light: -2.2, seed: c.seed } as never);
      g.restore();
    }
    // tarama çizgileri, parazit, HUD
    g.fillStyle = "rgba(0,0,0,0.18)"; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 2);
    const noise = (1 - Math.min(1, reveal)) * 0.9 + 0.1 * hash(f, 3);
    for (let i = 0; i < 260 * noise; i++) { g.fillStyle = `rgba(210,240,230,${0.1 + hash(i, f) * 0.5})`; g.fillRect(hash(i, f + 1) * W, hash(i, f + 2) * H, 6 + hash(i, f + 3) * 60, 2 + hash(i, f + 4) * 3); }
    const sh = hash(f, 8) > 0.86 ? 18 + hash(f, 9) * 40 : 0;
    if (sh) { g.fillStyle = "rgba(230,255,250,0.22)"; g.fillRect(0, hash(f, 10) * H, W, sh); }
    g.fillStyle = "#d8fff0"; g.font = "bold 30px monospace"; g.textBaseline = "top"; g.fillText("CAM 04  GÜVENLİK", 24, 18); g.fillText(hud, W - 120, 18);
    if (Math.floor(f / 15) % 2 === 0) { g.fillStyle = "#ff3030"; g.beginPath(); g.arc(W - 150, 34, 9, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = "rgba(190,255,230,0.8)"; g.lineWidth = 3; g.strokeRect(8, 8, W - 16, H - 16);
  });
};

/** el bileği yakın planı: base = çizim, glow = parlak ekran (bloom). state: "time" | "glitch" | "blank" */
export const drawWrist = (w: Station, f: number, state: "time" | "glitch" | "blank", time = "03:41") => {
  const INK = "#241726";
  w.insBase.draw("wb", (g, W, H) => {
    g.fillStyle = "#0e1022"; g.fillRect(0, 0, W, H);
    const gr = g.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.45, W * 0.9); gr.addColorStop(0, "#26305a"); gr.addColorStop(1, "#0a0b1a"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.lineJoin = "round"; g.lineCap = "round";
    const fill = (pts: number[][], col: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 12; g.strokeStyle = INK; g.stroke(); };
    // kol (ceket kolu + bilek + el), köşegen
    g.save(); g.translate(W * 0.5, H * 0.52); g.rotate(-0.28);
    fill([[-190, -760], [190, -760], [215, -200], [-215, -200]], "#2e8f9c");               // kol
    fill([[-200, -250], [200, -250], [196, -150], [-196, -150]], "#256f79");               // manşet
    fill([[-150, -160], [150, -160], [130, 470], [-130, 470]], "#f5c9a0");                // bilek/el
    fill([[-135, 380], [135, 380], [190, 640], [60, 720], [-170, 650]], "#f5c9a0");        // avuç
    for (const x of [-120, -45, 35, 105]) { g.beginPath(); g.moveTo(x, 620); g.lineTo(x * 1.12, 710 + Math.abs(x) * 0.1); g.lineWidth = 11; g.strokeStyle = INK; g.stroke(); }
    // bileklik
    fill([[-158, -70], [158, -70], [152, 250], [-152, 250]], "#1c1d2a");
    fill([[-126, -40], [126, -40], [122, 220], [-122, 220]], "#05060c");
    g.restore();
  });
  const disp = (g: CanvasRenderingContext2D, W: number, H: number) => {
    // ekran bölgesi: base ile aynı dönüşüm
    g.save(); g.translate(W * 0.5, H * 0.52); g.rotate(-0.28);
    const ox = -118, oy = -34, ow = 236, oh = 248;
    g.beginPath(); g.rect(ox, oy, ow, oh); g.clip();
    if (state === "time") digits(g, time, ox + 18, oy + 78, 40, 90, "#ff6a3a", "rgba(80,20,10,0.5)");
    else if (state === "glitch") {
      const t = hash(f, 5);
      digits(g, t > 0.5 ? time : "88:88", ox + 18 + (hash(f, 6) - 0.5) * 24, oy + 78, 40, 90, t > 0.7 ? "#ffffff" : "#ff3a3a", null);
      for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,${60 + hash(i, f) * 120},60,0.8)`; g.fillRect(ox + hash(i, f + 1) * ow, oy + hash(i, f + 2) * oh, 30 + hash(i, f + 3) * 120, 6 + hash(i, f + 4) * 12); }
    } else digits(g, "--:--", ox + 18, oy + 78, 40, 90, "#5b1d14", null);
    g.restore();
  };
  w.insGlow.draw(`wg|${state}|${state === "time" ? time : ""}|${state === "glitch" ? f : 0}`, (g, W, H) => { g.clearRect(0, 0, W, H); disp(g, W, H); });
};
