// TASKS.csv #4467 / #4358 (the manual review, 2026-12-11) — two drawn figures for Geological Mapping: drawing a unit polygon in four frames, and the strike-and-dip
// symbol with the right-hand rule. Like the other Help diagrams (index.jsx): colours are the page's CSS variables, sizes its font tokens, labels are tr() keys of a
// few words, in a dir="ltr" box (a map never mirrors).
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { SW, sizeVar } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

const svgText = (size = "sm") => ({ fontSize: sizeVar(size), fill: "var(--fig-ink)" });
const muted = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-context)" });
const ltr = { direction: "ltr" };
const box = { fill: "var(--fig-surface)", stroke: "var(--fig-context)" };

// four map tiles: a top view, three clicks, a double-click on the fifth, the closed outline in its unit colour
function PolygonSteps() {
  const frames = [
    { label: tr("Top view"), pts: [] },
    { label: tr("Click corners"), pts: [[20, 26], [58, 18], [66, 50]], cursor: true },
    { label: tr("Double-click"), pts: [[20, 26], [58, 18], [66, 50], [44, 66], [18, 52]], cursor: true, ring: true },
    { label: tr("Closed, coloured"), pts: [[20, 26], [58, 18], [66, 50], [44, 66], [18, 52]], closed: true },
  ];
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 420 118" width="100%" aria-hidden="true">
        {frames.map((f, i) => {
          const ox = 6 + i * 104;
          const d = f.pts.map(([x, y], k) => `${k ? "L" : "M"}${ox + x} ${y + 16}`).join(" ");
          return (
            <g key={i}>
              <rect x={ox} y={16} width={86} height={80} style={box} />
              <line x1={ox + 4} y1={58} x2={ox + 82} y2={40} style={{ stroke: "var(--fig-context)" }} strokeDasharray="3 3" />
              {f.pts.length > 0 && <path d={d + (f.closed ? " Z" : "")} style={{ fill: f.closed ? "var(--fig-include)" : "none", fillOpacity: 0.35, stroke: "var(--fig-ink)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />}
              {f.pts.map(([x, y], k) => <circle key={k} cx={ox + x} cy={y + 16} r={2.8} style={{ fill: "var(--fig-ink)" }} />)}
              {f.cursor && f.pts.length > 0 && <circle cx={ox + f.pts[f.pts.length - 1][0]} cy={f.pts[f.pts.length - 1][1] + 16} r={f.ring ? 7 : 5} fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />}
              {f.closed && <rect x={ox + 58} y={72} width={9} height={9} style={{ fill: "var(--fig-include)" }} />}
              {f.closed && <text x={ox + 70} y={80} style={muted()}>{tr("Unit")}</text>}
              <text x={ox + 6} y={30} style={{ ...muted("sm"), fontWeight: 600 }}>{i + 1}</text>
              <text x={ox + 43} y={110} textAnchor="middle" style={svgText()}>{f.label}</text>
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}

// the symbol (strike line, dip tick, dip number) beside the right-hand rule (strike, then a quarter-turn clockwise to the dip direction)
function StrikeDipSymbol() {
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 420 190" width="100%" aria-hidden="true">
        <text x={104} y={14} textAnchor="middle" style={svgText()}>{tr("The symbol")}</text>
        <rect x={6} y={22} width={196} height={150} style={box} />
        <line x1={64} y1={130} x2={64} y2={96} style={{ stroke: "var(--fig-context)" }} strokeDasharray="3 3" /><path d="M64 92 l-3.5 7 h7 z" style={{ fill: "var(--fig-context)" }} />
        <text x={44} y={98} style={muted()}>N</text>
        <line x1={64} y1={130} x2={150} y2={60} style={{ stroke: "var(--fig-ink)" }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        <line x1={107} y1={95} x2={122} y2={114} style={{ stroke: "var(--fig-ink)" }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        <text x={126} y={128} style={svgText()}>40</text>
        <path d="M64 108 A22 22 0 0 1 81 116" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.context} vectorEffect="non-scaling-stroke" />
        <text x={14} y={152} style={muted()}>{tr("Strike azimuth")}</text>
        <text x={100} y={62} textAnchor="end" style={svgText()}>{tr("Strike")}</text>
        <text x={112} y={156} style={muted()}>{tr("Dip direction")}</text>
        <text x={150} y={128} style={muted()}>{tr("Dip")}</text>
        <text x={218} y={14} style={svgText()}>{tr("Right-hand rule")}</text>
        <rect x={218} y={22} width={196} height={150} style={box} />
        <line x1={250} y1={140} x2={380} y2={60} style={{ stroke: "var(--fig-ink)" }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        <path d="M382 59 l-10 1 l5 9 z" style={{ fill: "var(--fig-ink)" }} />
        <line x1={315} y1={100} x2={335} y2={125} style={{ stroke: "var(--fig-ink)" }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        <path d="M349 79 A40 40 0 0 1 337 132" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" /><path d="M337 138 l-6 -8 l12 -1 z" style={{ fill: "var(--color-info)" }} />
        <text x={352} y={120} style={svgText()}>+90°</text>
        <text x={226} y={44} style={muted()}>{tr("Strike direction")}</text>
      </FitSvg>
    </div>
  );
}

export const MAPPING_DIAGRAMS = { polygonSteps: PolygonSteps, strikeDipSymbol: StrikeDipSymbol };
