// TASKS.csv #4351 / #4454 / #4456 / #4463 / #4465 / #4582 (the manual review, 2026-12-11) — drawn figures for the Geochem pages: wide against long assay tables, the
// anatomy of one best intercept, a hole's samples as composites with the three end-piece choices, the three QAQC panels, a survey before and after levelling, and
// a drainage network with the soil grid. Like the other Help diagrams (index.jsx): colours are the page's CSS variables, sizes its font tokens, labels are tr()
// keys of a few words; the spatial ones are SVG in a dir="ltr" box and never mirror. The two tables show a file's own header text, which is not translated.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { WEIGHT, SW, sizeVar, halo } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

const svgText = (size = "sm") => ({ fontSize: sizeVar(size), fill: "var(--fig-ink)" });
const muted = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-context)" });
const ltr = { direction: "ltr" };
const box = { fill: "var(--fig-surface)", stroke: "var(--fig-context)" };
const accent = { fill: "var(--fig-include)" };
const bad = { fill: "var(--color-danger-solid)" };

function Arrow({ x1, y1, x2, y2, color = "var(--fig-context)", both = false }) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, s = 5;
  const head = (x, y, sx, sy) => <path d={`M${x} ${y} L${x - sx * s - sy * 3} ${y - sy * s + sx * 3} L${x - sx * s + sy * 3} ${y - sy * s - sx * 3} Z`} style={{ fill: color }} />;
  return <g><line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: color }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />{head(x2, y2, ux, uy)}{both && head(x1, y1, -ux, -uy)}</g>;
}

// wide (a column per element) against long (a row per analyte): the same data, a blank cell and a negative one marked
function AssayFormats() {
  const th = { padding: "2px 6px", textAlign: "left", fontWeight: 600, borderBottom: "1px solid var(--fig-context)", whiteSpace: "nowrap" };
  const td = { padding: "2px 6px", whiteSpace: "nowrap" };
  const mark = (c) => ({ ...td, outline: `2px solid ${c}`, outlineOffset: -2, borderRadius: 3 });
  const tbl = { borderCollapse: "collapse", fontFamily: "var(--font-mono, monospace)", fontSize: "var(--fig-note-size)", color: "var(--fig-ink)" };
  return (
    <div dir="ltr" style={{ ...ltr, display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div>
        <div style={{ fontSize: "var(--fig-label-size)", fontWeight: 600, marginBottom: 4 }}>{tr("Wide: a column per element")}</div>
        <table style={tbl}><thead><tr>{["hole_id", "from", "to", "Ag_ppm", "Pb_pct", "Zn_pct"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            <tr><td style={td}>A-01</td><td style={td}>0</td><td style={td}>2</td><td style={td}>12</td><td style={td}>0.4</td><td style={td}>1.1</td></tr>
            <tr><td style={td}>A-01</td><td style={td}>2</td><td style={td}>4</td><td style={mark("var(--color-danger-solid)")}>-0.5</td><td style={mark("var(--fig-include)")}> </td><td style={td}>0.9</td></tr>
            <tr><td style={td}>A-01</td><td style={td}>4</td><td style={td}>6</td><td style={td}>31</td><td style={td}>0.8</td><td style={td}>2.4</td></tr>
          </tbody></table>
        <div style={{ fontSize: "var(--fig-note-size)", marginTop: 4 }}><span style={{ color: "var(--color-danger-solid)" }}>■</span> {tr("Negative: a code")} · <span style={{ color: "var(--fig-include)" }}>■</span> {tr("Blank: not assayed")}</div>
      </div>
      <div>
        <div style={{ fontSize: "var(--fig-label-size)", fontWeight: 600, marginBottom: 4 }}>{tr("Long: a row per analyte")}</div>
        <table style={tbl}><thead><tr>{["hole_id", "from", "to", "analyte", "value", "unit"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {[["A-01", 0, 2, "Ag", 12, "ppm"], ["A-01", 0, 2, "Pb", 0.4, "pct"], ["A-01", 0, 2, "Zn", 1.1, "pct"], ["A-01", 4, 6, "Ag", 31, "ppm"]].map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} style={td}>{v}</td>)}</tr>)}
          </tbody></table>
      </div>
    </div>
  );
}

// one intercept: nine samples down a hole as bars, a cut-off line, the dilution inside the intercept, the including core and the + at the hole's end; beside it downhole length against true width
function InterceptAnatomy() {
  const grades = [10, 22, 60, 78, 26, 70, 92, 64, 40]; // bar length per sample; the cut-off is at 34
  const cut = 34, k = 1.1, x0 = 112, h = 15, y0 = 30;
  const right = x0 + 92 * k + 8;
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 478 200" width="100%" aria-hidden="true">
        {grades.map((g, i) => <rect key={i} x={x0} y={y0 + i * h} width={g * k} height={h - 2} style={{ fill: g >= cut ? "var(--fig-include)" : "var(--fig-context)", opacity: g >= cut ? 0.9 : 0.45 }} />)}
        <line x1={x0 + cut * k} y1={y0 - 6} x2={x0 + cut * k} y2={y0 + 9 * h + 2} style={{ stroke: "var(--fig-ink)" }} strokeDasharray="4 3" />
        <text x={x0 + cut * k} y={y0 - 12} textAnchor="middle" style={svgText()}>{tr("Cut-off")}</text>
        <path d={`M${x0 - 6} ${y0 + 2 * h} v${6 * h - 2}`} fill="none" style={{ stroke: "var(--fig-ink)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <text x={x0 - 10} y={y0 + 5 * h + 4} textAnchor="end" style={svgText()}>{tr("Intercept")}</text>
        <path d={`M${right} ${y0 + 4 * h + 2} h5 v${h - 4} h-5`} fill="none" style={{ stroke: "var(--color-danger-solid)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <text x={right + 9} y={y0 + 4 * h + 12} data-max={316 - right - 9} style={muted("sm")}>{tr("Internal dilution")}</text>
        <path d={`M${right} ${y0 + 5 * h + 2} h5 v${2 * h - 4} h-5`} fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <text x={right + 9} y={y0 + 6 * h + 6} style={muted("sm")}>{tr("Including")}</text>
        <text x={right} y={y0 + 8 * h + 10} style={muted("sm")}>+  {tr("May continue")}</text>
        <g transform="translate(46 0)">
        <rect x={276} y={22} width={150} height={148} rx={3} style={box} />
        <g transform="rotate(-24 340 96)"><rect x={294} y={64} width={92} height={30} style={{ fill: "var(--fig-active-fill)", stroke: "var(--fig-active-line)", strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke", opacity: 0.75 }} /></g>
        <line x1={313.6} y1={56} x2={374} y2={154} style={{ stroke: "var(--fig-ink)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <Arrow x1={330} y1={82} x2={348} y2={111} color="var(--color-info)" both />
        <text x={420} y={166} textAnchor="end" style={muted("sm")}>{tr("Downhole length")}</text>
        <Arrow x1={352} y1={59} x2={334} y2={80} color="var(--color-danger-solid)" both />
        <text x={282} y={38} style={muted("sm")}>{tr("True width")}</text>
        </g>
        <text x={x0} y={192} style={muted()}>{tr("Leapfrog: economic composites")}</text>
      </FitSvg>
    </div>
  );
}

// a hole's samples (uneven, one gap) and the same metres as composites: the short last piece kept, added to the one above, or dropped
function CompositeEnds() {
  const cols = [
    { x: 22, label: tr("Samples"), parts: [[0, 22, 70], [22, 46, 40], [46, 52, 85], [52, 80, 55], [80, 96, 0], [96, 118, 65]] },
    { x: 116, label: tr("Keep"), parts: [[0, 30, 55], [30, 60, 55], [60, 90, 55], [90, 118, 55]], end: [90, 118] },
    { x: 210, label: tr("Add above"), parts: [[0, 30, 55], [30, 60, 55], [60, 118, 55]] },
    { x: 304, label: tr("Drop"), parts: [[0, 30, 55], [30, 60, 55], [60, 90, 55]], drop: [90, 118] },
  ];
  const top = 50, k = 1.3;
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 400 242" width="100%" aria-hidden="true">
        {cols.map((c) => (
          <g key={c.label}>
            <text x={c.x + 30} y={20} textAnchor="middle" style={svgText()}>{c.label}</text>
            <rect x={c.x} y={top} width={60} height={118 * k} style={box} />
            {c.parts.map(([a, b, g], i) => g === 0
              ? <rect key={i} x={c.x} y={top + a * k} width={60} height={(b - a) * k} style={{ fill: "none", stroke: "var(--fig-context)" }} strokeDasharray="3 3" />
              : <rect key={i} x={c.x + 1} y={top + a * k + 1} width={58} height={(b - a) * k - 2} style={{ fill: "var(--fig-active-fill)", stroke: "var(--fig-active-line)", strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke", opacity: 0.75 + g / 130 }} />)}
            {c.end && <rect x={c.x + 1} y={top + c.end[0] * k + 1} width={58} height={(c.end[1] - c.end[0]) * k - 2} style={{ fill: "none", stroke: "var(--fig-ink)" }} strokeDasharray="3 2" />}
            {c.drop && <text x={c.x + 30} y={top + (c.drop[0] + 16) * k} textAnchor="middle" style={{ ...svgText("lg"), fill: "var(--color-danger-solid)" }}>×</text>}
          </g>
        ))}
        <text x={52} y={top + 88 * k + 6} textAnchor="middle" style={{ ...muted(), ...halo }}>{tr("No sample")}</text>
        <text x={146} y={top + 118 * k + 14} textAnchor="middle" style={muted()}>{tr("Short end")}</text>
        <text x={14} y={236} style={muted()}>{tr("Leapfrog: residual end length")}</text>
      </FitSvg>
    </div>
  );
}

// the three QAQC panels: a standard on a control chart, blanks against their limit, duplicates against the 1:1 line
function QaqcPanels() {
  const ok = { fill: "var(--fig-include)" };
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 420 170" width="100%" aria-hidden="true">
        <rect x={4} y={22} width={126} height={116} style={box} />
        <text x={67} y={14} textAnchor="middle" style={svgText()}>{tr("Standard")}</text>
        {[48, 80, 112].map((y, i) => <line key={y} x1={4} y1={y} x2={130} y2={y} style={{ stroke: i === 1 ? "var(--fig-ink)" : "var(--fig-context)" }} strokeDasharray={i === 1 ? undefined : "4 3"} />)}
        <text x={8} y={76} style={muted()}>{tr("Certified value")}</text>
        <text x={8} y={44} style={muted()}>+3 SD</text><text x={8} y={124} style={muted()}>−3 SD</text>
        {[[20, 84], [38, 74], [56, 88], [74, 70], [92, 80], [110, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.4} style={i === 5 ? bad : ok} />)}
        <rect x={146} y={22} width={126} height={116} style={box} />
        <text x={209} y={14} textAnchor="middle" style={svgText()}>{tr("Blank")}</text>
        <line x1={146} y1={100} x2={272} y2={100} style={{ stroke: "var(--fig-ink)" }} strokeDasharray="4 3" />
        <text x={150} y={96} style={muted()}>{tr("Limit")}</text>
        {[[162, 122], [180, 118], [198, 124], [216, 116], [234, 120], [254, 66]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.4} style={i === 5 ? bad : ok} />)}
        <rect x={288} y={22} width={126} height={116} style={box} />
        <text x={351} y={14} textAnchor="middle" style={svgText()}>{tr("Duplicate")}</text>
        <line x1={296} y1={130} x2={406} y2={30} style={{ stroke: "var(--fig-ink)" }} />
        <polygon points="296,118 406,18 406,42 296,142" style={{ fill: "var(--fig-active-fill)", stroke: "var(--fig-active-line)", strokeWidth: WEIGHT.boundary, vectorEffect: "non-scaling-stroke", opacity: 0.75 }} />
        {[[312, 112], [330, 98], [346, 84], [364, 70], [384, 52], [388, 100]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.4} style={i === 5 ? bad : ok} />)}
        <circle cx={20} cy={156} r={3.4} style={ok} /><text x={28} y={160} style={muted()}>{tr("Within limits")}</text>
        <circle cx={150} cy={156} r={3.4} style={bad} /><text x={158} y={160} style={muted()}>{tr("Outside: ask the lab")}</text>
      </FitSvg>
    </div>
  );
}

// a survey before and after levelling: two surveys that overlap in a strip, the pairs that sit together (ties), then the second shaded like the first with the real high left
function LevelSurveys() {
  const A = [[24, 40], [40, 62], [30, 88], [52, 36], [58, 78], [66, 54]], B = [[84, 50], [96, 74], [104, 40], [112, 66], [124, 48], [118, 88]];
  const tie = [[66, 54, 84, 50], [58, 78, 96, 74], [52, 36, 104, 40]];
  const panel = (ox, after) => (
    <g transform={`translate(${ox} 0)`}>
      <rect x={4} y={22} width={150} height={118} style={box} />
      {A.map(([x, y], i) => <circle key={`a${i}`} cx={x + 4} cy={y + 24} r={4} style={{ fill: "var(--fig-include)", opacity: 0.45 }} />)}
      {B.map(([x, y], i) => <rect key={`b${i}`} x={x + 1} y={y + 21} width={8} height={8} style={{ fill: "var(--fig-include)", opacity: after && i !== 3 ? 0.45 : i === 3 && after ? 1 : 0.95 }} />)}
      {!after && tie.map(([x1, y1, x2, y2], i) => <ellipse key={i} cx={(x1 + x2) / 2 + 4} cy={(y1 + y2) / 2 + 24} rx={20} ry={9} fill="none" style={{ stroke: "var(--fig-ink)" }} />)}
    </g>
  );
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 340 184" width="100%" aria-hidden="true">
        <text x={80} y={14} textAnchor="middle" style={svgText()}>{tr("Before")}</text>
        <text x={254} y={14} textAnchor="middle" style={svgText()}>{tr("Levelled")}</text>
        {panel(0, false)}{panel(176, true)}
        <text x={20} y={160} style={muted()}>● {tr("Survey A (reference)")}</text>
        <text x={20} y={174} style={muted()}>■ {tr("Survey B")}</text>
        <text x={56} y={135} textAnchor="middle" style={svgText()}>{tr("Ties")}</text>
        <text x={254} y={158} textAnchor="middle" style={svgText()}>{tr("Real anomaly stays")}</text>
        <Arrow x1={160} y1={74} x2={184} y2={74} />
      </FitSvg>
    </div>
  );
}

// a drainage network (stream orders 1 to 3, a site above each confluence, one catchment) and a soil grid with its two spacings
function SurveyPlanner() {
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 420 204" width="100%" aria-hidden="true">
        <rect x={4} y={20} width={250} height={150} style={box} />
        <path d="M30 40 L70 80 L110 100" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <path d="M30 120 L70 104 L110 100" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <path d="M70 60 L88 74" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <path d="M110 100 L170 100 L230 140" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        <path d="M150 50 L170 100" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        <path d="M110 100 L140 100" fill="none" style={{ stroke: "var(--color-info)" }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        <ellipse cx={118} cy={78} rx={52} ry={40} fill="none" style={{ stroke: "var(--fig-context)" }} strokeDasharray="4 3" />
        {[[52, 62], [52, 112], [74, 62], [150, 62], [124, 100]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.6} style={accent} />)}
        <text x={34} y={36} style={svgText()}>1</text><text x={128} y={94} style={svgText()}>2</text><text x={200} y={96} style={svgText()}>3</text>
        <text x={14} y={190} style={muted()}>{tr("Site: above the confluence")}</text>
        <text x={152} y={34} style={muted()}>{tr("Its catchment (km²)")}</text>
        <rect x={278} y={20} width={138} height={150} style={box} />
        {[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => <circle key={`${r}${c}`} cx={296 + c * 24} cy={46 + r * 28} r={2.8} style={accent} />))}
        <text x={282} y={184} style={muted()}>↔ {tr("Station spacing")}</text>
        <text x={282} y={197} style={muted()}>↕ {tr("Line spacing")}</text>
        <text x={347} y={14} textAnchor="middle" style={svgText()}>{tr("Soil grid")}</text>
        <text x={129} y={14} textAnchor="middle" style={svgText()}>{tr("Stream sites")}</text>
      </FitSvg>
    </div>
  );
}

export const GEOCHEM_DIAGRAMS = { assayFormats: AssayFormats, interceptAnatomy: InterceptAnatomy, compositeEnds: CompositeEnds, qaqcPanels: QaqcPanels, levelSurveys: LevelSurveys, surveyPlanner: SurveyPlanner };
