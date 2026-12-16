// TASKS.csv #4554, #4555, #4556, #4557, #4558 (manual review 2026-12, Geophysics, second half: Voxel / block models, Mag / gravity inversion, DC / IP) — the
// figures of those pages that the first batch (./geophysics.jsx) did not draw: which file opens with which button, the run of an inversion, the same
// anomaly inverted Smooth and Compact, and the three ways from lines to 3D. Same rules as ./geophysics.jsx: loaded with the Help pane, theme colours,
// sizes from the font tokens, labels tr() keys (the on-screen label where there is one); the spatial ones in a dir="ltr" box, never mirrored; the tables
// and the step cards are HTML and follow the reading direction.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { sizeVar, WEIGHT, weightOf, roleColour } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

const svgText = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-ink)" });
const muted = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-context)" });
const ink = (w = 1.4, c = "text") => ({ stroke: roleColour(c), strokeWidth: WEIGHT[weightOf(w)], vectorEffect: "non-scaling-stroke", fill: "none" });
const fill = (c, o = 1) => ({ fill: roleColour(c), fillOpacity: o });
const ltr = { direction: "ltr" };
const Box = ({ w, h, children }) => <div dir="ltr" style={ltr}><FitSvg viewBox={`0 0 ${w} ${h}`} width="100%" aria-hidden="true">{children}</FitSvg></div>;
const cell = { padding: "3px 6px", borderBottom: "1px solid var(--fig-context)", verticalAlign: "top" };
const head = { ...cell, fontWeight: 700, color: "var(--fig-context)", textAlign: "start" };
const Table = ({ cols, rows, note }) => (
  <>
    <table style={{ borderCollapse: "collapse", width: "100%", fontSize: "var(--fig-label-size)", color: "var(--fig-ink)" }}>
      <thead><tr>{cols.map((c) => <th key={c} style={head}>{c}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ ...cell, fontWeight: j === 0 ? 600 : 400 }}>{c}</td>)}</tr>)}</tbody>
    </table>
    {note && <div style={{ marginTop: 4, fontSize: "var(--fig-note-size)", color: "var(--fig-context)" }}>{note}</div>}
  </>
);
const small = { display: "block", fontWeight: 400, fontSize: "var(--fig-note-size)", color: "var(--fig-context)" };

// #4554, #4555 — which file opens with which button on Voxel / block models (the two file kinds the panel read and the page did not say: .inv and GOCAD SGrid)
function ModelFiles() {
  const f = (name, ext) => <>{name}<span style={small}>{ext}</span></>;
  return <Table cols={[tr("You have"), tr("Open it with")]} rows={[
    [f(tr("UBC mesh and model"), ".msh + .con .res .chg .sus .den .mod"), tr("Import UBC mesh + model…")],
    [f(tr("Res3DInv result"), ".inv"), tr("Import UBC mesh + model…")],
    [f(tr("Block model table"), ".csv: X, Y, Z, value"), tr("Import block model CSV…")],
    [f(tr("GOCAD SGrid"), ".sg + side files"), tr("Import GOCAD SGrid (.sg + its side files)…")],
    [f(tr("OMF or Geoscience ANALYST"), ".omf .geoh5"), tr("Import OMF (.omf)…")],
  ]} />;
}

// #4557 — the run of an inversion, in the order of the panel: Estimate before Invert, and where the result goes
function InvRun() {
  const steps = [[tr("Survey to model")], [tr("Station heights")], [tr("Remove base level"), tr("Magnetics: also Inducing field")], [tr("Uncertainty floor")], [tr("Core cell"), tr("Model depth")],
    [tr("Estimate size and memory")], [tr("Invert")], [tr("Did it fit?")]];
  const card = { border: "1px solid var(--fig-context)", borderRadius: 6, background: "var(--fig-surface)", padding: "6px 8px", fontSize: "var(--fig-label-size)", color: "var(--fig-ink)", lineHeight: 1.3 };
  const num = { fontWeight: 700, color: "var(--fig-active-line)", marginInlineEnd: 4 };
  return (
    <div>
      <ol style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
        {steps.map(([a, b], i) => (
          <li key={i} style={i === 7 ? { ...card, borderColor: "var(--fig-active-line)" } : card}>
            <span style={num}>{i + 1}</span>{a}
            {b && <span style={small}>{b}</span>}
            {i === 7 && <span style={{ ...small, fontWeight: 600 }}>{"→ "}{tr("Block models")}</span>}
          </li>))}
      </ol>
      <div style={{ marginTop: 6, fontSize: "var(--fig-note-size)", color: "var(--fig-context)" }}>{"↺ 6 → 5: "}{tr("Over the limit: thin the stations or coarsen the core cell.")}</div>
    </div>
  );
}

// #4556 — the same anomaly inverted Smooth and Compact: both fit the data; trust what they share
function InvStyle() {
  const prof = Array.from({ length: 41 }, (_, i) => [20 + i * 7, 40 - 26 * Math.exp(-(((i - 20) / 6.5) ** 2))]);
  const curve = "M" + prof.map(([x, y]) => `${x} ${+y.toFixed(1)}`).join(" L");
  const section = (x0, label, tag, blob) => (
    <g>
      <rect x={x0} y={66} width={140} height={88} style={{ ...fill("bg-subtle"), stroke: "var(--fig-context)" }} />
      {blob}
      <rect x={x0 + 52} y={82} width={36} height={26} style={{ ...ink(1.3, "text"), strokeDasharray: "4 3" }} />
      <text x={x0 + 4} y={78} style={svgText()}>{label}</text>
      <text x={x0 + 70} y={168} textAnchor="middle" style={muted()}>{tag}</text>
    </g>
  );
  return (
    <Box w={330} h={206}>
      <line x1={20} y1={44} x2={300} y2={44} style={ink(1, "border")} />
      <path d={curve} style={ink(2, "accent-dark")} />
      <text x={20} y={14} style={svgText()}>{tr("Data")}</text>
      {section(14, tr("Smooth"), tr("blurred, too deep"), <ellipse cx={84} cy={126} rx={52} ry={24} style={fill("info", 0.45)} />)}
      {section(176, tr("Compact"), tr("tighter, may overshoot"), <rect x={242} y={80} width={38} height={30} rx={3} style={fill("danger-solid", 0.7)} />)}
      <text x={316} y={14} textAnchor="end" style={muted()}>{tr("dashed: the true body")}</text>
      <text x={165} y={196} textAnchor="middle" style={svgText()}>{tr("Both fit the data. Trust what they share.")}</text>
    </Box>
  );
}

// #4558 — From lines to 3D: the three tools under a DC / IP line, what each needs, gives and costs
function DcipTo3d() {
  return <Table cols={[tr("Tool"), tr("Needs"), tr("Gives"), tr("Cost")]} rows={[
    [tr("Merge lines into 3D"), tr("two inverted lines"), tr("blocks between lines, a guide"), tr("seconds")],
    [tr("True 3D inversion"), tr("two placed lines"), tr("one 3D model"), tr("heavy: Estimate first")],
    [tr("3D survey from electrode coordinates"), tr("a 3D array file"), tr("one 3D model"), tr("heavy: Estimate first")],
  ]} note={tr("No depth-of-investigation check in 3D.")} />;
}

export const GEOB_DIAGRAMS = { geoModelFiles: ModelFiles, geoInvRun: InvRun, geoInvStyle: InvStyle, geoDcipTo3d: DcipTo3d };
