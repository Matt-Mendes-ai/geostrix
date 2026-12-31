// TASKS.csv #3899 (Text and Help batch, T4; plan_fable 3.3) — the Help pages' diagrams: a picture where a page would otherwise take a paragraph.
// Loaded with the Help pane (never at startup). Never exported, so colours are the page's CSS variables and sizes its font tokens (they follow
// the Text size setting); labels are tr() keys of three words or fewer. A page names its diagram and gives it an alt sentence ({ diagram: { id,
// alt } }), set as the figure's label and read by the search. The workflow and the Basic / Advanced cards are HTML, so they follow the reading
// direction (Arabic reads them right to left); the spatial ones are SVG in a dir="ltr" box and never mirror. No screenshots.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { SW, sizeVar } from "./figureStyle.js"; // TASKS.csv #5207 — line weights from the figure tokens
import { GEO_DIAGRAMS } from "./geophysics.jsx"; // TASKS.csv #4405 — the Geophysics tools' own pictures
import { GEOB_DIAGRAMS } from "./geophysicsB.jsx"; // TASKS.csv #4554-#4558 — the block-model, inversion and DC / IP figures
import { LAYERSTACK_DIAGRAMS } from "./layerStackBlock.jsx"; // TASKS.csv #5215 B2 — the rock-layer stack as a Block Diagram
import { MODELLINGB_DIAGRAMS } from "./modellingB.jsx"; // TASKS.csv #4611 — Cover and weathering, Domains and Contact picks
import { MAPPING_DIAGRAMS as MD } from "./mapping.jsx"; // TASKS.csv #4467, #4358 — Geological Mapping
import { GEOCHEM_DIAGRAMS as GD } from "./geochem.jsx"; // TASKS.csv #4351 — the Geochem pages
import { SECTION_DIAGRAMS as SD } from "./sections.jsx"; // TASKS.csv #4344 — the section pages
import { GETTING_STARTED_DIAGRAMS as GS } from "./gettingStarted.jsx"; // TASKS.csv #4333 — the figures of the manual review (Getting started, 3D view)
import { MODELLING_DIAGRAMS as M } from "./modelling.jsx"; // TASKS.csv #4384-#4599 — the 3D Modelling tools' own figures
import { MAPS_DIAGRAMS as MP } from "./maps.jsx"; // TASKS.csv #4371 — the Maps tools' own figures
import { LAYOUT_DIAGRAMS as LY } from "./layout.jsx"; // TASKS.csv #4379, #4499 — the Layout tools' own figures
import { FitSvg } from "./fitSvg.jsx"; // TASKS.csv #5220 — labels stay inside their figure

const card = { border: "1px solid var(--fig-context)", borderRadius: 6, background: "var(--fig-surface)", padding: "6px 8px", fontSize: "var(--fig-label-size)", color: "var(--fig-ink)", lineHeight: 1.3 };
const num = { fontWeight: 700, color: "var(--fig-active-line)", marginInlineEnd: 4 };
const svgText = (size = "sm") => ({ fontSize: sizeVar(size), fill: "var(--fig-ink)" });
const muted = (size = "xs") => ({ fontSize: sizeVar(size), fill: "var(--fig-context)" });
const ltr = { direction: "ltr" };

// D1 — the usual order of work, as numbered cards
function Workflow() {
  const steps = [tr("Add data"), tr("Check it"), tr("Look in 3D"), tr("Sections and logs"), tr("Lay out a page"), tr("Export")];
  return (
    <ol style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
      {steps.map((s, i) => <li key={i} style={card}><span style={num}>{i + 1}</span>{s}</li>)}
    </ol>
  );
}

// D2 — which file goes where: the table on the left, where it lands on the right
function FilesWhere() {
  const rows = [["collars.csv", tr("Collars")], ["survey.csv", tr("Survey")], ["litho.csv", tr("A log layer")], ["assays.csv", tr("Geochem assays")], ["sg.csv", tr("Density layer")]];
  const H = 30 * rows.length + 8;
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox={`0 0 368 ${H}`} width="100%" aria-hidden="true">
        {rows.map(([file, where], i) => { const y = 8 + i * 30; return (
          <g key={file}>
            <rect x={2} y={y} width={104} height={22} rx={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
            <text x={54} y={y + 15} textAnchor="middle" style={svgText("xs")}>{file}</text>
            <line x1={110} y1={y + 11} x2={158} y2={y + 11} style={{ stroke: "var(--fig-context)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
            <path d={`M158 ${y + 7} L166 ${y + 11} L158 ${y + 15} Z`} style={{ fill: "var(--fig-context)" }} />
            <rect x={170} y={y} width={196} height={22} rx={4} style={{ fill: i === 3 ? "var(--color-tier-advanced-bg)" : "var(--color-tier-basic-bg)", stroke: "var(--fig-context)" }} />
            <text x={268} y={y + 15} textAnchor="middle" style={svgText("xs")}>{where}</text>
          </g>); })}
      </FitSvg>
    </div>
  );
}

// D3 — a section, a fence and a strip log, in plan: one line through holes, several parallel lines, one hole down its length
function SectionFenceLog() {
  const holes = [[30, 40], [55, 62], [78, 34], [96, 70], [60, 90]];
  const dots = (dx) => holes.map(([x, y], i) => <circle key={i} cx={x + dx} cy={y} r={3} style={{ fill: "var(--fig-ink)" }} />);
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 330 150" width="100%" aria-hidden="true">
        <rect x={4} y={14} width={104} height={100} rx={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
        {dots(0)}
        <line x1={14} y1={48} x2={104} y2={60} style={{ stroke: "var(--fig-include)" }} strokeWidth={SW.focus} vectorEffect="non-scaling-stroke" />
        <rect x={113} y={14} width={104} height={100} rx={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
        {dots(109)}
        {[34, 58, 82].map((y) => <line key={y} x1={122} y1={y} x2={212} y2={y + 10} style={{ stroke: "var(--fig-include)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />)}
        <rect x={222} y={14} width={104} height={100} rx={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
        {[["#d9b44a", 22], ["#7aa95c", 30], ["#c0504d", 18], ["#7aa95c", 22]].reduce((acc, [c, h]) => { const y = acc.y; acc.out.push(<rect key={y} x={264} y={y} width={20} height={h} style={{ fill: c, stroke: "var(--fig-context)" }} />); acc.y += h; return acc; }, { y: 20, out: [] }).out}
        <text x={56} y={130} textAnchor="middle" style={svgText()}>{tr("Section")}</text>
        <text x={56} y={145} textAnchor="middle" style={muted()}>{tr("one line")}</text>
        <text x={165} y={130} textAnchor="middle" style={svgText()}>{tr("Fence")}</text>
        <text x={165} y={145} textAnchor="middle" style={muted()}>{tr("several lines")}</text>
        <text x={274} y={130} textAnchor="middle" style={svgText()}>{tr("Strip log")}</text>
        <text x={274} y={145} textAnchor="middle" style={muted()}>{tr("one hole")}</text>
      </FitSvg>
    </div>
  );
}

// D5 — Basic and Advanced: the two groups of tabs, with what each group is for
function BasicAdvanced() {
  const group = (tier, title, tabs, note) => (
    <div style={{ ...card, background: tier === "basic" ? "var(--color-tier-basic-bg)" : "var(--color-tier-advanced-bg)" }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{title}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 4 }}>{tabs.map((t) => <span key={t} style={{ border: "1px solid var(--fig-context)", borderRadius: 4, padding: "1px 6px", background: "var(--fig-surface)", fontSize: "var(--fig-note-size)" }}>{tr(t)}</span>)}</div>
      <div style={{ fontSize: "var(--fig-note-size)", color: "var(--fig-context)" }}>{note}</div>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {group("basic", tr("Basic"), ["StrixViewer", "Maps", "Layout"], tr("Everyday work"))}
      {group("advanced", tr("Advanced"), ["Geological Mapping", "3D Modelling", "Geochem", "Geophysics", "Targeting"], tr("Specialist tools"))}
    </div>
  );
}

// D6 — a Layout sheet: where the usual elements sit on a landscape page
function LayoutSheet() {
  const box = (x, y, w, h, label, accent = false) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={3} style={{ fill: accent ? "var(--fig-active-fill)" : "var(--fig-surface)", stroke: accent ? "var(--fig-active-line)" : "var(--fig-context)" }} />
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" style={svgText("xs")}>{label}</text>
    </g>
  );
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 354 200" width="100%" aria-hidden="true">
        <rect x={2} y={2} width={350} height={196} rx={4} style={{ fill: "var(--fig-surface)", stroke: "var(--fig-context)" }} />
        {box(12, 12, 190, 140, tr("A view"), true)}
        {box(210, 12, 132, 80, tr("Legend"))}
        {box(210, 98, 132, 24, tr("North arrow"))}
        {box(210, 128, 132, 24, tr("Scale bar"))}
        {box(12, 160, 330, 30, tr("Title block"))}
      </FitSvg>
    </div>
  );
}

// D4 — build a model (TASKS.csv #3887, the First steps guide): the logs down two holes, the one question a guided tool asks, the model it builds
function BuildModel() {
  const units = ["#d9b44a", "#7aa95c", "#c0504d"];
  const hole = (x, off) => [[0, 30 + off], [30 + off, 40], [70 + off, 30 - off]].map(([y0, h], i) => <rect key={`${x}-${i}`} x={x} y={14 + y0} width={12} height={h} style={{ fill: units[i], stroke: "var(--fig-context)" }} />);
  const arrow = (x1, x2, y) => (
    <g>
      <line x1={x1} y1={y} x2={x2 - 8} y2={y} style={{ stroke: "var(--fig-context)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
      <path d={`M${x2 - 8} ${y - 4} L${x2} ${y} L${x2 - 8} ${y + 4} Z`} style={{ fill: "var(--fig-context)" }} />
    </g>
  );
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 300 150" width="100%" aria-hidden="true">
        {hole(22, 0)}{hole(52, 10)}
        {arrow(72, 104, 64)}
        <rect x={106} y={42} width={88} height={44} rx={6} style={{ fill: "var(--fig-active-fill)", stroke: "var(--fig-active-line)" }} />
        <text x={150} y={68} textAnchor="middle" style={svgText("xs")}>?</text>
        {arrow(196, 226, 64)}
        <rect x={230} y={14} width={62} height={30} style={{ fill: units[0], stroke: "var(--fig-context)" }} />
        <rect x={230} y={44} width={62} height={44} style={{ fill: units[1], stroke: "var(--fig-context)" }} />
        <rect x={230} y={88} width={62} height={26} style={{ fill: units[2], stroke: "var(--fig-context)" }} />
        <text x={43} y={134} textAnchor="middle" style={svgText()}>{tr("Your logs")}</text>
        <text x={150} y={134} textAnchor="middle" style={svgText()}>{tr("One question")}</text>
        <text x={261} y={134} textAnchor="middle" style={svgText()}>{tr("A model")}</text>
      </FitSvg>
    </div>
  );
}

// D4 (plan_fable 3.3; TASKS.csv #3899 T6) — how a surface, a shell and a block model are built, side by side in section: a surface passes
// through the contacts logged down the holes, a shell closes around the grades above a cut-off, a block model gives every block a value
function SurfaceShellBlock() {
  const holes = (x0) => [0, 28, 56].map((dx) => <line key={dx} x1={x0 + dx} y1={14} x2={x0 + dx + 6} y2={104} style={{ stroke: "var(--fig-context)" }} strokeWidth={SW.context} vectorEffect="non-scaling-stroke" />);
  const dot = (x, y, hot = false) => <circle cx={x} cy={y} r={hot ? 3.2 : 2.4} style={{ fill: hot ? "#c0504d" : "var(--fig-ink)" }} />;
  const blocks = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
    const hot = (r === 2 && (c === 1 || c === 2)) || (r === 1 && c === 2) || (r === 3 && c === 1);
    blocks.push(<rect key={`${r}-${c}`} x={214 + c * 18} y={16 + r * 18} width={18} height={18} style={{ fill: hot ? "#c0504d" : r < 2 ? "#d9b44a" : "#7aa95c", stroke: "var(--fig-context)" }} opacity={hot ? 0.9 : 0.6} />);
  }
  return (
    <div dir="ltr" style={ltr}>
      <FitSvg viewBox="0 0 300 150" width="100%" aria-hidden="true">
        <g>{holes(14)}
          {dot(16, 48)}{dot(45, 56)}{dot(74, 66)}
          <path d="M6 44 C 30 50, 50 56, 86 70" style={{ fill: "none", stroke: "var(--fig-include)" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" />
        </g>
        <g>{holes(114)}
          {dot(118, 40)}{dot(119, 62, true)}{dot(120, 84)}{dot(146, 50, true)}{dot(147, 70, true)}{dot(175, 44)}{dot(176, 66, true)}{dot(177, 92)}
          <ellipse cx={148} cy={62} rx={36} ry={20} style={{ fill: "none", stroke: "#c0504d" }} strokeWidth={SW.boundary} vectorEffect="non-scaling-stroke" strokeDasharray="4 3" />
        </g>
        <g>{blocks}</g>
        <text x={50} y={124} textAnchor="middle" style={svgText()}>{tr("Surface")}</text>
        <text x={50} y={139} textAnchor="middle" style={muted()}>{tr("on contacts")}</text>
        <text x={148} y={124} textAnchor="middle" style={svgText()}>{tr("Shell")}</text>
        <text x={148} y={139} textAnchor="middle" style={muted()}>{tr("around grades")}</text>
        <text x={250} y={124} textAnchor="middle" style={svgText()}>{tr("Block model")}</text>
        <text x={250} y={139} textAnchor="middle" style={muted()}>{tr("per block")}</text>
      </FitSvg>
    </div>
  );
}

export const DIAGRAMS = { ...GEO_DIAGRAMS, workflow: Workflow, filesWhere: FilesWhere, sectionFenceLog: SectionFenceLog, buildModel: BuildModel, surfaceShellBlock: SurfaceShellBlock, basicAdvanced: BasicAdvanced, layoutSheet: LayoutSheet, mouseKeys: GS.mouseKeys, dataCheck: GS.dataCheck, exportShort: GS.exportShort, exportTable: GS.exportTable, sectionLine: SD.sectionLine, fenceLines: SD.fenceLines, slabPlan: SD.slabPlan, sectionWindow: SD.sectionWindow, assayFormats: GD.assayFormats, interceptAnatomy: GD.interceptAnatomy, compositeEnds: GD.compositeEnds, qaqcPanels: GD.qaqcPanels, levelSurveys: GD.levelSurveys, surveyPlanner: GD.surveyPlanner, polygonSteps: MD.polygonSteps, strikeDipSymbol: MD.strikeDipSymbol,
  crsChoices: MP.crsChoices, outlineKinds: MP.outlineKinds, webServices: MP.webServices, claimBox: MP.claimBox, whichModel: M.WhichModel, modelArea: M.ModelArea, lithoGroups: M.LithoGroups, autoNumber: M.AutoNumber,
  implicitTop: M.ImplicitTop, erodeConformable: M.ErodeConformable, explicitPicks: M.ExplicitPicks, mapBlock: M.MapBlock,
  stereoCluster: M.StereoCluster, faultExtents: M.FaultExtents, veinWalls: M.VeinWalls, alterationHalo: M.AlterationHalo, geomlBand: M.GeomlBand,
  estimationSearch: M.EstimationSearch, gtPlanLong: M.GtPlanLong, blockCalc: M.BlockCalc, newerHoles: M.NewerHoles, unsampledThree: M.UnsampledThree, variogramCurve: M.VariogramCurve,
  planMapSheet: LY.PlanMapSheet, placeholderRows: LY.PlaceholderRows };
Object.assign(DIAGRAMS, MP, GEOB_DIAGRAMS, MODELLINGB_DIAGRAMS, LAYERSTACK_DIAGRAMS); // on its own line so a merge of the long DIAGRAMS line above cannot drop these
