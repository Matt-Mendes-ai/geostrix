// TASKS.csv #4963 — Grade estimation's hole-out check (cross-validation): each hole's composites estimated from the other holes with the settings of
// the run shown (lib/estimation.js crossValidate, in the estimation worker), so two variograms, or kriging against IDW, can be compared by the error.
// One line of results, a scatter of estimate against actual, and the pairs as CSV. A log10 run is compared in data units.
import React, { useEffect, useRef, useState } from "react";
import { Download } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { runEstimation } from "../lib/estimationClient.js";
import { saveFile } from "../lib/desktop.js";
import { toExportCsv } from "../lib/tabular.js";
import { stampLines, withStamp } from "../lib/provenance.js";
import { crossValRows, crossValSettings, crossValStats } from "../lib/crossValRows.js";
import { gradeUnitLabel } from "../lib/geochemColumns.js";
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5287
import ErrorDetails from "./ErrorDetails.jsx";
import { version as APP_VERSION } from "../../package.json";

const sig = (v) => (v == null || !Number.isFinite(v) ? "—" : (Math.abs(v) < 5e-4 ? 0 : Number(v.toPrecision(3))).toLocaleString()); // < 5e-4: shown as 0 (a tiny negative mean error read "-0")

export default function GradeEstimationCrossVal({ run, params, symbol, unit, method, epsg = null }) {
  const [state, setState] = useState(null); // null | { progress } | { result } | { error }
  const ac = useRef(null);
  const [refit, setRefit] = useState(false); // TASKS.csv #5554 — off: one fit per hole is slow
  const canRefit = run?.opts?.method === "ok" && !!run.opts.variogram?.fitted; // only the run's own fit can be done again
  useEffect(() => { setState(null); return () => ac.current?.abort(); }, [run]); // a new run: a new check
  if (!run?.points?.length) return null;
  const go = async () => {
    ac.current?.abort();
    const c = new AbortController(); ac.current = c;
    setState({ progress: 0 });
    try {
      const r = await runEstimation("crossval", run.points, canRefit && refit ? { ...run.opts, refitVariogram: true } : run.opts, { onProgress: (f) => setState({ progress: f }), signal: c.signal });
      if (run.back) for (const a of [r.actual, r.estimate]) for (let i = 0; i < a.length; i++) a[i] = run.back(a[i]); // #1741 — a log10 run, back in data units
      setState({ refitted: canRefit && refit, result: { ...r, ...crossValStats(r.actual, r.estimate), averageRmse: crossValStats(r.actual, r.average).rmse } }); // #5382: the average is in data units already
    } catch (e) {
      if (!e.cancelled) setState({ error: describeError(runFailure(tr("Hole-out check failed."), e)) });
    }
  };
  const r = state?.result;
  const line = r ? tr("{n} of {total} composites, {h} holes: mean error {me}, RMSE {rmse} (plain average {avg}), r {r}", { n: r.n.toLocaleString(), total: r.totalPoints.toLocaleString(), h: r.holesScored, me: sig(r.meanError), rmse: sig(r.rmse), avg: sig(r.averageRmse), r: sig(r.correlation) }) : "";
  const exportCsv = () => {
    const stamp = stampLines({ tool: "Grade estimation hole-out check", version: APP_VERSION, epsg, params: [
      `Element: ${symbol} (${gradeUnitLabel(symbol, unit)}) | method ${method} | each hole's composites estimated from the other holes with the run's settings`,
      `${r.n} of ${r.totalPoints} composites, ${r.holesScored} of ${r.totalHoles} holes scored${r.capped ? " (a stable sample)" : ""}${r.skipped ? `; checked but not estimated: composites ${r.skipped}, whole holes ${r.holesNoEstimate}` : ""} | mean error ${sig(r.meanError)} | RMSE ${sig(r.rmse)} (the plain average of the other holes: ${sig(r.averageRmse)}) | correlation ${sig(r.correlation)}`,
      ...crossValSettings(state.refitted ? { ...run, opts: { ...run.opts, refitVariogram: true } } : run, params, r.keptFit), // #5481, #5554
    ] });
    saveFile({ suggestedName: `${symbol}_${method}_hole_out.csv`.replace(/[^a-z0-9_.-]+/gi, "_"), filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(crossValRows(r, { symbol })), stamp) });
  };
  // the scatter: estimate against actual, the 1:1 line
  const W = 220, H = 160, P = 8;
  let plot = null;
  if (r?.n) {
    let lo = Infinity, hi = -Infinity;
    for (const a of [r.actual, r.estimate]) for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const s = (v) => (v - lo) / (hi - lo || 1);
    const step = Math.max(1, Math.ceil(r.n / 1500)); // at most ~1,500 dots drawn
    const dots = [];
    for (let k = 0; k < r.n; k += step) dots.push(<circle key={k} cx={(P + s(r.actual[k]) * (W - 2 * P)).toFixed(1)} cy={(H - P - s(r.estimate[k]) * (H - 2 * P)).toFixed(1)} r="1.6" fill="#2f6fe0" fillOpacity="0.5" />);
    plot = (
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={line} style={{ display: "block", marginTop: 4 }} dir="ltr">
        <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} fill="none" stroke="#94a1b0" />
        <line x1={P} y1={H - P} x2={W - P} y2={P} stroke="#55606e" strokeDasharray="4 3" />
        {dots}
      </svg>
    );
  }
  return (
    <div data-hole-out-check="" style={{ marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="gs-btn gs-btn--sm" disabled={state?.progress != null} onClick={go}
          title={tr("Estimates each hole from the others with this run's settings, to compare variograms, methods and the plain average")}>{tr("Hole-out check")}</button>
        {canRefit && <label title={tr("Without each tested hole: can take minutes.")} style={{ display: "flex", alignItems: "center", gap: 4 }}><input type="checkbox" checked={refit} disabled={state?.progress != null} onChange={(e) => { setRefit(e.target.checked); setState(null); }} />{tr("Per-hole refit")}</label>}{/* #5554 */}
        {state?.progress != null && <span>{Math.round(100 * state.progress)} %</span>}
        {state?.progress != null && <button type="button" className="gs-btn gs-btn--sm" onClick={() => { ac.current?.abort(); setState(null); }}>{tr("Cancel")}</button>}
        {r && <span data-hole-out-line="" title={r.keptFit > 0 ? tr("full fit kept: {k} holes", { k: r.keptFit }) : undefined}>{line}{r.holesNoEstimate > 0 && <>{" · "}{tr("holes with no estimate: {k}", { k: r.holesNoEstimate })}</>}</span>}{/* #5481 */}
        {r?.n > 0 && <button type="button" className="gs-btn gs-btn--sm" onClick={exportCsv}><Download size={12} />{" "}{tr("CSV")}</button>}
        {state?.error && <span style={{ color: "var(--color-warn-text)" }}><ErrorDetails error={state.error} /></span>}
      </div>
      {plot}
    </div>
  );
}
