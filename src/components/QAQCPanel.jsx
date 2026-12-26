import React, { useMemo, useState } from "react";
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #2351
import { preferredElement } from "../lib/preferredElement.js"; // TASKS.csv #2351
import QcPairReview from "./QcPairReview.jsx"; // TASKS.csv #3549
import { useOxideTotals } from "./OxideTotalsTab.jsx"; // TASKS.csv #2506
import MethodPairsTab from "./MethodPairsTab.jsx"; // TASKS.csv #2629
import { majorOxides, MIN_MAJORS } from "../lib/oxideTotals.js"; // TASKS.csv #2506
import StepDialog from "./StepDialog.jsx";
import AdvancedFold from "./AdvancedFold.jsx";
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
import DialogHelpCard from "./DialogHelpCard.jsx";
import { saveFile } from "../lib/desktop.js";
import { methodPairs, labAssays } from "../lib/qaqc.js"; // TASKS.csv #2629; labAssays: #2354
import { nameMatchedQc /* #4115 */, classifyQAQCRow, excludedQAQCIds, standardGroups, standardSeries, blankRows, duplicatePairs, duplicateSummary, DUP_RPD_LIMITS, DUP_KIND_LABELS, suggestDetectionLimit, methodDetectionLimits /* #2732 */, methodBlankLimits /* #2772 */, orderForControlChart, DEFAULT_QAQC_PATTERNS } from "../lib/qaqc.js"; import { formatLimit, limitLooksConverted } from "../lib/qaqc.js";
import { stampLines, withStamp, stampEpsg } from "../lib/provenance.js"; // TASKS.csv #534 — stamped exports
import { version as APP_VERSION } from "../../package.json";
import { useStore } from "../lib/store.jsx"; // TASKS.csv #400 — certified values live in the project

// TASKS.csv #134 — lab QAQC dashboard (standards/blanks/duplicates), distinct from dataQC.js's
// geometric QC. See qaqc.js's header comment for the identification approach (hole_id naming
// convention, no external CRM certificate database) and its accepted first-pass limitations.
const TABS = ["standards", "blanks", "duplicates"];
const CHECK_LABEL = { standards: () => tr("Standards"), blanks: () => tr("Blanks"), duplicates: () => tr("Duplicates"), methods: () => tr("Method pairs"), pxrf: () => tr("pXRF vs lab"), totals: () => tr("Totals") };
import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { fontSizes } from "../lib/theme.js"; // TASKS.csv #385 — SVG font-size attributes on the type scale
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786
import { gradeUnitLabel, elementOptionLabel } from "../lib/geochem.js"; // elementOptionLabel: #2914 — // TASKS.csv #2192 — g/t for a precious metal stored in ppm (#1680)
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { qaqcStandardRows, qaqcBlankRows, qaqcDuplicateRows, qaqcTotalsRows, qaqcTotalsStamp /* #5846 */ } from "../lib/analysisExports.js"; // TASKS.csv #1083
import { pxrfVsLab, sampleTypesSeen } from "../lib/pxrfVsLab.js"; // TASKS.csv #1675
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926

export default function QAQCPanel({ assays, assayElements, onClose }) {
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const lead = useLeadCommodity(); // TASKS.csv #2351 — open on the lead commodity, not the first element in import order (Co on a uranium project)
  const [symbol, setSymbol] = useState(() => preferredElement(assayElements.map((e) => e.symbol), null, lead));
  const [check, setCheck] = useState("standards"); // TASKS.csv #5779 — the checks are buttons, in any order
  const [blankThreshold, setBlankThreshold] = useState(null); // TASKS.csv #2733 — no 0.1 pre-fill: a number in no unit that read as a rule; blanks are listed, not judged, until one is set
  const [selectedStdId, setSelectedStdId] = useState(null);
  const { crmCertificates = {}, setCrmCertificate, setAssayElements, project, setAssays, setProjectQcByName } = useStore() || {}; // #400; setAssays: #2506
  const majors = useMemo(() => majorOxides(assayElements), [assayElements]); // #2506 — the oxide-total check needs six majors
  const [dupMin, setDupMin] = useState(""); // #400 — ignore pairs whose mean is below this (~10x detection limit)
  const [reviewOpen, setReviewOpen] = useState(false), [reviewNote, setReviewNote] = useState(""); // #3549
  const [repeatedAsDup, setRepeatedAsDup] = useState(false); // #579 — same-interval second rows as duplicate pairs
  // TASKS.csv #534 — a detection limit PER ELEMENT, saved with the element list (assayElements[].detectionLimit, so the
  // project format does not change). The blank limit becomes a multiple of it (default 5x DL) and the duplicate pair
  // floor defaults to 10x DL; without a DL the old manual threshold applies. Units: the element's own.
  const unit = elementUnits[symbol] || "ppm";
  const unitL = gradeUnitLabel(symbol, unit); // #2192 — the label on screen (g/t for a precious metal in ppm, #1680); exports keep unit
  const dl = assayElements.find((e) => e.symbol === symbol)?.detectionLimit ?? null;
  const dlSuggestion = useMemo(() => suggestDetectionLimit(labAssays(assays), symbol), [assays, symbol]); // labAssays: #2354 — a pXRF reading is not the lab's limit
  const methodLimitsRead = useMemo(() => methodDetectionLimits(labAssays(assays), symbol), [assays, symbol]); // #2732 — one limit per joined method column
  // TASKS.csv #2881 (split from #2772) — a limit typed per method column (saved with the element, assayElements[].methodLimits = { [column]:
  // limit }, '' for the element's main column) wins over the one read from its '<' results, as the element's own typed limit does
  const typedByMethod = assayElements.find((e) => e.symbol === symbol)?.methodLimits || null;
  const methodLimits = useMemo(() => methodLimitsRead.map((m) => { const t = typedByMethod?.[m.method ?? ""]; return t > 0 ? { ...m, limit: t, typed: true, read: m.limit } : m; }), [methodLimitsRead, typedByMethod]);
  const setMethodLimit = (method, v) => setAssayElements?.((prev) => prev.map((e) => { if (e.symbol !== symbol) return e; const ml = { ...(e.methodLimits || {}) }; if (v > 0) ml[method ?? ""] = v; else delete ml[method ?? ""]; return { ...e, methodLimits: Object.keys(ml).length ? ml : undefined }; }));
  const setDetectionLimit = (v) => setAssayElements?.((prev) => prev.map((e) => (e.symbol === symbol ? { ...e, detectionLimit: v > 0 ? v : null } : e)));
  const [blankMult, setBlankMult] = useState(5);
  const blankLimit = dl ? blankMult * dl : blankThreshold;
  const pairFloor = dupMin !== "" ? Number(dupMin) || 0 : dl ? 10 * dl : 0;

  const counts = useMemo(() => {
    const c = { standard: 0, blank: 0, duplicate: 0, regular: 0 };
    assays.forEach((a) => { c[classifyQAQCRow(a)]++; }); // #400: the row (sample_type), not just the name
    return c;
  }, [assays]);

  const groups = useMemo(() => standardGroups(assays), [assays]);
  const excludedIds = useMemo(() => excludedQAQCIds(assays), [assays]); // TASKS.csv #400
  const nameOn = project?.qcByName !== false, nameHits = useMemo(() => nameMatchedQc(assays), [assays]); // TASKS.csv #4115 — rows with no sample-type mark whose NAME says QC, counted whether or not the rule is on
  const activeGroup = groups.find((g) => g.id === selectedStdId) || groups[0] || null;
  const cert = activeGroup ? crmCertificates[activeGroup.id]?.[symbol] : null;
  // #534 — chart in sample-id order (the order the lab received them) when every insertion has an id
  const ordered = useMemo(() => orderForControlChart(activeGroup?.rows || []), [activeGroup]);
  const series = useMemo(() => (activeGroup ? standardSeries(ordered.rows, symbol, elementUnits, cert) : { points: [], limits: null }), [activeGroup, ordered, symbol, elementUnits, cert]);

  // TASKS.csv #2772 — an element joined from method columns whose limits differ: each blank judged against blankMult x its own method's limit
  const methodsDiffer = methodLimitsRead.length > 1 && (new Set(methodLimitsRead.map((m) => m.limit)).size > 1 || !!typedByMethod); // #2881 — the read limits differ, or some are typed (the row stays while they are edited)
  const [perMethod, setPerMethod] = useState(false);
  const blankByMethod = useMemo(() => (methodsDiffer && perMethod ? methodBlankLimits(methodLimits, blankMult) : null), [methodsDiffer, perMethod, methodLimits, blankMult]);
  const blanks = useMemo(() => blankRows(assays, symbol, elementUnits, blankLimit, undefined, { methodLimits: blankByMethod }), [assays, symbol, elementUnits, blankLimit, blankByMethod]);
  const dups = useMemo(() => duplicatePairs(assays, symbol, elementUnits, undefined, { minMean: pairFloor, repeatedIntervals: repeatedAsDup }), [assays, symbol, elementUnits, pairFloor, repeatedAsDup]);
  const dupSummary = useMemo(() => duplicateSummary(dups, DUP_RPD_LIMITS), [dups]); // #534 — per duplicate type
  const dupLimit = (d) => DUP_RPD_LIMITS[d.kind] ?? DUP_RPD_LIMITS.unknown;

  // TASKS.csv #1675 — what sample types the file carries, and pXRF against the lab interval holding each reading
  const typesSeen = useMemo(() => sampleTypesSeen(assays), [assays]);
  const pxrf = useMemo(() => pxrfVsLab(assays, assayElements, elementUnits), [assays, assayElements, elementUnits]);
  const hasMethodValues = useMemo(() => assays.some((a) => a.methodValues), [assays]); // #2629 — a file with an element by two methods
  const methods = useMemo(() => (hasMethodValues ? methodPairs(assays, symbol) : []), [assays, symbol, hasMethodValues]);
  const tabs = [...TABS, ...(hasMethodValues ? ["methods"] : []), ...(pxrf.readings ? ["pxrf"] : []), ...(majors.length >= MIN_MAJORS ? ["totals"] : [])]; // totals: #2506; methods: #2629
  const tab = tabs.includes(check) ? check : tabs[0];
  const totals = useOxideTotals({ assays, majors, setAssays: setAssays || null, on: tab === "totals" }); // #2506
  const exportCount = tab === "totals" ? totals.out.length : tab === "methods" ? methods.reduce((t, m) => t + m.n, 0) : tab === "pxrf" ? pxrf.rows.length : tab === "standards" ? (activeGroup ? series.points.length : 0) : tab === "blanks" ? blanks.length : dups.length; // #617
  const exportCSV = () => {
    let rows, name;
    if (tab === "methods") { // #2629
      rows = methods.flatMap((m) => m.pairs.map((p) => ({ element: symbol, unit, method_column: m.header, against: m.base || symbol, hole_id: p.hole_id, from: p.from, to: p.to, sample_id: p.sample_id ?? "", element_value: p.v1, method_value: p.v2, rpd_pct: +p.rpd.toFixed(2) })));
      name = `qaqc_method_pairs_${symbol}.csv`;
    } else if (tab === "pxrf") { // #1675
      rows = pxrf.rows.map((r) => ({ element: r.symbol, unit: r.unit, lab_intervals: r.n, pxrf_readings_averaged: r.readings, pxrf_readings_below_lod: r.belowLod /* #2355 */, pearson_r: r.r == null ? "" : +r.r.toFixed(3), spearman_rho: r.rho == null ? "" : +r.rho.toFixed(3), median_pxrf_over_lab: r.medianRatio == null ? "" : +r.medianRatio.toFixed(3), mean_pxrf: +r.meanPxrf.toPrecision(4), mean_lab: +r.meanLab.toPrecision(4) }));
      name = "qaqc_pxrf_vs_lab.csv";
    } else if (tab === "totals") { // #5846 — the listed samples, all of them
      rows = qaqcTotalsRows(totals.out, totals.lo);
      name = "qaqc_oxide_totals.csv";
    } else if (tab === "standards" && activeGroup) {
      rows = qaqcStandardRows(series.points, activeGroup.id, symbol); // #1083 — rows in lib, tested
      name = `qaqc_standard_${activeGroup.id}_${symbol}.csv`;
    } else if (tab === "blanks") {
      rows = qaqcBlankRows(blanks, symbol, blankLimit);
      name = `qaqc_blanks_${symbol}.csv`;
    } else {
      rows = qaqcDuplicateRows(dups, DUP_KIND_LABELS, dupLimit);
      name = `qaqc_duplicates_${symbol}.csv`;
    }
    if (!rows || !rows.length) return;
    // TASKS.csv #534 — what these figures were judged against travels with them
    const stamp = stampLines({ tool: "QAQC", version: APP_VERSION, epsg: stampEpsg(project) /* #2195 */, params: tab === "totals" ? qaqcTotalsStamp({ ...totals, majors, excluded: totals.excludedN }) : [
      `Element: ${symbol} (${unit}) | detection limit: ${dl ? `${dl} ${unit}` : "not set"}`,
      tab === "standards" && activeGroup ? `Standard ${activeGroup.id}: ${!series.limits ? (series.points.some((x) => x.q) ? "not judged (under two exact results, no certificate values)" : "not judged (one reading, no certificate values)") : series.limits.certified ? `certified mean ${series.limits.mean} ± ${series.limits.sd} (1 SD, from the certificate)` : "no certificate values: self-referencing mean ± 2SD/3SD"} | order: ${ordered.bySampleId ? "sample id" : "import order (no sample ids)"}` : "",
      tab === "blanks" ? (blankByMethod ? `Blank limit per method column: ${blankMult} x each method's detection limit (${methodLimits.map((m) => `${m.method ?? "main column"} ${m.limit == null ? `none, ${blankLimit ?? "not judged"}` : `${m.limit} -> ${Number((blankMult * m.limit).toPrecision(6))}`} ${unit}`).join("; ")})` /* #2772 */ : `Blank limit: ${dl ? `${blankMult} x DL = ${blankLimit} ${unit}` : (blankThreshold == null ? "none set (no detection limit, no manual threshold): blanks not judged" : `${blankThreshold} ${unit} (manual; no detection limit set)`)}`) : "",
      tab === "duplicates" ? `RPD limits by duplicate type: field ${DUP_RPD_LIMITS.field}%, coarse reject ${DUP_RPD_LIMITS.coarse}%, pulp ${DUP_RPD_LIMITS.pulp}%, check assay ${DUP_RPD_LIMITS.check}%, type not stated ${DUP_RPD_LIMITS.unknown}% | pairs with a mean below ${pairFloor} ${unit} not counted` : "",
      nameOn ? `QC recognized from a sample-type column when present, else hole_id patterns (${nameHits.n} row(s) by name): ${Object.entries(DEFAULT_QAQC_PATTERNS || {}).map(([k, v]) => `${k} ${Array.isArray(v) ? v.join("/") : v}`).join("; ")}` : `QC recognized from the sample-type column only: the project turned off recognizing QC by sample name (${nameHits.n} row(s) named like QC are counted as samples)`, // #4115
    ] });
    saveFile({ suggestedName: name, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(rows), stamp) });
  };

  // TASKS.csv #5779 — one window, as Matt approved: the checks are buttons with their counts, the element and its detection limit stand on each of them, the key numbers are
  // chips, the result fills the height, and what is rarely changed is under Fine-tune (which says so when it differs from the usual). The gold button exports the check in view.
  const showN = (v) => fmtNum(v, { maximumFractionDigits: 4 });
  const digits = (sd) => Math.max(0, Math.min(6, sd > 0 ? 2 - Math.floor(Math.log10(sd)) : 4)); // a mean and its SD to the SD's three figures
  const chip = (name, value, bad = false, title) => <span key={name} className="ge-stat" title={title} style={bad ? red : undefined}>{name} <b>{value}</b></span>;
  const labLimit = dl != null && dlSuggestion.basis === "lt" && dlSuggestion.limit === dl && !limitLooksConverted(dl);
  const pick = (
    <>
      <Field label={tr("Element")}><select aria-label={tr("Element")} value={symbol} onChange={(e) => setSymbol(e.target.value)} style={{ ...sel, minWidth: 78, maxWidth: 180 }}>
        {assayElements.map((e) => <option key={e.symbol} value={e.symbol}>{elementOptionLabel(e.symbol, e.unit) /* #2914 */}</option>)}
      </select></Field>
      {/* TASKS.csv #534 — the element's detection limit, saved with the project */}
      <Field title={tr("The lab's lower limit; saved with the project.")} label={<span>{tr("Detection limit ({unit})", { unit: unitL })}{labLimit && <span style={tag}> {tr("the lab's")}</span>}</span>}>
        <NumberInput allowEmpty min={0} onChange={(v) => setDetectionLimit(v ?? 0)} value={dl ?? null} placeholder={tr("not set")} style={{ ...sel, width: 96 }} aria-label={tr("Detection limit")} />
      </Field>
      {dlSuggestion.limit != null && dlSuggestion.limit !== dl && (
        <button type="button" onClick={() => setDetectionLimit(dlSuggestion.limit)} className="gs-btn gs-btn--sm" style={{ whiteSpace: "normal", maxWidth: 330, textAlign: "start" }} title={dlSuggestion.basis === "lt" ? (limitLooksConverted(dlSuggestion.limit) /* #2503 */ ? tr("{n} result(s) are '<' at {limit}, converted at import; the lab's limit is the round figure in the source file", { n: dlSuggestion.n, limit: formatLimit(dlSuggestion.limit) }) : tr("The lab reported {n} result(s) as '<{limit}'", { n: dlSuggestion.n, limit: formatLimit(dlSuggestion.limit) })) : tr("No '<x' results: the lowest reported value (an upper bound on the limit)")}>
          {dlSuggestion.basis === "lt" ? (limitLooksConverted(dlSuggestion.limit) ? tr("Use <{limit} (the '<' results, converted at import)", { limit: formatLimit(dlSuggestion.limit) }) : tr("Use the lab's <{limit}", { limit: formatLimit(dlSuggestion.limit) })) : dlSuggestion.basis === "floor" ? (dlSuggestion.gap /* #3222 — a reading of the data, not a fact of the file */ ? tr("Use {limit}: {pct} % sit on {floor}, the lowest value; the next, {next}, is over twice it.", { limit: formatLimit(dlSuggestion.limit), floor: formatLimit(dlSuggestion.floor), next: formatLimit(dlSuggestion.next), pct: Math.round(dlSuggestion.share * 100) }) : tr("Use {limit}: {pct} % sit on {floor}, the lowest value, read as half a limit; next value {next}.", { limit: formatLimit(dlSuggestion.limit), floor: formatLimit(dlSuggestion.floor), next: dlSuggestion.next == null ? "—" : formatLimit(dlSuggestion.next), pct: Math.round(dlSuggestion.share * 100) })) : tr("Use the lowest value {limit}", { limit: formatLimit(dlSuggestion.limit) })}
        </button>
      )}
    </>
  );
  const limitNotes = (
    <>
      {(dlSuggestion.basis === "step" || dlSuggestion.basis === "low") && ( /* TASKS.csv #2913 */
        <div style={note}>
          {dlSuggestion.basis === "step"
            ? tr("{symbol} is reported to {step} {unit}, {n} zeros below it: a reporting step, not a limit.", { symbol, step: formatLimit(dlSuggestion.step), unit: unitL, n: dlSuggestion.zeros.toLocaleString() })
            : tr("The lowest {symbol}, {min} {unit}, is far above the {step} reporting step: a low sample, not a limit.", { symbol, min: formatLimit(dlSuggestion.min), unit: unitL, step: formatLimit(dlSuggestion.step) })}
        </div>
      )}
      {methodLimits.length > 1 && new Set(methodLimits.map((m) => m.limit)).size > 1 && ( /* TASKS.csv #2732 */
        <div style={warn}>{tr("{symbol} joins {n} method columns with different limits: {list}.", { symbol, n: methodLimits.length, list: methodLimits.map((m) => `${m.method ?? tr("main column")} (${m.n.toLocaleString()}): ${m.limit == null ? "—" : formatLimit(m.limit)}`).join("; ") })}</div>
      )}
    </>
  );
  const row = (more) => <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>{pick}{more}</div>;
  const chips = (list) => <div data-qc-chips="" style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>{list}</div>;
  const table = (heads, rows) => (
    <div data-qc-table="" style={{ flex: "1 1 auto", minHeight: 160, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <table style={{ borderCollapse: "separate", borderSpacing: 0, fontSize: "var(--font-size-sm)", width: "100%" }}><thead><tr>{heads}</tr></thead><tbody>{rows}</tbody></table>
    </div>
  );
  const depth = (v) => (v == null || v === "" ? "—" : v);

  const standardsView = () => {
    if (!groups.length) return <>{row()}{limitNotes}<div style={note}>{tr("No standards found.")}</div></>;
    const L = series.limits, seen = series.observed, bias = series.biasPct, far = Math.abs(bias) > 5, out2 = series.points.filter((p) => p.outside2sd).length, unsure = series.points.filter((p) => p.unresolved).length;
    const fig = (v, sd) => fmtNum(v, { minimumFractionDigits: digits(sd), maximumFractionDigits: digits(sd) });
    return (
      <>
        {row(<>
          <Field label={tr("Standard ({groups})", { groups: groups.length }) /* #2033 */}><select aria-label={tr("Standard")} value={activeGroup?.id || ""} onChange={(e) => setSelectedStdId(e.target.value)} style={{ ...sel, width: 170 }}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.id} ({g.rows.length})</option>)}
          </select></Field>
          {/* TASKS.csv #400 — certificate values, saved with the project */}
          {series.points.length > 0 && <CertInputs key={`${activeGroup.id}|${symbol}`} cert={cert} unit={unitL} onSave={(c) => setCrmCertificate?.(activeGroup.id, symbol, c)} />}
        </>)}
        {limitNotes}
        {!L ? (
          <div style={note}>{series.points.length ? (series.points.some((x) => x.q) ? tr("Under two exact results: needs certificate values.") : tr("One reading: needs certificate values.")) /* #4724 */ : tr("No {symbol} values found for this standard.", { symbol })}</div>
        ) : (
          <>
            {chips(<>
              {L.certified ? <>
                {chip(tr("Certified"), `${showN(L.mean)} ± ${showN(L.sd)} ${unitL}`)}
                {seen ? <>{chip("n", seen.n)}{chip(tr("Observed mean"), `${fig(seen.mean, seen.sd || L.sd)} ${unitL}`)}{chip("SD", fig(seen.sd, seen.sd || L.sd))}
                  {chip(tr("Bias"), `${bias >= 0 ? "+" : "−"}${Math.abs(bias).toFixed(1)} %${far ? tr(" (over ±5%)") : ""}`, far)}</> : <span>{tr("no exact result")}</span>}
              </> : <>{chip("n", L.n)}{chip(tr("Mean"), `${fig(L.mean, L.sd)} ${unitL}`)}{chip("SD", fig(L.sd, L.sd))}</>}
              {chip(tr("Outside 2SD"), out2, out2 > 0)}
              {series.strays > 0 && <span className="ge-stat" title={tr("More than 5 times off the median: another sample, not scatter.")}>{tr("{n} stray: not in mean or SD", { n: series.strays })}</span>}{/* TASKS.csv #4229 */}
              {unsure > 0 && <span className="ge-stat" style={{ color: "var(--color-warn-text)" }}>{tr("{n} can't be judged", { n: unsure })}</span>}
              <span style={{ color: "var(--color-text-muted)" }}>{L.certified ? tr("Limits from the certificate.") : tr("Limits from its own mean: no certificate.")}</span>
            </>)}
            <ControlChart points={series.points} limits={L} order={ordered.bySampleId ? tr("Sample-id order") : tr("Import order")} />
          </>
        )}
      </>
    );
  };

  const blanksView = () => {
    const judged = blanks.some((b) => (blankByMethod ? b.limit : blankLimit) != null), bad = blanks.filter((b) => b.flagged).length, unsure = blanks.filter((b) => b.unresolved).length, ids = blanks.some((b) => b.sample_id);
    return (
      <>
        {row(dl ? (
          <><Field label={tr("Limit (× detection)")}><NumberInput min={1} value={blankMult} onChange={(v) => setBlankMult(Math.max(1, v ?? 5))} style={{ ...sel, width: 70 }} aria-label={tr("Blank limit as a multiple of the detection limit")} /></Field>
            <span style={{ ...note, paddingBottom: 7 }}>= {Number((blankMult * dl).toPrecision(4))} {unitL}</span></>
        ) : (
          <Field label={tr("Contamination threshold ({unit})", { unit: unitL })}><NumberInput allowEmpty value={blankThreshold ?? null} placeholder={tr("none")} onChange={(v) => setBlankThreshold(v)} style={{ ...sel, width: 100 }} aria-label={tr("Contamination threshold ({unit})", { unit: unitL })} /></Field>
        ))}
        {limitNotes}
        {methodsDiffer && ( /* TASKS.csv #2772 */
          <label style={link}>
            <input type="checkbox" checked={perMethod} onChange={(e) => setPerMethod(e.target.checked)} />
            <span>{tr("Judge each blank against its own method's limit: {mult} × {list}", { mult: blankMult, list: methodLimits.map((m) => `${m.method ?? tr("main column")} ${m.limit == null ? "—" : formatLimit(m.limit)}`).join(", ") })}</span>
            {perMethod && !dl && <NumberInput min={1} value={blankMult} onChange={(v) => setBlankMult(Math.max(1, v ?? 5))} style={{ ...sel, width: 60 }} aria-label={tr("Blank limit as a multiple of the detection limit")} />}
          </label>
        )}
        {methodsDiffer && perMethod && ( /* TASKS.csv #2881 — each method column's limit, typed (saved with the element) or read from its '<' results */
          <div style={{ ...note, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginInlineStart: 22 }}>
            {methodLimits.map((m) => (
              <label key={m.method ?? ""} style={{ display: "flex", alignItems: "center", gap: 4 }} title={m.typed ? tr("Typed; read from the '<' results: {v}", { v: m.read == null ? "—" : formatLimit(m.read) }) : tr("Read from the '<' results; type the lab's own to replace it")}>
                {m.method ?? tr("main column")}
                <NumberInput allowEmpty min={0} onChange={(v) => setMethodLimit(m.method, v ?? 0)} value={m.typed ? m.limit : null} placeholder={m.limit == null ? tr("not set") : formatLimit(m.limit)} style={{ ...sel, width: 80 }} aria-label={tr("Detection limit of {method}", { method: m.method ?? tr("main column") })} />
              </label>
            ))}
          </div>
        )}
        {counts.blank > 0 && chips(<>
          {chip(tr("Blanks with {symbol}", { symbol }), blanks.length)}
          {judged && chip(tr("Contaminated"), bad, bad > 0)}
          {unsure > 0 && <span className="ge-stat" role="note" style={{ color: "var(--color-warn-text)" }}>{tr("{n} can't be judged", { n: unsure })}</span>}{/* #4718 */}
          {counts.blank > blanks.length && chip(tr("No {symbol} value", { symbol }), counts.blank - blanks.length)}
          {!dl && blankThreshold == null && !blankByMethod && blanks.length > 0 && <span style={{ color: "var(--color-warn-text)" }}>{tr("No threshold: {n} blank(s) listed, not judged.", { n: blanks.length, unit: unitL, symbol })}</span>}{/* #2733 */}
        </>)}
        {blanks.length === 0 ? <div style={note}>{tr("No {symbol} blanks.", { symbol })}</div> : table(
          <><th style={thL}>{tr("Hole ID")}</th>{ids && <th style={thL}>{tr("Sample ID")}</th>}<th style={th}>{tr("From (m)")}</th><th style={th}>{tr("To (m)")}</th><th style={th}>{symbol} ({unitL})</th>{blankByMethod && <th style={th}>{tr("Method")}</th>}<th style={th}>{tr("Limit ({unit})", { unit: unitL })}</th><th style={{ ...thL, width: "22%" }}>{tr("Flag")}</th></>,
          blanks.map((b, i) => { const lim = blankByMethod ? b.limit : blankLimit; return (
            <tr key={i} style={b.flagged ? { background: "var(--color-danger-bg-soft)" } : undefined}>
              <td style={tdL}>{b.hole_id}</td>{ids && <td style={tdL}>{b.sample_id ?? ""}</td>}<td style={td}>{depth(b.from)}</td><td style={td}>{depth(b.to)}</td>
              <td style={td}><bdi dir="ltr">{b.below ? `<${showN(2 * b.value)}` : b.above ? `>${showN(b.value)}` : showN(b.value)}</bdi></td>
              {blankByMethod && <td style={td}>{b.method ?? tr("main column")}</td>}<td style={td}>{lim == null ? "—" : formatLimit(lim)}</td>{/* #2772 */}
              <td style={b.flagged ? tdFlagL : tdL}>{lim == null ? "—" /* #2733 — not judged */ : b.flagged ? tr("⚠ contaminated") : b.unresolved ? tr("can't be judged") : tr("ok")}</td>
            </tr>); }))}
      </>
    );
  };

  const KIND_LIMIT = { field: () => tr("Field ≤ {pct} %", { pct: DUP_RPD_LIMITS.field }), coarse: () => tr("Coarse ≤ {pct} %", { pct: DUP_RPD_LIMITS.coarse }), pulp: () => tr("Pulp ≤ {pct} %", { pct: DUP_RPD_LIMITS.pulp }), check: () => tr("Check assay ≤ {pct} %", { pct: DUP_RPD_LIMITS.check }), unknown: () => tr("Type not stated ≤ {pct} %", { pct: DUP_RPD_LIMITS.unknown }) };
  const duplicatesView = () => {
    const S = dupSummary, seen = S.byKind || {}, fromRepeats = dups.filter((p) => p.how === "repeated interval").length, lacking = counts.duplicate - (dups.length - fromRepeats) - (dups.unmatched || 0);
    return (
      <>
        {row(<Field title={tr("RPD means little near the detection limit: pairs below this mean are greyed, not counted.")} label={<span>{tr("Ignore pairs below ({unit})", { unit: unitL })}<span style={tag}> {dl ? (dupMin === "" ? tr("10 × detection") : "") : tr("e.g. 10 × detection")}</span></span>}>
          <NumberInput allowEmpty min={0} value={dupMin !== "" ? dupMin : dl ? Number((10 * dl).toPrecision(4)) : null} placeholder={dl ? String(Number((10 * dl).toPrecision(4))) : "0"} onChange={(v) => setDupMin(v == null ? "" : String(v))} style={{ ...sel, width: 130 }} aria-label={tr("Minimum pair mean")} />
        </Field>)}
        {limitNotes}
        {dups.repeatedRows > 0 && ( /* TASKS.csv #3549 — QC links step 2: the repeated intervals of assays with no sample ids, suggested as duplicate pairs and marked only as the user confirms them */
          <div>
            {!reviewOpen && <button type="button" className="gs-btn gs-btn--sm" onClick={() => setReviewOpen(true)} title={tr("Marks ticked pairs' second rows as duplicates.")}>{tr("Review {n} repeated interval(s) and mark duplicates…", { n: fmtNum(dups.repeatedRows) })}</button>}
            {reviewOpen && <QcPairReview assays={assays} symbol={symbol} unit={unit} elementUnits={elementUnits} unitLabel={unitL} onClose={() => setReviewOpen(false)}
              onApply={(rows, marked) => { setAssays?.(rows); setReviewNote(tr("{n} pair(s) marked: each second row is now a field duplicate.", { n: fmtNum(marked) })); setReviewOpen(false); }} />}
          </div>
        )}
        {reviewNote && <div role="status" style={{ ...note, color: "var(--color-success-fg)" }}>{reviewNote}</div>}
        {(counts.duplicate > 0 || dups.length > 0) && chips(<>
          {chip(tr("Pairs"), dups.length)}
          {S.used > 0 ? chip(tr("Within limit"), tr("{within} of {used} ({pct} %)", { within: S.within, used: S.used, pct: S.pctWithin.toFixed(0) })) : dups.length > 0 && <span>{tr("No pairs above the limit")}</span>}
          {Object.keys(KIND_LIMIT).filter((k) => seen[k]).map((k) => chip(KIND_LIMIT[k](), `${seen[k].within}/${seen[k].used}`))}
          {S.below > 0 && chip(tr("Below the minimum"), S.below)}
          {S.over > 0 && chip(tr("Over range"), S.over)}
          {lacking > 0 && chip(tr("Without a {symbol} pair", { symbol }), lacking)}
          {dups.unmatched > 0 && <span className="ge-stat" role="note" style={{ color: "var(--color-warn-text)" }}>{tr("{n} duplicate(s) unpaired.", { n: dups.unmatched.toLocaleString() })}</span>}{/* #4716 */}
          <span style={{ color: "var(--color-text-muted)" }}>{["field", "coarse", "pulp", "unknown"].filter((k) => !seen[k]).map((k) => KIND_LIMIT[k]()).join(" · ")}</span>
        </>)}
        {dups.length === 0 ? <div style={note}>{tr("No duplicate pairs: each needs an original at its hole and interval.")}</div> : table(
          <><th style={thL}>{tr("Original")}</th><th style={thL}>{tr("Duplicate")}</th><th style={thL}>{tr("Type")}</th><th style={th}>{tr("Interval (m)")}</th><th style={th}>{tr("Original ({unit})", { unit: unitL })}</th><th style={th}>{tr("Duplicate ({unit})", { unit: unitL })}</th><th style={th}>{tr("RPD (%)")}</th></>,
          dups.map((d, i) => { const bad = d.rpd > dupLimit(d); return (
            <tr key={i} style={d.belowLimit || d.over ? { opacity: 0.45 } : bad ? { background: "var(--color-danger-bg-soft)" } : undefined} title={tr("paired by {how}{v}", { how: d.how, v: d.belowLimit ? tr("; below the limit, not counted") : "" })}>
              <td style={tdL}>{d.original_hole}</td><td style={tdL}>{d.duplicate_hole}</td><td style={tdL}>{d.kind === "unknown" ? tr("not stated") : tr(DUP_KIND_LABELS[d.kind])} (≤ {dupLimit(d)} %)</td>
              <td style={td}>{d.from == null && d.to == null ? "—" : <bdi dir="ltr">{depth(d.from)}–{depth(d.to)}</bdi>}</td>
              <td style={td}><bdi dir="ltr">{d.over1 ? ">" : ""}{showN(d.v1)}</bdi></td><td style={td}><bdi dir="ltr">{d.over2 ? ">" : ""}{showN(d.v2)}</bdi></td>
              <td style={bad ? tdFlag : td}>{bad ? "⚠ " : ""}{d.over ? "—" : d.rpd.toFixed(1)}</td>
            </tr>); }))}
      </>
    );
  };

  const pxrfView = () => ( /* TASKS.csv #1675 */
    <div style={note}>
      <div style={{ marginBottom: 6 }}>{tr("{p} of {n} pXRF reading(s) fall in a lab interval of their hole and are paired.", { p: pxrf.pairs, n: pxrf.readings })} {tr("Each lab interval counts once; readings below the detection limit are counted apart.")}</div>{/* #2355 */}
      {pxrf.rows.length ? (
        <table style={{ borderCollapse: "collapse", fontSize: "var(--font-size-sm)" }}>
          <thead><tr>{[tr("Element"), tr("Lab intervals"), tr("Readings"), tr("Below LOD"), tr("Spearman rank r"), tr("Pearson r"), tr("Median pXRF / lab"), tr("Mean pXRF"), tr("Mean lab")].map((h) => <th key={h} style={{ textAlign: "right", padding: "3px 8px", borderBottom: "1px solid var(--color-border)" }}>{h}</th>)}</tr></thead>
          <tbody>{pxrf.rows.map((r) => <tr key={r.symbol}>{[`${r.symbol} (${gradeUnitLabel(r.symbol, r.unit)})`, r.n, r.readings, r.belowLod, r.rho == null ? "—" : r.rho.toFixed(2), r.r == null ? "—" : r.r.toFixed(2), r.medianRatio == null ? "—" : r.medianRatio.toFixed(2), +r.meanPxrf.toPrecision(3), +r.meanLab.toPrecision(3)].map((v, i) => <td key={i} style={{ textAlign: "right", padding: "2px 8px", color: i === 4 /* the rank r, after the #2355 columns */ && r.rho != null && r.rho < 0.5 ? "var(--color-warn-text-strong)" : undefined }}>{v}</td>)}</tr>)}</tbody>
        </table>
      ) : <div>{tr("No element has 10 pairs with both values.")}</div>}
    </div>
  );

  const fills = (tab === "blanks" && blanks.length > 0) || (tab === "duplicates" && dups.length > 0); // a table takes the height there is
  // Fine-tune: what is rarely changed. Its closed line names what it holds, and what differs from the usual
  const qcRows = counts.standard + counts.blank + counts.duplicate, byName = nameHits.n > 0 && !!setProjectQcByName; // TASKS.csv #4115 — the name rule is a guess: the project can turn it off
  const holds = [tab === "duplicates" && tr("repeated intervals as pairs"), byName && tr("count QC by name"), qcRows > 0 && tr("QC ids left out"), tr("how QC samples are found")].filter(Boolean);
  const changed = [tab === "duplicates" && repeatedAsDup && tr("repeated intervals as pairs"), byName && !nameOn && tr("count QC by name")].filter(Boolean);
  const fineTune = (
    <AdvancedFold data-fine-tune="qaqc" style={{ marginBottom: 0 }} changes={changed} summary={changed.length ? tr("Fine-tune…") : tr("Fine-tune… ({list})", { list: holds.join(", ") })}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, ...(fills ? { maxHeight: 190, overflowY: "auto" } : {}) }}>
        {tab === "duplicates" && ( /* TASKS.csv #579 */
          <label style={link} title={tr("The first row is the original; identical rows are skipped.")}>
            <input type="checkbox" checked={repeatedAsDup} onChange={(e) => setRepeatedAsDup(e.target.checked)} />
            <span>{!repeatedAsDup && dups.repeatedRows > 0 ? tr("{n} repeated same-interval row(s): tick to read them as duplicate pairs", { n: dups.repeatedRows.toLocaleString() }) /* #3230 */ : tr("Repeated same-interval rows as duplicate pairs{v}", { v: repeatedAsDup ? tr(" — {n} pair(s) found{v}", { n: dups.filter((p) => p.how === "repeated interval").length, v: dups.identicalRepeats ? tr(", {identicalRepeats} double import(s) skipped", { identicalRepeats: dups.identicalRepeats }) : "" }) : "" })}</span>
          </label>
        )}
        {byName && (
          <label style={link} title={nameHits.ids.slice(0, 6).map((e) => e.id).join(", ")}>
            <input type="checkbox" checked={nameOn} onChange={(e) => setProjectQcByName(e.target.checked)} />
            {tr("Count QC by name: {n}", { n: nameHits.n.toLocaleString() })}
          </label>
        )}
        {qcRows > 0 && (
          <div style={note}>
            <b>{tr("QC ids left out of grades")}</b>
            {["standard", "blank", "duplicate"].map((c) => excludedIds[c].length > 0 && (
              <div key={c} style={{ marginTop: 3 }}>{CHECK_LABEL[`${c}s`]()}: {excludedIds[c].map((e) => (e.why === "name" ? tr("{id} ({n}, by name)", { id: e.id, n: e.rows }) : `${e.id} (${e.rows})`)).join(", ")}</div>
            ))}
            <div style={{ marginTop: 3 }}>{tr("A hole in the collars is never QC.")}</div>
          </div>
        )}
        <div style={note}><b>{tr("How QC samples are found")}</b><div>{tr("QC samples come from a sample-type column, else from hole names (\"std\", \"crm\", \"oreas\", \"blank\", \"blk\", \"dup\"); a hole in the collar table is never QC. A CRM-name column groups the standards. Duplicates pair by parent sample id, else by hole and interval, else by name.")}</div></div>{/* #3939 */}
      </div>
    </AdvancedFold>
  );

  const COUNT = { standards: counts.standard, blanks: counts.blank, duplicates: counts.duplicate };
  const EXPORT_LABEL = { standards: () => tr("Export standards (CSV)"), blanks: () => tr("Export blanks (CSV)"), duplicates: () => tr("Export duplicates (CSV)"), methods: () => tr("Export method pairs (CSV)"), pxrf: () => tr("Export pXRF vs lab (CSV)"), totals: () => tr("Export totals (CSV)") };
  const n = counts.regular.toLocaleString(); // TASKS.csv #4229: the inserts are counted beside it, not in it
  const screen = () => (
    <div data-qaqc="" style={{ flex: "1 1 100%", minWidth: 0, ...(fills ? { height: "100%" } : {}), display: "flex", flexDirection: "column", gap: 11, color: "var(--color-text)" }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <div role="group" aria-label={tr("QAQC")} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {tabs.map((k) => <button key={k} type="button" className="gs-btn" data-qc-check={k} aria-pressed={k === tab} onClick={() => setCheck(k)} style={{ padding: "5px 13px", ...(k === tab ? { background: "color-mix(in srgb, var(--color-accent) 10%, var(--color-bg))", borderColor: "var(--color-accent)", color: "var(--color-accent-dark)" } : { background: "var(--color-bg-subtle)", color: "var(--color-text-secondary)" }) }}>{CHECK_LABEL[k]()}{COUNT[k] != null && <b> {fmtNum(COUNT[k])}</b>}</button>)}
        </div>
        <span style={{ flex: "1 1 240px", textAlign: "end", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{typesSeen.length ? tr("{n} intervals · in the file: {list}", { n, list: typesSeen.map(([t, c]) => `${t} ${c.toLocaleString()}`).join(", ") }) : tr("{n} intervals", { n })}</span>{/* #1675 — 'no QC here' told from 'QC not recognised' */}
      </div>
      {tab === "standards" && standardsView()}
      {tab === "blanks" && blanksView()}
      {tab === "duplicates" && duplicatesView()}
      {tab === "methods" && <>{row()}{limitNotes}<MethodPairsTab methods={methods} symbol={symbol} unit={unitL} assays={assays} setAssays={setAssays || null} /></>}{/* #2629; swap: #2687 */}
      {tab === "pxrf" && pxrfView()}
      {tab === "totals" && totals.node}
      {fineTune}
    </div>
  );
  const steps = [{ key: tab, label: CHECK_LABEL[tab](), render: screen, primary: { label: EXPORT_LABEL[tab](), onClick: exportCSV, disabled: !exportCount }, ...(tab === "totals" ? { secondary: totals.action } : {}) }];
  return <StepDialog title={tr("QAQC")} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} width="min(1080px, 95vw)" panelStyle={fills ? { height: "min(90vh, 900px)" } : null} help={<DialogHelpCard page="qaqc" lines={[]} />} />;
}

// TASKS.csv #400 — the certificate's mean and 1 SD for this standard + element
function CertInputs({ cert, unit, onSave }) {
  const [mean, setMean] = useState(cert?.mean ?? "");
  const [sd, setSd] = useState(cert?.sd ?? "");
  const ok = mean !== "" && Number.isFinite(Number(mean)) && Number(sd) > 0;
  return (
    <>
      <Field label={tr("Certified mean ({unit})", { unit })}><NumberInput allowEmpty value={mean} placeholder={tr("not set")} onChange={(v) => setMean(v == null ? "" : String(v))} style={{ ...sel, width: 120 }} aria-label={tr("Certified mean")} /></Field>
      <Field label={tr("Certified 1 SD")}><NumberInput allowEmpty min={0} value={sd} placeholder={tr("not set")} onChange={(v) => setSd(v == null ? "" : String(v))} style={{ ...sel, width: 100 }} aria-label={tr("Certified standard deviation")} /></Field>
      <button type="button" disabled={!ok} onClick={() => onSave({ mean: Number(mean), sd: Number(sd) })} className="gs-btn">{tr("Use certificate")}</button>
      {cert && <button type="button" onClick={() => { setMean(""); setSd(""); onSave(null); }} className="gs-btn">{tr("Clear")}</button>}
    </>
  );
}

function ControlChart({ points, limits, order }) {
  const w = 1046, h = 340, padL = 16, padR = 118, padT = 14, padB = 26;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const at = (p) => (p.q ? p.bound : p.value); // a "<x" / ">x" result is drawn at its limit, hollow when it can't be judged
  const lo = Math.min(limits.lcl3, arrMin(points.map(at))), hi = Math.max(limits.ucl3, arrMax(points.map(at))), room = ((hi - lo) || 1) * 0.08;
  const vMin = lo - room, vMax = hi + room;
  const y = (v) => padT + plotH - ((v - vMin) / (vMax - vMin)) * plotH;
  const x = (i) => points.length > 1 ? padL + 18 + (i / (points.length - 1)) * (plotW - 36) : padL + plotW / 2;
  const places = Math.max(0, Math.min(6, limits.sd > 0 ? 1 - Math.floor(Math.log10(limits.sd)) : 4)); // the lines' values to the SD's second figure
  const band = (a, b, fill) => <rect x={padL} y={y(b)} width={plotW} height={Math.max(0, y(a) - y(b))} fill={fill} />;
  // each line's value at its end; when a stray squeezes them together the outer ones keep theirs only where there is room
  const gap2 = Math.abs(y(limits.mean) - y(limits.ucl2)), gap3 = Math.abs(y(limits.ucl2) - y(limits.ucl3)), gapM3 = Math.abs(y(limits.mean) - y(limits.ucl3));
  const show2 = gap2 >= 13 && gap3 >= 13, show3 = gapM3 >= 13;
  const line = (v, stroke, dash, name, shown) => (
    <g key={name}><line x1={padL} y1={y(v)} x2={w - padR} y2={y(v)} stroke={stroke} strokeWidth={dash ? 1 : 1.6} strokeDasharray={dash} />
      {shown && <text x={w - padR + 8} y={y(v) + 4} fontSize={fontSizes.base} fill="#55606e">{name} {fmtNum(v, { maximumFractionDigits: places })}</text>}</g>
  );
  return (
    <svg data-control-chart="" viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={tr("Control chart")} style={{ display: "block", direction: "ltr" }}>
      {band(limits.lcl3, limits.ucl3, "#fdeceb")}
      {band(limits.lcl2, limits.ucl2, "#f8ead8")}
      {line(limits.ucl3, "#d9534f", "3,3", "+3SD", show3)}{line(limits.ucl2, "#e2a63c", "5,3", "+2SD", show2)}{line(limits.mean, "#1e5a9c", undefined, tr("Mean"), true)}{line(limits.lcl2, "#e2a63c", "5,3", "−2SD", show2)}{line(limits.lcl3, "#d9534f", "3,3", "−3SD", show3)}
      {points.length > 1 && (
        <polyline fill="none" stroke="#55606e" strokeWidth="1" points={points.map((p) => `${x(p.i)},${y(at(p))}`).join(" ")} />
      )}
      {points.map((p) => (
        <circle key={p.i} cx={x(p.i)} cy={y(at(p))} r={4.5} fill={p.outside3sd ? "#d9534f" : p.outside2sd ? "#e2a63c" : p.unresolved ? "#ffffff" : "#4a9be0"} stroke={p.unresolved ? "#55606e" : "#ffffff"} strokeWidth="1"><title>{p.q ? `${p.q}${p.bound}` : fmtNum(p.value, { maximumFractionDigits: 4 })}</title></circle>
      ))}
      <text x={padL + plotW / 2} y={h - 7} fontSize={fontSizes.base} fill="#65717e" textAnchor="middle">{order}</text>
    </svg>
  );
}

const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, height: 32, boxSizing: "border-box", padding: "4px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
const warn = { ...note, color: "var(--color-warn-text)" };
const link = { display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
const red = { color: "var(--color-danger-fg)", fontWeight: 600 };
const tag = { color: "var(--color-success-fg)" };
const th = { position: "sticky", top: 0, background: "var(--color-bg)", padding: "5px 9px", color: "var(--color-text-secondary)", fontWeight: 600, textAlign: "end", borderBottom: "1px solid var(--color-border)", whiteSpace: "nowrap" };
const thL = { ...th, textAlign: "start" };
const td = { padding: "4px 9px", color: "var(--color-text)", textAlign: "end", borderBottom: "1px solid var(--color-border-subtle)", whiteSpace: "nowrap" };
const tdL = { ...td, textAlign: "start" };
const tdFlag = { ...td, ...red }, tdFlagL = { ...tdL, ...red };
