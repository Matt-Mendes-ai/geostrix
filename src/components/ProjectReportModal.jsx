// TASKS.csv #138 — Micromine-specialist audit finding: "GeoStrix's export story is CSV/PNG/SVG/PDF
// per-tool; there's no consolidated project-level report generator" (unlike Micromine's own report
// writer, which spits out a standard tabular hole-summary/intercept table directly). Scoped to a
// single consolidated CSV rather than real .xlsx/.docx output — this app has no spreadsheet/document
// library dependency today (grep of package.json confirms it), and adding one just for this report
// would be a real new dependency for a feature every other export in the app already handles via
// plain CSV. Sections are stacked in one file with a blank row + a "=== NAME ===" header row between
// them, the same lightweight technique any CSV-based multi-table export uses — not as polished as
// real Excel sheets, but zero new dependencies and consistent with every other export in this app.
const gradeText = (v) => (Number.isFinite(v) ? (v !== 0 && Math.abs(v) < 0.01 ? String(Number(v.toPrecision(3))) : v.toFixed(3)) : "—"); // TASKS.csv #1213, as Grade statistics
import React, { useMemo, useState } from "react";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import DialogHelpCard from "./DialogHelpCard.jsx"; // TASKS.csv #4070 — the dialog's ? card
import { saveFile } from "../lib/desktop.js";
import { valueIn } from "../lib/geochem.js";
import { backdropProps } from "../lib/modalStyles.js";
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { excludeQAQC } from "../lib/qaqc.js"; // TASKS.csv #405
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { projectReportRows, drillLogLayers, sampleCoverage, holeDepths } from "../lib/analysisExports.js"; // TASKS.csv #1083, #5647
import { localStamp } from "../lib/localDate.js"; // TASKS.csv #5871
// TASKS.csv #6001 — the report's Models and Planned holes, their Layout page and their part of the CSV
import ReportTab from "./ProjectReportModels.jsx";
import { originContext, originText } from "./PlannedHoleWhy.jsx";
import { useAssayStamp } from "./useAssayStamp.jsx"; // TASKS.csv #6087
import { reportModels } from "../lib/projectReportModels.js";
import { originOfHole, originStates, stampMatters } from "../lib/plannedOrigin.js";
import { reportTables, reportCsvRows } from "../lib/projectReportText.js";
import { reportPages } from "../lib/reportSheet.js";
import { measureTableText } from "../lib/collarTable.js";
import { layoutFontStack } from "../lib/layoutFonts.js";
import { projectCredits } from "../lib/credits.js";
import { untouchedStarter } from "../lib/starterPage.js";
import { pageFormatOf, addPagesOnPaper } from "../lib/pageFormats.js";
import { fmtNum, inEnglish } from "../lib/i18n.js";

const PageIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-tile-icon)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>;

// TASKS.csv #405 — `weighted` (drillhole assays): the mean is length-weighted (interval to - from), the
// same basis as Grade Statistics (#267); an unweighted mean over 0.3 m and 3 m intervals is biased toward
// the short, usually mineralised, samples. Intervals without a usable length are left out of the mean
// and counted. Surface samples have no length, so their mean stays a plain average (and says so).
function elementStats(rows, elements, weighted = false) {
  const unitOf = Object.fromEntries(elements.map((e) => [e.symbol, e.unit]));
  return elements.map((e) => {
    const pairs = rows.map((r) => ({ v: valueIn(r, e.symbol, unitOf[e.symbol] || "ppm", unitOf), w: weighted ? Number(r.to) - Number(r.from) : 1, r })).filter((p) => p.v != null);
    const unit = unitOf[e.symbol] || "ppm";
    if (!pairs.length) return { symbol: e.symbol, unit, n: 0, metres: "", mean: "", min: "", max: "", noLength: 0 };
    const usable = pairs.filter((p) => Number.isFinite(p.w) && p.w > 0);
    const W = usable.reduce((s, p) => s + p.w, 0);
    const mean = W > 0 ? usable.reduce((s, p) => s + p.w * p.v, 0) / W : null;
    const vals = pairs.map((p) => p.v);
    const cover = weighted ? sampleCoverage(usable.map((p) => p.r)) : null; // #5647 — repeats stay in the mean; how many, and the metres once
    return { symbol: e.symbol, unit, n: pairs.length, metres: weighted ? W.toFixed(1) : "", ...(cover ? { covered: cover.covered.toFixed(1), overlaps: cover.overlaps } : {}), mean: mean == null ? "" : gradeText(mean), min: gradeText(arrMin(vals)), max: gradeText(arrMax(vals)), noLength: pairs.length - usable.length };
  });
}

export default function ProjectReportModal({ store, onClose }) {
  const { project, collars, survey, layers, assays, assayElements, surfaceSamples, surfaceElements, customLayers } = store;

  const report = useMemo(() => {
    const depths = holeDepths(collars, survey); // #405/#339, #5647
    const totalMetres = depths.reduce((sum, d) => sum + (d.used ?? 0), 0), otherDepth = depths.filter((d) => d.differs).length;

    const layerCounts = drillLogLayers(layers, customLayers); // #5964

    // TASKS.csv #405 — QAQC inserts (standards, blanks, duplicates) are not samples of the ground (#219).
    const realAssays = excludeQAQC(assays);
    const qaqcExcluded = assays.length - realAssays.length;
    const assayStats = assayElements.length ? elementStats(realAssays, assayElements, true) : [];
    const surfaceStats = surfaceElements.length ? elementStats(surfaceSamples, surfaceElements) : [];
    const mediumCounts = {};
    surfaceSamples.forEach((s) => { mediumCounts[s.medium] = (mediumCounts[s.medium] || 0) + 1; });

    return { totalMetres, otherDepth, layerCounts, assayStats, surfaceStats, mediumCounts, qaqcExcluded };
  }, [collars, survey, layers, assays, assayElements, surfaceSamples, surfaceElements, customLayers]);

  // TASKS.csv #6001
  const heading = tr("Project report"); // the dialog's name, seen (a JSX title= would count it as a tooltip)
  const { generatedSurfaces, voxelModels, plannedHoles } = store, [tab, setTab] = useState("data");
  const stampNow = useAssayStamp(assays), ctx = useMemo(() => originContext({ project, generatedSurfaces, voxelModels, plannedHoles }, stampNow), [project, generatedSurfaces, voxelModels, stampNow, plannedHoles]);
  const { models, earlier } = useMemo(() => reportModels({ generatedSurfaces, voxelModels, stamp: ctx.stamp }), [generatedSurfaces, voxelModels, ctx]);
  const unsure = stampNow == null && (models.some((m) => m.stale == null) || ctx.holes.some((h) => stampMatters(h, originOfHole(h, ctx.programs), ctx.models))); // #6087 — nothing leaves the window as "current" before it is known
  const tabs = models.length || ctx.holes.length ? [["data", tr("Data")], ...(models.length ? [["models", tr("Models"), models.length]] : []), ...(ctx.holes.length ? [["planned", tr("Planned holes"), ctx.holes.length]] : [])] : null;
  const shown = tabs?.some(([k]) => k === tab) ? tab : "data";
  const holesSaid = () => ctx.holes.map((hole) => { const origin = originOfHole(hole, ctx.programs); return { hole, origin, kind: origin?.kind, states: originStates(hole, origin, ctx.models, ctx.stamp), text: originText(hole, ctx) }; });
  const addToLayout = () => {
    const pages = store.layoutPages || [], open = pages.find((pg) => pg.id === store.activeLayoutPageId), format = { ...pageFormatOf(open), orientation: "landscape" }, credit = projectCredits(store.terrain, store.rasters, project?.dataCredit), stamp = Date.now(), name = only;
    const line = tr("Models and planned holes, {date}. Not a resource estimate: no volumes, tonnes or mean grades.", { date: new Date(stamp).toLocaleDateString(document.documentElement.lang || "en", { day: "numeric", month: "long", year: "numeric" }) });
    const made = reportPages({ tables: reportTables({ models, holes: holesSaid() }), line, format, credit, from: heading, stamp, measure: measureTableText(layoutFontStack()) });
    addPagesOnPaper(store.addLayoutPages, store.setLayoutPageFormat, made.map((p, i) => ({ ...p, name: i ? `${name} (${i + 1})` : name, ...(made.length > 1 ? { batch: `report_${stamp}` } : {}) })), format, untouchedStarter(open, credit) ? open.id : null);
    store.goToModule("layout");
    onClose();
  };

  const exportCSV = () => {
    const rows = [...projectReportRows({ project, collars, survey, surfaceSampleCount: surfaceSamples.length, report, generated: localStamp().slice(0, 19).replace("T", " ") }), // #1083 — in lib, tested
      ...reportCsvRows({ models, earlier, holes: inEnglish(holesSaid) })]; // #6001

    const csv = toExportCsv(rows);
    saveFile({ suggestedName: `${(project.name || "project").replace(/[^\w\- ]/g, "")}_report.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: csv });
  };

  // TASKS.csv #4073 (Matt: "similar for all pop up windows") — a StepDialog of ONE step (the report to look at, then one action): the numbers and the
  // statistics, Export report (CSV) the gold primary and Close the way out. The basis of the assay means (length-weighted, QAQC inserts out, not
  // composited or capped) stays seen above its table; with nothing imported, the hint says what is missing.
  const empty = !collars.length && !surfaceSamples.length && !tabs, only = tr("Report");
  const steps = [
    { key: "report", label: only, primary: { label: tr("Export report (CSV)"), onClick: exportCSV, disabled: empty || unsure }, ...(tabs ? { secondary: { label: <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}><PageIcon />{tr("Add to Layout")}</span>, onClick: addToLayout, disabled: unsure } } : {}), hint: empty ? tr("Import drillholes or surface samples to generate a report.") : "", render: () => (
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
        {tabs && <div className="tl-seg tl-seg--page">{tabs.map(([k, label, n]) => <button key={k} type="button" data-btn-own="" aria-pressed={shown === k} onClick={() => setTab(k)}>{label}{n && <> <bdi>{fmtNum(n)}</bdi></>}</button>)}</div>}
        {shown !== "data" ? <ReportTab tab={shown} models={models} earlier={earlier} holes={ctx.holes} ctx={ctx} /> : <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
          <StatCard label={tr("Drillholes")} value={collars.length} />
          <StatCard label={tr("Total metres")} value={report.totalMetres.toFixed(0)} />
          <StatCard label={tr("Surface samples")} value={surfaceSamples.length} />
          <StatCard label={report.layerCounts.length === 1 ? tr("Drillhole log layer") : tr("Drillhole log layers")} value={report.layerCounts.length} />
        </div>
        {report.otherDepth > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: -8 }}>{report.otherDepth === 1 ? tr("1 hole: survey depth used, not collar length.") : tr("{n} holes: survey depth used, not collar length.", { n: report.otherDepth })}</div>}

        {report.assayStats.length > 0 && (
          <div>
            <div style={label}>{tr("Assay statistics")}</div>
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 6 }}>{tr("Length-weighted mean; QAQC inserts excluded{v}; all domains combined, not composited or capped.", { v: report.qaqcExcluded ? ` (${report.qaqcExcluded} rows)` : "" })}</div>
            <MiniTable rows={report.assayStats} />
          </div>
        )}

        {report.surfaceStats.length > 0 && (
          <div>
            <div style={label}>{tr("Surface sample statistics (unweighted mean)")}</div>
            <MiniTable rows={report.surfaceStats} />
          </div>
        )}
        </>}
      </div>
    ) },
  ];

  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} cancelLabel={tr("Close")} help={<DialogHelpCard lines={[tr("Counts and statistics of what is loaded.")]} />} width="min(560px, 92vw)" overlayProps={backdropProps(onClose)} />;
}

function StatCard({ label: l, value }) {
  return (
    <div style={{ background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 8, padding: "8px 10px" }}>
      <div style={{ fontSize: "var(--font-size-xl)", color: "var(--color-text)", fontWeight: 600 }}>{value}</div>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{l}</div>
    </div>
  );
}

function MiniTable({ rows }) {
  const overlapped = rows.some((r) => r.overlaps > 0); // #5647 — the sum, the metres once and the count, when an interval repeats or overlaps
  return (
    <div style={{ overflowX: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <table style={{ borderCollapse: "collapse", fontSize: "var(--font-size-sm)", width: "100%" }}>
        <thead>
          <tr>
            <th style={th}>{tr("Element")}</th><th style={th}>{tr("Unit")}</th><th style={th}>n</th>{overlapped && <><th style={th}>{tr("Sum of lengths (m)")}</th><th style={th}>{tr("Covered once (m)")}</th><th style={th}>{tr("Repeats or overlaps")}</th></>}<th style={th}>{tr("Mean")}</th><th style={th}>{tr("Min")}</th><th style={th}>{tr("Max")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol}>
              <td style={td}>{r.symbol}</td><td style={td}>{r.unit}</td><td style={td}>{r.n}</td>{overlapped && <><td style={td}>{r.metres}</td><td style={td}>{r.covered}</td><td style={td}>{r.overlaps}</td></>}<td style={td}>{r.mean}</td><td style={td}>{r.min}</td><td style={td}>{r.max}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const label = { fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)", marginBottom: 8 };
const th = { padding: "4px 8px", color: "var(--color-text-secondary)", fontWeight: 500, textAlign: "right", borderBottom: "1px solid var(--color-border)" };
const td = { padding: "4px 8px", color: "var(--color-text)", textAlign: "right" };
