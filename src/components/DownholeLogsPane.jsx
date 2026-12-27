// TASKS.csv #1425 / #1708 — the Geophysics tab's downhole logs: mag susc, SG, RQD, recovery or a numeric custom field by a logged
// code (box plot) and against an assay element (scatter, Spearman). The same sources Estimation and Grade shell take (#1741).
import React, { useMemo } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3586 — g/t for Au / Ag / Pt / Pd stored in ppm
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Activity } from "./icons.js";
import { numericSourceChoices, sourceAssays, sourceLabel } from "../lib/numericSources.js";
import { domainLayerChoices, foldDomainRows } from "../lib/domainLayers.js"; // foldDomainRows: TASKS.csv #2790
import { LAYER_META } from "../lib/layers.js";
import { groupLogByCode, rankLogGroups, shortenCode, shortCodes /* #3442 */, codeTable, ratioComparable, assayIndex, logVsAssayIndexed, logVsModel, NOT_LOGGED, strideSample, SCATTER_MAX, allAboveZero, countAtOrBelowZero, sig3, orderLogSources, logScaleFor, withEvaluatedLogs /* #3813 */, logMenu, logMenuKeyOf /* #4133 */ } from "../lib/downholeLogs.js"; // logVsModel: #1595; strideSample: #2331; logScaleSuits...: #2558; groupLogByCode / rankLogGroups: #2948
import { BoxPlots } from "./GradeStatistics.jsx";
import { smallSel } from "../lib/sidebarStyles.js";
import { Field, MoreMenu, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import { box, menuItem, num } from "../modules/viewer/panes/paneParts.jsx";
import { t as tr, fmtNum } from "../lib/i18n.js";
import { fitLabel } from "../lib/fitLabel.js";
import { useKeptState, scopeOf } from "../lib/keptState.js"; // TASKS.csv #2394 — the choices survive the pane closing (per project)
import { useStore } from "../lib/store.jsx";
import { codeTableCells, codeTableCsv, codeTableText } from "../lib/codeTableCsv.js"; // TASKS.csv #3289
import { saveFile } from "../lib/desktop.js"; // #3289
import { logHoleChoices, holesForChoice, filterLogData } from "../lib/logHoleFilter.js"; // TASKS.csv #3132
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #2967 — the opening element: the project's lead commodity (#2908)
import { useDeferredMemo, DEFER_ROWS } from "../lib/useDeferredMemo.js"; // TASKS.csv #2948
import { logUnitChoices } from "../lib/logUnits.js"; // TASKS.csv #2952
import { quantileSorted } from "../lib/arrayStats.js"; // TASKS.csv #2953 — the whiskers
import { implausibleReadings } from "../lib/logUnits.js"; // TASKS.csv #2953
import { someWhere, rowSome } from "../lib/layerColumns.js"; // TASKS.csv #3140 — a log layer may be held as columns
import { rowsRefOf } from "../lib/tableFields.js"; // TASKS.csv #3140 step 2
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { newCustomLayerId } from "../lib/customLayerId.js"; // TASKS.csv #5777

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const row = { display: "flex", alignItems: "center", gap: 6, justifyContent: "space-between", fontSize: "var(--font-size-sm)", marginBottom: 6 };

const drawnOf = (drawn, pts) => tr("{k} of {n} pairs drawn (one in every {s}, and the extremes); the statistics use all of them.", { k: fmtNum(drawn.points.length), n: fmtNum(pts.length), s: drawn.step });
// xs / ys (TASKS.csv #3078): the pairs as two typed columns (the log against an element), read in place; pairs: [[x, y]] (against a model)
function Scatter({ pairs = null, xs = null, ys = null, xLabel, yLabel, logX, logY, fit = null }) { // fit: TASKS.csv #2954 — the log = a + b x element line, drawn on linear axes
  // TASKS.csv #3900 T2 — the 10 px floor: this plot is drawn in the side panel at about 0.85 of its 300 units (256 px at the default width), so its
  // text is 12 units (10.2 px); the left margin widens for the longer tick labels
  const w = 300, h = 194, pl = 56, pb = 30, pr = 8, pt = 8;
  const fx = logX ? (v) => Math.log10(v) : (v) => v, fy = logY ? (v) => Math.log10(v) : (v) => v;
  // TASKS.csv #2948 — the points, their box and the drawn subset are kept while the pairs and axes stay (0.4 s at 480,000 pairs, paid again on
  // every change of the pane, the ranking included)
  const { pts, drawn, x0, x1, y0, y1 } = useMemo(() => {
    if (xs) { // #3078 — the points kept by the axes as indices, and only the drawn ones (every n-th and the four extremes, as strideSample) made
      const keep = new Int32Array(xs.length);
      let m = 0, a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, ia0 = 0, ia1 = 0, ib0 = 0, ib1 = 0;
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i], y = ys[i];
        if ((logX && !(x > 0)) || (logY && !(y > 0))) continue;
        const X = fx(x), Y = fy(y);
        if (X < a0) { a0 = X; ia0 = m; } if (X > a1) { a1 = X; ia1 = m; } if (Y < b0) { b0 = Y; ib0 = m; } if (Y > b1) { b1 = Y; ib1 = m; }
        keep[m++] = i;
      }
      const step = m > SCATTER_MAX ? Math.ceil(m / SCATTER_MAX) : 1, chosen = new Set();
      for (let j = 0; j < m; j += step) chosen.add(j);
      if (step > 1) [ia0, ia1, ib0, ib1].forEach((j) => chosen.add(j));
      const points = [...chosen].sort((a, b) => a - b).map((j) => [fx(xs[keep[j]]), fy(ys[keep[j]])]);
      return { pts: { length: m }, drawn: { points, step }, x0: a0, x1: a1, y0: b0, y1: b1 };
    }
    const p = pairs.filter(([x, y]) => (!logX || x > 0) && (!logY || y > 0)).map(([x, y]) => [fx(x), fy(y)]);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of p) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; }
    return { pts: p, drawn: strideSample(p), x0: a0, x1: a1, y0: b0, y1: b1 }; // #2331 — a few thousand drawn, the axes and statistics from every pair
  }, [pairs, xs, ys, logX, logY]);
  if (pts.length < 3) return <div style={note}>{tr("Too few readings above zero for a log-scale plot.")}</div>;
  const sx = (x) => pl + ((x - x0) / ((x1 - x0) || 1)) * (w - pl - pr), sy = (y) => h - pb - ((y - y0) / ((y1 - y0) || 1)) * (h - pb - pt);
  const lab = (v, log) => fmtNum((log ? 10 ** v : v), { maximumSignificantDigits: log ? 2 : 3 }); // #2558 — 0.000457, not 0
  return (
    <div title={drawn.step > 1 ? drawnOf(drawn, pts) : undefined}>
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={tr("{y} against {x}", { x: xLabel, y: yLabel })} style={{ display: "block", background: "#fff", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <line x1={pl} y1={pt} x2={pl} y2={h - pb} stroke="#94a1b0" /><line x1={pl} y1={h - pb} x2={w - pr} y2={h - pb} stroke="#94a1b0" />
      {drawn.points.map(([x, y], i) => <circle key={i} cx={sx(x)} cy={sy(y)} r="2" fill="#2f6db5" fillOpacity="0.55" />)}
      {fit && !logX && !logY && (() => { // #2954 — x = a + b y across the plotted element range, cut to the plotted log range
        const ends = [y0, y1].map((y) => [fit.a + fit.b * y, y]).map(([x, y]) => (x < x0 && fit.b ? [x0, (x0 - fit.a) / fit.b] : x > x1 && fit.b ? [x1, (x1 - fit.a) / fit.b] : [x, y]));
        return <line x1={sx(ends[0][0])} y1={sy(ends[0][1])} x2={sx(ends[1][0])} y2={sy(ends[1][1])} stroke="#c0392b" strokeWidth="1.5" />;
      })()}
      <text x={pl} y={h - pb + 13} fontSize="12" fill="#55606e">{lab(x0, logX)}</text>
      <text x={w - pr} y={h - pb + 13} fontSize="12" fill="#55606e" textAnchor="end">{lab(x1, logX)}</text>
      <text x={(pl + w - pr) / 2} y={h - 3} fontSize="12" fill="#55606e" textAnchor="middle"><title>{xLabel}</title>{fitLabel(xLabel, w - 24 - (logX ? 70 : 0), 12)}{logX ? ` (${tr("log scale")})` : ""}</text>
      <text x={pl - 3} y={h - pb} fontSize="12" fill="#55606e" textAnchor="end">{lab(y0, logY)}</text>
      <text x={pl - 3} y={pt + 11} fontSize="12" fill="#55606e" textAnchor="end">{lab(y1, logY)}</text>
      <text x={12} y={(pt + h - pb) / 2} fontSize="12" fill="#55606e" textAnchor="middle" transform={`rotate(-90 12 ${(pt + h - pb) / 2})`}><title>{yLabel}</title>{fitLabel(yLabel, h - pb - (logY ? 70 : 0), 12)}{logY ? ` (${tr("log scale")})` : ""}</text>
    </svg>
    </div>
  );
}

// TASKS.csv #2951 (review #2876, WA iron) — every code's figures, not the top 8 of a sentence where codes of 9 bins led and the strands that
// carry the tonnage were never printed: n, mean (a binned log's bins weighed by their readings), median, P10, P90, sortable by any column,
// the codes under the minimum count greyed and listed last, and a Copy (tab-separated, with the unit, for a spreadsheet)
const fig = (v) => (Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "");
function sortCodeRows(rows, order, minCount, sortBy) {
  const rank = new Map(order.map((k, i) => [k, i]));
  return [...rows].sort((a, b) => {
    const ra = a.n < minCount, rb = b.n < minCount;
    if (ra !== rb) return ra ? 1 : -1;
    if (sortBy === "rank") return (rank.get(a.key) ?? 1e9) - (rank.get(b.key) ?? 1e9);
    if (sortBy === "key") return String(a.key).localeCompare(String(b.key), undefined, { numeric: true });
    return (b[sortBy] ?? -Infinity) - (a[sortBy] ?? -Infinity);
  });
}
function CodeTable({ rows, minCount, unit, binned, sortBy, setSortBy }) {
  const cols = [["key", tr("Code")], ["n", "n", binned ? tr("Bins") : tr("Readings")], ["median", tr("Median")], ["mean", tr("Mean")], ["p10", "P10"], ["p90", "P90"]];
  const th = { textAlign: "right", fontWeight: 600, padding: "3px 2px", cursor: "pointer", whiteSpace: "nowrap", position: "sticky", top: 0, background: "var(--color-bg)" };
  const short = shortCodes(rows.map((r) => codeLabel(r.key)), 18); // #3442 — two long codes never read the same
  return (
    <div style={{ maxHeight: "max(180px, calc(100vh - 506px))", overflow: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-xs)" }} aria-label={tr("Figures per code")}>
        <thead><tr>{cols.map(([k, label, whole]) => <th key={k} style={{ ...th, textAlign: k === "key" ? "left" : "right" }} onClick={() => setSortBy(sortBy === k ? "rank" : k)} aria-sort={sortBy === k ? "descending" : "none"} aria-label={whole} title={`${whole ? `${whole}. ` : ""}${tr("Sort by this column (again: back to the box plot's order)")}${unit && k !== "key" && k !== "n" ? ` ${tr("Values in {u}.", { u: unit })}` : ""}`}>{label}{sortBy === k ? " ▾" : ""}</th>)}</tr></thead>
        <tbody>{rows.map((r, ri) => (
          <tr key={String(r.key)} style={{ color: r.n < minCount ? "var(--color-text-muted)" : "inherit", opacity: r.n < minCount ? 0.7 : 1 }}>
            <td style={{ padding: "2px 2px", borderTop: "1px solid var(--color-border-subtle)" }} title={codeLabel(r.key)}>{short[ri]}</td>
            <td style={{ padding: "2px 2px", whiteSpace: "nowrap", borderTop: "1px solid var(--color-border-subtle)", textAlign: "right" }} title={binned ? tr("{n} readings", { n: fmtNum(r.readings) }) : undefined}>{fmtNum(r.n)}</td>
            {["median", "mean", "p10", "p90"].map((k) => <td key={k} style={{ padding: "2px 2px", whiteSpace: "nowrap", borderTop: "1px solid var(--color-border-subtle)", textAlign: "right" }}>{fig(r[k])}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
// figures two to a row, the name before its number: [name, value, note, level, tooltip]
const Numbers = ({ rows }) => <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 5 }}>{rows.filter(Boolean).map(([name, value, , level, tip]) => <div key={name} title={tip} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", columnGap: 4, padding: "3px 5px", border: "1px solid var(--color-border)", borderRadius: 7, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>{name}<b style={{ fontSize: "var(--font-size-base)", color: level === "some" ? "var(--color-warn-text)" : "var(--color-text)" }}>{value}</b></div>)}</div>;
const pick = { ...box, padding: "6px 3px 6px 6px" };
const Chip = ({ warn = false, title, children }) => <span className="ge-stat" title={title} style={{ padding: "2px 8px", fontSize: "var(--font-size-xs)", ...(warn ? { color: "var(--color-warn-text)", borderColor: "var(--color-warn-border)", background: "var(--color-warn-bg)" } : { color: "var(--color-text-secondary)" }) }}>{children}</span>;

// TASKS.csv #2952 (review #2876, WA iron) — a log layer's unit could not be stated anywhere: Density_Best, Gamma_Best and Suscep_Best stayed "in
// the layer's own units" here, on the axes and in the 3D legend. Typed here (the usual ones offered for the kind of log its name says), it is
// the layer's unit (customLayers[].unit), which every label already follows (#2396). Uncontrolled: set on Enter or leaving the box.
function LogUnitField({ layer, onSet }) {
  const choices = logUnitChoices(layer?.name);
  const listId = `logunits-${layer?.id}`;
  const commit = (e) => { const v = e.currentTarget.value.trim(); if (v !== String(layer?.unit || "")) onSet(v); };
  return (
    <label style={{ ...row, justifyContent: "flex-start", gap: 6 }}>{tr("Unit")}
      <input key={`${layer?.id}:${layer?.unit || ""}`} defaultValue={layer?.unit || ""} list={listId} placeholder={tr("not stated")} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(e); }}
        style={{ ...smallSel, width: 90 }} aria-label={tr("Unit of this log")} title={tr("The unit the readings are in: every label, axis and the 3D legend show it.")} />
      <datalist id={listId}>{choices.map((u) => <option key={u} value={u} />)}</datalist>
    </label>
  );
}

// TASKS.csv #2953 (review #2876, WA iron) — a valid range for the log, stored on the layer (customLayers[].validRange) and honoured wherever
// the layer is read (numericSources sourceAssays: Downhole logs, Estimation, Grade shell). Blank ends are open. Uncontrolled, as the unit.
// TASKS.csv #3116 — the same field for a built-in log (project.logValidRange[key].range): range / idKey instead of the layer
function ValidRangeField({ range, idKey, onSet }) {
  const [lo, hi] = Array.isArray(range) ? range : [null, null];
  const box = (end, v) => <NumberInput allowEmpty value={v ?? null} onChange={(n) => { const a = end === "lo" ? n : (lo ?? null), b = end === "hi" ? n : (hi ?? null); if (a === (lo ?? null) && b === (hi ?? null)) return; onSet(a == null && b == null ? undefined : [a, b]); }} placeholder={end === "lo" ? tr("from") : tr("to")} style={{ ...smallSel, width: 70 }} aria-label={end === "lo" ? tr("Valid range from") : tr("Valid range to")} />;
  return (
    <label style={{ ...row, justifyContent: "flex-start", gap: 6 }} title={tr("Readings outside this range are left out here, in Estimation and Grade shell. Blank: no limit.")}>
      {tr("Valid range")}{box("lo", lo)}{box("hi", hi)}
    </label>
  );
}

// TASKS.csv #2401 (review #2325, WA uranium) — a blank code was an unlabelled group ('E3 78.4 ·  37.2 · QB 34.3'), and long code names were cut
// at the left of the box plot ('gnesium_Clays', ':not logged)'): '(blank)' for an empty code, '(not logged)' as before, and a long name
// shortened at its end (max characters) so its start stays readable
// TASKS.csv #3116 — the despike: a moving median along each hole over a typed window (m), stored with the range and applied in sourceAssays,
// so Downhole logs, Estimation and Grade shell read the same readings. Blank or 0: none. Uncontrolled, as the range.
function DespikeField({ value, idKey, onSet }) {
  return (
    <label style={{ ...row, justifyContent: "flex-start", gap: 6 }} title={tr("Each reading becomes the median of its hole's readings within this many metres: a lone spike takes its neighbours' level. Blank: none.")}>
      {tr("Despike (m)")}<NumberInput allowEmpty min="0" onChange={(n) => { const v = n ?? 0; if (v < 0 || v === (Number(value) || 0)) return; onSet(v > 0 ? v : undefined); }} value={value || null} placeholder={tr("none")} style={{ ...smallSel, width: 70 }} aria-label={tr("Despike window (m)")} />
    </label>
  );
}

function codeLabel(k, max = 0) {
  const t = k === NOT_LOGGED ? tr("(not logged)") : String(k ?? "").trim() === "" ? tr("(blank)") : String(k);
  return max && t.length > max ? shortenCode(t, max) : t;
}
// TASKS.csv #3330 (6) / #3442 — a long code cut at its end ('Calcic-potassic (Garnet Dominant)' and '(Diopside Dominant)' both became 'Calcic-potassic (…'):
// a trailing parenthesis is kept whole and the words before it shortened, else the middle is cut so the end shows too
export default function DownholeLogsPane({ layers, customLayers = [], assays = [], assayElements = [], onClose, onEstimate = null }) {
  // TASKS.csv #2558 — a model evaluated onto the holes is not a log: it opened as the Log and was then compared with itself (Spearman 1.00)
  const modelIds = useMemo(() => new Set(customLayers.filter((l) => l.sourceModel != null || someWhere(rowsRefOf(l), "modelled", Boolean)).map((l) => l.id)), [customLayers]); // someWhere: rows or a Table (#3140)
  // TASKS.csv #2967 — built-in and imported logs in one list, the most readings first (orderLogSources): it opened on 'Recovery (3,408)'
  const { project, setLogValidRange } = useStore(); // #3116 — the built-in logs' range / despike
  const logValidRange = project?.logValidRange || null;
  // TASKS.csv #3813 — and the models evaluated onto the holes after them: with assays and no log the pane said 'No downhole log yet'
  const sources = useMemo(() => withEvaluatedLogs(orderLogSources(numericSourceChoices({ layers, customLayers, models: false, logValidRange }).filter((s) => s.layerId == null || !modelIds.has(s.layerId))), numericSourceChoices({ customLayers: customLayers.filter((l) => modelIds.has(l.id)), models: true }), (id) => customLayers.find((c) => c.id === id)?.defaultRampScale), [logValidRange, layers, customLayers, modelIds]);
  // TASKS.csv #2394 (review #2325) — the pane forgot its log, code layer, element and model on reopen, and the stall of picking the log
  // again was paid every time: kept per project as Geochem's and Geophysics' panels keep theirs (#1284)
  const keptScope = scopeOf(useStore().getProjectToken());
  const [sourceKey, setSourceKey] = useKeptState(keptScope, "dhlogs.source", "");
  const source = sources.find((s) => s.key === sourceKey) || sources[0] || null;
  // TASKS.csv #4133 — a layer with many columns (a borehole EM layer's channels) is one entry of the Log menu, its columns in a second menu
  const menu = useMemo(() => logMenu(sources, (id) => customLayers.find((c) => c.id === id)?.name), [sources, customLayers]);
  const menuKey = logMenuKeyOf(menu, source);
  const menuEntry = menu.find((m) => m.key === menuKey) || null;
  const dataAll = useMemo(() => (source ? sourceAssays(source, { layers, customLayers }) : null), [source, layers, customLayers]);
  // TASKS.csv #3132 — the readings kept to the holes checked in the 3D View or to the collars inside an area (lib/logHoleFilter.js); everything
  // below (classes, box plots, pairings) reads `data`, the kept readings
  const { collars = [], boundaries = [], viewerUiState } = useStore();
  const holeCtx = useMemo(() => ({ collars, boundaries, visibleHoles: viewerUiState?.visibleHoles || null }), [collars, boundaries, viewerUiState?.visibleHoles]);
  const holeChoices = useMemo(() => logHoleChoices(holeCtx), [holeCtx]);
  const [holeKey, setHoleKey] = useKeptState(keptScope, "dhlogs.holes", "all");
  const holeChoice = holeChoices.find((c) => c.key === holeKey) || holeChoices[0];
  const keptHoles = useMemo(() => holesForChoice(holeChoice.key, holeCtx), [holeChoice.key, holeCtx]);
  const data = useMemo(() => filterLogData(dataAll, keptHoles), [dataAll, keptHoles]);
  const { setCustomLayers } = useStore(); // #2952 — the log's unit, typed in the pane
  // TASKS.csv #2968 — 'Composite to the assay intervals': the log (its range and despike applied, every hole) averaged over each assay sample
  // and added as a numeric layer (lib/logComposite.js, loaded on the click); what it made is said under the button, kept per project
  const [compositeMsg, setCompositeMsg] = useKeptState(keptScope, "dhlogs.compositeMsg", null); // { key: the log's, text }
  const composite = async () => {
    if (!source || !dataAll) return;
    const key = source.key, say = (text) => setCompositeMsg({ key, text });
    let lib;
    try { lib = await import("../lib/logComposite.js"); } catch (err) { say(tr("The compositing could not be loaded: {v}", { v: err?.message || err })); return; }
    const res = lib.compositeLogToAssays(dataAll, assays);
    if (!res.rows.length) { say(tr("No assay sample has enough of this log's readings in it: no layer was made.")); return; }
    const name = lib.compositeLayerName(source.symbol, customLayers);
    const unit = source.unit && source.unit !== "as logged" ? source.unit : undefined;
    setCustomLayers((p) => [...p, { id: newCustomLayerId(), name, rows: res.rows, ...(unit ? { unit } : {}), binM: "assay", notes: lib.compositeNotes(source.label, res, { despikeM: dataAll.despikeM, outOfRange: dataAll.outOfRange }) }]);
    say(tr("Added the layer \"{name}\". Assay samples: {s}; readings in them: {r}. Left out: {t} sample(s) under half covered, {u} reading(s) in no sample.", { name, s: fmtNum(res.samples), r: fmtNum(res.readings), t: fmtNum(res.thin), u: fmtNum(res.unsampled) }));
  };
  const logLayer = source?.layerId != null && source.field === "value" ? customLayers.find((c) => c.id === source.layerId) : null;
  const builtinKey = source?.layerKey && source.field === "value" && source.key === `log:${source.layerKey}` ? source.layerKey : null; // #3116 — a built-in log (not one of its extra fields)
  const layerNotes = source?.layerId != null ? String(customLayers.find((c) => c.id === source.layerId)?.notes || "").trim() : ""; // TASKS.csv #2775
  const domains = useMemo(() => domainLayerChoices(layers, customLayers, (k) => tr(LAYER_META[k]?.label || k)), [layers, customLayers]);
  const [domainKey, setDomainKey] = useKeptState(keptScope, "dhlogs.domain", "");
  const domain = domains.find((d) => d.key === domainKey) || domains[0] || null;
  // #2558 — the log scale follows the data (all above zero, over a decade). TASKS.csv #2967 — the choice is kept PER LOG ({ [source key]:
  // "log" | "linear" }, absent = automatic) and Automatic can be chosen again: one tick on the density log set every log, for good
  const [scaleBy, setScaleBy] = useKeptState(keptScope, "dhlogs.scaleBy", {});
  const logValues = useMemo(() => (data ? data.assays.map((r) => r.values?.[data.symbol]) : []), [data]);
  // TASKS.csv #2245 (review #2174) — a log the sources say is linear (RQD, recovery, SG: LOG_SOURCES logScale false) opens linear: RQD went to a
  // log axis up to '1.00e+3 %' because one reading was 1,000 %. An imported log's Automatic follows its readings (logScaleFor, #2967)
  const scale = logScaleFor(source, logValues, source ? scaleBy?.[source.key] : null), logScale = scale.log;
  const setScale = (v) => { if (!source) return; setScaleBy((m) => { const n = { ...(m || {}) }; if (v === "auto") delete n[source.key]; else n[source.key] = v; return n; }); };
  const overPct = useMemo(() => (source?.unit === "%" ? logValues.filter((v) => Number.isFinite(v) && v > 100).length : 0), [source, logValues]); // #2245
  const logHidden = logScale ? countAtOrBelowZero(logValues) : 0;
  // TASKS.csv #2393 — rank the codes by the median (default), the mean, P90 or the share of readings above a value
  const [rankStat, setRankStat] = useKeptState(keptScope, "dhlogs.rankStat", "median");
  const [rankAbove, setRankAbove] = useKeptState(keptScope, "dhlogs.rankAbove", "100");
  // TASKS.csv #2790 — spellings that differ only by case or spaces are one code (foldDomainRows, as Estimation #2427 and Isocon #2787 do)
  const domainFold = useMemo(() => (domain ? foldDomainRows(domain.rows) : null), [domain]);
  // TASKS.csv #2948 — grouped once per (log, code layer); a ranking change only re-reads the kept, sorted arrays (2.1 s at 484,531 bins before)
  // and on a big log the grouping and the pairings run just after the next paint, the pane saying what it is doing meanwhile
  const nRows = data?.assays.length || 0, heavy = nRows > DEFER_ROWS;
  const { value: grouped, pending: groupPending } = useDeferredMemo(() => (data && domainFold ? groupLogByCode(data.assays, data.symbol, domainFold.rows) : null), [data, domainFold], heavy);
  const groups = useMemo(() => (grouped ? rankLogGroups(grouped, { stat: rankStat, above: Number(rankAbove) }) : []), [grouped, rankStat, rankAbove]);
  const nOfCode = useMemo(() => new Map(groups.map((g) => [g.key, g.n])), [groups]);
  // TASKS.csv #2951 — codes under the minimum count go last (box plot, sentence, table): nine bins no longer outrank 29,000
  const [minCountText, setMinCountText] = useKeptState(keptScope, "dhlogs.minCount", "30");
  const minCount = Math.max(1, Math.round(Number(minCountText)) || 1);
  const ranked = useMemo(() => { const common = groups.filter((g) => g.n >= minCount), rare = groups.filter((g) => g.n < minCount); return { common, rare, all: [...common, ...rare] }; }, [groups, minCount]);
  const table = useMemo(() => (grouped ? codeTable(grouped) : []), [grouped]);
  // TASKS.csv #2953 — whiskers at P2 and P98 of each code (they were the minimum and maximum: one bad bin set the whole axis), and how many
  // readings lie beyond them
  const boxes = useMemo(() => {
    let beyond = 0;
    const gs = ranked.all.map((g) => {
      const s = grouped?.get(g.key)?.sorted;
      if (!s?.length) return g;
      const lo = quantileSorted(s, 0.02), hi = quantileSorted(s, 0.98);
      for (let i = 0; i < s.length && s[i] < lo; i++) beyond++;
      for (let i = s.length - 1; i >= 0 && s[i] > hi; i--) beyond++;
      return { ...g, stats: { ...g.stats, min: lo, max: hi } };
    });
    return { groups: gs, beyond };
  }, [ranked, grouped]);
  const tableWeighted = table.some((r) => r.weighted);
  const symbols = assayElements.map((e) => e.symbol);
  const [element, setElement] = useKeptState(keptScope, "dhlogs.element", "");
  const lead = useLeadCommodity(); // #2967 — the project's lead commodity (#2908: Fe on an iron project), not the first symbol of the alphabet
  const el = symbols.includes(element) ? element : symbols.includes(lead) ? lead : symbols[0] || "";
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  // TASKS.csv #2954 — pair each reading, or the log's mean over each assay sample (one pair per sample: four bins of one sample are not four pairs)
  const [pairOn, setPairOn] = useKeptState(keptScope, "dhlogs.pairOn", "reading");
  // TASKS.csv #3078 — which assay interval holds each reading is found once per (log, assay table); an element or Pair on change reads only
  // the values through it (logVsAssay is the two together)
  const { value: vsIndex, pending: idxPending } = useDeferredMemo(() => (data ? assayIndex(data.assays, data.symbol, assays) : null), [data, assays], heavy);
  const { value: vs, pending: vsOwnPending } = useDeferredMemo(() => (vsIndex && el ? logVsAssayIndexed(vsIndex, el, elementUnits, { perSample: pairOn === "sample" }) : null), [vsIndex, el, elementUnits, pairOn], heavy); // #2948
  const vsPending = idxPending || vsOwnPending;
  const vsLogX = useMemo(() => !!vs && allAboveZero(vs.xs), [vs]), vsLogY = useMemo(() => !!vs && allAboveZero(vs.ys), [vs]); // #3078 — the typed columns // #2948 — once per pairing, not per render
  const unitOf = (u) => (u === "as logged" ? "" : u);
  const implausible = useMemo(() => implausibleReadings(logValues, unitOf(source?.unit || "")), [logValues, source]); // #2953 — after unitOf (declared above: a render-time TDZ otherwise)
  // TASKS.csv #1595 — against a block model evaluated onto the holes (Block models > Evaluate onto drillholes)
  const onHoles = useMemo(() => customLayers.filter((l) => rowSome(rowsRefOf(l), (r) => r.modelled && (r.numeric || (typeof r.value === "number" && Number.isFinite(r.value))), "modelled")) /* rows from Evaluate (the store's copy keeps only id / name / rows). #2240: and drops 'numeric', so a modelled row with a number counts (categorical evaluations carry text) */, [customLayers]);
  const [modelLayerId, setModelLayerId] = useKeptState(keptScope, "dhlogs.model", "");
  const onHolesVs = useMemo(() => onHoles.filter((l) => String(l.id) !== String(source?.layerId)), [onHoles, source]); // #3813 — not the Log against itself (#2558)
  const modelLayer = onHolesVs.find((l) => String(l.id) === modelLayerId) || onHolesVs[0] || null;
  const { value: vm, pending: vmPending } = useDeferredMemo(() => (data && modelLayer ? logVsModel(data.assays, data.symbol, modelLayer.rows) : null), [data, modelLayer], heavy); // #2948
  const vmLogX = useMemo(() => !!vm && allAboveZero(vm.pairs.map((p) => p[0])), [vm]), vmLogY = useMemo(() => !!vm && allAboveZero(vm.pairs.map((p) => p[1])), [vm]);
  const working = (text) => <div style={note} role="status">{text}</div>;
  // TASKS.csv #5779 (Matt's drawing, style A of #5853) — four views of one log: what each is of in the top row, its figures under it, the seldom-set choices in Fine-tune
  const [tabKept, setTab] = useKeptState(keptScope, "dhlogs.tab", "plot");
  const tab = tabKept === "element" && !symbols.length ? "plot" : tabKept, byCode = tab === "plot" || tab === "table";
  const [sortBy, setSortBy] = useKeptState(keptScope, "dhlogs.tableSort", "rank"); // #2394 — every choice of the pane kept per project
  const sorted = useMemo(() => sortCodeRows(table, ranked.all.map((g) => g.key), minCount, sortBy), [table, ranked, minCount, sortBy]);
  const cells = () => codeTableCells(sorted, { binned: !!source?.binM, unit: unitOf(source.unit), notLogged: NOT_LOGGED }); // export text: English (CLAUDE.md)
  const copy = async (e) => {
    const b = e.currentTarget; // the button says "Copied" for two seconds (a flash, not a choice: no state)
    const text = codeTableText(cells());
    try { await navigator.clipboard.writeText(text); b.textContent = tr("Copied"); setTimeout(() => { b.textContent = tr("Copy table"); }, 2000); } catch { /* no clipboard */ }
  };
  const unit = unitOf(source?.unit), axisName = source ? `${sourceLabel(source)}${unit && !source.label.includes(`(${unit})`) ? ` (${unit})` : ""}` : "";
  const r2 = (v) => (Number.isFinite(v) ? num(v.toFixed(2)) : "—");
  const pearson = (v) => (logScale ? ["Pearson (log)", r2(v.rLog), null, null, tr("{k} pairs above zero", { k: fmtNum(v.nLog ?? 0) })] : ["Pearson", r2(v.rLin)]);
  const greyed = table.filter((r) => r.n < minCount).length;
  const fine = [["Scale", scale.auto ? "auto" : scale.log, "auto"], ["Rank codes by", rankStat, "median"], ["Minimum count", minCount, 30], ["Valid range", String((logLayer ? logLayer.validRange : logValidRange?.[builtinKey]?.range) ?? ""), ""], ["Despike (m)", Number(logLayer ? logLayer.despikeM : logValidRange?.[builtinKey]?.despikeM) || 0, 0]];
  return (
    <>
      <TaskPaneHeader title={tr("Downhole logs")} helpId="downhole-logs" icon={Activity} tone="analyse" onClose={onClose} />
      {!sources.length ? (
        <div style={note}>{tr("No downhole log yet: import mag susc, SG, RQD or recovery readings as a drillhole layer (StrixViewer > Add layer).")}</div>
      ) : (
        <div data-tiles="" data-logs-tab={tab} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="tl-card">
            <div style={{ display: "grid", gridTemplateColumns: tab === "model" && !onHolesVs.length ? "1fr" : "minmax(0, 1.25fr) minmax(0, 1fr)", gap: 8, alignItems: "end" }}>
              <Field label={tr("Log")}>
                <select value={menuKey || ""} onChange={(e) => { const m = menu.find((x) => x.key === e.target.value); setSourceKey(m?.columns ? m.columns[0].key : e.target.value); }} style={pick} dir={/[\u0600-\u06ff]/.test(source?.label) ? undefined : "ltr"} /* a Latin name is cut at its end, in Arabic too */ aria-label={tr("Downhole log")} title={source?.label}>
                  {menu.map((m) => <option key={m.key} value={m.key}>{m.source ? `${sourceLabel(m.source)} (${fmtNum(m.source.n)})` : `${m.name} › …`}</option>)}
                </select></Field>
              {byCode && <Field label={tr("By code of")}>
                <select value={domain?.key || ""} onChange={(e) => setDomainKey(e.target.value)} style={pick} aria-label={tr("Group readings by")} disabled={!domains.length}>
                  {!domains.length && <option value="">{tr("— no logged codes —")}</option>}
                  {domains.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                </select></Field>}
              {tab === "element" && <Field label={tr("Against element")}>
                <select value={el} onChange={(e) => setElement(e.target.value)} style={pick} aria-label={tr("Assay element to compare")}>
                  {symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, elementUnits[s])})</option>)}
                </select></Field>}
              {tab === "model" && onHolesVs.length > 0 && <Field label={tr("Against a model on the holes")}>
                <select value={modelLayer ? String(modelLayer.id) : ""} onChange={(e) => setModelLayerId(e.target.value)} style={pick} aria-label={tr("Block model evaluated onto the holes")}>
                  {onHolesVs.map((l) => <option key={l.id} value={String(l.id)}>{l.name}</option>)}
                </select></Field>}
            </div>
            {menuEntry?.columns && ( /* TASKS.csv #4133 — a many-column layer's columns (an EM layer's channels) in their own menu */
              <Field label={tr("Channel")}>
                <select value={source?.key || ""} onChange={(e) => setSourceKey(e.target.value)} style={pick} /* named by its label (#4133) */>
                  {menuEntry.columns.map((s) => <option key={s.key} value={s.key}>{s.field === "value" ? sourceLabel(s) : s.field} ({fmtNum(s.n)})</option>)}
                </select></Field>
            )}
            {holeChoices.length > 1 && ( /* TASKS.csv #3132 */
              <Field label={tr("Holes")}>
                <select value={holeChoice.key} onChange={(e) => setHoleKey(e.target.value)} style={pick} /* named by its label "Holes" (#4133: words) */>
                  {holeChoices.map((c) => <option key={c.key} value={c.key}>{c.kind === "all" ? tr("All holes") : c.kind === "checked" ? tr("Holes checked in StrixViewer") : tr("Collars inside \"{name}\"", { name: c.name })}</option>)}
                </select></Field>
            )}
            <Segmented fill heading={null} name={tr("Downhole logs")} value={tab} onChange={setTab} options={[["plot", tr("Plot")], ["table", tr("Table")], symbols.length > 0 && ["element", tr("Element")], ["model", tr("Model")]].filter(Boolean)} />
            {data && (byCode || data.holeFilter || data.despikeM > 0 || data.outOfRange > 0) && <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              <Chip title={tr(source?.binM === "assay" ? "{n} assay-interval bins, in {u}{v}." /* #3039 */ : source?.binM ? "{n} bins of {b} m, in {u}{v}." : unitOf(source?.unit) ? "{n} readings, in {u}{v}." : "{n} readings, values as logged{v}.", { n: fmtNum(data.assays.length), b: source?.binM, u: unitOf(source?.unit) || tr("the layer's own units"), v: data.pointRows ? tr("; {p} depth-only readings are given {s} m of core each", { p: fmtNum(data.pointRows), s: data.pointSupport }) : "" })}>
                <bdi dir="ltr"><b>{fmtNum(data.assays.length)}</b>{source?.binM > 0 || data.pointRows ? ` × ${source?.binM > 0 ? source.binM : data.pointSupport} m` : ""}</bdi></Chip>
              {data.holeFilter && <Chip title={tr("Readings kept: {r} of {t} (holes chosen: {h}; with readings: {k}).", { r: fmtNum(data.holeFilter.readings), t: fmtNum(data.holeFilter.of), h: fmtNum(data.holeFilter.holes), k: fmtNum(data.holeFilter.holesWithReadings) })}>{tr("of {n}", { n: fmtNum(data.holeFilter.of) })}</Chip>}
              {data.despikeM > 0 && <Chip warn title={tr("Despiked: each reading is the median of its hole's readings within {m} m, here and in Estimation and Grade shell.", { m: data.despikeM })}>{tr("Despike (m)")} {num(data.despikeM)}</Chip>}
              {data?.outOfRange > 0 && <Chip warn title={tr("{k} reading(s) outside the valid range ({lo} to {hi}) are left out here and in Estimation and Grade shell.", { k: fmtNum(data.outOfRange), lo: Number.isFinite(data.validRange[0]) ? data.validRange[0] : "…", hi: Number.isFinite(data.validRange[1]) ? data.validRange[1] : "…" })}>{tr("{k} out of range", { k: fmtNum(data.outOfRange) })}</Chip>}
              {logHidden > 0 && tab === "plot" && <Chip warn title={tr("{k} of {n} readings are zero or negative and are not shown on the log scale.", { k: fmtNum(logHidden), n: fmtNum(logValues.filter(Number.isFinite).length) })}>{tr("{k} not drawn", { k: fmtNum(logHidden) })}</Chip>}
            </div>}
            {implausible && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr(implausible.rule === "density" ? "{n} reading(s) are outside {lo} to {hi} {u}, denser or lighter than any rock: check them, or set a valid range." : "{n} reading(s) are below 0, which a reading in {u} cannot be: check them, or set a valid range.", { n: fmtNum(implausible.n), lo: implausible.lo, hi: implausible.hi, u: implausible.unit })}</div>}
            {overPct > 0 && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("{n} reading(s) are above 100 %, which a percentage cannot be: check them (Data QC lists them).", { n: fmtNum(overPct) })}</div>}{/* #2245 */}
            {source?.evaluated && <div style={note}>{tr("\"{name}\" is a block model evaluated onto the holes, read here as a log.", { name: source.label })}</div>}{/* TASKS.csv #3813 */}
            {layerNotes && <div data-log-notes="" tabIndex={0} title={layerNotes} style={{ ...note, color: "var(--color-text-muted)", whiteSpace: "pre-wrap", maxHeight: "4.4em", overflow: "auto" }}>{tr("Layer notes: {v}", { v: layerNotes })}</div>}{/* TASKS.csv #2775 — the import's notes (what was left out, where readings sit), as the 3D View's row shows them (#2432); English project text; three lines, the rest by scrolling (#5779) */}
          </div>
          {byCode && domain && <div className="tl-card" style={tab === "table" ? { paddingInline: 4 } : undefined}>
            {groupPending ? working(tr("Grouping {n} readings by {layer}…", { n: fmtNum(nRows), layer: domain?.label || "" })) : groups.length > 0 ? (tab === "plot" ? (
              <>
                <div title={boxes.beyond > 0 ? tr("Whiskers run from P2 to P98 of each code; {k} reading(s) lie beyond them.", { k: fmtNum(boxes.beyond) }) : undefined /* #2953 */}>
                  <BoxPlots fit groups={boxes.groups} /* #2951: common codes first; #2953: whiskers P2-P98 */ domainLabel={(k) => codeLabel(k, 16)} /* #2401 */ countOf={(k) => fmtNum(nOfCode.get(k) ?? 0)} faint={(g) => g.n < minCount} name={source.label} logScale={logScale} unit={unit} />
                </div>
                {rankStat === "above" && <div style={note}>{tr("Share of readings above {v} per code, highest first: {list}.", { v: rankAbove, list: (ranked.common.length ? ranked.common : groups).slice(0, 8).map((g) => `${codeLabel(g.key)} ${Math.round(g.value)}% (${fmtNum((g.nAbove ?? 0))} of ${fmtNum(g.n)})`).join(" · ") })}</div>}
              </>
            ) : (
              <>
                <CodeTable rows={sorted} minCount={minCount} unit={unit} binned={!!source?.binM} sortBy={sortBy} setSortBy={setSortBy} />
                {tableWeighted && <div style={note}>{tr("Means weigh each bin by its number of readings; the median and percentiles are of the bins.")}</div>}
              </>
            )) : <div style={note}>{tr("No code of {layer} has three or more readings of this log.", { layer: domain.label })}</div>}
            {domainFold?.folded.length > 0 && <div style={note}>{tr("Spellings that differ only by case or spaces are one domain here: {list}.", { list: domainFold.folded.map((f) => f.codes.join(" = ")).join("; ") })}</div>}{/* #2790 */}
          </div>}
          {tab === "element" && <div className="tl-card">
            <Segmented fill heading={null} name={tr("Pair the log with the assays on")} value={pairOn} onChange={setPairOn} options={[["reading", tr("Each reading")], ["sample", tr("Sample mean"), tr("The log's mean over each sample")]]} />{/* #2954 */}
            {vsPending ? working(tr("Pairing {n} readings with the {el} assays…", { n: fmtNum(nRows), el })) : vs && vs.n >= 3 ? (
              <>
                {logScale && !vsLogX && <div style={note}>{tr("The scatter keeps a linear axis for the log: {n} of its readings are zero or negative.", { n: fmtNum(vs.xs.reduce((k, x) => k + (x > 0 ? 0 : 1), 0)) })}</div>}{/* #2953 */}
                <Scatter xs={vs.xs} ys={vs.ys} xLabel={axisName} yLabel={`${el} (${vs.unit})`} logX={logScale && vsLogX} logY={logScale && vsLogY} fit={vs.fit} />
                <Numbers rows={[
                  [tr("Pairs"), num(fmtNum(vs.n)), null, null, vs.perSample ? tr("Assay samples, each paired with the log's mean inside it") : tr("Readings inside an assay interval of the same hole")],
                  Number.isFinite(vs.medianRatio) && ratioComparable(`${source.label} ${source.unit || ""}`, el) /* #2954 — only one quantity against itself (eU3O8 against U3O8) */ && [tr("Log / assay"), num(vs.medianRatio.toPrecision(3)), null, null, tr("Log / assay: median {m}, length-weighted {w} (in the units shown; a gamma log against its assays reads the disequilibrium here).", { m: vs.medianRatio.toPrecision(3), w: Number.isFinite(vs.weightedRatio) ? vs.weightedRatio.toPrecision(3) : "—" })], // ratios: #2353
                  ["Spearman", r2(vs.r)], pearson(vs)]} />
                {vs.fit && <div style={note} title={tr("Least-squares line: {log} = {a} + {b} × {el} ({n} pairs).", { log: source.label, a: sig3(vs.fit.a), b: sig3(vs.fit.b), el, n: fmtNum(vs.fit.n) })}><bdi dir="ltr">{source.label} = {sig3(vs.fit.a)} + {sig3(vs.fit.b)} × {el}</bdi></div>}{/* #2954 */}
              </>
            ) : <div style={note}>{tr("Fewer than three readings fall inside an assay interval of the same hole.")}</div>}
          </div>}
          {tab === "model" && <div className="tl-card">
            {!onHolesVs.length ? <div style={note}>{tr("To compare with a block model, evaluate it onto the holes first (Block models > the drillhole icon).")}</div>
              : vmPending ? working(tr("Pairing {n} readings with the model…", { n: fmtNum(nRows) })) : vm && vm.n >= 3 ? (
              <>
                <Scatter pairs={vm.pairs} xLabel={axisName} yLabel={modelLayer.unit ? `${tr("Model")} (${modelLayer.unit})` : tr("Model")} logX={logScale && vmLogX} logY={logScale && vmLogY} />
                <Numbers rows={[[tr("Pairs"), num(fmtNum(vm.n)), null, null, tr("Readings in model cells their hole crosses")], ["Spearman", r2(vm.r), null, Math.abs(vm.r) < 0.2 && "some"], pearson(vm),
                  [`${tr("Median")}: ${tr("Log")}`, num(sig3(vm.medianLog))], [`${tr("Median")}: ${tr("Model")}`, num(sig3(vm.medianModel))]]} />
                {Number.isFinite(vm.r) && Math.abs(vm.r) < 0.2 && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("The model hardly follows the logged values (|Spearman| under 0.2): its cells may be too coarse, or it images something else.")}</div>}
              </>
            ) : <div style={note}>{tr("Fewer than three readings fall inside a cell of this model.")}</div>}
          </div>}
          <AdvancedFold data-fine-tune="downhole-logs" style={{ marginBottom: 0 }} changes={changedOf(fine)} summary={tr("Fine-tune…")} note={changedOf(fine).length ? "" : tr("unit, range, scale, rank")}>
            {logLayer && <LogUnitField layer={logLayer} onSet={(u) => setCustomLayers((p) => p.map((c) => (c.id === logLayer.id ? { ...c, unit: u || undefined } : c)))} />}{/* #2952 */}
            {logLayer && <ValidRangeField range={logLayer.validRange} idKey={logLayer.id} onSet={(r) => setCustomLayers((p) => p.map((c) => (c.id === logLayer.id ? { ...c, validRange: r } : c)))} />}{/* #2953 */}
            {logLayer && <DespikeField value={logLayer.despikeM} idKey={logLayer.id} onSet={(d) => setCustomLayers((p) => p.map((c) => (c.id === logLayer.id ? { ...c, despikeM: d } : c)))} />}{/* #3116 */}
            {builtinKey && <LogUnitField layer={{ id: builtinKey, name: source?.label, unit: logValidRange?.[builtinKey]?.unit }} onSet={(u) => setLogValidRange(builtinKey, { ...(logValidRange?.[builtinKey] || {}), unit: u || undefined })} />}{/* TASKS.csv #3448 — a built-in log's unit, kept with the project like its range */}
            {builtinKey && <ValidRangeField range={logValidRange?.[builtinKey]?.range} idKey={builtinKey} onSet={(r) => setLogValidRange(builtinKey, { ...(logValidRange?.[builtinKey] || {}), range: r })} />}{/* #3116 */}
            {builtinKey && <DespikeField value={logValidRange?.[builtinKey]?.despikeM} idKey={builtinKey} onSet={(d) => setLogValidRange(builtinKey, { ...(logValidRange?.[builtinKey] || {}), despikeM: d })} />}
            <label style={row}>{tr("Scale")}{/* #2967 — per log, with Automatic */}
              <select value={scale.auto ? "auto" : scale.log ? "log" : "linear"} onChange={(e) => setScale(e.target.value)} style={{ ...smallSel, minWidth: 0, maxWidth: 170 }} aria-label={tr("Scale of this log")} disabled={!source}>
                <option value="auto">{scale.autoLog ? tr("Automatic (logarithmic)") : tr("Automatic (linear)")}</option>
                <option value="log">{tr("Logarithmic")}</option>
                <option value="linear">{tr("Linear")}</option>
              </select></label>
            <label style={row}><span style={{ whiteSpace: "nowrap" }}>{tr("Rank codes by")}</span>
              <select value={rankStat} onChange={(e) => setRankStat(e.target.value)} style={{ ...smallSel, minWidth: 0, flex: "0 1 auto" }} aria-label={tr("Rank codes by")}>
                <option value="median">{tr("Median")}</option><option value="mean">{tr("Mean")}</option><option value="p90">P90</option><option value="above">{tr("Share above a value")}</option>
              </select>
              {rankStat === "above" && <NumberInput allowEmpty value={rankAbove} onChange={(v) => setRankAbove(v == null ? "" : String(v))} aria-label={tr("Value the share is counted above")} style={{ ...smallSel, width: 60 }} />}
            </label>{/* #2393 */}
            <label style={{ ...row, marginBottom: 0 }}>{tr("Minimum count")}
              <NumberInput min={1} step={1} value={minCountText} onChange={(v) => setMinCountText(v == null ? "" : String(v))} style={{ ...smallSel, width: 70 }} aria-label={tr("Minimum count of a code")} />
            </label>
            {greyed > 0 && <div style={note}>{tr(source?.binM ? "{k} code(s) with fewer than {n} bins are greyed and listed last." : "{k} code(s) with fewer than {n} readings are greyed and listed last.", { k: greyed, n: fmtNum(minCount) })}</div>}{/* counted in the table: it lists every code, the box plot only those of 3 or more */}
          </AdvancedFold>
          {compositeMsg?.key === source.key && <div role="status" style={note}>{compositeMsg.text}</div>}
          <div style={{ display: "flex", gap: 7 }}>
            {assays.length > 0 && source && ( /* TASKS.csv #2968 */
              <button type="button" onClick={composite} className="gs-btn" style={{ flex: 1, minWidth: 0, justifyContent: "center" }} title={tr("Average this log over each assay sample (length-weighted, after valid range and despike) and add it as a numeric layer")}>{tr("Composite to the assays")}</button>
            )}
            <MoreMenu fit end title={tr("More")}>
              {groups.length > 0 && <button type="button" onClick={copy} className="gs-btn gs-btn--sm">{tr("Copy table")}</button>}
              {groups.length > 0 && <button type="button" onClick={menuItem(() => saveFile({ suggestedName: "log_code_table.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: codeTableCsv(cells()) }))} className="gs-btn gs-btn--sm" title={tr("Save the table as a CSV file")}>{tr("Save CSV")}</button>}{/* TASKS.csv #3289 */}
              <div style={{ ...note, maxWidth: 210 }}>{tr("To grid or shell this log, use Estimation or Grade shell (3D Modelling) and pick it as the source.")}</div>
              {onEstimate && <button type="button" onClick={menuItem(onEstimate)} className="gs-btn gs-btn--sm">{tr("Open 3D Modelling")}</button>}
            </MoreMenu>
          </div>
        </div>
      )}
    </>
  );
}
