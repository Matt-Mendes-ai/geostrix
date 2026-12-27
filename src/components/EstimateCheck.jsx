// TASKS.csv #1051 (review #1016, resource geologist / QP) — "Check this estimate": the composite mean, the nearest-
// neighbour (declustered) mean and the estimate's mean over the same blocks, and a swath plot along easting, northing
// or elevation, with which way and by how much the estimate departs from NN. The sums are lib/estimateCheck.js.
// TASKS.csv #5779 — the window shows the three means as figures beside the plot (checkNotes: what they say of each other); here, the swath plot and its choices.
import React, { useMemo, useState } from "react";
import { Segmented } from "./toolParts.jsx";
import { Download } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { saveFile } from "../lib/desktop.js";
import { toExportCsv } from "../lib/tabular.js";
import { stampLines, withStamp } from "../lib/provenance.js";
import { estimateCheck, swath, swathRows } from "../lib/estimateCheck.js";
import { ESTIMATION_METHODS } from "../lib/estimationMeta.js";
import { version as APP_VERSION } from "../../package.json";

const sig = (v) => (v == null || !Number.isFinite(v) ? "—" : Number(v.toPrecision(3)).toLocaleString());
const AXES = [["x", "Easting"], ["y", "Northing"], ["z", "Elevation"]];

// chk: estimateCheck's -> what the estimate's mean and the composites' say against the nearest neighbour: { mean, composites }, each { note, far, full }
export function checkNotes(chk, composited = true) {
  const d = chk.departPct, far = d != null && Math.abs(d) >= 10, c = chk.nnVsCompositesPct, clustered = c != null && Math.abs(c) >= 5;
  return {
    mean: d == null ? {} : {
      far, note: Math.abs(d) < 0.5 ? tr("matches nearest neighbour") : d > 0 ? tr("{pct} % over nearest neighbour", { pct: Math.abs(d).toFixed(1) }) : tr("{pct} % under nearest neighbour", { pct: Math.abs(d).toFixed(1) }),
      full: (Math.abs(d) < 0.5 ? tr("The estimate's mean matches the nearest-neighbour mean.") : d > 0
        ? tr("The estimate's mean is {pct}% above the nearest-neighbour mean.", { pct: Math.abs(d).toFixed(1) })
        : tr("The estimate's mean is {pct}% below the nearest-neighbour mean.", { pct: Math.abs(d).toFixed(1) }))
        + (far ? ` ${tr("A gap of 10% or more usually means the search or the weights favour one part of the data: compare the swaths below.")}` : ""),
    },
    composites: {
      note: clustered ? tr("clustered drilling") : null,
      full: clustered ? tr(composited ? "The composite mean is {pct}% {dir} the declustered mean: the drilling is clustered, so the composite mean is not the deposit's mean." : "The sample mean is {pct}% {dir} the declustered mean: the drilling is clustered, so the sample mean is not the deposit's mean.", { pct: Math.abs(c).toFixed(0), dir: c > 0 ? tr("above") : tr("below") }) : null,
    },
  };
}

export default function EstimateCheck({ cells, nnCells, points, unit, symbol, method, epsg = null, composited = true, lead = null, disabled = false }) { // composited: #1581 — raw assays are "samples", not composites; lead: what stands before the swath's choices; disabled: no export
  const [axis, setAxis] = useState("x");
  const chk = useMemo(() => estimateCheck(cells, nnCells, points), [cells, nnCells, points]);
  const bins = useMemo(() => swath(cells, nnCells, points, axis), [cells, nnCells, points, axis]);
  if (!chk.estimate.n) return lead;

  // the swath plot: three series against the slice centre
  const W = 740, H = 250, L = 56, R = 14, T = 12, B = 40;
  const vals = bins.flatMap((b) => [b.composite, b.nn, b.estimate]).filter(Number.isFinite);
  const y1 = Math.max(...vals, 1e-9), x0 = bins.length ? bins[0].from : 0, x1 = bins.length ? bins[bins.length - 1].to : 1;
  const sx = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), sy = (v) => T + (1 - v / y1) * (H - T - B);
  const line = (k) => { // breaks where a slice has no value
    const segs = []; let cur = [];
    for (const b of bins) { if (Number.isFinite(b[k])) cur.push(`${sx(b.mid).toFixed(1)},${sy(b[k]).toFixed(1)}`); else if (cur.length) { segs.push(cur); cur = []; } }
    if (cur.length) segs.push(cur);
    return segs;
  };
  const SERIES = [["composite", "#55606e", "", composited ? tr("composites (length-weighted)") : tr("samples (length-weighted)")], ["nn", "#2f6fe0", "5 3", tr("nearest neighbour")], ["estimate", "#c0392b", "", tr("estimate ({method})", { method: tr(ESTIMATION_METHODS.find((m) => m.id === method)?.label || method) })]]; // #5779: "estimate (ok)" read as okay

  const exportCsv = () => {
    const rows = swathRows(bins, { axis, symbol }); // #1017 — rows in lib, tested
    const stamp = stampLines({ tool: "Estimate check (swath)", version: APP_VERSION, epsg, params: [
      `Element: ${symbol} (${unit}) | method ${method} | swath along ${axis === "x" ? "easting" : axis === "y" ? "northing" : "elevation"}`,
      `Over ${chk.estimate.n} blocks filled by both the estimate and the nearest-neighbour model (same grid and search)`,
      `Means: ${composited ? "composites" : "samples"} ${sig(chk.composites.mean)} (length-weighted, ${chk.composites.n} ${composited ? "composites" : "raw samples"}) | nearest neighbour ${sig(chk.nn.mean)} | estimate ${sig(chk.estimate.mean)}`,
    ] });
    saveFile({ suggestedName: `${symbol}_${method}_swath_${axis}.csv`.replace(/[^a-z0-9_.-]+/gi, "_"), filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(rows), stamp) });
  };

  return (
    <div data-estimate-check /* TASKS.csv #3932 batch 3: left out of build_grade_estimate's result lines (the dialog shows it) */ style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "8px 14px", flexWrap: "wrap" }}>
        {lead}
        <Segmented label={tr("Swath along")} options={AXES.map(([k, label]) => [k, tr(label)])} value={axis} onChange={setAxis} />
        <button type="button" className="gs-btn gs-btn--sm" disabled={disabled} style={{ marginInlineStart: "auto" }} onClick={exportCsv} title={tr("Export the swath as CSV")}><Download size={12} />{" "}{tr("CSV")}</button>
      </div>
      {bins.length > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={tr("Swath plot")} style={{ display: "block", border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg-subtlest)" }} dir="ltr">
          <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="#94a1b0" /><line x1={L} y1={T} x2={L} y2={H - B} stroke="#94a1b0" />
          {bins.map((b, i) => b.compositeN > 0 && <rect key={i} x={sx(b.from) + 1} y={H - B - 3} width={Math.max(1, sx(b.to) - sx(b.from) - 2)} height={3} fill="#c9d1db"><title>{composited ? tr("{n} composites", { n: b.compositeN }) : tr("{n} raw samples", { n: b.compositeN })}</title></rect>)}
          {SERIES.map(([k, c, dash]) => line(k).map((seg, i) => seg.length > 1
            ? <polyline key={`${k}${i}`} fill="none" stroke={c} strokeWidth="2" strokeDasharray={dash || undefined} points={seg.join(" ")} />
            : <circle key={`${k}${i}`} cx={seg[0].split(",")[0]} cy={seg[0].split(",")[1]} r="2.5" fill={c} />))}
          <text x={L - 4} y={T + 8} fontSize="12" textAnchor="end" fill="#55606e">{sig(y1)}</text>
          <text x={L - 4} y={H - B} fontSize="12" textAnchor="end" fill="#55606e">0</text>
          <text x={L} y={H - 22} fontSize="12" fill="#55606e">{Math.round(x0).toLocaleString()}</text>
          <text x={W - R} y={H - 22} fontSize="12" textAnchor="end" fill="#55606e">{Math.round(x1).toLocaleString()}</text>
          <text x={(L + W - R) / 2} y={H - 8} fontSize="12" textAnchor="middle" fill="#55606e">{tr("{axis} (m) — {unit}", { axis: tr(AXES.find((a) => a[0] === axis)[1]), unit })}</text>
        </svg>
      )}
      <div title={composited ? tr("Nearest neighbour is each block's closest composite: a declustered mean. Block means count only blocks both models filled; grey ticks: slices with composites.") : tr("Nearest neighbour is each block's closest sample: a declustered mean. Block means count only blocks both models filled; grey ticks: slices with samples.")} style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
        {SERIES.map(([k, c, dash, label]) => <span key={k} style={{ display: "flex", alignItems: "center", gap: 4 }}><svg width="18" height="6" aria-hidden="true"><line x1="0" y1="3" x2="18" y2="3" stroke={c} strokeWidth="2" strokeDasharray={dash || undefined} /></svg>{label}</span>)}
      </div>
    </div>
  );
}
