import React, { useEffect, useMemo, useRef, useState } from "react";
import { ShieldAlert, AlertTriangle, Info, Download } from "./icons.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import { useStore } from "../lib/store.jsx";
import { runDataQCSliced, collarsOffTerrain, qcIssueRows, qcSorted, groupByCheck, DOGLEG_ERROR_DEFAULT, terrainNodeM } from "../lib/dataQC.js"; // qcIssueRows: #1111; Sliced: #3136
import { saveFile } from "../lib/desktop.js";
import { openHelp } from "../lib/help.js"; // TASKS.csv #3528
import { openDataTable } from "../lib/dataTableRequests.js"; // TASKS.csv #3569
import { qcKey, qcTableRequest } from "../lib/qcActions.js";
import { densityRangeOf } from "../lib/densityRange.js"; // TASKS.csv #3587
import { toExportCsv } from "../lib/tabular.js";
import { stampLines, withStamp, stampEpsg } from "../lib/provenance.js";
import { normalizeDesurveyMethod } from "../lib/desurvey.js";
import { version as APP_VERSION } from "../../package.json";
import { useVirtualRows } from "../lib/useVirtualRows.js";
import { backdropProps } from "../lib/modalStyles.js";
import { t as tr, currentLanguage } from "../lib/i18n.js"; // TASKS.csv #786; currentLanguage: #5760
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import AdvancedFold from "./AdvancedFold.jsx"; // TASKS.csv #5779
import { Field } from "./toolParts.jsx";
import { requestCollarZFromTerrain } from "../lib/collarTerrainRequests.js"; // TASKS.csv #3955
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { rememberQc } from "../lib/qcLast.js"; // TASKS.csv #5216 — the last result, for the next-step suggestions (never run by them)

// TASKS.csv #222 — a real project's QC pass can run into the thousands of issues: fixed-height row windowing (useVirtualRows.js), in QcRows below

// TASKS.csv #82 — drillhole data QA/QC (layer 1 of the geological-modelling architecture the user
// laid out — see #82's TASKS.csv note for the full plan). Runs on demand (not live on every
// keystroke/import — a full project's worth of intervals is cheap but not free to re-check on every
// render) via a "Run QC" button in ViewerModule's Home tab sidebar, opening this modal.
const SEVERITY_META = {
  error: { icon: ShieldAlert, color: "#e0716a", label: "Error", plural: "Errors" },
  warning: { icon: AlertTriangle, color: "#e2a63c", label: "Warning", plural: "Warnings" },
  info: { icon: Info, color: "#6fa8dc", label: "Info", plural: "Infos" },
};

const NOT_YET = { issues: [], byCategory: new Map(), summary: {} }; // #3099 — before the check has run

export default function DataQCModal({ onCancel, onZoomHole = null /* TASKS.csv #3569 — find the hole in 3D */ }) {
  const { project, collars, survey, layers, boundaries, assays, assayElements, terrain, setCollars, customLayers, setProjectDensityRange, setProjectQcChecked } = useStore(); // customLayers: #2493; assayElements: #3569; the setters: #3587 / #3569
  // TASKS.csv #558 — collars vs the loaded terrain, with an adjustable threshold and an (undoable) snap
  const [terrainThreshold, setTerrainThreshold] = useState(15);
  // TASKS.csv #723 — the dogleg warning level (deg per 30 m), remembered on this computer: ordinary deviated
  // holes run 3-7 deg/30 m, so the fixed 3 left a permanent yellow list. Errors stay at 10 (or the warning, if higher).
  const [doglegWarn, setDoglegWarn] = useState(() => { try { return Number(localStorage.getItem("geostrix.qc.doglegWarn")) || 3; } catch { return 3; } });
  useEffect(() => { try { if (Number(doglegWarn) > 0) localStorage.setItem("geostrix.qc.doglegWarn", String(doglegWarn)); } catch { /* storage unavailable */ } }, [doglegWarn]);
  const warnDeg = Number(doglegWarn) > 0 ? Number(doglegWarn) : 3;
  const densityRange = densityRangeOf(project); // TASKS.csv #3587 — the plausible density (t/m³), a project setting
  const qcArgs = () => ({ project, collars, survey, layers, boundaries, assays, assayElements, densityRange, terrain, customLayers, terrainThreshold: Number(terrainThreshold) > 0 ? Number(terrainThreshold) : 15, doglegWarn: warnDeg, doglegError: Math.max(DOGLEG_ERROR_DEFAULT, warnDeg) }); // #3526 — 20°/30 m, not 10
  const ranWith = useRef(null); // TASKS.csv #1269 — the thresholds of the run on screen: the export's stamp must describe its issues, not the boxes
  // TASKS.csv #3136 — the check runs a slice at a time (lib/dataQC.js runDataQCSliced): the window keeps painting and taking input, the
  // status line says how far it is, and a newer run (Re-run, a snap to the terrain, closing the dialog) supersedes the one under way
  const runGen = useRef(0);
  const [progress, setProgress] = useState(null); // { step, of } while a run is under way
  const check = () => {
    const gen = ++runGen.current, thresholds = { warnDeg, terrainThreshold: Number(terrainThreshold) > 0 ? Number(terrainThreshold) : 15, args: qcArgs() /* #5760: what this run read, for the file's English run */ };
    setProgress({ step: 0, of: 5 });
    runDataQCSliced(qcArgs(), { onProgress: (p) => { if (runGen.current === gen) setProgress(p); }, cancelled: () => runGen.current !== gen })
      .then((r) => { if (r && runGen.current === gen) { ranWith.current = thresholds; setResult(r); rememberQc({ collars, survey, layers, assays, assayElements }, r.summary) /* #5216: the tables this run read (this render's, as qcArgs() is) */; setProgress(null); } }, (e) => { if (runGen.current === gen) { setProgress(null); console.error(e); } });
  };
  useEffect(() => () => { runGen.current++; }, []); // closed: the run under way stops
  // TASKS.csv #3099 (#2937, WA iron) — the check took 1.4 s (148,000 assays, 150,455 intervals) before the dialog appeared. It opens at once
  // with 'Checking …' and runs just after it is painted (a worker would first copy all those rows across, about as long as the check).
  const [ran, setResult] = useState(null);
  useEffect(() => { const f = requestAnimationFrame(() => check()); return () => cancelAnimationFrame(f); }, []); // after a frame: painted first
  const result = ran || NOT_YET;
  const terrainOff = useMemo(() => (terrain ? collarsOffTerrain(collars, survey, terrain, Number(terrainThreshold) > 0 ? Number(terrainThreshold) : 15).off : []), [collars, survey, terrain, terrainThreshold]); // #5457 — underground collars are never snapped
  const snapToTerrain = async () => {
    if (!terrainOff.length) return;
    if (!await askConfirm(tr("Set the elevation of {terrainOff} collar(s) to the terrain \"{v}\" (worst: {hole_id}, {v2}{dz} m)?\n\nEach keeps its old elevation in \"z_before_snap\". Ctrl+Z undoes it.", { terrainOff: terrainOff.length, v: terrain.name || "DEM", hole_id: terrainOff[0].hole_id, v2: terrainOff[0].dz > 0 ? "+" : "", dz: terrainOff[0].dz.toFixed(1) }))) return;
    const byId = new Map(terrainOff.map((o) => [o.hole_id, o]));
    setCollars((prev) => prev.map((c) => (byId.has(c.hole_id) ? { ...c, z_before_snap: c.z, z: Math.round(byId.get(c.hole_id).dem * 100) / 100, z_source: `terrain: ${terrain.name || "DEM"}` } : c)));
    rerunAfterSnap.current = true; // re-run once the new collars are in (an immediate re-run saw the old ones)
  };
  const rerunAfterSnap = useRef(false), rerunAfterRange = useRef(false);
  useEffect(() => { if (rerunAfterRange.current) { rerunAfterRange.current = false; check(); } }, [project?.densityRange]); // the new range, then the check (an immediate re-run read the old one)
  const [dMin, setDMin] = useState(String(densityRange.min)), [dMax, setDMax] = useState(String(densityRange.max));
  const applyDensity = (minT = dMin, maxT = dMax) => { const a = Number(minT), b = Number(maxT); if (!(Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b > a)) { setDMin(String(densityRange.min)); setDMax(String(densityRange.max)); return; } if (a === densityRange.min && b === densityRange.max) return; rerunAfterRange.current = true; setProjectDensityRange?.({ min: a, max: b }); };
  useEffect(() => { if (rerunAfterSnap.current) { rerunAfterSnap.current = false; check(); } }, [collars]);
  const [filter, setFilter] = useState(new Set(["error", "warning", "info"]));
  // TASKS.csv #3569 — rows marked as checked (kept on this computer, per project): dimmed, or left out of the list with the box
  const checked = useMemo(() => new Set(project?.qcChecked || []), [project?.qcChecked]); // TASKS.csv #3587 (store grant) — kept in the project file, so the marks travel with it
  const [hideChecked, setHideChecked] = useState(false);
  const toggleChecked = (issue) => { const n = new Set(checked), k = qcKey(issue); if (n.has(k)) n.delete(k); else n.add(k); setProjectQcChecked?.([...n]); };

  // TASKS.csv #3526 — worst first: errors, then warnings, then notes, and within each the ordinary rows before the survey bends (flagged minor, a row per hole); the order they came in otherwise
  const shown = useMemo(() => qcSorted(result.issues.filter((i) => filter.has(i.severity) && !(hideChecked && checked.has(qcKey(i))))), [result, filter, hideChecked, checked]);
  // TASKS.csv #4102 — one line per check (category) with its count and a Show fold, not a line per bad interval: the worst checks first; the rows of a check open on Show
  const groups = useMemo(() => groupByCheck(shown), [shown]);
  const checkedHere = useMemo(() => result.issues.reduce((n, i) => n + (checked.has(qcKey(i)) ? 1 : 0), 0), [result, checked]);

  // TASKS.csv #1111 — every issue (not just the filtered view) as a CSV, stamped with the project, CRS, desurvey method,
  // the thresholds used and the counts
  const exportIssues = async () => {
    const stamp = stampLines({ tool: "Drillhole data QA/QC", version: APP_VERSION, epsg: stampEpsg(project) /* #2195 */, params: [
      `Project: ${project?.name || "untitled"} | desurvey: ${normalizeDesurveyMethod(project?.desurveyMethod)}`,
      `Holes: ${collars.length} collars, ${survey.length} survey stations | dogleg warning ${ranWith.current.warnDeg} deg / 30 m, error ${Math.max(DOGLEG_ERROR_DEFAULT, ranWith.current.warnDeg)}${terrain ? ` | collar vs terrain threshold ${ranWith.current.terrainThreshold} m` : ""}`,
      `Issues: ${result.summary.error || 0} error(s), ${result.summary.warning || 0} warning(s), ${result.summary.info || 0} information`,
    ] });
    const name = String(project?.name || "project").replace(/[^a-z0-9_-]+/gi, "_");
    // TASKS.csv #5760 — the file's messages are English in every language: a second run on what the screen's run read
    const issues = currentLanguage() === "en" ? result.issues : (await runDataQCSliced(ranWith.current.args, { english: true })).issues;
    saveFile({ suggestedName: `${name}_data_qc.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(qcIssueRows(issues)), stamp) });
  };
  const toggleSeverity = (sev) => setFilter((p) => { const n = new Set(p); if (n.has(sev)) n.delete(sev); else n.add(sev); return n; });

  // TASKS.csv #5779 (group 3, as Matt approved) — one screen in place of the steps of #4073: the severities as filters with their counts, the checks at the left, the picked
  // check's rows at the right, the limits in use on the closed fold's line. What each limit means, and the intro, stay in the Help card (#4073). No zIndex: Data QC stays
  // on the common overlay (60), under the import dialogs (62, #3688).
  const [picked, setPicked] = useState(null); // the check whose rows show; none picked, or gone with a filter: the first (the worst)
  const group = groups.find((g) => g.category === picked) || groups[0];
  const heading = tr("Data QC"); // the dialog's name, seen (a JSX title= would count it as a tooltip); also its help page's key (lib/help.js)
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 };
  const numBox = { width: 64, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
  const pair = { display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" };
  const ltr = (s) => `\u2066${s}\u2069`; // numbers and their unit, left to right in every language
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{heading}</summary>
      <div style={small}>{tr("Checks collars, surveys, assays and logs for problems that distort a model. It fixes nothing: correct the source and run it again.")}</div>
      <div style={{ ...small, marginTop: 6 }}><b>{tr("Density (t/m³)")}</b>{" "}{tr("The densities this project accepts (t/m³). A value outside is flagged and left out of the density mean the tonnages use; raise the top for massive sulphide.")}</div>
      <div style={{ ...small, marginTop: 6 }}><b>{tr("Dogleg over")}</b>{" "}{tr("Bends sharper than this are listed, one row per hole. Deviated holes bend 3–7° per 30 m; under 2° is not counted; 20° per 30 m (over 5°) is an error.")}</div>
      {terrain && <div style={{ ...small, marginTop: 6 }}><b>{tr("Collar vs terrain over")}</b>{" "}{tr("Collars further than this from the loaded terrain are flagged (an auto-fetched terrain: ≈ 15 m or more; LiDAR: a few metres){v}", { v: terrainNodeM(terrain) ? tr(". This terrain's nodes are ≈ {v} m apart.", { v: Math.round(terrainNodeM(terrain)) }) : "" /* #3807 — [dx, dy] read too */ })}</div>}
      <div style={{ ...small, marginTop: 6 }}><b>{tr("Export CSV")}</b>{" "}{tr("Save every issue (severity, category, hole, message) as a CSV, with the project, CRS, desurvey method and thresholds in its header")}</div>
      <button type="button" className="gs-btn gs-btn--sm" style={{ alignSelf: "flex-start", marginTop: 8 }} data-dialog-help-page="data-qc" onClick={() => openHelp("data-qc")}>{tr("Help: {name}", { name: heading })}</button>{/* TASKS.csv #3528 — the help page of this dialog */}
    </details>
  );
  const rerun = { label: tr("Re-run"), onClick: check, disabled: !!progress, title: progress ? tr("Checking {n} holes…", { n: (collars || []).length }) : undefined }; // #5379
  const limits = `${tr("Limits")} (${tr("Density (t/m³)")} ${ltr(`${densityRange.min}–${densityRange.max}`)} · ${tr("Dogleg over")} ${ltr(`${warnDeg}°/30 m`)}${terrain ? ` · ${tr("Collar vs terrain over")} ${ltr(`${terrainThreshold} m`)}` : ""})`;
  const said = { padding: "28px 10px", textAlign: "center", fontSize: "var(--font-size-base)" };
  const steps = [
    { key: "issues", label: heading, primary: rerun, render: () => (
      <div style={{ flex: "1 1 100%", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {(["error", "warning", "info"]).map((sev) => {
            const meta = SEVERITY_META[sev], Icon = meta.icon, active = filter.has(sev);
            return (
              <button type="button" data-btn-own="" className="gs-chip" key={sev} onClick={() => toggleSeverity(sev)} aria-pressed={active} disabled={!!ran && !result.summary[sev]} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Icon size={14} color={meta.color} />{tr(result.summary[sev] === 1 ? meta.label : meta.plural)}{" "}<b>{ran ? (result.summary[sev] || 0) : "…" /* TASKS.csv #3532 — no verdict before the first check has run */}</b>
              </button>
            );
          })}
          {(!ran || progress) && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{progress?.step ? tr("Checking {n} holes… ({k} of {m})", { n: (collars || []).length, k: progress.step, m: progress.of }) : tr("Checking {n} holes…", { n: (collars || []).length })}</div>}{/* #3099; progress: #3136 */}
          <span style={{ flex: 1 }} />
          <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}><input type="checkbox" checked={hideChecked} disabled={!checkedHere} onChange={(e) => setHideChecked(e.target.checked)} />{tr("Hide checked")}{checkedHere > 0 && ` (${checkedHere})`}</label>{/* TASKS.csv #3569 */}
          {terrain && <button className="gs-btn gs-btn--sm" type="button" onClick={requestCollarZFromTerrain} title={tr("Take collar elevations from the terrain; preview first, Ctrl+Z undoes it.")}>{tr("Collar elevations from the terrain…")}</button>}
          {terrain && terrainOff.length > 0 && <button className="gs-btn gs-btn--sm" type="button" onClick={snapToTerrain} title={tr("Set those collars' elevation to the terrain (undoable; the old value is kept)")}>{tr("Snap {n} to terrain", { n: terrainOff.length })}</button>}
          <button className="gs-btn gs-btn--sm" type="button" onClick={exportIssues} disabled={!result.issues.length}><Download size={14} />{" "}{tr("Export CSV")}</button>
        </div>
        <div style={{ flex: "1 1 0", minHeight: 170, display: "flex", gap: 14 }}>
          {!ran ? null /* #3532 — nothing is said (not "No issues found") until a result exists */ : result.issues.length === 0 ? (
            <div style={{ ...said, flex: 1, color: "var(--color-success-fg)" }}>{tr("No issues found — collars, survey, and every layer look internally consistent.")}</div>
          ) : shown.length === 0 ? (
            <div style={{ ...said, flex: 1, color: "var(--color-text-muted)" }}>{tr("No issues match the current filters.")}</div>
          ) : (<>
            <div style={{ ...listBox, flex: "0 0 230px" }}>
              {groups.map((g) => <QcCheck key={g.category} g={g} checked={checked} on={g === group} onPick={() => setPicked(g.category)} />)}
            </div>
            <QcRows key={group.category} issues={group.issues} checked={checked} toggleChecked={toggleChecked} onZoomHole={onZoomHole} />
          </>)}
        </div>
        <AdvancedFold summary={limits} style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", gap: "10px 28px", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div>{/* TASKS.csv #3587 */}
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 2 }}>{tr("Density (t/m³)")}</div>
              <div style={pair}>
                <NumberInput min="0" value={dMin} onChange={(v) => { const t = String(v ?? ""); setDMin(t); applyDensity(t, dMax); }} aria-label={tr("Plausible density, lowest (t/m³)")} style={numBox} />–
                <NumberInput min="0" value={dMax} onChange={(v) => { const t = String(v ?? ""); setDMax(t); applyDensity(dMin, t); }} aria-label={tr("Plausible density, highest (t/m³)")} style={numBox} />
                <span role="note" style={{ ...small, marginInlineStart: 6 }}>{tr("A density outside this range is left out of the tonnage mean.")}</span>
              </div>
            </div>
            <Field label={tr("Dogleg over")}><span style={pair}><NumberInput min="0.5" step="0.5" value={doglegWarn} onChange={(v) => setDoglegWarn(v)} style={numBox} aria-label={tr("Dogleg warning threshold (degrees per 30 m)")} /> °/30 m</span></Field>
            {terrain && <Field label={tr("Collar vs terrain over")}><span style={pair}><NumberInput min="0.5" step="0.5" value={terrainThreshold} onChange={(v) => setTerrainThreshold(v)} style={numBox} aria-label={tr("Collar vs terrain threshold (m)")} /> m</span></Field>}
          </div>
        </AdvancedFold>
      </div>
    ) },
  ];

  return <StepDialog title={heading} onClose={onCancel} steps={steps} at={0} onAt={() => {}} inlineHint help={help} cancelLabel={tr("Close")} width="min(1120px, 95vw)" panelStyle={{ height: "min(620px, 90vh)" }} overlayProps={backdropProps(onCancel)} />;
}

const listBox = { minHeight: 0, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6 };

// TASKS.csv #4102 — one check: its worst severity, its name and its count on one line; #5779 — a click shows its rows beside the list
function QcCheck({ g, checked, on, onPick }) {
  const meta = SEVERITY_META[g.sev], Icon = meta.icon;
  const nChecked = g.issues.reduce((n, i) => n + (checked.has(qcKey(i)) ? 1 : 0), 0);
  return (
    <button type="button" data-btn-own="" data-qc-check="" aria-pressed={on} onClick={onPick} style={{ display: "flex", width: "100%", alignItems: "center", gap: 7, padding: "8px 10px", font: "inherit", fontSize: "var(--font-size-base)", textAlign: "start", color: "var(--color-text)", cursor: "pointer", border: "none", borderBottom: "1px solid var(--color-border-subtle)", borderInlineStart: `3px solid ${on ? "var(--color-accent)" : "transparent"}`, background: on ? "var(--color-selected-bg)" : "none" }}>
      <Icon size={14} color={meta.color} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0 }}>{tr(g.category)}{nChecked > 0 && <span style={{ display: "block", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("{n} checked", { n: nChecked })}</span>}</span>
      <b>{g.issues.length.toLocaleString()}</b>
    </button>
  );
}
// the rows of one check (Table / Find / Checked), windowed as the one long list was (#222). Every row is as tall as the longest message needs (up to 5 lines), so a message is read
// where it stands; a longer one is cut, and a click shows it whole under the list (#5205).
function QcRows({ issues, checked, toggleChecked, onZoomHole }) {
  const [perLine, setPerLine] = useState(90); // characters of a message on one line
  const longest = useMemo(() => issues.reduce((n, i) => Math.max(n, String(i.message || "").length), 0), [issues]);
  const mixed = useMemo(() => issues.some((i) => i.severity !== issues[0].severity), [issues]); // a check of one severity shows it in the list beside
  const lines = Math.max(1, Math.min(5, Math.ceil(longest / perLine))), rowH = Math.max(38, 14 + 18 * lines);
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(issues.length, rowH);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => { const m = el.querySelector("[data-qc-message]"); if (m?.clientWidth) setPerLine(Math.max(20, Math.floor(m.clientWidth / (0.6 * parseFloat(getComputedStyle(m).fontSize))))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [full, setFull] = useState(null); // TASKS.csv #5205 — the issue whose whole message shows under the list
  useEffect(() => setFull(null), [issues]);
  return (
    <div style={{ ...listBox, overflow: "hidden", flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
      <div ref={scrollRef} onScroll={onScroll} style={{ flex: "1 1 0", minHeight: 0, overflowY: "auto" }}>
        <div style={{ height: topPad }} />
        {issues.slice(startIndex, endIndex).map((issue, i) => {
          const meta = SEVERITY_META[issue.severity], Icon = meta.icon, done = checked.has(qcKey(issue));
          return (
            <div key={startIndex + i} style={{ display: "flex", gap: 10, padding: "0 10px", alignItems: "center", borderBottom: "1px solid var(--color-border-subtle)", height: rowH, boxSizing: "border-box", opacity: done ? 0.5 : 1 }}>
              {mixed && <Icon size={14} color={meta.color} style={{ flexShrink: 0 }} />}
              {issue.holeId && <b style={{ flex: "0 0 104px", fontSize: "var(--font-size-base)", fontWeight: 600, overflowWrap: "anywhere" }}><bdi>{issue.holeId}</bdi></b>}
              <div data-qc-message="" role="button" tabIndex={0} aria-expanded={full === issue} onKeyDown={activateOnKey} onClick={() => setFull(full === issue ? null : issue)} style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", color: "var(--color-text)", lineHeight: "18px", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", cursor: "pointer", textDecoration: full === issue ? "underline dotted" : "none" }}>{issue.message}</div>
              {/* TASKS.csv #3569 — a row can be acted on: its interval in the table, its hole in 3D, marked as checked (undone by the same button) */}
              <div style={{ display: "flex", gap: 6, flexShrink: 0, alignItems: "center" }}>
                {qcTableRequest(issue) && <button className="gs-btn gs-btn--sm" type="button" onClick={() => openDataTable(qcTableRequest(issue))} title={tr("Open the table at this row")}>{tr("Table")}</button>}
                {onZoomHole && issue.holeId && <button className="gs-btn gs-btn--sm" type="button" onClick={() => onZoomHole(issue.holeId)} title={tr("Find the hole in the 3D view")}>{tr("Find")}</button>}
                <button className="gs-btn gs-btn--sm" type="button" onClick={() => toggleChecked(issue)} aria-pressed={done} title={tr("Mark as checked and kept (kept with the project; click again to undo)")}>{done ? tr("Unmark") : tr("Checked")}</button>
              </div>
            </div>
          );
        })}
        <div style={{ height: bottomPad }} />
      </div>
      {full && <div role="note" style={{ padding: "8px 10px", borderTop: "1px solid var(--color-border)", fontSize: "var(--font-size-base)", color: "var(--color-text)", lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 160, overflowY: "auto", userSelect: "text" }}>{full.message}</div>}
    </div>
  );
}
