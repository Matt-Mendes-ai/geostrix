// TASKS.csv #5206 (the figure standard) — the pieces the Help figures share, drawn from figureStyle.js: the frame (never mirrored), an arrow, the north arrow, a marker and the key.
import React from "react";
import { FIG, line, label, marker, WEIGHT } from "./figureStyle.js";
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

// the figure's box: left to right in every language (the geometry never mirrors; the key under it follows the reading direction); the picture is described by the page's alt, not read twice.
// keyItems: [[glyph, words]] - a number (a badge on the drawing), "in" / "out" (a filled / open marker), or a style object (a line sample): words wrap, so a long translation never runs into the drawing
export const FigFrame = ({ viewBox, children, keyItems }) => (
  <div>
    <div dir="ltr" style={{ direction: "ltr" }}>
      <FitSvg viewBox={viewBox} width="100%" aria-hidden="true" style={{ display: "block" }}>{children}</FitSvg>
    </div>
    {keyItems?.length ? <FigKey items={keyItems} /> : null}
  </div>
);
// a numbered badge on the drawing: the number, not a colour, ties the feature to its words in the key
export const Badge = ({ x, y, n }) => (
  <g>
    <circle cx={x} cy={y} r={9} style={{ fill: FIG.ink, stroke: FIG.surface, strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke" }} />
    <text x={x} y={y + 4.5} textAnchor="middle" style={{ fontSize: "12px", fontWeight: 700, fill: FIG.surface, fontVariantNumeric: "tabular-nums" }}>{n}</text>
  </g>
);
const glyphBox = { flex: "0 0 auto", width: 18, height: 18, display: "inline-flex", alignItems: "center", justifyContent: "center" };
function Glyph({ g }) {
  if (typeof g === "number") return <span aria-hidden="true" style={{ ...glyphBox, borderRadius: "50%", background: "var(--fig-ink)", color: "var(--fig-surface)", fontSize: "12px", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{g}</span>;
  return (
    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 18 18" style={glyphBox}>
      {g === "in" && <circle cx={9} cy={9} r={4.5} style={marker.in} />}
      {g === "out" && <circle cx={9} cy={9} r={4.5} style={marker.out} />}
      {g === "band" && <rect x={2} y={4} width={14} height={10} style={{ fill: FIG.activeFill, stroke: FIG.activeLine, strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke" }} />}
      {typeof g === "object" && g && <line x1={1} y1={9} x2={17} y2={9} style={g} />}
    </svg>
  );
}
// the key, beside (or under) the figure, in the reading direction: glyph and words, wrapping
export const FigKey = ({ items }) => (
  <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "3px 10px", fontSize: "var(--fig-note-size)", color: "var(--fig-ink)", lineHeight: 1.3 }}>
    {items.map(([g, words], i) => <li key={i} style={{ display: "flex", gap: 6, alignItems: "flex-start" }}><Glyph g={g} /><span>{words}</span></li>)}
  </ul>
);

// an arrow (a dimension when `both`): a solid measured line with filled heads
export function Arrow({ x1, y1, x2, y2, color = FIG.context, both = false, weight = WEIGHT.boundary }) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, s = 6;
  const head = (x, y, sx, sy) => <path d={`M${x} ${y} L${x - sx * s - sy * 3.5} ${y - sy * s + sx * 3.5} L${x - sx * s + sy * 3.5} ${y - sy * s - sx * 3.5} Z`} style={{ fill: color }} />;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: color, strokeWidth: weight, vectorEffect: "non-scaling-stroke" }} />
      {head(x2, y2, ux, uy)}
      {both && head(x1, y1, -ux, -uy)}
    </g>
  );
}
export const NorthArrow = ({ x, y }) => (
  <g>
    <Arrow x1={x} y1={y + 28} x2={x} y2={y} color={FIG.ink} />
    <text x={x} y={y - 5} textAnchor="middle" style={{ ...label(), fontWeight: 700 }}>N</text>
  </g>
);
// filled = in, open = out
export const Dot = ({ x, y, r = 4, inside = true }) => <circle cx={x} cy={y} r={r} style={inside ? marker.in : marker.out} />;
export { line };
