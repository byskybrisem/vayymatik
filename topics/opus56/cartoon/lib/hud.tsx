// Crisp 2D tag above the 3D picture (kept outside the ink/bloom chain).
import React from "react";
import { clamp01, smooth } from "./post";
import { pop } from "./kit";

export const Tag: React.FC<{ f: number; from: number; to?: number; height: number; text: string; sub?: string; bg?: string; fg?: string; y?: number }> = ({ f, from, to = 9999, height, text, sub, bg = "#ffe9b8", fg = "#2a1408", y = 262 }) => {
  if (f < from || f >= to) return null;
  const s = height / 1920, k = pop(f, from, 10) * (to < 9999 ? 1 - smooth(clamp01((f - to + 4) / 4)) : 1);
  return (
    <div style={{ position: "absolute", left: 0, right: 70 * s, top: y * s, display: "flex", justifyContent: "center", transform: `scale(${k})`, transformOrigin: "50% 50%" }}>
      <div style={{ background: bg, color: fg, borderRadius: 26 * s, padding: `${14 * s}px ${34 * s}px`, fontFamily: "'Inter Display', Inter, sans-serif", fontWeight: 900, fontSize: 66 * s, lineHeight: 1.1, whiteSpace: "nowrap", border: `${6 * s}px solid ${fg}`, boxShadow: `0 ${10 * s}px 0 ${fg}` }}>
        {text}{sub ? <span style={{ fontWeight: 700, opacity: 0.78 }}>{"  " + sub}</span> : null}
      </div>
    </div>
  );
};
