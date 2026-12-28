// TASKS.csv #5779 — the parts a tool's window or panel is built from (docs/design/tool-design.md). Imported only by the lazy tools, so they cost no startup size.
import React, { useEffect, useRef, useState } from "react";

// a choice with its small heading over it
export function Field({ label, size = "var(--font-size-xs)", title, children }) {
  return <label title={title} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: size, color: "var(--color-text-muted)", minWidth: 0 }}>{label}{children}</label>;
}

// one choice of two or three, side by side: options [[value, name, tooltip, off: cannot be chosen now]]; the chosen one pressed again does nothing (#5883), unless again: a suggested choice is taken, a view started anew; value null: none chosen yet; fill: they share out the width (a side panel); heading: what stands over it, when it is more than the name
export function Segmented({ label, name = label, heading = label, options, value, onChange, fill = false, disabled = false, again = false }) { // name: what it is called when no heading stands over it
  return (
    <div role="group" aria-label={name} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{heading}
      <div style={{ display: "flex" }}>
        {options.map(([v, name, tip, off], i) => { const on = v === value, a = i === 0 ? 6 : 0, z = i === options.length - 1 ? 6 : 0; return (
          <button key={v} type="button" className="gs-btn" disabled={disabled || !!off} aria-pressed={on} title={tip} onClick={() => { if (!on || again) onChange(v); }} style={{ ...(fill ? { flex: "1 1 auto", minWidth: 0, justifyContent: "center", padding: "5px 3px", fontSize: "var(--font-size-sm)" } : { padding: "5px 13px" }), borderRadius: 0, borderStartStartRadius: a, borderEndStartRadius: a, borderStartEndRadius: z, borderEndEndRadius: z, marginInlineStart: i ? -1 : 0, position: "relative", zIndex: on ? 1 : 0, ...(on ? { background: "var(--color-bg)", color: "var(--color-accent-dark)", borderColor: "var(--color-accent)" } : { background: "var(--color-bg-subtle)", color: "var(--color-text-secondary)", borderColor: "var(--color-border)" }) }}>{name}</button>); })}
      </div>
    </div>
  );
}

// key figures: [name, value, note, level, tooltip] tiles, two across (`across`: more, in a wide window; level: "high" red, "some" amber, "main" the one to read); tight: a side panel's
const LEVEL = { high: "var(--color-danger-fg)", some: "var(--color-warn-text-strong)" };
export function Figures({ tiles, tight = false, across = 2, ...rest }) {
  return (
    <div {...rest} style={{ flex: tight ? "none" : "0 1 240px", display: "grid", gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))`, gap: tight ? 6 : 8 }}>
      {tiles.filter(Boolean).map(([name, value, note, level, tip]) => <div key={name} title={tip} style={{ border: `1px solid var(--color-${level === "main" ? "selected-border" : "border"})`, background: level === "main" ? "var(--color-selected-bg)" : undefined, borderRadius: 8, padding: tight ? "5px 7px" : "7px 10px", overflowWrap: "anywhere" }}><div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{name}</div><div style={{ fontSize: "var(--font-size-lg)", fontWeight: 700, color: LEVEL[level] }}>{value}</div>{note && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{note}</div>}</div>)}
    </div>
  );
}

// a range of numbers, left to right in every language
export function Range({ from, to }) {
  return <bdi dir="ltr">{from}–{to}</bdi>;
}

// "⋯" beside a footer's buttons: the choices about the file, not about the result. Opens upward; `down` for one at the top of a card; `fit`: a side panel's: small, as wide as its choices, closed when the focus leaves it; `end`: for one at the end of its row.
// #5831: opened, the list is moved inside the window and inside whatever clips it (a dialog's box, a side pane; #5927: not the pane a dialog lies over)
export function keepInside(e) {
  const d = e.currentTarget, box = d.lastChild;
  if (!d.open || !box?.getBoundingClientRect) return;
  box.style.transform = "";
  let lo = 0, hi = globalThis.innerWidth;
  for (let p = d.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflow !== "visible") { const r = p.getBoundingClientRect(); lo = Math.max(lo, r.left); hi = Math.min(hi, r.right); } if (s.position === "fixed") break; }
  const r = box.getBoundingClientRect(), dx = r.right > hi - 8 ? Math.max(hi - 8 - r.right, lo + 8 - r.left) : Math.max(0, lo + 8 - r.left);
  if (dx) box.style.transform = `translateX(${Math.round(dx)}px)`;
}
export function MoreMenu({ title, down = false, fit = false, end = false, children, ...rest }) {
  return (
    <details {...rest} style={{ position: "relative" }} onToggle={keepInside} onBlur={fit ? (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; } : undefined} onKeyDown={(e) => { if (e.key === "Escape") { e.currentTarget.open = false; e.stopPropagation(); } }}>
      <summary className={fit ? "gs-btn gs-btn--sm" : "gs-btn"} style={{ listStyle: "none", cursor: "pointer", ...(fit ? { padding: "5px 11px" } : {}) }} aria-label={title} title={title}>⋯</summary>
      <div style={{ position: "absolute", ...(down ? { top: "100%", insetInlineEnd: 0, marginTop: 4 } : { bottom: "100%", [end ? "insetInlineEnd" : "insetInlineStart"]: 0, marginBottom: 4 }), zIndex: 5, display: "flex", flexDirection: "column", gap: 8, width: fit ? "max-content" : down ? 230 : 320, padding: 10, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.15)" }}>{children}</div>
    </details>
  );
}

// the size that fills the rest of a scrolling area below a plot: mainRef scrolls, plotRef is the plot's box. Observed once per box and measured only when the
// observer says a size changed: a measure after every render forced a layout over every point.
export function useFillSize(mainRef, plotRef, { minW = 360, maxW = 1400, minH = 320, below = 42 } = {}) {
  const [size, setSize] = useState({ w: 620, h: 480 }), seen = useRef(null);
  useEffect(() => {
    const main = mainRef.current, plot = plotRef.current;
    if (!main || !plot || typeof ResizeObserver === "undefined" || seen.current?.plot === plot) return;
    seen.current?.ro.disconnect();
    const ro = new ResizeObserver(() => { const w = Math.max(minW, Math.min(maxW, Math.floor(plot.clientWidth))), h = Math.max(minH, Math.min(Math.round(w * 0.95), Math.floor(main.getBoundingClientRect().bottom - plot.getBoundingClientRect().top - main.scrollTop - below))); setSize((o) => (o.w === w && o.h === h ? o : { w, h })); });
    ro.observe(main); ro.observe(plot); if (plot.previousElementSibling) ro.observe(plot.previousElementSibling);
    seen.current = { plot, ro };
  }); // every render, but only a new box does anything
  useEffect(() => () => { seen.current?.ro.disconnect(); seen.current = null; }, []);
  return size;
}
