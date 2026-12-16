// TASKS.csv #4379, #4499 (the user manual review of Layout, Matt 2026-12-11: "less text and more diagrams and figures") — the Layout tools' own
// figures, in the style of ./modelling.jsx: SVG in a dir="ltr" box (never mirrored), the page's CSS variables, labels tr() keys of three words or
// fewer. A title block's row labels and values are project text (English in the app too), so they are not translated.
// Loaded with the Help pane, never at startup; listed in DIAGRAMS (./index.jsx).
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { WEIGHT } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { Box, T, ink, dot } from "./modelling.jsx";

const arrowHead = (x, y) => <path d={`M${x - 6},${y - 4} L${x},${y} L${x - 6},${y + 4}`} style={ink(1.4)} />;

// #4379 — Plan map makes a whole page in one click: the drill plan, legend, north arrow, scale bar, title and data credit
function PlanMapSheet() {
  const collars = [[146, 62], [158, 70], [169, 58], [180, 76], [151, 88], [166, 95], [189, 64], [199, 86], [176, 106], [208, 72], [192, 99], [161, 111]];
  return (
    <Box w={366} h={180}>
      <rect x={4} y={60} width={96} height={42} rx={4} style={{ fill: "var(--fig-active-fill)", stroke: "var(--fig-active-line)", strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke" }} />
      <T x={52} y={80} s="sm">{tr("Plan map")}</T>
      <line x1={104} y1={81} x2={136} y2={81} style={ink(1.4)} />{arrowHead(136, 81)}
      <T x={74} y={114} m>{tr("One click")}</T>
      <g transform="translate(24 0)">
      <rect x={118} y={6} width={220} height={168} rx={2} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      <T x={126} y={22} a="start" s="sm">{tr("Title")}</T>
      <path d="M322,10 L328,28 L322,24 L316,28 Z" style={{ fill: "var(--fig-ink)" }} />
      <T x={311} y={24} a="end" m>{tr("North arrow")}</T>
      <rect x={126} y={34} width={146} height={96} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      {collars.map(([x, y], i) => <g key={i}><line x1={x} y1={y} x2={x + 7} y2={y + 5} style={ink(1, "text-muted")} />{dot(x, y, "var(--fig-include)", 2.4)}</g>)}
      <T x={130} y={125} a="start" m>{tr("Drill plan")}</T>
      <rect x={280} y={38} width={50} height={46} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      {[0, 1, 2].map((r) => <rect key={r} x={285} y={44 + r * 13} width={10} height={8} style={{ fill: ["#d9b44a", "#7aa95c", "#c0504d"][r] }} />)}
      <T x={305} y={97} m>{tr("Legend")}</T>
      <rect x={126} y={138} width={30} height={5} style={{ fill: "var(--fig-ink)" }} /><rect x={156} y={138} width={30} height={5} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-ink)" }} />
      <T x={192} y={143} a="start" m>{tr("Scale bar")}</T>
      <T x={126} y={163} a="start" m>{tr("Data credit")}</T>
      </g>
    </Box>
  );
}

// #4499 — what you type is not what prints: the title block's rows as typed, and the same rows on the page
function PlaceholderRows() {
  const rows = [["Project", "{project}", "Macpass"], ["Scale", "{scale}", "1 : 150,000"], ["Date", "{date}", "2026-12-11"], ["Page", "{page} of {pages}", "2 of 2"]];
  const block = (x0, col, head) => (
    <g>
      <T x={x0 + 98} y={14} s="sm">{head}</T>
      <rect x={x0} y={22} width={196} height={rows.length * 20} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
      {rows.map((r, i) => (
        <g key={i}>
          {i > 0 && <line x1={x0} y1={22 + i * 20} x2={x0 + 196} y2={22 + i * 20} style={ink(0.8, "border")} />}
          <text x={x0 + 4} y={36 + i * 20} style={{ fontSize: "var(--fig-note-size)", fill: "var(--fig-context)" }}>{r[0]}</text>
          <text x={x0 + 52} y={36 + i * 20} style={{ fontSize: "var(--fig-note-size)", fill: "var(--fig-ink)", fontWeight: col === 2 && i === 0 ? 700 : 400, fontFamily: col === 1 ? "var(--font-mono, monospace)" : undefined }}>{r[col]}</text>
        </g>
      ))}
    </g>
  );
  return (
    <Box w={462} h={110}>
      {block(2, 1, tr("You type"))}
      <line x1={204} y1={62} x2={258} y2={62} style={ink(1.4)} />{arrowHead(258, 62)}
      <T x={232} y={55} m>{tr("Prints as")}</T>
      {block(264, 2, tr("On the page"))}
    </Box>
  );
}

export const LAYOUT_DIAGRAMS = { PlanMapSheet, PlaceholderRows };
