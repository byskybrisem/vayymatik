// Emre's phone, series-wide constant UI (SERIES.md "Telefon UI"): dark theme, 07:42, "Hesabım" balance card,
// grey bubbles from "Bilinmeyen Numara" (black avatar with a red ?), red 24:00:00 countdown. Rendered as crisp DOM/SVG and
// mapped onto the 3D phone's screen quad with a CSS homography, so it follows the exact camera of the shot.
// Black phone with a crack in the top-left corner (continuity detail). No real bank or brand marks.
import React from "react";
import * as THREE from "three";
import { CamState, V3, project, smooth, clamp01 } from "./post";

export const UI_W = 540, UI_H = 1170;
export const RED = "#e0312b", GOLD = "#f2c14e", BLUE = "#2f7fe0", INK_BG = "#0d1017";
const FONT = "Inter, 'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif";

export type Msg = { from: "them" | "me"; text: string; red?: string[]; time: string; pop: number; photo?: React.ReactNode };
export type PhoneUIProps = {
  mode: "bank" | "chat" | "lock" | "dial";
  clock?: string;
  balance?: string; balanceScale?: number; balanceFlash?: number;
  banner?: { text: string; sub?: string; y: number } | null;
  messages?: Msg[]; typing?: number | null;
  countdown?: string | null; countdownPulse?: number; countdownIn?: number; listShift?: number;
  dial?: { digits: string; calling: number };
  bright?: number; crack?: boolean;
};

const Status: React.FC<{ clock: string }> = ({ clock }) => (
  <div style={{ position: "absolute", top: 26, left: 40, right: 40, display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 700, fontSize: 24, color: "#fff" }}>
    <span>{clock}</span>
    <svg width="96" height="26" viewBox="0 0 96 26"><g fill="#fff"><rect x="0" y="16" width="5" height="8" rx="1.5" /><rect x="9" y="11" width="5" height="13" rx="1.5" /><rect x="18" y="6" width="5" height="18" rx="1.5" /><rect x="27" y="1" width="5" height="23" rx="1.5" opacity=".35" /></g>
      <rect x="48" y="3" width="42" height="20" rx="6" fill="none" stroke="#fff" strokeWidth="2" /><rect x="51" y="6" width="26" height="14" rx="3" fill="#fff" /><rect x="91" y="9" width="3" height="8" rx="1.5" fill="#fff" /></svg>
  </div>
);

const hl = (text: string, red?: string[]) => {
  if (!red || !red.length) return text;
  const parts: React.ReactNode[] = [];
  let rest = text, i = 0;
  while (rest.length) {
    let best = -1, bw = "";
    for (const w of red) { const k = rest.indexOf(w); if (k >= 0 && (best < 0 || k < best)) { best = k; bw = w; } }
    if (best < 0) { parts.push(rest); break; }
    if (best > 0) parts.push(rest.slice(0, best));
    parts.push(<span key={i++} style={{ color: RED, fontWeight: 800 }}>{bw}</span>);
    rest = rest.slice(best + bw.length);
  }
  return parts;
};

const Avatar: React.FC<{ s: number }> = ({ s }) => (
  <svg width={s} height={s} viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#050506" /><circle cx="50" cy="50" r="47" fill="none" stroke="#2a2d36" strokeWidth="3" />
    <text x="50" y="68" textAnchor="middle" fontFamily={FONT} fontWeight="900" fontSize="62" fill={RED}>?</text></svg>
);

const Dots: React.FC<{ f: number }> = ({ f }) => (
  <div style={{ display: "flex", gap: 9, padding: "20px 24px", background: "#262b36", borderRadius: 30, borderBottomLeftRadius: 8, width: 110 }}>
    {[0, 1, 2].map((i) => <div key={i} style={{ width: 15, height: 15, borderRadius: 8, background: "#aab1c0", opacity: 0.35 + 0.65 * Math.max(0, Math.sin((f * 0.32) - i * 0.9)) }} />)}
  </div>
);

export const PhoneUI: React.FC<PhoneUIProps> = (p) => {
  const clock = p.clock ?? "07:42";
  const bright = p.bright ?? 1;
  return (
    <div style={{ position: "relative", width: UI_W, height: UI_H, background: INK_BG, borderRadius: 54, overflow: "hidden", fontFamily: FONT, color: "#fff", filter: `brightness(${bright})` }}>
      <Status clock={clock} />
      {p.mode === "bank" && (
        <div style={{ position: "absolute", top: 110, left: 28, right: 28 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 40 }}>
            <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -0.5 }}>Hesabım</div>
            <div style={{ width: 54, height: 54, borderRadius: 27, background: "#1c2230", border: "2px solid #2b3345" }} />
          </div>
          <div style={{ transform: `scale(${p.balanceScale ?? 1})`, transformOrigin: "50% 40%", background: "linear-gradient(160deg,#1b2231,#10141d)", border: `2px solid ${p.balanceFlash ? GOLD : "#2b3345"}`, borderRadius: 34, padding: "52px 26px 46px",
            boxShadow: p.balanceFlash ? `0 0 ${60 * p.balanceFlash}px rgba(242,193,78,${0.55 * p.balanceFlash})` : "none" }}>
            <div style={{ fontSize: 28, color: "#8d96a8", fontWeight: 600, marginBottom: 20 }}>Kullanılabilir bakiye</div>
            <div style={{ fontSize: 52, fontWeight: 900, color: GOLD, letterSpacing: -1.5, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{p.balance ?? "212,40"}<span style={{ fontSize: 30, marginLeft: 8 }}>TL</span></div>
          </div>
          <div style={{ marginTop: 56, fontSize: 24, color: "#8d96a8", fontWeight: 700, letterSpacing: 1 }}>SON HAREKETLER</div>
          {[["Gelen transfer", "Bilinmeyen gönderen · şimdi", "+10.000.000,00", "#33d17a"], ["Kira ödemesi", "Dün", "−9.500,00", "#c9d0de"], ["Market", "Pazartesi", "−312,40", "#c9d0de"]].map(([a, b, c, col], i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "28px 4px", borderBottom: "1px solid #1e2431", opacity: i === 0 ? 1 : 0.7 }}>
              <div><div style={{ fontSize: 28, fontWeight: 700 }}>{a}</div><div style={{ fontSize: 21, color: "#7d8799", marginTop: 4 }}>{b}</div></div>
              <div style={{ fontSize: 28, fontWeight: 800, color: col }}>{c}</div>
            </div>
          ))}
        </div>
      )}
      {p.mode === "lock" && (
        <div style={{ position: "absolute", top: 150, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontSize: 150, fontWeight: 300, letterSpacing: -4 }}>{clock}</div>
          <div style={{ fontSize: 30, color: "#aab1c0", marginTop: 4 }}>1 bildirim</div>
        </div>
      )}
      {p.mode === "chat" && (
        <>
          <div style={{ position: "absolute", top: 84, left: 0, right: 0, height: 120, background: "#121722", borderBottom: "1px solid #1f2634", display: "flex", alignItems: "center", gap: 18, padding: "0 28px" }}>
            <Avatar s={72} />
            <div><div style={{ fontSize: 32, fontWeight: 800 }}>Bilinmeyen Numara</div><div style={{ fontSize: 21, color: "#7d8799", marginTop: 3 }}>Kayıtlı değil</div></div>
          </div>
          {p.countdown && (
            <div style={{ position: "absolute", top: 222, left: 30, right: 30, textAlign: "center", background: "#1a0f12", border: `2px solid ${RED}`, borderRadius: 26, padding: "16px 0 14px",
              opacity: p.countdownIn ?? 1, transform: `scale(${(0.9 + 0.1 * (p.countdownIn ?? 1)) * (1 + 0.06 * (p.countdownPulse ?? 0))})`, boxShadow: `0 0 ${24 + 30 * (p.countdownPulse ?? 0)}px rgba(224,49,43,.45)` }}>
              <div style={{ fontSize: 20, color: "#ff8d88", letterSpacing: 4, fontWeight: 700 }}>KALAN SÜRE</div>
              <div style={{ fontSize: 88, fontWeight: 900, color: RED, letterSpacing: 2, fontVariantNumeric: "tabular-nums", lineHeight: 1.05 }}>{p.countdown}</div>
            </div>
          )}
          <div style={{ position: "absolute", left: 24, right: 24, top: 230 + (p.listShift ?? (p.countdown ? 190 : 0)), display: "flex", flexDirection: "column", gap: 16 }}>
            {(p.messages ?? []).map((m, i) => {
              const k = smooth(m.pop);
              if (k <= 0) return null;
              return (
                <div key={i} style={{ alignSelf: m.from === "me" ? "flex-end" : "flex-start", maxWidth: 430, transform: `translateY(${(1 - k) * 22}px) scale(${0.88 + 0.12 * k})`, transformOrigin: "0 100%", opacity: clamp01(k * 1.6) }}>
                  <div style={{ background: "#262b36", borderRadius: 30, borderBottomLeftRadius: 8, padding: m.photo ? 10 : "20px 26px 12px", fontSize: 34, fontWeight: 700, lineHeight: 1.22 }}>
                    {m.photo ?? <>{hl(m.text, m.red)}</>}
                    <div style={{ fontSize: 17, color: "#8590a3", textAlign: "right", marginTop: 6, fontWeight: 600, paddingRight: m.photo ? 8 : 0 }}>{m.time}</div>
                  </div>
                </div>
              );
            })}
            {p.typing != null && <Dots f={p.typing} />}
          </div>
        </>
      )}
      {p.mode === "dial" && (
        <div style={{ position: "absolute", top: 120, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontSize: 24, color: "#7d8799", fontWeight: 700, letterSpacing: 3 }}>{p.dial && p.dial.calling > 0 ? "ARANIYOR…" : "TUŞ TAKIMI"}</div>
          <div style={{ fontSize: 150, fontWeight: 900, letterSpacing: 6, marginTop: 40, color: "#fff" }}>{p.dial?.digits ?? ""}</div>
          <div style={{ fontSize: 30, color: BLUE, fontWeight: 800, marginTop: 6 }}>Polis İmdat</div>
          <div style={{ margin: "70px auto 0", width: 190, height: 190, borderRadius: 95, background: "#2fbf6a", boxShadow: `0 0 ${40 + 50 * Math.max(0, Math.sin((p.dial?.calling ?? 0) * 0.35))}px rgba(47,191,106,.6)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="90" height="90" viewBox="0 0 24 24"><path fill="#fff" d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" /></svg>
          </div>
        </div>
      )}
      {p.banner && (
        <div style={{ position: "absolute", left: 22, right: 22, top: 84 + (1 - p.banner.y) * -200, background: "rgba(34,39,52,.96)", borderRadius: 30, padding: "18px 22px", display: "flex", alignItems: "center", gap: 18, border: "1px solid #3a4258", boxShadow: "0 18px 40px rgba(0,0,0,.5)" }}>
          <Avatar s={64} />
          <div><div style={{ fontSize: 28, fontWeight: 800 }}>{p.banner.text}</div><div style={{ fontSize: 23, color: "#aab1c0", marginTop: 2 }}>{p.banner.sub ?? ""}</div></div>
        </div>
      )}
      {p.crack !== false && (
        <svg style={{ position: "absolute", left: 0, top: 0 }} width="260" height="260" viewBox="0 0 260 260" fill="none" stroke="#ffffff" strokeLinecap="round">
          <path d="M0 74 L58 62 L96 98 L150 84" strokeWidth="2.2" opacity=".5" /><path d="M58 62 L74 0" strokeWidth="2" opacity=".42" /><path d="M96 98 L118 168 L112 214" strokeWidth="1.6" opacity=".3" />
          <path d="M30 0 L52 40 L58 62" strokeWidth="1.6" opacity=".35" /><path d="M150 84 L202 96" strokeWidth="1.4" opacity=".25" />
        </svg>
      )}
    </div>
  );
};

// ---------------- 3D phone pose -> screen quad -> CSS ----------------
export type PhonePose = { pos: V3; rot: V3 /* euler XYZ degrees */; scale?: number };
export const SCREEN_W = 0.066, SCREEN_H = 0.1432;
export const phoneMatrix = (p: PhonePose) => new THREE.Matrix4().compose(
  new THREE.Vector3(...p.pos),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rot.map((d) => (d * Math.PI) / 180) as [number, number, number], "YXZ")),
  new THREE.Vector3().setScalar(p.scale ?? 1),
);
/** world corners TL, TR, BR, BL of the screen glass */
export const screenCorners = (p: PhonePose): V3[] => {
  const m = phoneMatrix(p), z = 0.0047;
  return ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([x, y]) => {
    const v = new THREE.Vector3((x * SCREEN_W) / 2, (y * SCREEN_H) / 2, z).applyMatrix4(m);
    return [v.x, v.y, v.z] as V3;
  });
};

const solve = (A: number[][], b: number[]) => {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
    for (let r = i + 1; r < n; r++) { const k = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= k * A[i][c]; b[r] -= k * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
};
/** CSS matrix3d that maps a w x h box (origin 0 0) onto the quad TL, TR, BR, BL (px) */
export const quadMatrix = (q: [number, number][], w: number, h: number): string => {
  const src = [[0, 0], [w, 0], [w, h], [0, h]];
  const A: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const [a, bb, c, d, e, f, g, hh] = solve(A, b);
  return `matrix3d(${a},${d},0,${g},${bb},${e},0,${hh},0,0,1,0,${c},${f},0,1)`;
};

/** The phone's UI pinned to its 3D screen for the given camera. `blur` (px) imitates the lens when out of focus. */
export const PhoneOverlay: React.FC<{ cam: CamState; pose: PhonePose; ui: PhoneUIProps; w: number; h: number; blur?: number; opacity?: number; glow?: number }> = ({ cam, pose, ui, w, h, blur = 0, opacity = 1, glow = 0.6 }) => {
  const q = screenCorners(pose).map((c) => project(cam, c, w, h));
  const span = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: UI_W, height: UI_H, transformOrigin: "0 0", transform: quadMatrix(q, UI_W, UI_H), opacity,
      filter: blur > 0.3 ? `blur(${blur}px)` : undefined, boxShadow: `0 0 ${Math.max(20, span * 0.35)}px rgba(110,170,255,${0.45 * glow})`, borderRadius: 54, pointerEvents: "none" }}>
      <PhoneUI {...ui} />
    </div>
  );
};

/** number with Turkish thousand separators, e.g. 10000000 -> "10.000.000,00" */
export const tl = (v: number) => {
  const whole = Math.floor(v), cents = Math.round((v - whole) * 100);
  return `${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${String(cents).padStart(2, "0")}`;
};
export const countdown = (secs: number) => {
  const s = Math.max(0, Math.floor(secs));
  const hh = String(Math.floor(s / 3600)).padStart(2, "0"), mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0"), ss = String(s % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
};
