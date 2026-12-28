// TASKS.csv #5779 (group 14; Matt's yes of 2026-12-27) — the parts Geophysics' EM plots are drawn from in the main area: a box that tells a plot its size (so its text is never scaled), powers of
// ten on an axis, a colour scale, ‹ name ›, a key. Imported by the lazy panes only.
import React, { useLayoutEffect, useRef, useState } from "react";
import { RightMark } from "./foldMarks.jsx";

export const INK = "var(--color-text-muted)", GRID = "var(--color-border-subtle)", FRAME = "var(--color-border)", TEXT = "var(--font-size-sm)";
export const fmt = (v) => (v == null || !Number.isFinite(v) ? "–" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Number(v.toPrecision(3)).toLocaleString());

// children(width, height): the drawing at the box's own size. Out of sight (another view, a folded card) it keeps the last one
export function PlotBox({ min = 240, max, children, style }) {
  const ref = useRef(null), [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === "undefined") return undefined;
    const fit = () => { const w = Math.floor(el.clientWidth), h = Math.floor(el.clientHeight); if (w > 40 && h > 40) setSize((s) => (s && s.w === w && s.h === h ? s : { w, h })); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="em-plot" dir="ltr" style={{ minHeight: min, maxHeight: max, ...style }}>{size && children(size.w, size.h)}</div>;
}

// 10^l beside an axis: 1,000 or 0.01 while it is short, 10 with its power after that
export function Power({ l, ...at }) {
  return <text fontSize={TEXT} fill={INK} {...at}>{l >= 0 && l < 4 ? (10 ** l).toLocaleString() : l < 0 && l > -4 ? (10 ** l).toLocaleString(undefined, { maximumFractionDigits: 3 }) : <>10<tspan dy="-0.4em" fontSize="0.8em">{l}</tspan></>}</text>;
}
export const decades = (lo, hi, room, each = 22) => { const all = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), step = Math.max(1, Math.ceil((each * all.length) / Math.max(1, room))); return all.map((l) => ({ l, said: (l - lo) % step === 0 })); };
export const niceTicks = (a, b, most) => { const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((s) => (b - a) / s <= most) || 5000, out = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(v); return out; };

export const ColourScale = ({ colours, from, to, unit, title }) => <span className="em-scale" dir="ltr" title={title}>{from}<i style={{ background: `linear-gradient(90deg, ${colours.join(",")})` }} />{to}{unit && ` ${unit}`}</span>;

// ‹ 310 m ›
export const Stepper = ({ children, before, after }) => <span className="em-step">{[before, null, after].map((b, i) => (b ? <button key={i} type="button" className="gs-btn gs-btn--sm" disabled={b.off} onClick={b.go} aria-label={b.name} title={b.name}><RightMark /></button> : <b key={i}>{children}</b>))}</span>;

// mark: "dot" | "ring" | "line" | "dash"
export const Key = ({ mark, colour = INK, children }) => (
  <span className="em-key"><svg width="16" height="10" aria-hidden="true">{mark === "dot" || mark === "ring" ? <circle cx="8" cy="5" r="4" fill={mark === "dot" ? colour : "none"} stroke={colour} strokeWidth="1.3" /> : <line x1="0" x2="16" y1="5" y2="5" stroke={colour} strokeWidth="2.2" strokeDasharray={mark === "dash" ? "5 4" : undefined} />}</svg>{children}</span>
);
