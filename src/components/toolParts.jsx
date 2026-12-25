// TASKS.csv #5779 — the parts a tool's window or panel is built from (docs/design/tool-design.md). Imported only by the lazy tools, so they cost no startup size.
import React, { useEffect, useState } from "react";
import { t as tr } from "../lib/i18n.js";

// a choice with its small heading over it
export function Field({ label, size = "var(--font-size-xs)", title, children }) {
  return <label title={title} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: size, color: "var(--color-text-muted)", minWidth: 0 }}>{label}{children}</label>;
}

// key figures: [name, value, note] tiles, two across
export function Figures({ tiles, ...rest }) {
  return (
    <div {...rest} style={{ flex: "0 1 240px", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
      {tiles.map(([name, value, note]) => <div key={name} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: "7px 10px", overflowWrap: "anywhere" }}><div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{name}</div><div style={{ fontSize: "var(--font-size-lg)", fontWeight: 700 }}>{value}</div>{note && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{note}</div>}</div>)}
    </div>
  );
}

// a range of numbers, left to right in every language
export function Range({ from, to }) {
  return <bdi dir="ltr">{from}–{to}</bdi>;
}

// "⋯" beside a footer's buttons: the choices about the file, not about the result. Opens upward.
export function MoreMenu({ children, ...rest }) {
  return (
    <details {...rest} style={{ position: "relative" }} onKeyDown={(e) => { if (e.key === "Escape") { e.currentTarget.open = false; e.stopPropagation(); } }}>
      <summary className="gs-btn" style={{ listStyle: "none", cursor: "pointer" }} aria-label={tr("Options")} title={tr("Options")}>⋯</summary>
      <div style={{ position: "absolute", bottom: "100%", insetInlineStart: 0, marginBottom: 4, zIndex: 5, display: "flex", flexDirection: "column", gap: 8, width: 320, padding: 10, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.15)" }}>{children}</div>
    </details>
  );
}

// the size that fills the rest of a scrolling area below a plot: mainRef scrolls, plotRef is the plot's box
export function useFillSize(mainRef, plotRef, { minW = 360, maxW = 1400, minH = 320, below = 42 } = {}) {
  const [size, setSize] = useState({ w: 620, h: 480 });
  useEffect(() => {
    const main = mainRef.current, plot = plotRef.current;
    if (!main || !plot || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => { const w = Math.max(minW, Math.min(maxW, Math.floor(plot.clientWidth))), h = Math.max(minH, Math.min(Math.round(w * 0.95), Math.floor(main.getBoundingClientRect().bottom - plot.getBoundingClientRect().top - main.scrollTop - below))); setSize((o) => (o.w === w && o.h === h ? o : { w, h })); };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(main); ro.observe(plot); if (plot.previousElementSibling) ro.observe(plot.previousElementSibling);
    return () => ro.disconnect();
  }); // every render: the rows above the plot change its top
  return size;
}
