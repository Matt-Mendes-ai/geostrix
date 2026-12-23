import React, { useEffect, useMemo, useRef, useState } from "react";
import { createCorrelationClient, correlationOffThread, inSlices /* #5437 */, buildColumns } from "../lib/correlationClient.js"; // TASKS.csv #3032; buildColumns: #3125
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #2351
import { X, Download } from "./icons.js";
import { valueIn, elementOptionLabel } from "../lib/geochem.js"; // elementOptionLabel: #2914
import { saveFile } from "../lib/desktop.js";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { overlay, backdropProps } from "../lib/modalStyles.js";
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { excludeQAQC, labAssays } from "../lib/qaqc.js"; // TASKS.csv #405
import { floorElements } from "../lib/floorShare.js"; // TASKS.csv #3748
import { correlationMatrix, belowDetectionRows, belowDetectionPairs, correlationCsvBasis /* #4922 */ } from "../lib/correlation.js"; // TASKS.csv #405, #1514; belowDetection*: #3232
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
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
const MIN_PAIRS = 10;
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
  useEscapeKey(onClose); // TASKS.csv #238
  useFocusTrap(); // TASKS.csv #238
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
  // pairs): 'detected pairs only' leaves a below-detection value out of every pair, and each cell says how many of its pairs hold one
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
  // TASKS.csv #5437 — counted in slices once the matrix is there (64 elements, a third of 20,000 rows flagged: half a second inside the render)
  const [counted, setCounted] = useState(null);
  useEffect(() => {
    if (!matrix) return undefined;
    let stopped = false;
    const todo = symbols.flatMap((a, i) => symbols.slice(i + 1).filter((b) => !caches.pairs.has(ltKey(a, b)) && caches.lt[a] && caches.lt[b]).map((b) => [a, b]));
    if (todo.length) inSlices(todo.length, (i) => { const [a, b] = todo[i]; caches.pairs.set(ltKey(a, b), belowDetectionPairs(caches.cols[a], caches.cols[b], caches.lt[a], ltRows(a), ltRows(b), method)); }, () => stopped).then((done) => { if (done) setCounted({}); });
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
    <div style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: "var(--font-size-sm)" }}>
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
                if (!cellV) return <td key={b} style={{ padding: "4px 6px", textAlign: "center", color: "var(--color-text-muted)" }}>…</td>; // #3032 — not computed yet
                const { r, n } = cellV;
                const thin = n < MIN_PAIRS, k = a === b ? 0 : ltPairs(a, b);
                return (
                  <td key={b} title={tr("{a} vs {b}: r = {v} (n = {n} pairs{v2})", { a, b, v: r == null ? "n/a" : r.toFixed(3), n, v2: (thin ? tr(", too few to trust") : "") + (k ? tr(", {k} of them with a below-detection value", { k: whole.format(k) }) : "") /* #2505 */ })} style={{ ...cell, background: thin ? cellColor(null) : cellColor(r), color: thin ? "var(--color-text-faint)" : cell.color }}>
                    {r == null ? "—" : r.toFixed(2)}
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
    const { rows, nRows } = correlationRows(symbols, matrix); // #1083 — rows in lib, tested
    // TASKS.csv #405 — the file says what it is: method, QAQC handling, pairwise n.
    const basis = correlationCsvBasis({ surface, methodLabel: METHOD_LABEL[method], samples: surfaceWithResults, includeQAQC, qaqcCount, intervals: assays.length, detectedOnly }); // #1799; #4922 — and the below-detection policy
    saveFile({ suggestedName: "correlation_matrix.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: `${basis}${symbols.some((s) => calcSyms.has(s)) ? `\n# Calculated, not measured: ${symbols.filter((s) => calcSyms.has(s)).join(", ")}` /* #2036 */ : ""}\n${toExportCsv(rows)}\n\n${toExportCsv(nRows)}` });
  };

  return (
    <div style={overlay} {...backdropProps(onClose)}>
      <div style={panel} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div style={header}>
          <div>
            <div style={{ fontSize: "var(--font-size-lg)", color: "var(--color-accent-dark)", fontWeight: 600 }}>{tr("Multi-element correlation matrix")}</div>
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 2 }}>{surface ? tr("{v}, pairwise deletion — {n} surface samples. Cells with fewer than {MIN_PAIRS} pairs are greyed.", { v: tr(METHOD_LABEL[method]), n: surfaceWithResults, MIN_PAIRS }) : tr("{v}, pairwise deletion — {assays} intervals{v2}. Cells with fewer than {MIN_PAIRS} pairs are greyed.", { v: tr(METHOD_LABEL[method]), assays: assays.length, v2: includeQAQC ? tr(" (QAQC inserts included)") : qaqcCount ? tr(", {qaqcCount} QAQC rows excluded", { qaqcCount }) : "", MIN_PAIRS })}</div>
            {onFloor.length > 0 && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginTop: 2 }}>{tr("On the detection floor: {list}. Their coefficients are about the detection limit, not the rock.", { list: onFloor.slice(0, 8).map((f) => `${f.symbol} ${Math.round(f.share * 100)} %`).join(", ") + (onFloor.length > 8 ? ", …" : "") })}</div>}{/* #3748 */}
            {!surface && pxrfLeft > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 2 }}>{tr("{n} pXRF reading(s) left out: the grades here come from lab assays only.", { n: pxrfLeft })}</div>}{/* #1673 */}
          </div>
          <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} />
        </div>

        <div style={{ padding: 16, overflow: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>
            {assayElementsIn.length > 0 && surfaceElements.length > 0 && <label style={{ display: "flex", alignItems: "center", gap: 6 }}>{tr("Data source")}<select value={source} onChange={(e) => pickSource(e.target.value)} style={{ fontSize: "var(--font-size-base)" }}><option value="assays">{tr("Drillhole assays")}</option><option value="surface">{tr("Surface samples")}</option></select></label>}{/* #1799 */}
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>{tr("Method")}<select value={method} onChange={(e) => setMethod(e.target.value)} style={{ fontSize: "var(--font-size-base)" }}>
                <option value="spearman">{tr("Spearman rank (default)")}</option>
                <option value="log">{tr("Pearson, log10 values")}</option>
                <option value="pearson">{tr("Pearson, raw values")}</option>
              </select>
            </label>
            {(anyLt || detectedOnly) && <label style={{ display: "flex", alignItems: "center", gap: 6 }} title={tr("Leave a below-detection value ('<') out of every pair: a correlation on 'both below detection' says little about the rock")}>
              <input type="checkbox" checked={detectedOnly} onChange={(e) => setDetectedOnly(e.target.checked)} />{" "}{tr("Detected pairs only")}
            </label>}{/* #2505 */}
            {!surface && <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input type="checkbox" checked={includeQAQC} onChange={(e) => setIncludeQAQC(e.target.checked)} />{" "}{tr("Include QAQC inserts{v}", { v: qaqcCount ? ` (${qaqcCount})` : "" })}
            </label>}
          </div>
          <div>
            <div style={{ ...label, display: "flex", alignItems: "center", gap: 8 }}>{tr("Elements ({symbols} of {allSymbols} selected)", { symbols: symbols.length, allSymbols: allSymbols.length })}
              {/* #2508 — one click instead of 30 ticks */}
              <button type="button" onClick={() => setSelected(new Set(allSymbols))} className="gs-btn gs-btn--sm">{tr("All")}</button>
              <button type="button" onClick={() => setSelected(new Set())} className="gs-btn gs-btn--sm">{tr("None")}</button>
              <button type="button" onClick={() => setSelected(new Set(defaultsFor(assays, allSymbols)))} className="gs-btn gs-btn--sm" title={tr("The commodity and alteration elements first, up to 12")}>{tr("Suggested suite")}</button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {allSymbols.map((s) => (
                <label key={s} style={{ display: "flex", alignItems: "center", gap: 4, padding: "3px 8px", borderRadius: 5, background: selected.has(s) ? "var(--color-success-bg)" : "var(--color-bg-subtle)", border: `1px solid ${selected.has(s) ? "var(--color-success-border)" : "var(--color-border)"}`, fontSize: "var(--font-size-base)", color: selected.has(s) ? "var(--color-success-text)" : "var(--color-text-secondary)", cursor: "pointer" }}>
                  <input type="checkbox" checked={selected.has(s)} onChange={() => toggle(s)} style={{ display: "none" }} />
                  {elementOptionLabel(s, elementUnits[s]) /* #2914 */}{calcSyms.has(s) && <span title={tr("Calculated, not measured: correlates with its own elements by construction.")} style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("calc.")}</span>}{/* #2036 */}
                </label>
              ))}
            </div>
          </div>

          {symbols.length < 2 ? (
            <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", padding: 8 }}>{tr("Select at least 2 elements to compute a correlation matrix.")}</div>
          ) : (
            matrixTable
          )}

          {progress && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Computing the correlations: {done} of {total} pairs…", { done: progress.done, total: progress.total })}</div>}{/* #3032 */}
          <button onClick={exportCSV} disabled={symbols.length < 2 || !matrix} className="gs-btn gs-btn--primary" style={{ alignSelf: "flex-start" }}>
            <Download size={14} />{" "}{tr("Export matrix (CSV)")}</button>
        </div>

        <div style={{ display: "flex", gap: 8, padding: "12px 16px", borderTop: "1px solid var(--color-border)" }}>
          <button onClick={onClose} className="gs-btn" style={{ flex: 1 }}>{tr("Close")}</button>
        </div>
      </div>
    </div>
  );
}

const panel = { width: "min(820px, 95vw)", maxHeight: "88vh", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden" };
const header = { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid var(--color-border)" };
const label = { fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)", marginBottom: 8 };
const cornerCell = { width: 40, background: "var(--color-bg)" };
const headCell = { padding: "4px 6px", color: "var(--color-text-secondary)", fontWeight: 500, textAlign: "center", background: "var(--color-bg)", position: "sticky", top: 0 };
const rowHead = { padding: "4px 8px", color: "var(--color-text-secondary)", fontWeight: 500, textAlign: "right", background: "var(--color-bg)", position: "sticky", left: 0 };
// cellColor() only ever produces light/pastel backgrounds (its darkest channel value stays well above
// 100), including a near-white "#f4f5f7" fallback for r == null — white text was illegible against
// all of these, most acutely the null/near-zero-correlation cells. Dark text reads fine across the
// whole range since nothing cellColor returns is actually dark.
const cell = { width: 34, height: 24, textAlign: "center", color: "var(--color-text)", fontFamily: "'Exo 2', system-ui, sans-serif", fontWeight: 600 };
