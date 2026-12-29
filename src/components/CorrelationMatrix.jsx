import React, { useEffect, useMemo, useRef, useState } from "react";
import { createCorrelationClient, correlationOffThread, inSlices /* #5437 */, buildColumns } from "../lib/correlationClient.js"; // TASKS.csv #3032; buildColumns: #3125
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #2351
import { valueIn, elementOptionLabel } from "../lib/geochem.js"; // elementOptionLabel: #2914
import { saveFile } from "../lib/desktop.js";
import { backdropProps } from "../lib/modalStyles.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #5779
import DialogHelpCard from "./DialogHelpCard.jsx";
import { Field, Range } from "./toolParts.jsx";
import { excludeQAQC, labAssays } from "../lib/qaqc.js"; // TASKS.csv #405
import { floorElements } from "../lib/floorShare.js"; // TASKS.csv #3748
import { correlationMatrix, belowDetectionRows, belowDetectionPairs, correlationCsvBasis /* #4922 */, MIN_DETECTED, MIN_DETECTED_SHARE, tooFewDetected /* #6021 */ } from "../lib/correlation.js"; // TASKS.csv #405, #1514; belowDetection*: #3232
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { correlationRows } from "../lib/analysisExports.js"; // TASKS.csv #1083
import { correlationDefaults, BULK_COMMODITIES } from "../lib/preferredElement.js"; // TASKS.csv #1678; BULK_COMMODITIES: #2908
import { isBelowDetection } from "../lib/assayFlags.js"; // TASKS.csv #2505

// TASKS.csv #21 — multi-element correlation matrix. Pearson r between every pair of selected
// elements, pairwise deletion for missing data (a row missing one of the pair just doesn't count
// toward THAT pair — it can still count toward other pairs where both values are present), which is
// the standard approach for a correlation matrix over messy real assay data rather than dropping any
// row missing ANY element (which would often gut the dataset down to almost nothing).
const METHOD_LABEL = { spearman: "Spearman rank", log: "Pearson on log10 values (values ≤ 0 left out)", pearson: "Pearson on raw values" };
const MANY = 14; // MANY: past this many elements the matrix scrolls in a tall window, its headings in sight
const signed = (r) => { const t = r.toFixed(2); return t === "-0.00" ? "0.00" : t.replace("-", "−"); };
const whole = new Intl.NumberFormat(); // #5437 — toLocaleString()'s text; 4,096 calls of that took 0.15 s

// Diverging red(-1) - white(0) - blue(+1) scale, a common convention for correlation heatmaps.
function cellColor(r) {
  if (r == null) return "#f4f5f7";
  const t = Math.max(-1, Math.min(1, r));
  if (t >= 0) {
    const g = Math.round(255 - t * 140), b = Math.round(255 - t * 60);
    return `rgb(${Math.round(255 - t * 70)},${g},${b})`;
  }
  const at = -t;
  const g = Math.round(255 - at * 140), rr = Math.round(255 - at * 40);
  return `rgb(${rr},${g},${Math.round(255 - at * 70)})`;
}

// TASKS.csv #1799 (review #1646, Kodiak) — surfaceSamples / surfaceElements: a soil program's Cu-Au-Mo-As correlation. The source
// switch is Grade stats' (#228); surface samples are one value each, with their QC already split off at import (Surface QAQC).
const COUNT_ROWS = 20000, MEDIAN_ROWS = 2000; // TASKS.csv #3174 — the rows the default ticks are ranked on
export default function CorrelationMatrix({ assays: assaysIn, assayElements: assayElementsIn, surfaceSamples = [], surfaceElements = [], onClose }) {
  // TASKS.csv #405 — QAQC inserts are never samples of the ground; Spearman by default.
  const [includeQAQC, setIncludeQAQC] = useState(false);
  const [method, setMethod] = useState("spearman");
  const [source, setSource] = useState(() => (!assayElementsIn.length && surfaceElements.length ? "surface" : "assays")); // #1799
  const surface = source === "surface";
  const allAssays = surface ? surfaceSamples : assaysIn, assayElements = surface ? surfaceElements : assayElementsIn;
  const labRows = useMemo(() => (surface ? allAssays : labAssays(allAssays)), [allAssays, surface]), pxrfLeft = allAssays.length - labRows.length; // #1673 — lab grades only
  // TASKS.csv #2904 (WA iron review) — 'Include QAQC inserts' recomputed all 351 pairs (11.3 s on 147,891 samples) on a project with no
  // inserts: excludeQAQC made a new array of the same rows, which reset the caches. With no inserts both states are the same array.
  const qcFree = useMemo(() => (surface ? labRows : excludeQAQC(labRows)), [labRows, surface]);
  const qaqcCount = labRows.length - qcFree.length;
  const assays = includeQAQC || surface || qaqcCount === 0 ? labRows : qcFree;
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const allSymbols = assayElements.map((e) => e.symbol);
  // TASKS.csv #2036 — a calculated element (CuEq, Li2O) is derived from the others: marked, and not ticked by default (as Isocon leaves it out, #1521)
  const calcSyms = new Set(assayElements.filter((e) => e.calculated).map((e) => e.symbol));
  const measuredOf = (syms) => syms.filter((s) => !calcSyms.has(s));
  // Default to the first 12 loaded elements — a full 60+-element suite renders as an unreadable wall
  // of tiny cells; the checklist below lets the user swap in whichever subset they actually care about.
  // TASKS.csv #2351 — the lead commodity and the best-covered elements first (counted on the rows shown), the fixed suite only breaking ties
  const lead = useLeadCommodity();
  // TASKS.csv #3174 (split from #3032) — on open, the coverage count read every row for every element (about 1 s at 147,000 samples x 27
  // elements under load) and the bulk tie-break medians 5,000 rows each: both only rank the elements ticked first, so they read an evenly
  // spread sample (COUNT_ROWS, MEDIAN_ROWS), every row of a smaller table
  const countsOf = (rows, syms) => { const c = {}; for (const s of syms) c[s] = 0; const n = (rows || []).length, step = Math.max(1, Math.floor(n / COUNT_ROWS)); for (let i = 0; i < n; i += step) { const v = rows[i]?.values; if (!v) continue; for (const s of syms) if (v[s] != null && v[s] !== "") c[s]++; } return c; };
  // TASKS.csv #2908 — a bulk commodity's project (Fe, Mn, Al) ticks the majors after the lead: ties broken by the median grade (ppm of the
  // element), read from at most 5,000 evenly spread rows so a 150,000-sample table pays little for it
  const mediansOf = (rows, syms, units) => {
    const step = Math.max(1, Math.floor((rows || []).length / MEDIAN_ROWS)), out = {}; // #3174: was 5,000
    for (const s of syms) {
      const v = [];
      for (let i = 0; i < (rows || []).length; i += step) { const x = valueIn(rows[i], s, "ppm", units); if (x != null && Number.isFinite(x)) v.push(x); }
      v.sort((a, b) => a - b);
      if (v.length) out[s] = v[Math.floor(v.length / 2)];
    }
    return out;
  };
  const defaultsFor = (rows, syms, units = elementUnits) => correlationDefaults(measuredOf(syms), 12, { lead, counts: countsOf(rows, syms), ...(BULK_COMMODITIES.has(lead) ? { medians: mediansOf(rows, syms, units) } : {}) }); // measuredOf: #2036
  const [selected, setSelected] = useState(() => new Set(defaultsFor(assays, allSymbols))); // #1678 — the commodity first; #2351 — from the data
  const pickSource = (next) => { setSource(next); const nextEls = next === "surface" ? surfaceElements : assayElementsIn, els = nextEls.map((e) => e.symbol); setSelected(new Set(defaultsFor(next === "surface" ? surfaceSamples : excludeQAQC(labAssays(assaysIn)), els, Object.fromEntries(nextEls.map((e) => [e.symbol, e.unit]))))); }; // units: #2908 // #1799
  const toggle = (sym) => setSelected((p) => { const n = new Set(p); n.has(sym) ? n.delete(sym) : n.add(sym); return n; });

  // TASKS.csv #1514 — a memo, not a new array per render (it made every re-render recompute the whole matrix); columns and
  // pairs are cached while the rows stay the same, so a tick computes the new element's row only (see correlationMatrix)
  const symbols = useMemo(() => allSymbols.filter((s) => selected.has(s)), [assayElements, selected]);
  // TASKS.csv #2505 (review #2486) — Li-Sn 0.61 on all pairs was mostly 'both below detection in the host rock' (0.07 on the 10,174 detected
  // pairs): 'detected pairs only' leaves a below-detection value out of every pair, and each cell says how many of its pairs have both detected (#6021)
  const [detectedOnly, setDetectedOnly] = useState(false);
  const caches = useMemo(() => ({ cols: {}, lt: {}, pairs: new Map() }), [assays, elementUnits, detectedOnly]);
  const ensureCols = () => symbols.forEach((s) => {
    if (!caches.lt[s]) caches.lt[s] = Uint8Array.from(assays, (a) => (isBelowDetection(a, s) ? 1 : 0));
    if (!caches.cols[s]) caches.cols[s] = assays.map((a, i) => (detectedOnly && caches.lt[s][i] ? null : valueIn(a, s, "ppm", elementUnits)));
  });
  // TASKS.csv #3032 (split from #2904) — a large matrix is computed in a worker (27 elements on 147,891 samples froze the window about 2 s): the
  // table keeps the last answer, says how far the new one is, and the export waits for it. #5437 — large by what the choice still costs, not rows alone
  const big = useMemo(() => correlationOffThread(assays.length, symbols, method, caches), [assays, symbols, method, caches]);
  const syncMatrix = useMemo(() => {
    if (big) return null;
    ensureCols();
    return correlationMatrix(caches.cols, symbols, method, caches.pairs);
  }, [symbols, caches, method, detectedOnly, big]); // ensureCols reads symbols / caches / assays
  const clientRef = useRef(null);
  useEffect(() => () => clientRef.current?.terminate(), []);
  const [asyncMatrix, setAsyncMatrix] = useState(null); // { caches, key, m }
  const [progress, setProgress] = useState(null); // { done, total } while the worker computes
  const matrixKey = `${method}|${symbols.join(",")}`;
  useEffect(() => {
    if (!big || symbols.length < 2) { setProgress(null); return undefined; }
    // TASKS.csv #3125 — the columns in slices (lib buildColumns), not ensureCols' one blocking pass, then the worker
    let stopped = false, req = null;
    setProgress({ done: 0, total: (symbols.length * (symbols.length + 1)) / 2 });
    buildColumns({ rows: assays, symbols, cols: caches.cols, lt: caches.lt, valueOf: (a, s) => valueIn(a, s, "ppm", elementUnits), ltOf: isBelowDetection, detectedOnly, cancelled: () => stopped }).then((done) => {
      if (!done || stopped) return;
      if (!clientRef.current) clientRef.current = createCorrelationClient();
      req = clientRef.current.compute({ epoch: caches, cols: caches.cols, symbols, method, cache: caches.pairs, onProgress: setProgress });
      req.promise.then((m) => { setAsyncMatrix({ caches, key: matrixKey, m }); setProgress(null); }, (err) => { if (!err?.cancelled) setProgress(null); }); // #5172 — a cancelled request is not the newest one's end
    }, () => setProgress(null));
    return () => { stopped = true; req?.cancel(); };
  }, [big, matrixKey, caches]); // buildColumns reads symbols / caches / assays / detectedOnly (caches follow assays, units and detectedOnly)
  const matrix = big ? (asyncMatrix && asyncMatrix.caches === caches && asyncMatrix.key === matrixKey ? asyncMatrix.m : null) : syncMatrix;
  // while a new answer is on its way, the cells the last one holds (same rows and method) are shown; the others read '…'
  const last = useRef(null); // #5437 — from either route
  useEffect(() => { if (matrix) last.current = { caches, method, m: matrix }; }, [matrix, caches, method]);
  const shown = matrix || (last.current && last.current.caches === caches && last.current.method === method ? last.current.m : null);
  // pairs where both values are present and at least one is below detection (0 when detected pairs only)
  // TASKS.csv #3232 — each cell read every row (66 cells x 147,000 rows: about 270 ms on the table's first render, with no value below
  // detection at all): each element's below-detection rows are listed once, and a pair reads only those. Nothing is cached for a pair
  // whose columns are not built yet (it was cached as 0)
  const ltRows = (s) => {
    const key = `ltrows|${s}`, L = caches.lt[s];
    let r = caches.pairs.get(key);
    if (r || !L) return r || [];
    r = belowDetectionRows(L);
    caches.pairs.set(key, r);
    return r;
  };
  const ltKey = (a, b) => `ltpair|${method}|${a < b ? a : b}|${a < b ? b : a}`; // #4921 — the pairs counted are the method's
  const ltPairs = (a, b) => caches.pairs.get(ltKey(a, b)) || 0;
  const countLt = (a, b) => belowDetectionPairs(caches.cols[a], caches.cols[b], caches.lt[a], ltRows(a), ltRows(b), method);
  // TASKS.csv #5437 — counted in slices once the matrix is there (64 elements, a third of 20,000 rows flagged: half a second inside the render)
  const [counted, setCounted] = useState(null);
  useEffect(() => {
    if (!matrix) return undefined;
    let stopped = false;
    const todo = symbols.flatMap((a, i) => symbols.slice(i + 1).filter((b) => !caches.pairs.has(ltKey(a, b)) && caches.lt[a] && caches.lt[b]).map((b) => [a, b]));
    if (todo.length) inSlices(todo.length, (i) => { const [a, b] = todo[i]; caches.pairs.set(ltKey(a, b), countLt(a, b)); }, () => stopped).then((done) => { if (done) setCounted({}); });
    return () => { stopped = true; };
  }, [matrix, caches]); // the matrix is this choice's: symbols and method follow it
  const anyLt = useMemo(() => symbols.some((s) => caches.lt[s]?.some((x) => x)), [symbols, caches, matrix]);
  // TASKS.csv #3748 — the file's half-limit floor, read as Grade statistics reads it: an element mostly on one value gives coefficients about the detection limit
  // TASKS.csv #5437 — each element read once per set of rows, in slices (every tick read all of them again: 1.4 s for 64 elements on 20,000 rows)
  const floors = useMemo(() => new Map(), [assays, elementUnits]);
  const [floorsRead, setFloorsRead] = useState(null);
  useEffect(() => {
    let stopped = false;
    const todo = symbols.filter((s) => !floors.has(s));
    inSlices(todo.length, (i) => floors.set(todo[i], floorElements(assays, [todo[i]], elementUnits)[0] || null), () => stopped).then((done) => { if (done) setFloorsRead({ floors }); });
    return () => { stopped = true; };
  }, [symbols, floors]);
  const onFloor = useMemo(() => (floorsRead?.floors === floors ? symbols.map((s) => floors.get(s)).filter(Boolean).sort((a, b) => b.share - a.share) : []), [floorsRead, floors, symbols]);

  // TASKS.csv #4194 (9) — "199 surface samples" over a matrix of 194 that have a result: the samples counted are those holding a result for at least one of the elements shown
  const surfaceWithResults = useMemo(() => (surface ? assays.filter((a) => symbols.some((s) => a.values?.[s] != null)).length : assays.length), [surface, assays, symbols]);
  // TASKS.csv #5437 — the cells are made again only when they change (64 elements are 4,096 of them, drawn anew at every progress step)
  const matrixTable = useMemo(() => (
    <div data-correlation-matrix="" style={{ flex: "1 1 0", minWidth: 0, minHeight: 0, overflow: "auto" }}>
      <table style={{ borderCollapse: "separate", borderSpacing: 1, tableLayout: "fixed", width: "100%", minWidth: 48 + symbols.length * 40, fontSize: symbols.length > 16 ? "var(--font-size-sm)" : "var(--font-size-base)" }}>
        <thead>
          <tr>
            <th style={cornerCell} />
            {symbols.map((s) => <th key={s} style={headCell}>{s}</th>)}
          </tr>
        </thead>
        <tbody>
          {symbols.map((a) => (
            <tr key={a}>
              <th style={rowHead}>{a}</th>
              {symbols.map((b) => {
                const cellV = shown?.[a]?.[b];
                if (!cellV) return <td key={b} style={{ ...cell, color: "var(--color-text-muted)" }}>…</td>; // #3032 — not computed yet
                const { r, n } = cellV;
                const k = a === b ? 0 : ltPairs(a, b), thin = tooFewDetected(n, n - k); // #6021
                return (
                  <td key={b} title={tr("{a} vs {b}: r = {v} (n = {n} pairs{v2})", { a, b, v: r == null ? "n/a" : r.toFixed(3), n, v2: (k ? tr(", both detected in {k}", { k: whole.format(n - k) }) : "") /* #2505, #6021 */ + (thin ? tr(", too few to trust") : "") })} style={{ ...cell, background: thin ? cellColor(null) : cellColor(r), color: thin ? "var(--color-text-faint)" : cell.color }}>
                    {r == null ? "—" : <bdi dir="ltr">{signed(r)}</bdi>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ), [symbols, shown, counted, caches, method]);
  const exportCSV = () => {
    const { rows, nRows, detectedRows } = correlationRows(symbols, matrix, countLt); // #1083 — rows in lib, tested; countLt: #6021
    // TASKS.csv #405 — the file says what it is: method, QAQC handling, pairwise n.
    const basis = correlationCsvBasis({ surface, methodLabel: METHOD_LABEL[method], samples: surfaceWithResults, includeQAQC, qaqcCount, intervals: assays.length, detectedOnly }); // #1799; #4922 — and the below-detection policy
    saveFile({ suggestedName: "correlation_matrix.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: `${basis}${symbols.some((s) => calcSyms.has(s)) ? `\n# Calculated, not measured: ${symbols.filter((s) => calcSyms.has(s)).join(", ")}` /* #2036 */ : ""}\n${toExportCsv(rows)}\n\n${toExportCsv(nRows)}\n\n${toExportCsv(detectedRows)}` });
  };

  // TASKS.csv #5779 — one window, as Matt approved: the counts as chips, the matrix as wide as the window, its colour key beside it, and a "?" of its own
  const pairsN = useMemo(() => { // the fewest and the most intervals behind a value of the matrix
    let lo = Infinity, hi = -Infinity;
    if (shown) symbols.forEach((a, i) => symbols.slice(i + 1).forEach((b) => { const n = shown[a]?.[b]?.n; if (n == null) return; if (n < lo) lo = n; if (n > hi) hi = n; }));
    return hi < lo ? null : [lo, hi];
  }, [shown, symbols]);
  const chip = (name, value) => <span className="ge-stat">{name} <b>{value}</b></span>;
  const many = symbols.length > MANY;
  const tick = { display: "flex", alignItems: "center", gap: 6, paddingBottom: 7 };
  const screen = () => (
    <div data-correlation="" style={{ flex: "1 1 100%", minWidth: 0, ...(many ? { height: "100%" } : {}), display: "flex", flexDirection: "column", gap: 11, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
      <div style={{ display: "flex", gap: "8px 12px", alignItems: "flex-end", flexWrap: "wrap" }}>
        {assayElementsIn.length > 0 && surfaceElements.length > 0 && <Field label={tr("Data source")}><select value={source} onChange={(e) => pickSource(e.target.value)} style={sel}><option value="assays">{tr("Drillhole assays")}</option><option value="surface">{tr("Surface samples")}</option></select></Field>}{/* #1799 */}
        <Field label={tr("Method")}><select value={method} onChange={(e) => setMethod(e.target.value)} style={{ ...sel, minWidth: 190 }}>
          <option value="spearman">{tr("Spearman rank")}</option>
          <option value="log">{tr("Pearson, log10 values")}</option>
          <option value="pearson">{tr("Pearson, raw values")}</option>
        </select></Field>
        {(anyLt || detectedOnly) && <label style={tick} title={tr("Leave '<' values out: two results below detection say little about the rock")}>
          <input type="checkbox" checked={detectedOnly} onChange={(e) => setDetectedOnly(e.target.checked)} />{tr("Detected pairs only")}
        </label>}{/* #2505 */}
        {!surface && <label style={tick}><input type="checkbox" checked={includeQAQC} onChange={(e) => setIncludeQAQC(e.target.checked)} />{tr("Include QC samples")}</label>}
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginInlineStart: "auto", color: "var(--color-text)" }}>
          {surface ? chip(tr("Surface samples"), fmtNum(surfaceWithResults)) : chip(tr("Intervals"), fmtNum(assays.length))}
          {!surface && qaqcCount > 0 && chip(includeQAQC ? tr("QC samples included") : tr("QC samples left out"), fmtNum(qaqcCount))}
          {pairsN && chip(tr("With both elements"), pairsN[0] === pairsN[1] ? fmtNum(pairsN[0]) : <Range from={fmtNum(pairsN[0])} to={fmtNum(pairsN[1])} />)}
          {chip(tr("Elements"), tr("{n} of {all}", { n: symbols.length, all: allSymbols.length }))}
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: 7, ...(allSymbols.length > 30 ? { maxHeight: 124, overflowY: "auto" } : {}) }}>
          {allSymbols.map((s) => (
            <button key={s} data-btn-own="" type="button" className="gs-chip" aria-pressed={selected.has(s)} onClick={() => toggle(s)}>
              {elementOptionLabel(s, elementUnits[s]) /* #2914 */}{calcSyms.has(s) && <span title={tr("Calculated, not measured: correlates with its own elements by construction.")} style={{ marginInlineStart: 4, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("calc.")}</span>}{/* #2036 */}
            </button>
          ))}
        </div>
        {/* #2508 — one click instead of 30 ticks */}
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <button type="button" onClick={() => setSelected(new Set(allSymbols))} className="gs-btn gs-btn--sm">{tr("All")}</button>
          <button type="button" onClick={() => setSelected(new Set())} className="gs-btn gs-btn--sm">{tr("None")}</button>
          <button type="button" onClick={() => setSelected(new Set(defaultsFor(assays, allSymbols)))} className="gs-btn gs-btn--sm" title={tr("Commodity and alteration elements first, up to 12")}>{tr("Suggested suite")}</button>
        </div>
      </div>
      {onFloor.length > 0 && <div role="note" style={{ color: "var(--color-warn-text)" }}>{tr("On the detection floor: {list}. Their coefficients are about the detection limit, not the rock.", { list: onFloor.slice(0, 8).map((f) => `${f.symbol} ${Math.round(f.share * 100)} %`).join(", ") + (onFloor.length > 8 ? ", …" : "") })}</div>}{/* #3748 */}
      {!surface && pxrfLeft > 0 && <div>{tr("{k} pXRF reading(s) left out: lab assays only.", { k: pxrfLeft })}</div>}{/* #1673 */}
      {symbols.length < 2 ? <div>{tr("Select at least 2 elements.")}</div> : (
        <div style={{ display: "flex", gap: 18, ...(many ? { flex: "1 1 auto", minHeight: 160 } : {}) }}>
          {matrixTable}
          <div aria-hidden="true" data-correlation-key="" style={{ flex: "none", width: 74, height: 300, maxHeight: "calc(100% - 30px)", marginTop: 30, display: "flex", gap: 8 }}>
            <div style={{ width: 16, borderRadius: 3, background: `linear-gradient(${[1, 0.5, 0, -0.5, -1].map(cellColor).join(",")})` }} />
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>{["1", "0.5", "0", "−0.5", "−1"].map((v) => <bdi key={v} dir="ltr">{v}</bdi>)}</div>
          </div>
        </div>
      )}
      {progress && <div role="status">{tr("Computing the correlations: {done} of {total} pairs…", { done: progress.done, total: progress.total })}</div>}{/* #3032 */}
      <div style={{ color: "var(--color-text-muted)" }}>{!surface && <>{tr("Only intervals with both elements count.")} </>}{tr("Grey: both detected in under {n}, or {p} %.", { n: MIN_DETECTED, p: MIN_DETECTED_SHARE * 100 })}{method === "log" && <> {tr("Values ≤ 0 are left out.")}</>}</div>
    </div>
  );
  const steps = [{ key: "correlation", label: tr("Correlation"), render: screen, primary: { label: tr("Export matrix (CSV)"), onClick: exportCSV, disabled: symbols.length < 2 || !matrix } }];
  return <StepDialog title={tr("Correlation")} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} width="min(1000px, 95vw)" panelStyle={many ? { height: "min(90vh, 900px)" } : null} overlayProps={backdropProps(onClose)}
    help={<DialogHelpCard lines={[tr("Near 1: both rise together. Near −1: one rises, the other falls. Near 0: no trend."), tr("Spearman uses ranks, so a few high values do not decide it. Pearson fits a straight line."), tr("It shows a pattern, not a cause.")]} />} />;
}

const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, height: 32, boxSizing: "border-box", padding: "4px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const cornerCell = { width: 48, background: "var(--color-bg)", position: "sticky", top: 0, insetInlineStart: 0, zIndex: 2 };
const headCell = { padding: "4px 2px", color: "var(--color-text-secondary)", fontWeight: 600, textAlign: "center", background: "var(--color-bg)", position: "sticky", top: 0, zIndex: 1 };
const rowHead = { padding: "2px 8px", color: "var(--color-text-secondary)", fontWeight: 600, textAlign: "end", background: "var(--color-bg)", position: "sticky", insetInlineStart: 0 };
// cellColor() only ever produces light/pastel backgrounds (its darkest channel value stays well above
// 100), including a near-white "#f4f5f7" fallback for r == null — white text was illegible against
// all of these, most acutely the null/near-zero-correlation cells. Dark text reads fine across the
// whole range since nothing cellColor returns is actually dark.
const cell = { height: 26, padding: "1px 2px", textAlign: "center", color: "var(--color-text)" };
