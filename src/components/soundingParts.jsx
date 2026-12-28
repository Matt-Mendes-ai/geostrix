// TASKS.csv #5779 (group 14, Matt's yes of 2026-12-27) — what the MT / AMT and FDEM 1D plots share in the main area: a plot drawn at the width it has (its text stays 12 px, whatever the
// window), ‹ name › with the whole list behind the name, a colour scale and a key. Imported only by those two lazy panels.
import React, { useLayoutEffect, useRef, useState } from "react";

export const INK = "#55606e", GRID = "#e3e7ec", FRAME = "#c5ccd4", TICK = "#94a1b0";

// the plot's width in pixels (fallback: before it is measured, and where nothing can be), and the height the window leaves under what stands above and below the plots
export function useWidth(fallback) {
  const ref = useRef(null), [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === "undefined") return undefined;
    const fit = () => { const n = Math.floor(el.clientWidth); if (n > 0) setW(Math.max(200, n)); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w];
}
export function useRoom(taken, least, narrow = 0) { // narrow: what the headings and captions that wrap take in a narrow window
  const read = () => Math.max(least, Math.min(900, (typeof window === "undefined" ? 0 : window.innerHeight || 0) - taken - (typeof window !== "undefined" && window.innerWidth < 1200 ? narrow : 0))), [h, setH] = useState(read);
  useLayoutEffect(() => { const on = () => setH(read()); window.addEventListener?.("resize", on); return () => window.removeEventListener?.("resize", on); }, []);
  return h;
}

export const Plot = ({ boxRef, w, h, label, children, ...rest }) => (
  <div ref={boxRef} dir="ltr" style={{ minWidth: 0 }}><svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} fontSize="12" fill={INK} role="img" aria-label={label} style={{ display: "block" }} {...rest}>{children}</svg></div>
);
export const Frame = ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} fill="none" stroke={FRAME} />;

// ‹ name ›: along the line; options [[value, text]]: the name opens them as a list. The arrows mirror by themselves in a right-to-left language
export function Stepper({ text, name, before, after, onStep, options = null, value, onPick, prev, next }) {
  const b = (on, dir, called, sign) => <button type="button" className="gs-btn" disabled={!on} onClick={() => onStep(dir)} aria-label={called} title={called} style={{ minWidth: 28, minHeight: 0, padding: "3px 6px", justifyContent: "center" }}>{sign}</button>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{b(before, -1, prev, "‹")}
      <span className={options ? "tl-pick" : undefined} style={{ display: "inline-flex", alignItems: "center", borderRadius: 6, padding: "3px 4px", fontSize: "var(--font-size-base)", fontWeight: 600, color: "var(--color-text)", whiteSpace: "nowrap" }}><bdi>{text}</bdi>
        {options && <select aria-label={name} value={value} onChange={(e) => onPick(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</span>
      {b(after, 1, next, "›")}</span>
  );
}

// low, the ramp, high; and a line or a dot with its name
export const ColourScale = ({ ramp, lo, hi }) => <span dir="ltr" style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>{lo}<span aria-hidden="true" style={{ width: 120, height: 9, borderRadius: 2, background: `linear-gradient(90deg, ${ramp.join(", ")})` }} />{hi}</span>;
export const KeyMark = ({ color, dot = false, dashed = false, children }) => <span style={{ display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}><i aria-hidden="true" style={dot ? { width: 9, height: 9, borderRadius: "50%", background: color } : { width: 14, borderTop: `3px ${dashed ? "dashed" : "solid"} ${color}` }} />{children}</span>;

// a plot's own line: its name on the left, what explains it on the right
export const PlotHead = ({ title, children }) => <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px" }}>{typeof title === "string" ? <b style={{ fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>{title}</b> : title}{children}</div>;
export const Gap = () => <span style={{ flex: 1 }} />;

// whole decades of an axis from 10^lo to 10^hi; under two of them, its two ends. 10⁻⁴, not 1e-4
const UP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
export function decades(lo, hi, fmt) {
  const out = []; for (let d = Math.ceil(lo - 1e-9); d <= hi + 1e-9; d++) out.push([d, d > -4 && d < 6 ? fmt(10 ** d) : `10${String(d).split("").map((c) => UP[c]).join("")}`]);
  return out.length > 1 ? out : [[lo, fmt(10 ** lo)], [hi, fmt(10 ** hi)]];
}
// round values from lo to hi, about n of them
export function ticks(lo, hi, n = 4) {
  const span = hi - lo; if (!(span > 0)) return [lo];
  const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), step = p * ([1, 2, 5].find((k) => k * p >= raw) || 10), out = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * span; k++) out.push(+(k * step).toPrecision(9));
  return out;
}
