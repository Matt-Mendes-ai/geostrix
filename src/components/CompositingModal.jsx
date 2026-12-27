import React, { useEffect, useMemo, useState } from "react";
import { stampedCsv } from "../lib/csvStampPref.js"; // TASKS.csv #3614
import CsvStampToggle from "./CsvStampToggle.jsx";
import { unsampledWord } from "../lib/holeType.js"; // TASKS.csv #3513
import { preferredElement, rememberElement } from "../lib/preferredElement.js"; // TASKS.csv #1678
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // #1523 — the project's lead commodity
import { customDomainOptions, isCategoricalLayer, attributeDomainOptions, attributeDomainLabel } from "../lib/customDomains.js"; // TASKS.csv #1678; #1515; attributes: #2504
import { displayUnitOf, toDisplay, fromDisplay } from "../lib/displayUnits.js"; // TASKS.csv #3475
import { countDuplicateAssayIntervals, capAudit, capAuditText, gradeUnitLabel } from "../lib/geochem.js"; // gradeUnitLabel: #1680
import { compositeSet, compositeLayerRows, compositeSetCsvRows, weightingStampLine } from "../lib/compositeSet.js"; // TASKS.csv #3567 — every element in one run
import { densityRangeOf } from "../lib/densityRange.js"; // TASKS.csv #3682
import { densityLookup, densityReadingNote } from "../lib/densityWeight.js"; // TASKS.csv #3562 — grades weighted by length x density
import { spreadFormat } from "../lib/interceptTable.js"; // TASKS.csv #3579 — one number of decimals per column
import { useCapAudit } from "./CapAuditHint.jsx"; // TASKS.csv #533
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
import DialogHelpCard from "./DialogHelpCard.jsx";
import { Field, MoreMenu } from "./toolParts.jsx"; // TASKS.csv #5779
import { LAYER_META, lithoLabel, CODED_INTERVAL_KEYS } from "../lib/layers.js";
import { saveFile } from "../lib/desktop.js";
import { feetHolesNote, FEET_HOLES_FILE } from "../lib/metresBlock.js"; // TASKS.csv #5753
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786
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
  const [kept, setKept] = useState(null); // the text after 'Keep as a layer'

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
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(results.length, RESULT_ROW_H, { containerHeight: 900 });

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
    setKept(tr("Added the layer \"{name}\": {n} composites.", { name, n: rows.length.toLocaleString() })
      + (left > 0 ? " " + tr("{k} composite(s) with no {symbol} grade are in the table and the CSV, not in this layer.", { k: left.toLocaleString(), symbol }) : ""));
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

  // TASKS.csv #5779 — one window, as Matt approved: the choices in a row, the elements, what was left out, the counts, the rarely changed choices folded, then the table in all the
  // height there is. A change is worked out and shown at once.
  const cap = useCapAudit({ assays: compAssays, symbol, unit, unitLabel: unitL /* #2192: g/t beside the g/t field */, elementUnits, capValue: capStored, toShown: sh /* #3475 */, onSetCap: (v) => setCapStored(fromDisplay(Number(sh(v).toPrecision(4)), unit, shownUnit)) });
  const holesN = useMemo(() => new Set(compAssays.map((a) => a.hole_id)).size, [compAssays]);
  const others = symbols.filter((s) => s !== symbol), long = symbols.length - 1 > 16;
  const chip = (name, value) => <span className="ge-stat">{name} <b>{value}</b></span>;
  const count = (n) => fmtNum(n || 0), left = { color: "var(--color-warn-text)" };
  const changed = changedOf([["Min coverage (%)", minCoverage, 0.5], ["Short end piece", shortEnd, "keep"], ...(shortEnd !== "keep" ? [["when under (m)", minEnd, 1]] : []), ["Weight grades by", weightBy, "length"], ["Include QC samples", includeQAQC, false], ...(cap?.minPcts ? [["Cap percentiles of", cap.over, "mineralised"]] : [])]);
  const fineTune = (
    <AdvancedFold data-fine-tune="compositing" style={{ marginBottom: 0 }} changes={changed} summary={changed.length ? tr("Fine-tune…") : tr("Fine-tune… (coverage, short end piece, weighting, QC samples, metal at risk)")}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={row}>
          <Field label={tr("Min coverage (%)")} title={`${tr("Minimum fraction of a composite interval that must actually be covered by real assay data (vs. missing/lost core) for it to be reported.")} ${tr("50 is the tool's starting value")}` /* #3579 */}><NumberInput step="1" min="0" max="100" value={Math.round(minCoverage * 100)} onChange={(v) => setMinCoverage(Math.max(0, Math.min(100, v ?? 0)) / 100)} style={{ ...inp, width: 90 }} /></Field>
          <Field label={tr("Short end piece")} title={tr("The short piece at the end of a hole or domain interval: keep it, add it to the composite above, or leave it out.")}>
            <select value={shortEnd} onChange={(e) => setShortEnd(e.target.value)} style={{ ...inp, width: 190 }} aria-label={tr("Short end piece")}>
              <option value="keep">{tr("Keep")}</option>
              <option value="merge">{tr("Add to the composite above")}</option>
              <option value="drop">{tr("Drop")}</option>
            </select>
          </Field>
          {shortEnd !== "keep" && <Field label={tr("when under (m)")}><NumberInput min="0" value={minEnd} onChange={(v) => setMinEnd(Math.max(0, v ?? 0))} style={{ ...inp, width: 90 }} /></Field>}
          <Field label={tr("Weight grades by")} title={density ? `${tr("Average a composite's grade by metres, or by metres × each sample's density (the Specific gravity layer). A sample with no density takes the mean density of the others.")} ${densityReadingNote()}` : tr("Length × density needs a Specific gravity layer.")}>
            <select value={weightBy} onChange={(e) => setWeightBy(e.target.value)} style={{ ...inp, width: 150 }} aria-label={tr("Weight grades by")}>
              <option value="length">{tr("Length")}</option>
              <option value="density" disabled={!density}>{tr("Length × density")}</option>
            </select>
          </Field>
          <label style={{ display: "flex", alignItems: "center", gap: 6, paddingBottom: 7, cursor: "pointer" }} title={tr("Standards, blanks and duplicates (found by hole_id) are left out, so they cannot be composited into a resource-estimation input. Tick to include them.")}>
            <input type="checkbox" checked={includeQAQC} onChange={(e) => setIncludeQAQC(e.target.checked)} />{tr("Include QC samples")}</label>
        </div>
        {(cap?.percentiles || cap?.risk) && <div data-cap-choices="" style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", alignItems: "flex-start", border: "1px solid var(--color-border)", borderRadius: 6, padding: "7px 10px" }}>
          {cap.percentiles && <label style={{ display: "flex", gap: 10, alignItems: "center" }}>{tr("Cap percentiles of")}{cap.percentiles}</label>}
          {cap.risk && <div style={{ minWidth: 0, maxWidth: "100%", paddingTop: 5 }}>{cap.risk}</div>}
        </div>}
      </div>
    </AdvancedFold>
  );
  const heads = [
    [tr("Hole"), 1], [tr("From (m)")], [tr("To (m)")], [tr("Length (m)")],
    ...syms.flatMap((s) => [[`${s} (${s === symbol ? unitL : gradeUnitLabel(s, elementUnits[s] || "ppm")})`], [tr("{symbol} coverage", { symbol: s })]]),
    ...(density ? [[tr("Density (t/m³)"), 0, tr("The Specific gravity layer's density over the composite, length-weighted")]] : []), ...(domainKey ? [[domainMeta.label, 1]] : []),
  ];
  const pct = (c) => <td style={{ ...num, color: c != null && c < 0.99 ? "#c9863d" : "var(--color-text-strong)" }}>{c == null ? "—" : `${(c * 100).toFixed(0)} %`}</td>;
  const spacer = (h) => h > 0 && <tr style={{ height: h }}><td colSpan={heads.length} style={{ padding: 0, border: "none" }} /></tr>;
  const table = symbols.length === 0 ? <div style={{ padding: 8 }}>{tr("No assay elements loaded — import assays first.")}</div>
    : results.length === 0 ? <div style={{ padding: 8 }}>{tr("No composites meet these criteria — try a lower minimum coverage.")}</div> : null;
  const tableBox = (
    <div ref={scrollRef} onScroll={onScroll} data-composites="" style={{ flex: "1 1 auto", minHeight: 160, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      {table || <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-base)" }}>
        <thead><tr>{heads.map(([h, text, title], i) => <th key={i} title={title} style={{ ...th, textAlign: text ? "start" : "end" }}>{h}</th>)}</tr></thead>
        <tbody>
          {spacer(topPad)}
          {results.slice(startIndex, endIndex).map((r, i) => (
            <tr key={startIndex + i} style={{ borderBottom: "1px solid var(--color-hover-bg)", height: RESULT_ROW_H, boxSizing: "border-box" }}>
              <td style={td}>{r.hole_id}</td>
              <td style={num}>{r.from.toFixed(2)}</td>
              <td style={num}>{r.to.toFixed(2)}</td>
              <td style={num}>{r.length.toFixed(2)}</td>
              <td style={{ ...num, fontWeight: 600, color: "var(--color-text)" }}>{r.avgGrade == null ? "—" : fmt[symbol](sh(r.avgGrade))}</td>
              {pct(r.coverage)}
              {syms.slice(1).map((s) => { const v = r.values[s]; return <React.Fragment key={s}><td style={num}>{v ? fmt[s](v.grade) : "—"}</td>{pct(v ? v.coverage : null)}</React.Fragment>; })}
              {density && <td style={num}>{r.density == null ? "—" : fmtDensity(r.density)}</td>}
              {domainKey && <td style={td}>{r.domain != null ? domainLabel(r.domain) : "—"}</td>}
            </tr>
          ))}
          {spacer(bottomPad)}
        </tbody>
      </table>}
    </div>
  );
  const screen = () => (
    <div data-compositing="" style={{ flex: "1 1 100%", minWidth: 0, height: "100%", display: "flex", flexDirection: "column", gap: 10, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
      <div style={row}>
        <Field label={tr("Element")}><select value={symbol} onChange={(e) => { setSymbol(e.target.value); setCapStored(null); /* #5145 */ }} style={{ ...inp, width: 110 }}>
          {symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, elementUnits[s])})</option>)}
        </select></Field>
        <Field title={usual ? tr("{length}: the commonest sample length ({pct} % of the samples)", { length: lengthText(usual.length), pct: Math.round(usual.share * 100) }) : undefined /* #1801 */} label={<span>{tr("Length (m)")}{usual && Number(length) === usual.length && <span style={{ color: "var(--color-success-fg)" }}> {tr("suggested")}</span>}</span>}><NumberInput min="0.1" value={length} onChange={(v) => setLength(Math.max(0.1, v ?? 2))} style={{ ...inp, width: 90 }} aria-label={tr("Length (m)")} /></Field>
        <Field label={tr("Honour domain")} title={tr("No composite crosses a change in this layer's value, even if that makes it shorter.")}><select value={domainKey} onChange={(e) => setDomainKey(e.target.value)} style={{ ...inp, width: 170 }}>
          <option value="">{tr("— none —")}</option>
          {domainOptions.map((k) => <option key={k} value={k}>{tr(LAYER_META[k].label)}</option>)}
          {customDomains.map((d) => <option key={d.key} value={d.key}>{d.attribute || d.grouped ? attributeDomainLabel(d, tr) : d.label}</option>)}{/* #1678; attributes: #2504 */}
        </select></Field>
        <Field label={tr("High-grade cap ({unit})", { unit: unitL })} title={tr("Caps each raw sample at this grade before it is averaged.")}><NumberInput allowEmpty min="0" placeholder={tr("none")} value={capValue} onChange={(v) => setCapStored(v == null ? null : fromDisplay(v, unit, shownUnit))} style={{ ...inp, width: 110 }} /></Field>
        {cap && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", paddingBottom: 3 }}>{cap.buttons}</div>}
      </div>
      {symbols.length > 1 && <div style={{ display: "flex", flexWrap: "wrap", gap: 7, alignItems: "center" }} title={tr("On the same windows: one table with each element's grade and coverage.")}>
        <span style={{ color: "var(--color-text-muted)" }}>{tr("Also composite")}</span>
        {/* TASKS.csv #3745 — every element can be added: up to 16 others as chips, above that the chosen ones as chips and the rest in an 'Add an element' list */}
        {(symbols.length - 1 > 16 ? extraSyms.filter((s) => s !== symbol && symbols.includes(s)) : symbols.filter((s) => s !== symbol)).map((s) => <button key={s} data-btn-own="" type="button" className="gs-chip" aria-pressed={extraSyms.includes(s)} onClick={() => setExtraSyms((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))}>{s}</button>)}
        {long && (
          <select aria-label={tr("Add an element")} value="" onChange={(e) => { if (e.target.value) setExtraSyms((p) => (p.includes(e.target.value) ? p : [...p, e.target.value])); }} style={{ fontSize: "var(--font-size-sm)", padding: "3px 4px" }}>
            <option value="">{tr("Add an element… ({n} more)", { n: others.filter((s) => !extraSyms.includes(s)).length })}</option>
            {others.filter((s) => !extraSyms.includes(s)).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
      </div>}{/* #3567 */}
      {(dupInfo.exactDuplicates > 0 || dupInfo.conflictingIntervals > 0) && (
        <div data-doubles="" style={{ padding: "7px 10px", border: "1px solid var(--color-warn-border)", borderRadius: 6, background: "var(--color-warn-bg)", color: "var(--color-warn-text)" }}>
          {dupInfo.exactDuplicates > 0 && <div>{tr("{n} interval(s) imported twice count once; Data QC lists them.", { n: count(dupInfo.exactDuplicates) })}</div>}
          {dupInfo.conflictingIntervals > 0 && <div>{tr("{n} interval(s) with different results (a re-assay or a mislabelled sample) count once, at the mean (conflict_m in the CSV). Fix the source data.", { n: count(dupInfo.conflictingIntervals) })}</div>}
        </div>
      )}
      {cap?.line}
      {pxrfLeft > 0 && <div>{tr("{k} pXRF reading(s) left out: lab assays only.", { k: pxrfLeft })}</div>}{/* #1673 */}
      {/* TASKS.csv #3575 / #3562 / #3567 — what was left out or done to the composites, counted, in sight */}
      {results.length > 0 && (cs.perElement?.[symbol]?.underCovered || 0) > 0 && <div style={left}>{tr("{n} window(s) that held some {symbol} sample were left out for being under {pct} % covered.", { n: count(cs.perElement[symbol].underCovered), symbol, pct: Math.round(minCoverage * 100) })}</div>}
      {results.length > 0 && (cs.shortEndsDropped || 0) > 0 && <div style={left}>{tr("{n} short end piece(s) were dropped.", { n: count(cs.shortEndsDropped) })}</div>}
      {results.length > 0 && (cs.shortEndsMerged || 0) > 0 && <div>{tr("{n} short end piece(s) were added to the composite above.", { n: count(cs.shortEndsMerged) })}</div>}
      {weightedOn && <div>{tr("Grades weighted by length × density.")}</div>}
      {density && noDensityN > 0 && <div style={left}>{tr("{n} composite(s) have no density reading.", { n: count(noDensityN) })}</div>}
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", color: "var(--color-text)" }}>
        {chip(tr("Composites"), count(results.length))}
        {chip(tr("Holes"), count(holesN))}
        {chip(tr("Assay intervals"), count(compAssays.length))}
        {qaqcExcludedCount > 0 && chip(includeQAQC ? tr("QC samples included") : tr("QC samples left out"), count(qaqcExcludedCount))}
        {shortCount > 0 && <span className="ge-stat" title={shortEnd === "keep" ? tr("The last piece of a hole or domain interval: 'Short end piece' can add it to the composite above or drop it.") : tr("A piece that was not under {min} m, or a whole domain interval.", { min: minEnd })}>{tr("Shorter than {len} m", { len: length })} <b>{count(shortCount)}</b></span>}
      </div>
      {fineTune}
      {kept && <div role="status">{kept}</div>}
      {tableBox}
    </div>
  );
  const steps = [{
    key: "composites", label: tr("Downhole compositing"), render: screen,
    footer: <MoreMenu data-csv-options="" title={tr("Options")}><CsvStampToggle /></MoreMenu>, // TASKS.csv #3614
    secondary: { label: tr("Keep as a layer"), onClick: keepAsLayer, disabled: results.length === 0 || typeof setCustomLayers !== "function", title: tr("A numeric layer for StrixViewer, Estimation, Grade shell, Geochem X-Y and Statistics.") }, // #3567
    primary: { label: tr("Export composites (CSV)"), onClick: exportCSV, disabled: results.length === 0 },
  }];
  return <StepDialog title={tr("Downhole compositing")} width="min(1200px, 95vw)" panelStyle={{ height: "min(90vh, 900px)" }} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")}
    help={<DialogHelpCard page="downhole-compositing" lines={[
      tr("Takes every hole with lab assays, whatever is checked in StrixViewer."),
      tr("Composites start at each hole's first sampled depth."),
      tr(chips ? "Unsampled chips are left out of the average, not counted as zero." : "Unsampled core is left out of the average, not counted as zero."),
    ]} />} />;
}

const row = { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" };
const inp = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, height: 32, boxSizing: "border-box", padding: "4px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit", maxWidth: "100%" };
const th = { padding: "6px 8px", color: "var(--color-text-secondary)", fontWeight: 600, position: "sticky", top: 0, background: "var(--color-bg)", boxShadow: "inset 0 -1px 0 var(--color-border)", whiteSpace: "nowrap" };
const td = { padding: "3px 8px", color: "var(--color-text-strong)", whiteSpace: "nowrap" }, num = { ...td, textAlign: "end" };
