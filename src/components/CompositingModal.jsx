import React, { useEffect, useMemo, useState } from "react";
import { openHelp } from "../lib/help.js"; // TASKS.csv #3578
import { stampedCsv } from "../lib/csvStampPref.js"; // TASKS.csv #3614
import CsvStampToggle from "./CsvStampToggle.jsx";
import { unsampledWord } from "../lib/holeType.js"; // TASKS.csv #3513
import { Download } from "./icons.js";
import { preferredElement, rememberElement } from "../lib/preferredElement.js"; // TASKS.csv #1678
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // #1523 — the project's lead commodity
import { customDomainOptions, isCategoricalLayer, attributeDomainOptions, attributeDomainLabel } from "../lib/customDomains.js"; // TASKS.csv #1678; #1515; attributes: #2504
import { displayUnitOf, toDisplay, fromDisplay } from "../lib/displayUnits.js"; // TASKS.csv #3475
import { countDuplicateAssayIntervals, capAudit, capAuditText, gradeUnitLabel } from "../lib/geochem.js"; // gradeUnitLabel: #1680
import { compositeSet, compositeLayerRows, compositeSetCsvRows, weightingStampLine } from "../lib/compositeSet.js"; // TASKS.csv #3567 — every element in one run
import { densityRangeOf } from "../lib/densityRange.js"; // TASKS.csv #3682
import { densityLookup, densityReadingNote } from "../lib/densityWeight.js"; // TASKS.csv #3562 — grades weighted by length x density
import { spreadFormat } from "../lib/interceptTable.js"; // TASKS.csv #3579 — one number of decimals per column
import CapAuditHint from "./CapAuditHint.jsx"; // TASKS.csv #533
import { excludeQAQC, labAssays, classifyQAQCRow } from "../lib/qaqc.js"; // classifyQAQCRow: #1801
import { commonestSampleLength, lengthText } from "../lib/sampleLength.js"; // TASKS.csv #1801
import { stampLines, ASSAY_READING_RULES, stampEpsg } from "../lib/provenance.js"; // TASKS.csv #404
import { desurveyHole } from "../lib/desurvey.js"; // TASKS.csv #411
import { compositeRows, sig6 } from "../lib/drillReportExport.js"; // TASKS.csv #1083
import { useStore } from "../lib/store.jsx";
import { version as APP_VERSION } from "../../package.json";
import { useVirtualRows } from "../lib/useVirtualRows.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214
import CautionFold from "./CautionFold.jsx"; // TASKS.csv #4073 — the fold says how many cautions and the worst one
import { LAYER_META, lithoLabel, CODED_INTERVAL_KEYS } from "../lib/layers.js";
import { saveFile } from "../lib/desktop.js";
import { feetHolesNote, FEET_HOLES_FILE } from "../lib/metresBlock.js"; // TASKS.csv #5753
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { rememberCompositing, compositingToSave } from "../lib/lastCompositing.js"; // TASKS.csv #2224 — these settings, offered by Estimation and the grade shell
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { newCustomLayerId } from "../lib/customLayerId.js"; // TASKS.csv #5777

const RESULT_ROW_H = 26; // TASKS.csv #222 — composited-interval count can genuinely reach the thousands (e.g. a 300m hole at 2m composites), unlike a toy dataset

// TASKS.csv #118 — "Downhole compositing (fixed-length, domain-honoring)". Micromine/Leapfrog-specialist
// audit finding: the standard bridge step between raw assay intervals and any resource-estimation
// workflow (variography, grade-into-blocks — see TASKS #117, which depends on this). The compositing
// math itself lives in lib/geochem.js's compositeDownhole (fixed-length steps, forced breaks at domain
// boundaries so a composite never straddles a geological contact, per-sample high-grade capping before
// averaging, and a reported coverage fraction so a composite built from mostly-missing core can be
// filtered out rather than silently treated as a full real sample); this is the control panel + results
// table + CSV export around it, matching the BestIntercepts.jsx pattern already established.
const DOMAIN_LAYER_KEYS = [...CODED_INTERVAL_KEYS, "geotech"]; // the coded logs (weath: #2162; formation: #5278) and the geotech classes

export default function CompositingModal({ assays: assaysIn, assayElements, layers, onClose }) {
  const assays = useMemo(() => labAssays(assaysIn), [assaysIn]), pxrfLeft = (assaysIn || []).length - assays.length; // #1673 — lab grades only
  // TASKS.csv #411 — composites go out with from/to/mid XYZ on the project's own desurveyed traces.
  const { collars, survey, desurveyMethod, project, getProjectToken, setLastCompositing, setCustomLayers } = useStore(); // setCustomLayers: #3567 // getProjectToken: #2224; setLastCompositing: #2883
  const chips = unsampledWord(collars) === "chips"; // TASKS.csv #3513 — 'unsampled chips' on RC / aircore holes, as the Estimation says it (#3507)
  const tracesByHole = useMemo(() => {
    const byHole = new Map();
    (survey || []).forEach((s) => { if (!byHole.has(s.hole_id)) byHole.set(s.hole_id, []); byHole.get(s.hole_id).push(s); });
    const m = new Map();
    (collars || []).forEach((c) => { const t = desurveyHole(c, byHole.get(c.hole_id) || [], desurveyMethod); if (t.length) m.set(c.hole_id, t); });
    return m;
  }, [collars, survey, desurveyMethod]);
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const symbols = assayElements.map((e) => e.symbol);
  const lead = useLeadCommodity();
  const [symbol, setSymbolRaw] = useState(() => preferredElement(symbols, "compositing", lead) || "Au");
  const setSymbol = (v) => { setSymbolRaw(v); rememberElement("compositing", typeof v === "string" ? v : null); }; // #1678 — kept for next time
  const unit = elementUnits[symbol] || "ppm";
  // TASKS.csv #3475 (#3236 / #3290) — the project's display unit (project.displayUnits): the cap is typed and the average shown in it, everything is computed and the
  // CSV written in the stored unit (the cap is converted back before it is used). Display only, as in Best intercepts and Grade stats.
  const shownUnit = displayUnitOf(project, symbol, unit), sh = (v) => (v == null || !Number.isFinite(v) ? v : toDisplay(v, unit, shownUnit));
  const unitL = gradeUnitLabel(symbol, shownUnit); // #1680 — the label (g/t for a precious metal in ppm); computations keep unit
  // TASKS.csv #1801 — the commonest sample length, not a fixed 2 m (3 m samples were split into 2 + 1 m pieces)
  const usual = useMemo(() => commonestSampleLength(assays, (a) => classifyQAQCRow(a) !== "regular"), [assays]);
  const [length, setLength] = useState(() => usual?.length || 2);
  const [minCoverage, setMinCoverage] = useState(0.5);
  // TASKS.csv #3567 — the other elements composited in the same run; #3562 — the weighting; #3575 — what to do with the short piece at a hole's (or domain's) end
  const [extraSyms, setExtraSyms] = useState([]);
  const syms = useMemo(() => [symbol, ...extraSyms.filter((x) => x !== symbol && symbols.includes(x))], [symbol, extraSyms, assayElements]);
  const densityRange = densityRangeOf(project), density = useMemo(() => densityLookup(layers?.sg, densityRange), [layers?.sg, densityRange.min, densityRange.max]); // the project's density range: #3682
  const [weightBy, setWeightBy] = useState("length");
  const [shortEnd, setShortEnd] = useState("keep");
  const [minEnd, setMinEnd] = useState(1);
  const [kept, setKept] = useState(null); // the text under 'Keep in the project'

  // TASKS.csv #5145 (audit 40, GS-482) — the cap is kept in the STORED unit, for the element it was typed for: the box shows it in the unit shown (a change of the display unit converts it
  // instead of reading the typed number in the new unit) and a change of element clears it (a 0.5 typed for Cu in % was 0.0005 ppm for an element shown in ppb)
  const [capStored, setCapStored] = useState(null);
  const capValue = capStored == null ? null : +toDisplay(capStored, unit, shownUnit).toPrecision(12); // the cap box is in the shown unit
  const [domainKey, setDomainKey] = useState(""); // "" = no domain honoring
  // TASKS.csv #219 — QC samples (standards/blanks/duplicates) default OUT of compositing, same as
  // Best Intercepts — a QC insert has no business being composited into a resource-estimation input.
  const [includeQAQC, setIncludeQAQC] = useState(false);
  const qaqcExcludedCount = useMemo(() => assays.length - excludeQAQC(assays).length, [assays]);
  const compAssays = useMemo(() => (includeQAQC ? assays : excludeQAQC(assays)), [assays, includeQAQC]);

  const { customLayers = [], collars: storeCollars = [], layers: storeLayers = {} } = useStore(); // layers: #2349 // #1678 — custom-layer categories as domains; collars: #2504
  const customDomains = useMemo(() => [...attributeDomainOptions(assays, storeCollars), ...customDomainOptions(customLayers, { layers: storeLayers, labelOf: (k) => tr(LAYER_META[k]?.label || k) }, { groupTop: 12 } /* #2915 */) /* the built-in logs' extra fields: #2349 */], [customLayers, assays, storeCollars, storeLayers]); // #2504 — sample type, collar fields
  const domainOptions = useMemo(() => DOMAIN_LAYER_KEYS.filter((k) => (layers[k] || []).length > 0 && isCategoricalLayer(layers[k])), [layers]); // #1515 — categories only (RQD% broke composites at every change)
  const customDomain = customDomains.find((d) => d.key === domainKey) || null;
  const domainRows = domainKey ? (customDomain ? customDomain.rows : layers[domainKey]) : null;
  const domainMeta = domainKey ? (customDomain ? { label: customDomain.label } : LAYER_META[domainKey]) : null;

  const sh0 = (s, v) => (v == null || !Number.isFinite(v) ? v : s === symbol ? sh(v) : v); // the primary in its shown unit; the others as stored
  const results = useMemo(() => {
    if (!symbol || length <= 0) return [];
    return compositeSet(compAssays, syms, elementUnits, {
      length,
      minCoverage,
      capValue: capStored,
      domainRows,
      shortEnd, minEnd,
      densityAt: weightBy === "density" && density ? density : null,
    }, density);
  }, [compAssays, syms, symbol, unit, elementUnits, length, minCoverage, capStored, domainRows, shortEnd, minEnd, weightBy, density]);
  const cs = results.stats || { perElement: {} };
  const weightedOn = weightBy === "density" && !!density && results.some((r) => r.weighting === "density");
  const shortCount = useMemo(() => results.filter((r) => r.length < length - 1e-6).length, [results, length]);
  const noDensityN = useMemo(() => (density ? results.filter((r) => r.density == null).length : 0), [results, density]);
  // one number of decimals per element column (a grade printed '0.006', '0.04867', '0.1', '0.2433' down one column)
  const fmt = useMemo(() => Object.fromEntries(syms.map((s) => [s, spreadFormat(results.map((r) => (r.values[s] ? sh0(s, r.values[s].grade) : null)))])), [results, syms, project]);
  const fmtDensity = useMemo(() => spreadFormat(results.map((r) => r.density), 4), [results]);
  // TASKS.csv #2224 — these settings, for Estimation and the grade shell to offer (this window and this project; not saved in the file)
  useEffect(() => {
    if (results.length) { // TASKS.csv #2883 — also kept in the project, so a reopen still offers them
      const s = { symbol, length: Number(length), minCoverage: Number(minCoverage), cap: capStored, domain: domainKey ? (customDomain ? customDomain.label : tr(domainMeta?.label || domainKey)) : null };
      rememberCompositing(getProjectToken?.(), s);
      setLastCompositing?.(compositingToSave(s));
    }
  }, [results]); // results changes with every setting it was made from
  // TASKS.csv #286 — compositeDownhole now drops exact-duplicate raw intervals before length-
  // weighting (a double-imported row used to silently double-weight into the composite grade). Tell
  // the user it happened rather than quietly fixing their data underneath them, and separately flag
  // same-interval rows with DIFFERENT results, which compositing deliberately does not resolve.
  const dupInfo = useMemo(() => countDuplicateAssayIntervals(compAssays), [compAssays]);
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(results.length, RESULT_ROW_H, { containerHeight: 380 });

  const domainLabel = (v) => (domainKey === "litho" ? lithoLabel(v) : v);

  // TASKS.csv #3567 — 'Keep as a layer in the project': the composites as one numeric layer (value = the first element, a field per element and its coverage, the density)
  const keepAsLayer = () => {
    const rows = compositeLayerRows(results, syms);
    if (!rows.length) { setKept(tr("No composite has a {symbol} grade: no layer was made.", { symbol })); return; }
    const name = `Composites ${length} m: ${syms.join(" ")}`;
    const notes = `Composites of ${syms.join(", ")} at ${length} m, min coverage ${Math.round(minCoverage * 100)} %, grades ${weightedOn ? "weighted by length x density" : "length-weighted"}${capStored == null ? "" : `, ${symbol} capped at ${capStored} ${unit}`}${domainKey ? `, breaking at ${domainMeta.label}` : ""}; short end piece: ${shortEnd === "merge" ? `added above when under ${minEnd} m` : shortEnd === "drop" ? `dropped when under ${minEnd} m` : "kept"}. Value is ${symbol} (${unit}); each element is a field in its own stored unit, with coverage_<element> in %.${syms.length > 1 && weightingStampLine(results, syms) ? ` Weighting by element: ${weightingStampLine(results, syms)}.` : ""}`; // #5151
    // TASKS.csv #3700 (5) — each field's unit and which field the value repeats: Grade statistics and X-Y list one entry a field, with its unit (they listed the value
    // and, beside it, the same element as a field 'as logged', its statistics headed 'ZN (AS LOGGED)')
    const fieldUnits = { ...Object.fromEntries(syms.map((s) => [s, elementUnits[s] || "ppm"])), ...Object.fromEntries(syms.map((s) => [`coverage_${s}`, "%"])), density: "t/m³" };
    setCustomLayers((p) => [...p, { id: newCustomLayerId(), name: p.some((c) => c.name === name) ? `${name} (${p.filter((c) => String(c.name).startsWith(name)).length + 1})` : name, rows, unit: unit, notes, fieldUnits, valueField: symbol }]);
    // TASKS.csv #3700 (4) — the windows the first element did not keep are in the table and not in the layer: said, with how many
    const left = results.length - rows.length;
    setKept(tr("Added the layer \"{name}\": {n} composites. Colour it in the layer's style; Estimation, Grade shell, Geochem X-Y and Statistics can read it.", { name, n: rows.length.toLocaleString() })
      + (left > 0 ? " " + tr("{k} composite(s) have no {symbol} grade (only another element's): they are in the table and the CSV, not in this layer.", { k: left.toLocaleString(), symbol }) : ""));
  };

  const exportCSV = () => {
    const note = feetHolesNote([...(collars || []), ...(survey || [])], project); // #5753
    const base = compositeRows(results, { symbol, unit, traces: tracesByHole, domainColumn: domainKey ? domainMeta.label : null, domainLabel }); // #1083 — in lib, tested
    const rows = compositeSetCsvRows(results, syms, elementUnits, { base, sig6 }); // #3567 — every element, its coverage, the density
    // TASKS.csv #404 — the parameters behind these composites, at the top of the file.
    const stamp = stampLines({ tool: "Downhole compositing", version: APP_VERSION, epsg: stampEpsg(project) /* #2195 */, params: [
      `Coordinates: from/to/mid of each composite on traces desurveyed by ${desurveyMethod || "minimum curvature"} (blank = hole has no collar, or the depth is outside its trace: see xyz_note)`,
      `Element: ${symbol} (${unit}) | composite length: ${length} m | min coverage: ${Math.round(minCoverage * 100)}% | high-grade cap: ${capStored == null ? "none" : `${capStored} ${unit} (applied to raw intervals before compositing)`}`,
      ...(shownUnit !== unit ? [`Display unit: ${symbol} is shown in ${shownUnit} on screen; every value in this file is in ${unit} (as stored)`] : []), // #3475
      ...(capStored == null ? [] : [`Capping audit: ${capAuditText(capAudit(compAssays, symbol, unit, elementUnits, capStored), unit)}`]), // #533
      `Grades: ${weightedOn ? "weighted by length x density (the project's Specific gravity layer; a sample with no density takes the mean of the others in the composite)" : "length-weighted over the assayed metres"}${syms.length > 1 ? ` | elements composited together on the same windows: ${syms.join(", ")} (a window an element did not keep, for coverage, is blank in its columns)` : ""}`, // #3562; #3567
      ...(syms.length > 1 && weightingStampLine(results, syms) ? [`Weighting by element: ${weightingStampLine(results, syms)}`] : []), // #5151 — each element's own, the primary's is the row's grade_weighting
      `Short piece at a hole's or domain's end: ${shortEnd === "merge" ? `added to the composite above when under ${minEnd} m` : shortEnd === "drop" ? `dropped when under ${minEnd} m` : "kept at any length"}`, // #3575
      `Windows that held some sample, left out for being under ${Math.round(minCoverage * 100)} % covered (${symbol}): ${cs.perElement?.[symbol]?.underCovered ?? 0}`, // #3575
      `Domain boundaries honoured: ${domainKey ? domainMeta.label : "no"}`,
      `QAQC inserts: ${includeQAQC ? "INCLUDED" : `excluded (${qaqcExcludedCount} rows)`}`,
      dupInfo?.exactDuplicates ? `Exact-duplicate raw intervals dropped before weighting: ${dupInfo.exactDuplicates}` : null,
      "Overlapping assays: each metre counted once; where overlapping results disagree they are averaged and the metres reported in conflict_m",
      ASSAY_READING_RULES,
      `Composites: ${results.length}`,
      note && FEET_HOLES_FILE, // #5753: a file's # block is English; the screen's sentence is the translated one
    ] });
    saveFile({ suggestedName: `composites_${symbol}_${length}m.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: stampedCsv(toExportCsv(rows), stamp) /* TASKS.csv #3614 — the # lines only when asked */, note });
  };

  // TASKS.csv #4073 — the dialog as steps on the shared StepDialog (Data, Rules, Result): what to composite, how, then the composites in a table with Export as the one gold primary.
  const [stepAt, setStepAt] = useState(0);
  const col = { display: "flex", flexDirection: "column", gap: 12, width: "100%" };
  const row = { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" };
  const helpCard = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
<div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 2 }}>{tr("Fixed-length composites, breaking at domain boundaries — {assays} raw intervals loaded.{v}", { assays: assays.length, v: qaqcExcludedCount > 0 && !includeQAQC ? tr(" {qaqcExcludedCount} QC sample(s) (standards/blanks/duplicates) excluded.", { qaqcExcludedCount }) : "" })}
            {pxrfLeft > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 2 }}>{tr("{n} pXRF reading(s) left out: the grades here come from lab assays only.", { n: pxrfLeft })}</div>}{/* #1673 */}
            {/* TASKS.csv #3724 (j) — the dialog says which holes it takes: every hole with a lab assay, whatever is checked in the 3D View */}
<div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 2 }}>{tr("Takes every hole with lab assays: {h} hole(s), {n} assay interval(s), whatever is checked in StrixViewer.", { h: new Set(assays.map((a) => a.hole_id)).size.toLocaleString(), n: assays.length.toLocaleString() })}</div>
            </div>
      <button data-btn-own="" type="button" className="gs-btn gs-btn--sm" style={{ marginTop: 6 }} data-dialog-help-page="downhole-compositing" onClick={() => openHelp("downhole-compositing")} aria-label={tr("Help: {name}", { name: tr("Downhole compositing") })} title={tr("Help for this tool (F1, works offline)")}>{tr("Help")}</button>{/* TASKS.csv #3578 — the help page of this dialog */}
    </details>
  );
  const steps = [
    { key: "data", label: tr("Data"), primary: { label: tr("Next: rules") }, render: () => (
      <div style={col}>
          {(dupInfo.exactDuplicates > 0 || dupInfo.conflictingIntervals > 0) && (
            <div style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.5, padding: "7px 9px", background: "#fdf6e6", border: "1px solid #e2c98a", borderRadius: 5, color: "#6b5a2a" }}>
              {dupInfo.exactDuplicates > 0 && (
                <div>{tr(dupInfo.exactDuplicates === 1 ? "{n} exact-duplicate raw interval (same hole, from/to and results: a double import) was counted once, not twice. Fix it at the source; Data QC lists them all." : "{n} exact-duplicate raw intervals (same hole, from/to and results: double imports) were counted once, not twice. Fix them at the source; Data QC lists them all.", { n: dupInfo.exactDuplicates })}</div>
              )}
              {dupInfo.conflictingIntervals > 0 && (
                <div style={{ marginTop: dupInfo.exactDuplicates > 0 ? 5 : 0 }}>{tr(dupInfo.conflictingIntervals === 1 ? "{n} interval appears more than once with DIFFERENT results (a re-assay or a mislabelled sample). Resolve it in the source data before estimating; here each such metre counts once, at the MEAN of its results (conflict_m in the CSV)." : "{n} intervals appear more than once with DIFFERENT results (a re-assay or a mislabelled sample). Resolve them in the source data before estimating; here each such metre counts once, at the MEAN of its results (conflict_m in the CSV).", { n: dupInfo.conflictingIntervals })}</div>
              )}
            </div>
          )}
          {qaqcExcludedCount > 0 && (
            <label style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }} title={tr("Standards, blanks and duplicates (found by hole_id) are left out, so they cannot be composited into a resource-estimation input. Tick to include them.")}>
              <input type="checkbox" checked={includeQAQC} onChange={(e) => setIncludeQAQC(e.target.checked)} />{tr("Include QC samples (standards/blanks/duplicates) in this report")}</label>
          )}
        <div style={row}>
            <label style={fieldLabel}>{tr("Element")}<select value={symbol} onChange={(e) => { setSymbol(e.target.value); setCapStored(null); /* #5145 */ }} style={inp}>
                {symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, elementUnits[s])})</option>)}
              </select>
            </label>
        </div>
          {symbols.length > 1 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }} title={tr("Composite these elements in the same run, on the same windows: one table with each element's grade and coverage, and the density.")}>
            <span>{tr("Also composite:")}</span>
            {/* TASKS.csv #3745 — every element can be ticked: up to ALSO_MAX other elements as boxes, above that the ticked ones as boxes and the rest in an 'Add an element' list
                (the first 16 were the only ones offered: Pb, Zn, S and Sb could not be composited beside gold on a 34-element suite) */}
            {(symbols.length - 1 > 16 ? extraSyms.filter((s) => s !== symbol && symbols.includes(s)) : symbols.filter((s) => s !== symbol)).map((s) => <label key={s} style={{ display: "flex", alignItems: "center", gap: 3, cursor: "pointer" }}><input type="checkbox" checked={extraSyms.includes(s)} onChange={() => setExtraSyms((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))} />{s}</label>)}
            {symbols.length - 1 > 16 && (
              <select aria-label={tr("Add an element")} value="" onChange={(e) => { if (e.target.value) setExtraSyms((p) => (p.includes(e.target.value) ? p : [...p, e.target.value])); }} style={{ fontSize: "var(--font-size-sm)", padding: "3px 4px" }}>
                <option value="">{tr("Add an element… ({n} more)", { n: symbols.filter((s) => s !== symbol && !extraSyms.includes(s)).length })}</option>
                {symbols.filter((s) => s !== symbol && !extraSyms.includes(s)).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
          </div>}{/* #3567 */}
      </div>) },
    { key: "rules", label: tr("Rules"), primary: { label: tr("Next: result") }, render: () => (
      <div style={col}>
        <div style={row}>
            <label style={fieldLabel}>{tr("Composite length (m)")}<NumberInput min="0.1" value={length} onChange={(v) => setLength(Math.max(0.1, v ?? 2))} style={inp} />
              {usual && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", fontWeight: 400 }}>{tr("{length}: the commonest sample length ({pct} % of the samples)", { length: lengthText(usual.length), pct: Math.round(usual.share * 100) })}</span>}{/* #1801 */}
            </label>
            <label style={fieldLabel} title={tr("Honour a domain layer's boundaries: no composite straddles a change in its value, even if that makes it shorter than the target length.")}>{tr("Honour domain")}<select value={domainKey} onChange={(e) => setDomainKey(e.target.value)} style={inp}>
                <option value="">{tr("— none —")}</option>
                {domainOptions.map((k) => <option key={k} value={k}>{LAYER_META[k].label}</option>)}
                {customDomains.map((d) => <option key={d.key} value={d.key}>{d.attribute || d.grouped ? attributeDomainLabel(d, tr) : d.label}</option>)}{/* #1678; attributes: #2504 */}
              </select>
            </label>
            <label style={fieldLabel} title={tr("Cap any single raw sample's grade at this value before it's folded into a composite average — applied per-sample, before compositing, matching standard practice.")}>{tr("High-grade cap ({unit})", { unit: unitL })}<NumberInput allowEmpty min="0" placeholder={tr("none")} value={capValue} onChange={(v) => setCapStored(v == null ? null : fromDisplay(v, unit, shownUnit))} style={inp} />
            </label>
            <div style={{ gridColumn: "1 / -1", flexBasis: "100%" }}>
              <CapAuditHint assays={compAssays} symbol={symbol} unit={unit} unitLabel={unitL} /* #2192: g/t beside the g/t field */ elementUnits={elementUnits} capValue={capStored} toShown={sh} /* #3475 */ onSetCap={(v) => setCapStored(fromDisplay(Number(sh(v).toPrecision(4)), unit, shownUnit))} />
            </div>
        </div>
      </div>),
      advanced: (<AdvancedFold changes={changedOf([["Min coverage (%)", minCoverage, 0.5], ["Weight grades by", weightBy, "length"], ["Short end piece", shortEnd, "keep"], ...(shortEnd !== "keep" ? [["when under (m)", minEnd, 1]] : [])]) }>{/* TASKS.csv #5214 — was the Fine-tune fold */}
          <div style={row}>
            <label style={fieldLabel} title={tr("Minimum fraction of a composite interval that must actually be covered by real assay data (vs. missing/lost core) for it to be reported.")}>{tr("Min coverage (%)")}<NumberInput step="1" min="0" max="100" value={Math.round(minCoverage * 100)} onChange={(v) => setMinCoverage(Math.max(0, Math.min(100, v ?? 0)) / 100)} style={inp} />
              {Math.round(minCoverage * 100) === 50 && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", fontWeight: 400 }}>{tr("50 is the tool's starting value")}</span>}{/* #3579 */}
            </label>
            {density && <label style={fieldLabel} title={`${tr("Average a composite's grade by metres, or by metres × each sample's density (the Specific gravity layer). A sample with no density takes the mean density of the others.")} ${densityReadingNote()}`}>{tr("Weight grades by")}
              <select value={weightBy} onChange={(e) => setWeightBy(e.target.value)} style={inp} aria-label={tr("Weight grades by")}>
                <option value="length">{tr("Length")}</option>
                <option value="density">{tr("Length × density")}</option>
              </select>
            </label>}
            <label style={fieldLabel} title={tr("The short piece at the end of a hole or domain interval: keep it, add it to the composite above, or leave it out.")}>{tr("Short end piece")}
              <select value={shortEnd} onChange={(e) => setShortEnd(e.target.value)} style={inp} aria-label={tr("Short end piece")}>
                <option value="keep">{tr("Keep")}</option>
                <option value="merge">{tr("Add to the composite above")}</option>
                <option value="drop">{tr("Drop")}</option>
              </select>
            </label>
            {shortEnd !== "keep" && <label style={fieldLabel}>{tr("when under (m)")}<NumberInput min="0" value={minEnd} onChange={(v) => setMinEnd(Math.max(0, v ?? 0))} style={{ ...inp, width: 80 }} /></label>}
          </div>
        </AdvancedFold>) },
    { key: "result", label: tr("Result"), primary: { label: <><Download size={14} /> {tr("Export composites (CSV)")}</>, onClick: exportCSV, disabled: results.length === 0 }, render: () => (
      <div style={col}>
          {symbols.length === 0 ? (
            <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", padding: 8 }}>{tr("No assay elements loaded — import assays first.")}</div>
          ) : results.length === 0 ? (
            <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", padding: 8 }}>{tr("No composites meet these criteria — try a lower minimum coverage.")}</div>
          ) : (
            <div ref={scrollRef} onScroll={onScroll} style={{ overflow: "auto", maxHeight: 380 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-base)" }}>
                <thead>
                  <tr style={{ position: "sticky", top: 0, background: "var(--color-bg)" }}>
                    <th style={th}>{tr("Hole")}</th>
                    <th style={th}>{tr("From")}</th>
                    <th style={th}>{tr("To")}</th>
                    <th style={th}>{tr("Length (m)")}</th>
                    <th style={th}>{weightedOn ? tr("Avg {symbol} ({unit}, by length × density)", { symbol, unit: unitL }) : tr("Avg {symbol} ({unit})", { symbol, unit: unitL })}</th>
                    <th style={th}>{tr("Coverage")}</th>
                    {syms.slice(1).map((s) => <React.Fragment key={s}><th style={th}>{tr("Avg {symbol} ({unit})", { symbol: s, unit: gradeUnitLabel(s, elementUnits[s] || "ppm") })}</th><th style={th}>{tr("{symbol} coverage", { symbol: s })}</th></React.Fragment>)}
                    {density && <th style={th} title={tr("The Specific gravity layer's density over the composite, length-weighted")}>{tr("Density (t/m³)")}</th>}
                    {domainKey && <th style={th}>{domainMeta.label}</th>}
                  </tr>
                </thead>
                <tbody>
                  {topPad > 0 && <tr style={{ height: topPad }}><td colSpan={5 + (syms.length - 1) * 2 + (density ? 1 : 0) + (domainKey ? 1 : 0)} style={{ padding: 0, border: "none" }} /></tr>}
                  {results.slice(startIndex, endIndex).map((r, i) => (
                    <tr key={startIndex + i} style={{ borderBottom: "1px solid var(--color-hover-bg)", height: RESULT_ROW_H, boxSizing: "border-box" }}>
                      <td style={td}>{r.hole_id}</td>
                      <td style={td}>{r.from.toFixed(2)}</td>
                      <td style={td}>{r.to.toFixed(2)}</td>
                      <td style={td}>{r.length.toFixed(2)}</td>
                      <td style={{ ...td, fontWeight: 600, color: "var(--color-text)" }}>{r.avgGrade == null ? "—" : fmt[symbol](sh(r.avgGrade))}</td>
                      <td style={{ ...td, color: r.coverage != null && r.coverage < 0.99 ? "#c9863d" : "var(--color-text-strong)" }}>{r.coverage == null ? "—" : `${(r.coverage * 100).toFixed(0)}%`}</td>
                      {syms.slice(1).map((s) => { const v = r.values[s]; return <React.Fragment key={s}><td style={td}>{v ? fmt[s](v.grade) : "—"}</td><td style={{ ...td, color: v && v.coverage < 0.99 ? "#c9863d" : "var(--color-text-strong)" }}>{v ? `${(v.coverage * 100).toFixed(0)}%` : "—"}</td></React.Fragment>; })}
                      {density && <td style={td}>{r.density == null ? "—" : fmtDensity(r.density)}</td>}
                      {domainKey && <td style={td}>{r.domain != null ? domainLabel(r.domain) : "—"}</td>}
                    </tr>
                  ))}
                  {bottomPad > 0 && <tr style={{ height: bottomPad }}><td colSpan={5 + (syms.length - 1) * 2 + (density ? 1 : 0) + (domainKey ? 1 : 0)} style={{ padding: 0, border: "none" }} /></tr>}
                </tbody>
              </table>
            </div>
          )}
        <CautionFold>
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.5 }}>
            {tr(chips ? "{results} composite(s) from {assays} raw intervals, stepped at the length above from each hole's first sampled depth; a domain boundary or the hole's end can shorten one. Below 100% coverage, part falls in unsampled chips: the grade is the length-weighted average of what IS sampled, not diluted toward zero." : "{results} composite(s) from {assays} raw intervals, stepped at the length above from each hole's first sampled depth; a domain boundary or the hole's end can shorten one. Below 100% coverage, part falls in unsampled core: the grade is the length-weighted average of what IS sampled, not diluted toward zero.", { results: results.length, assays: assays.length })}</div>

          {results.length > 0 && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 }}>{/* TASKS.csv #3575 / #3562 / #3567 — what was done, counted */}
            {(cs.perElement?.[symbol]?.underCovered || 0) > 0 && <div>{tr("{n} window(s) that held some {symbol} sample were left out for being under {pct} % covered.", { n: cs.perElement[symbol].underCovered.toLocaleString(), symbol, pct: Math.round(minCoverage * 100) })}</div>}
            {shortCount > 0 && <div>{shortEnd === "keep" ? tr("{n} composite(s) are shorter than {len} m (the last piece of a hole or domain interval); 'Short end piece' can add them to the composite above or drop them.", { n: shortCount.toLocaleString(), len: length }) : tr("{n} composite(s) are shorter than {len} m (a piece that was not under {min} m, or a whole domain interval).", { n: shortCount.toLocaleString(), len: length, min: minEnd })}</div>}
            {(cs.shortEndsMerged || 0) > 0 && <div>{tr("{n} short end piece(s) were added to the composite above.", { n: cs.shortEndsMerged.toLocaleString() })}</div>}
            {(cs.shortEndsDropped || 0) > 0 && <div>{tr("{n} short end piece(s) were dropped.", { n: cs.shortEndsDropped.toLocaleString() })}</div>}
            {weightedOn && <div>{tr("Grades are weighted by length × density (the project's Specific gravity layer).")}</div>}
            {density && noDensityN > 0 && <div>{tr("{n} composite(s) have no density reading.", { n: noDensityN.toLocaleString() })}</div>}
          </div>}
        </CautionFold>
          <CsvStampToggle />{/* TASKS.csv #3614 */}
          <button onClick={keepAsLayer} disabled={results.length === 0 || typeof setCustomLayers !== "function"} title={tr("Add these composites as a numeric layer: StrixViewer colours it by any field, and Estimation, Grade shell, Geochem X-Y and Statistics read it.")} className="gs-btn" style={{ alignSelf: "flex-start", padding: "7px 14px", opacity: results.length === 0 ? 0.5 : 1 }}>{tr("Keep as a layer in the project")}</button>{/* #3567 */}
          {kept && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{kept}</div>}
      </div>) },
  ];
  return <StepDialog title={tr("Downhole compositing")} width="min(1300px, 96vw)" onClose={onClose} steps={steps} at={stepAt} onAt={setStepAt} help={helpCard} />;
}

const fieldLabel = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "flex", flexDirection: "column", gap: 4 };
const inp = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit", width: 130 };
const th = { textAlign: "start", padding: "6px 8px", color: "var(--color-text-muted)", fontWeight: 500, borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, background: "var(--color-bg)", whiteSpace: "nowrap" };
const td = { padding: "5px 8px", color: "var(--color-text-strong)", whiteSpace: "nowrap" };
