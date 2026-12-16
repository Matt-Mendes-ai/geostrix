// TASKS.csv #4333 / #4343 / #4338 (the manual review, 2026-12-11) — drawn figures for Getting started and the 3D view: what a Data QC list looks like,
// the mouse and keys for moving round the 3D view, and which export goes to which program. Like the other Help diagrams (index.jsx): colours are
// the page's CSS variables, sizes its font tokens, labels are tr() keys of a few words; the spatial ones are SVG in a dir="ltr" box and never mirror.
// The export table is body text in English (as the page's other text is), not a translated label.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { SW, sizeVar } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

const svgText = (size = "sm") => ({ fontSize: sizeVar(size), fill: "var(--fig-ink)" });
const muted = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-context)" });
const ltr = { direction: "ltr" };
const box = { fill: "var(--fig-surface)", stroke: "var(--fig-context)" };

// an arrow from (x1, y1) to (x2, y2) with a small head at the end
function Arrow({ x1, y1, x2, y2, color = "var(--fig-context)" }) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, s = 5;
  const bx = x2 - ux * s, by = y2 - uy * s;
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} style={{ stroke: color }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
      <path d={`M${x2} ${y2} L${bx - uy * 3} ${by + ux * 3} L${bx + uy * 3} ${by - ux * 3} Z`} style={{ fill: color }} />
    </g>
  );
}

// the mouse (left button turns, right pans, the wheel zooms) and the keys that look along each axis
function MouseKeys() {
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 380 170" width="100%" aria-hidden="true">
        <rect x={68} y={24} width={54} height={84} rx={27} style={box} />
        <line x1={68} y1={62} x2={122} y2={62} style={{ stroke: "var(--fig-context)" }} />
        <line x1={95} y1={24} x2={95} y2={62} style={{ stroke: "var(--fig-context)" }} />
        <rect x={91} y={34} width={8} height={16} rx={4} style={{ fill: "var(--fig-include)" }} />
        <Arrow x1={84} y1={42} x2={50} y2={42} color="var(--color-tier-basic)" />
        <text x={46} y={46} textAnchor="end" style={svgText()}>{tr("Rotate")}</text>
        <Arrow x1={106} y1={42} x2={140} y2={42} color="var(--color-info)" />
        <text x={144} y={46} style={svgText()}>{tr("Pan")}</text>
        <Arrow x1={95} y1={30} x2={95} y2={20} color="var(--fig-active-line)" />
        <text x={95} y={14} textAnchor="middle" style={svgText()}>{tr("Zoom")}</text>
        <text x={95} y={128} textAnchor="middle" style={muted()}>{tr("Shift + left: pan")}</text>
        <rect x={262} y={42} width={56} height={56} rx={3} style={box} />
        {[274, 290, 306].map((x) => <g key={x}><circle cx={x} cy={48} r={2.5} style={{ fill: "var(--fig-ink)" }} /><line x1={x} y1={48} x2={x} y2={92} style={{ stroke: "var(--fig-include)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" /></g>)}
        <Arrow x1={290} y1={20} x2={290} y2={38} />
        <text x={290} y={14} textAnchor="middle" style={{ ...svgText(), fontWeight: 700 }}>T</text>
        <Arrow x1={290} y1={122} x2={290} y2={102} />
        <text x={290} y={133} textAnchor="middle" style={{ ...svgText(), fontWeight: 700 }}>B</text>
        <Arrow x1={236} y1={70} x2={258} y2={70} />
        <text x={230} y={74} textAnchor="end" style={{ ...svgText(), fontWeight: 700 }}>W</text>
        <Arrow x1={346} y1={70} x2={322} y2={70} />
        <text x={352} y={74} style={{ ...svgText(), fontWeight: 700 }}>E</text>
        <Arrow x1={336} y1={30} x2={320} y2={44} />
        <text x={340} y={28} style={{ ...svgText(), fontWeight: 700 }}>N</text>
        <Arrow x1={246} y1={112} x2={262} y2={98} />
        <text x={242} y={120} textAnchor="end" style={{ ...svgText(), fontWeight: 700 }}>S</text>
        <text x={290} y={150} textAnchor="middle" style={muted()}>{tr("T top, B bottom")}</text>
        <text x={290} y={163} textAnchor="middle" style={muted()}>{tr("N, S, E, W: from that side")}</text>
        <text x={95} y={150} textAnchor="middle" style={muted()}>{tr("Home: fit")}</text>
      </FitSvg>
    </div>
  );
}

// a Data QC list: counts at the top, the worst first
function DataCheck() {
  const rows = [[tr("Errors"), "var(--color-danger-solid)", 170], [tr("Warnings"), "var(--fig-include)", 120], [tr("Notes"), "var(--color-info)", 70]];
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 330 112" width="100%" aria-hidden="true">
        {rows.map(([label, color, w], i) => { const y = 8 + i * 30; return (
          <g key={label}>
            <rect x={4} y={y} width={322} height={24} rx={4} style={box} />
            <circle cx={18} cy={y + 12} r={5} style={{ fill: color }} />
            <text x={30} y={y + 16} style={svgText()}>{label}</text>
            <rect x={110} y={y + 7} width={w} height={10} rx={3} style={{ fill: color, opacity: 0.75 }} />
          </g>); })}
        <Arrow x1={318} y1={14} x2={318} y2={100} />
        <text x={308} y={106} textAnchor="end" style={muted()}>{tr("Worst first")}</text>
      </FitSvg>
    </div>
  );
}

// the four things most people export to, each with its file
function ExportShort() {
  const rows = [["Leapfrog, Micromine", "OMF"], ["QGIS", "GeoPackage"], ["Google Earth", "KMZ"], [tr("Print"), "PDF"]];
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 350 124" width="100%" aria-hidden="true">
        {rows.map(([prog, file], i) => { const y = 6 + i * 30; return (
          <g key={prog}>
            <rect x={4} y={y} width={176} height={22} rx={4} style={box} />
            <text x={92} y={y + 15} textAnchor="middle" style={svgText("xs")}>{prog}</text>
            <Arrow x1={186} y1={y + 11} x2={208} y2={y + 11} />
            <rect x={214} y={y} width={132} height={22} rx={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
            <text x={280} y={y + 15} textAnchor="middle" style={svgText("xs")}>{file}</text>
          </g>); })}
      </FitSvg>
    </div>
  );
}

// which export for which program: a table, five columns, read on a narrow pane (it scrolls sideways)
const EXPORT_ROWS = [
  ["Leapfrog, Micromine, Datamine, a database", "Drillhole tables (.zip of CSV)", "StrixViewer > Export", "Collars, survey, logs, assays, provenance.txt", "Surfaces, block models"],
  ["The same, everything at once", "OMF (.omf)", "File > Export Project as OMF…", "Holes, points, lines, surfaces, block models", "Text codes, coordinate system"],
  ["QGIS, ArcGIS", "GeoPackage (.gpkg) or Shapefile (.zip)", "StrixViewer > Export", "Features, fields, coordinate system", "Shapefile: names over 10 letters"],
  ["CAD, GOCAD", "DXF or GOCAD", "StrixViewer > Export", "Geometry only", "Attributes"],
  ["Google Earth", "KMZ", "File > Export Project as KMZ…", "Every layer with a map position", "Local-grid projects"],
  ["Geoscience ANALYST", ".geoh5", "File > Export Project as Geoscience ANALYST…", "Holes, surfaces, points, block models", "Coordinate system"],
  ["Print", "PDF", "File > Export PDF…", "Layout pages", "—"],
  ["Back into GeoStrix", "Save Project", "File > Save Project", "Everything", "—"],
];
function ExportTable() {
  const th = { textAlign: "start", fontWeight: 600, color: "var(--fig-ink)", padding: "3px 6px", borderBottom: "1px solid var(--fig-context)", whiteSpace: "nowrap" };
  const td = { padding: "3px 6px", borderBottom: "1px solid var(--fig-context)", verticalAlign: "top", color: "var(--fig-context)" };
  return (
    <div lang="en" dir="auto" style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: "var(--fig-label-size)", lineHeight: 1.35, minWidth: 560 }}>
        <thead><tr>{["Going to", "Use", "Where", "Holds", "Leaves out"].map((h) => <th key={h} scope="col" style={th}>{h}</th>)}</tr></thead>
        <tbody>{EXPORT_ROWS.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={j === 0 ? { ...td, color: "var(--fig-ink)", fontWeight: 600 } : td}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export const GETTING_STARTED_DIAGRAMS = { mouseKeys: MouseKeys, dataCheck: DataCheck, exportShort: ExportShort, exportTable: ExportTable };
