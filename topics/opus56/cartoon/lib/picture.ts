// The puzzle's picture: a dawn bay with a red suspension bridge, painted once in Canvas2D (original artwork).
import { canvasTex, hash } from "./kit";

export const paintBay = () => canvasTex(1500, 2100, (g, w, h) => {
  const hor = h * 0.56;
  const sky = g.createLinearGradient(0, 0, 0, hor);
  sky.addColorStop(0, "#2b4f9e"); sky.addColorStop(0.34, "#7a6fc0"); sky.addColorStop(0.62, "#f2798f"); sky.addColorStop(0.84, "#ffb05c"); sky.addColorStop(1, "#ffe08a");
  g.fillStyle = sky; g.fillRect(0, 0, w, hor);
  for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * hash(i, 3)})`; g.beginPath(); g.arc(hash(i, 1) * w, hash(i, 2) * hor * 0.4, 2 + 4 * hash(i, 4), 0, 7); g.fill(); }
  // sun with flat rings
  const sx = w * 0.4, sy = hor - 150;
  for (const [r, c] of [[430, "rgba(255,226,150,0.28)"], [320, "rgba(255,226,150,0.4)"], [220, "#fff0b8"]] as [number, string][]) { g.fillStyle = c; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); }
  // clouds: stacked capsules
  const cloud = (x: number, y: number, s: number, c: string) => { g.fillStyle = c; for (const [dx, dy, L] of [[0, 0, 330], [70, -44, 210], [-60, 40, 260]]) { g.beginPath(); g.roundRect(x + dx * s, y + dy * s, L * s, 46 * s, 23 * s); g.fill(); } };
  cloud(120, 380, 1.15, "#ffd9c8"); cloud(980, 250, 1.3, "#ffc3c9"); cloud(900, 640, 1, "#ffe9c4"); cloud(60, 700, 0.8, "#ffd3a6");
  // hills
  const hill = (y: number, amp: number, k: number, ph: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, hor + 20); for (let x = 0; x <= w; x += 12) g.lineTo(x, y - amp * (0.6 * Math.sin(x * k + ph) + 0.4 * Math.sin(x * k * 2.3 + ph * 2))); g.lineTo(w, hor + 20); g.closePath(); g.fill(); };
  hill(hor - 90, 90, 0.004, 1.1, "#9a5f9c"); hill(hor - 40, 70, 0.006, 3.2, "#5f4a8c");
  // water
  const sea = g.createLinearGradient(0, hor, 0, h);
  sea.addColorStop(0, "#ffb873"); sea.addColorStop(0.16, "#e8788a"); sea.addColorStop(0.5, "#3f7fb0"); sea.addColorStop(1, "#155a7d");
  g.fillStyle = sea; g.fillRect(0, hor, w, h - hor);
  for (let i = 0; i < 90; i++) { const y = hor + 14 + Math.pow(hash(i, 5), 1.5) * (h - hor - 30), s = 0.35 + (1.6 * (y - hor)) / (h - hor); const near = Math.exp(-Math.pow((hash(i, 6) * w - sx) / 260, 2)); g.fillStyle = i % 3 ? `rgba(255,236,190,${0.2 + 0.6 * near})` : "rgba(20,60,110,0.22)"; g.beginPath(); g.roundRect(hash(i, 6) * w - 90 * s, y, 180 * s, 11 * s, 6 * s); g.fill(); }
  // bridge in one-point perspective-ish side view
  const red = "#e2452b", dark = "#a72a1d", deck = hor - 6;
  const tower = (x: number, s: number) => {
    const H = 760 * s, W = 92 * s, y0 = hor + 90 * s;
    g.fillStyle = "#6d4d63"; g.fillRect(x - W * 0.95, y0 - 26 * s, W * 1.9, 60 * s);
    g.fillStyle = red; g.fillRect(x - W / 2, y0 - H, W * 0.3, H); g.fillRect(x + W * 0.2, y0 - H, W * 0.3, H);
    for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? red : dark; g.fillRect(x - W / 2, y0 - H + k * H * 0.19 + 6 * s, W, 34 * s); }
    g.fillStyle = dark; g.fillRect(x + W * 0.42, y0 - H, W * 0.08, H);
    return y0 - H;
  };
  const x1 = w * 0.2, x2 = w * 0.84, s1 = 1.18, s2 = 0.8;
  const t1 = hor + 90 * s1 - 760 * s1, t2 = hor + 90 * s2 - 760 * s2;
  const cable = (ax: number, ay: number, bx: number, by: number, sag: number, lw: number) => {
    const P = (t: number): [number, number] => [ax + (bx - ax) * t, ay + (by - ay) * t + sag * 4 * t * (1 - t)];
    g.strokeStyle = dark; g.lineWidth = 4;
    for (let i = 1; i < 26; i++) { const [x, y] = P(i / 26); if (y < deck) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, deck); g.stroke(); } }
    g.strokeStyle = red; g.lineWidth = lw; g.beginPath(); g.moveTo(...P(0)); for (let i = 1; i <= 40; i++) g.lineTo(...P(i / 40)); g.stroke();
  };
  cable(x1, t1 + 12, x2, t2 + 12, 520, 15); cable(x1, t1 + 12, -260, deck - 40, 60, 15); cable(x2, t2 + 12, w + 260, deck - 30, 40, 12);
  g.fillStyle = dark; g.beginPath(); g.moveTo(0, deck + 8); g.lineTo(w, deck - 6); g.lineTo(w, deck + 22); g.lineTo(0, deck + 54); g.closePath(); g.fill();
  g.fillStyle = red; g.beginPath(); g.moveTo(0, deck - 14); g.lineTo(w, deck - 18); g.lineTo(w, deck); g.lineTo(0, deck + 18); g.closePath(); g.fill();
  tower(x2, s2); tower(x1, s1);
  // boats
  const boat = (x: number, y: number, s: number, c: string) => {
    g.fillStyle = "rgba(15,40,80,0.3)"; g.beginPath(); g.ellipse(x, y + 42 * s, 120 * s, 14 * s, 0, 0, 7); g.fill();
    g.fillStyle = "#fff6e6"; g.beginPath(); g.moveTo(x - 6 * s, y - 210 * s); g.lineTo(x - 6 * s, y - 6 * s); g.lineTo(x - 96 * s, y - 6 * s); g.closePath(); g.fill();
    g.fillStyle = c; g.beginPath(); g.moveTo(x + 8 * s, y - 180 * s); g.lineTo(x + 8 * s, y - 6 * s); g.lineTo(x + 80 * s, y - 6 * s); g.closePath(); g.fill();
    g.fillStyle = "#4a2c4d"; g.beginPath(); g.moveTo(x - 110 * s, y); g.lineTo(x + 104 * s, y); g.lineTo(x + 66 * s, y + 44 * s); g.lineTo(x - 76 * s, y + 44 * s); g.closePath(); g.fill();
  };
  boat(w * 0.62, h * 0.75, 1.35, "#ffb23e"); boat(w * 0.25, h * 0.87, 1.7, "#f2708f"); boat(w * 0.83, h * 0.655, 0.7, "#5cc8c2");
  // near shore
  g.fillStyle = "#143f55"; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.965); g.quadraticCurveTo(w * 0.3, h * 0.93, w * 0.55, h * 0.975); g.quadraticCurveTo(w * 0.8, h * 1.0, w, h * 0.95); g.lineTo(w, h); g.closePath(); g.fill();
});
