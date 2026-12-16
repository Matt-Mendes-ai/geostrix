// TASKS.csv #5210 (usability pilot, PR2 Explain the section buffer) — the compact diagram beside Buffer ±: the Plan (Modern Atlas) and, one click away,
// the same holes as an oblique Block diagram. Inside holes are filled, outside holes open, a hidden hole in range has a dashed ring (shape, not colour
// alone); the amber band is the buffer on each side and a dashed outline previews a wider one. Geometry: lib/bufferDiagram.js (the section engine's own
// selection). Colours are theme tokens. A text alternative says the same in words.
import React, { useMemo, useState } from "react";
import { t as tr } from "../../lib/i18n.js";
import { bufferDiagram, diagramLabels, EXAMPLE } from "../../lib/bufferDiagram.js";

const W = 300, H = 170, PAD = 14;
const BAND = "var(--fig-active-fill)", BAND_EDGE = "var(--fig-active-line)", IN = "var(--fig-include)", OUT = "var(--fig-context)", LINE = "var(--fig-ink)"; // TASKS.csv #5206 figure tokens
const NOTE = { fontSize: "var(--fig-note-size)" };

export default function BufferDiagram({ start, end, getTraces, buffer, visibleHoles, preview }) {
  const [view, setView] = useState("plan"); // "plan" | "block"
  const example = !(start && end);
  const d = useMemo(() => (example ? bufferDiagram({ a: EXAMPLE.a, b: EXAMPLE.b, traces: EXAMPLE.traces, buffer: EXAMPLE.buffer }) : bufferDiagram({ a: start, b: end, traces: getTraces(), buffer, visibleHoles, preview })), [example, start, end, buffer, visibleHoles, preview]);
  const e = d.extent, sx = (W - 2 * PAD) / (e.u1 - e.u0), sy = (H - 2 * PAD - 18) / (2 * e.v), s = Math.min(sx, sy);
  const cx = (W - s * (e.u1 - e.u0)) / 2, cy = (H - 18) / 2;
  const block = view === "block";
  // plan: u to the right, v up; block: the plan sheared (v goes up and to the right) so the band reads as a surface, holes hang as stems
  const P = (u, v) => block ? [cx + s * (u - e.u0) + s * v * 0.45, cy + 14 - s * v * 0.45] : [cx + s * (u - e.u0), cy - s * v];
  const poly = (pts) => pts.map(([u, v]) => P(u, v).join(",")).join(" ");
  const band = (r, dash) => <polygon points={poly([[e.u0, -r], [e.u1, -r], [e.u1, r], [e.u0, r]])} fill={dash ? "none" : BAND} stroke={BAND_EDGE} strokeWidth="1" strokeDasharray="4 3" />;
  const [ax, ay] = P(0, 0), [bx, by] = P(d.length, 0);
  const sum = tr("{n} in range, {h} hidden, {o} outside", { n: d.counts.in, h: d.counts.hidden, o: d.counts.out });
  const named = diagramLabels(d.holes.map((h) => { const [x, y] = P(h.u, h.v); return { id: h.id, x, y, state: h.state }; }));
  return (
    <div data-buffer-diagram={view} style={{ width: W + 16, padding: 8, background: "var(--color-bg)", border: "1px solid var(--color-border-light)", borderRadius: 8, boxShadow: "0 4px 14px rgba(0,0,0,0.3)", fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
      <div role="group" aria-label={tr("View")} style={{ display: "flex", gap: 4, marginBottom: 4 }}>
        {[["plan", tr("Plan view")], ["block", tr("Block")]].map(([k, label]) => <button key={k} type="button" className={`gs-btn gs-btn--sm${view === k ? " gs-btn--primary" : ""}`} aria-pressed={view === k} data-diagram-view={k} onClick={() => setView(k)}>{label}</button>)}
        {example && <span style={{ marginLeft: "auto" }}>{tr("Example")}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${example ? tr("Example") + ": " : ""}${tr("±{each} m, {total} m wide", { each: d.band, total: 2 * d.band })}. ${sum}`} style={{ display: "block", direction: "ltr" }}>
        <rect x="1" y="1" width={W - 2} height={H - 18} fill="var(--fig-surface)" stroke="var(--color-border-subtle)" />
        {d.previewBand && band(d.previewBand, true)}
        {band(d.band, false)}
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke={LINE} strokeWidth="2" />
        <text x={ax - 4} y={ay + 4} textAnchor="end" style={NOTE} fill={LINE}>A</text>
        <text x={bx + 4} y={by + 4} style={NOTE} fill={LINE}>A′</text>
        {d.holes.map((h) => {
          const [x, y] = P(h.u, h.v), r = 3.6, c = h.state === "in" ? IN : OUT;
          return (
            <g key={h.id} data-hole-state={h.state}>
              {h.trace.length > 1 && <polyline points={poly(h.trace)} fill="none" stroke={c} strokeWidth="1" opacity="0.7" />}
              {block && <line x1={x} y1={y} x2={x} y2={y + 22} stroke={c} strokeWidth="1.5" strokeDasharray={h.state === "in" ? undefined : "3 2"} />}
              <circle cx={x} cy={y} r={r} fill={h.state === "in" ? IN : "var(--fig-surface)"} stroke={c} strokeWidth="1.5" strokeDasharray={h.state === "hidden" ? "2 1.5" : undefined} />
              {named.has(h.id) && <text x={x} y={y - 6} textAnchor="middle" style={NOTE} fill={c}>{h.id}</text>}
            </g>
          );
        })}
        <text x={W - 6} y={H - 5} textAnchor="end" style={NOTE} fill={OUT}>{`A–A′ ${Math.round(d.length)} m`}</text>
        <text x="6" y={H - 5} style={NOTE} fill={OUT}>{block ? tr("Schematic") : `±${d.band} m`}</text>
        <g aria-hidden="true" stroke={LINE} fill={LINE}><line x1="22" y1="30" x2={22 + 14 * d.north[0]} y2={30 - 14 * d.north[1]} strokeWidth="1.5" /><text x={22 + 20 * d.north[0] - 3} y={34 - 20 * d.north[1]} style={NOTE} stroke="none">N</text></g>
      </svg>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
        <span>● {tr("Inside")}</span><span>○ {tr("Outside")}</span><span>◌ {tr("Hidden")}</span>
      </div>
      <div data-diagram-text="" style={{ marginTop: 2 }}>{sum}</div>
    </div>
  );
}
