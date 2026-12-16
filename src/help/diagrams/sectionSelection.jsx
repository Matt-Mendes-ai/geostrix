// TASKS.csv #5208 (the figure standard, docs/figure-standard.md: "Which holes fall within my section?" is answered by a plan with a dimensioned band and a labelled section line) —
// the manual's two section-selection figures, drawn from DATA (src/lib/sectionSelectionExample.js), never by hand: which holes are filled (on the section) is the section window's own
// corridor test, so the drawing, the table and the caption cannot disagree. Both are plans on a synthetic local grid, north up, 1 px = 1 m (Figure 1) or 1.5 px = 1 m (Figure 2), with a scale bar.
// Drawn on the shared tokens (figureStyle.js) in an SVG with real <text>, so the web page and the PDF keep vector lines and searchable words. Labels are tr() keys; hole ids are data.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { FIG, line, band, label, note } from "./figureStyle.js";
import { FigFrame, Arrow, NorthArrow, Dot } from "./figureParts.jsx";
import { EXAMPLE, SIMPLIFIED, sectionOf, selection, simplifiedSelection, planPoint } from "../../lib/sectionSelectionExample.js";

// a label is drawn once (no stroked halo behind it: a halo is a second copy of the text, and the PDF would hold every word twice for search and copy)
const idText = (over) => ({ ...label(), fontWeight: 600, ...over });
// a label with a clear backing, so a band's edge or a line does not run through its letters (a rectangle behind the text, not a second copy of it)
function Lbl({ x, y, anchor = "start", children }) {
  const text = String(children), w = text.length * 7.8 + 6, x0 = anchor === "end" ? x - w + 3 : anchor === "middle" ? x - w / 2 : x - 3;
  return (
    <g>
      <rect x={x0} y={y - 12} width={w} height={17} rx={2} style={{ fill: FIG.surface, fillOpacity: 0.85 }} />
      <text x={x} y={y} textAnchor={anchor} style={idText()}>{text}</text>
    </g>
  );
}
// a scale bar: `m` metres at `k` px per metre, with its end ticks and its length written
function ScaleBar({ x, y, m, k }) {
  const w = m * k;
  return (
    <g>
      <line x1={x} y1={y} x2={x + w} y2={y} style={line.boundary} />
      <line x1={x} y1={y - 4} x2={x} y2={y + 4} style={line.boundary} />
      <line x1={x + w} y1={y - 4} x2={x + w} y2={y + 4} style={line.boundary} />
      <text x={x + w + 6} y={y + 4} style={note()}>{tr("{n} m", { n: m })}</text>
    </g>
  );
}

// Figure 1: seven holes, one section line, the buffer (rounded past A and B, as the engine measures it), and a hole that is on the section by its trace though its collar is outside
export function SectionSelectionPlan() {
  const ex = EXAMPLE, k = 1, X = (e) => 44 + (e - 370) * k, Y = (n) => 34 + (580 - n) * k;
  const { a, b } = sectionOf(ex), sel = selection(ex), r = ex.buffer * k;
  const h5 = ex.holes.find((h) => h.id === "H5").trace, s5 = sel.find((s) => s.id === "H5");
  const run = s5.runs[0], p0 = h5[0], p1 = h5[h5.length - 1], in0 = planPoint(h5, run[0]), in1 = planPoint(h5, run[1]);
  const labelAt = { H1: [-9, 4, "end"], H2: [9, -4, "start"], H3: [-9, 4, "end"], H4: [9, 5, "start"], H5: [9, 5, "start"], H6: [9, 5, "start"], H7: [-9, 4, "end"] }; // beside each marker, clear of the line, the band edge and the trace
  return (
    <FigFrame viewBox="0 0 360 224" keyItems={[["in", tr("Hole on the section")], ["out", tr("Hole not on the section")], [line.focus, tr("Section line")], ["band", tr("Buffer")], [line.include, tr("Trace inside the buffer")], [line.context, tr("Trace outside the buffer")]]}>
      <rect x={X(a.x) - r} y={Y(a.y) - r} width={X(b.x) - X(a.x) + 2 * r} height={2 * r} rx={r} style={band} />
      <line x1={X(p0.x)} y1={Y(p0.y)} x2={X(p1.x)} y2={Y(p1.y)} style={{ ...line.context, strokeWidth: "var(--fig-w-boundary)" }} />
      <line x1={X(in0.x)} y1={Y(in0.y)} x2={X(in1.x)} y2={Y(in1.y)} style={line.include} />
      <line x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} style={line.focus} />
      <Lbl x={X(a.x) - 8} y={Y(a.y) + 5} anchor="end">A</Lbl>
      <Lbl x={X(b.x) + 8} y={Y(b.y) + 5}>B</Lbl>
      {sel.map((s) => {
        const x = X(s.collar.x), y = Y(s.collar.y), [dx, dy, anchor] = labelAt[s.id] || [8, -7, "start"];
        return (
          <g key={s.id}>
            <Dot x={x} y={y} r={5} inside={s.inside} />
            <Lbl x={x + dx} y={y + dy} anchor={anchor}>{s.id}</Lbl>
          </g>
        );
      })}
      <Arrow x1={26} y1={Y(a.y) - r} x2={26} y2={Y(a.y) + r} color={FIG.ink} both />
      <Lbl x={26} y={Y(a.y) - r - 8} anchor="middle">{tr("±{n} m", { n: ex.buffer })}</Lbl>
      <NorthArrow x={336} y={40} />
      <ScaleBar x={44} y={206} m={50} k={k} />
    </FigFrame>
  );
}

// Figure 2: the simplified companion. Six vertical holes and a straight centreline: a hole is in when its collar is within the buffer of the line (a straight-ended band, no rounding). Each hole carries its distance
export function SectionSelectionSimple() {
  const ex = SIMPLIFIED, k = 1.5, X = (e) => 180 + (e - ex.centre.e) * k, Y = (n) => 30 + (365 - n) * k;
  const { a, b } = sectionOf(ex), sel = simplifiedSelection(ex), r = ex.buffer * k;
  const west = new Set(sel.filter((s) => s.collar.x < ex.centre.e).map((s) => s.id));
  return (
    <FigFrame viewBox="0 0 360 252" keyItems={[["in", tr("Hole on the section")], ["out", tr("Hole not on the section")], [line.focus, tr("Section line")], ["band", tr("Buffer")], [line.context, tr("Distance from the collar to the line")]]}>
      <rect x={X(ex.centre.e) - r} y={Y(b.y)} width={2 * r} height={Y(a.y) - Y(b.y)} style={band} />
      <line x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} style={line.focus} />
      <Lbl x={X(a.x)} y={Y(a.y) + 18} anchor="middle">A</Lbl>
      <Lbl x={X(b.x)} y={Y(b.y) - 8} anchor="middle">B</Lbl>
      {sel.map((s) => {
        const x = X(s.collar.x), y = Y(s.collar.y), w = west.has(s.id);
        return (
          <g key={s.id}>
            <line x1={x} y1={y} x2={X(ex.centre.e)} y2={y} style={line.context} />
            <Dot x={x} y={y} r={5} inside={s.inside} />
            <Lbl x={x + (w ? -9 : 9)} y={y + 5} anchor={w ? "end" : "start"}>{`${s.id} · ${tr("{n} m", { n: Math.abs(s.offset) })}`}</Lbl>
          </g>
        );
      })}
      <Arrow x1={X(ex.centre.e) - r} y1={12} x2={X(ex.centre.e) + r} y2={12} color={FIG.ink} both />
      <Lbl x={X(ex.centre.e) + r + 8} y={17}>{tr("±{n} m", { n: ex.buffer })}</Lbl>
      <NorthArrow x={336} y={50} />
      <ScaleBar x={24} y={236} m={25} k={k} />
    </FigFrame>
  );
}
// TASKS.csv #5227 — Figure 3: the section the worked example ends with, looking north, no vertical exaggeration (0.85 px = 1 m both ways). Distance along A to B, elevation from the collar
export function SectionRouteView() {
  const ex = EXAMPLE, k = 0.85, top = 1000, X = (d) => 80 + d * k, Z = (z) => 34 + (top - z) * k;
  const { a } = sectionOf(ex), on = selection(ex).filter((s) => s.inside);
  return (
    <FigFrame viewBox="0 0 360 372" keyItems={[[line.include, tr("Trace inside the buffer")], [line.context, tr("Trace outside the buffer")]]}>
      {[1000, 900, 800, 700].map((z) => (
        <g key={z}>
          <line x1={X(0)} y1={Z(z)} x2={X(ex.length)} y2={Z(z)} style={line.context} />
          <text x={X(0) - 8} y={Z(z) + 4} textAnchor="end" style={note()}>{tr("{n} m", { n: z })}</text>
        </g>
      ))}
      {on.map((s) => {
        const h = ex.holes.find((x) => x.id === s.id).trace, end = h[h.length - 1], x = X(h[0].x - a.x);
        const down = Math.sqrt(Math.max(0, 1 - (Math.hypot(end.x - h[0].x, end.y - h[0].y) / end.md) ** 2)); // metres of elevation per metre of hole
        return (
          <g key={s.id}>
            <line x1={x} y1={Z(top)} x2={x} y2={Z(top - end.md * down)} style={{ ...line.context, strokeWidth: "var(--fig-w-boundary)" }} />
            {s.runs.map(([f, t]) => <line key={f} x1={x} y1={Z(top - f * down)} x2={x} y2={Z(top - t * down)} style={line.include} />)}
            <Lbl x={x} y={Z(top) - 9} anchor="middle">{s.id}</Lbl>
          </g>
        );
      })}
      {[0, 100, 200].map((d) => <text key={d} x={X(d)} y={348} textAnchor="middle" style={note()}>{tr("{n} m", { n: d })}</text>)}
      <Lbl x={X(0)} y={366} anchor="middle">A</Lbl>
      <Lbl x={X(ex.length)} y={366} anchor="middle">B</Lbl>
    </FigFrame>
  );
}
export const SECTION_SELECTION_DIAGRAMS = { sectionSelectionPlan: SectionSelectionPlan, sectionSelectionSimple: SectionSelectionSimple, sectionRoute: SectionRouteView };
