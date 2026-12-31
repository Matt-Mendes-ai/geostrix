// TASKS.csv #4963 — Grade estimation's hole-out check (cross-validation): each hole's composites estimated from the other holes with the settings of
// the run shown (lib/estimation.js crossValidate, in the estimation worker), so two variograms, or kriging against IDW, can be compared by the error.
// Figures, a scatter of estimate against actual, and the pairs as CSV. A log10 run is compared in data units.
// TASKS.csv #5779 — opened by the window's button, in place of the swath: kept while hidden (shown false), and started the first time it is shown.
import React, { useEffect, useRef, useState } from "react";
import { Download } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { runEstimation } from "../lib/estimationClient.js";
import { saveFile } from "../lib/desktop.js";
import { toExportCsv } from "../lib/tabular.js";
import { stampLines, withStamp } from "../lib/provenance.js";
import { crossValRows, crossValSettings, crossValStats, holeOutRecord, krigedAlone, krigedLine, noBetter, sawAll, sigText as sig } from "../lib/crossValRows.js";
import { gradeUnitLabel } from "../lib/geochemColumns.js";
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5287
import ErrorDetails from "./ErrorDetails.jsx";
import { Figures } from "./toolParts.jsx";
import { noBetterTip } from "./GradeEstimationCheckRecord.jsx";
import ErrorsByHole from "./GradeEstimationByHole.jsx"; // TASKS.csv #5988
import { version as APP_VERSION } from "../../package.json";

export default function GradeEstimationCrossVal({ run, params, symbol, unit, method, epsg = null, shown = true, disabled = false, onCheck }) {
  const [state, setState] = useState(null); // null | { progress } | { result } | { error }
  const ac = useRef(null);
  const [refit, setRefit] = useState(false); // TASKS.csv #5554 — off: one fit per hole is slow
  const canRefit = run?.opts?.method === "ok" && !!run.opts.variogram?.fitted; // only the run's own fit can be done again
  useEffect(() => { setState(null); return () => ac.current?.abort(); }, [run]); // a new run: a new check
  const asked = useRef(null); // the run it was started for by being shown
  useEffect(() => { if (shown && !disabled && run?.points?.length && asked.current !== run) { asked.current = run; go(); } }, [shown, run, disabled]);
  if (!run?.points?.length || !shown) return null;
  async function go() {
    ac.current?.abort();
    const c = new AbortController(); ac.current = c;
    setState({ progress: 0 });
    try {
      const r = await runEstimation("crossval", run.points, canRefit && refit ? { ...run.opts, refitVariogram: true } : run.opts, { onProgress: (f) => setState({ progress: f }), signal: c.signal });
      if (run.back) for (const a of [r.actual, r.estimate]) for (let i = 0; i < a.length; i++) a[i] = run.back(a[i]); // #1741 — a log10 run, back in data units
      const result = { ...r, ...crossValStats(r.actual, r.estimate), averageRmse: crossValStats(r.actual, r.average).rmse }, refitted = canRefit && refit; // #5382: the average is in data units already
      setState({ refitted, result });
      onCheck?.({ run, record: holeOutRecord(refitted ? { opts: { ...run.opts, refitVariogram: true } } : run, result, { element: params?.element ?? symbol, unit: params?.unit ?? unit }) }); // #5987
    } catch (e) {
      if (!e.cancelled) setState({ error: describeError(runFailure(tr("Hole-out check failed."), e)) });
    }
  }
  const r = state?.result, by = krigedAlone(r); // by: #6128
  const line = r ? tr("{n} of {total} composites, {h} holes: mean error {me}, RMSE {rmse} (plain average {avg}), r {r}", { n: r.n.toLocaleString(), total: r.totalPoints.toLocaleString(), h: r.holesScored, me: sig(r.meanError), rmse: sig(r.rmse), avg: sig(r.averageRmse), r: sig(r.correlation) }) : "";
  const exportCsv = () => {
    const stamp = stampLines({ tool: "Grade estimation hole-out check", version: APP_VERSION, epsg, params: [
      `Element: ${symbol} (${gradeUnitLabel(symbol, unit)}) | method ${method} | each hole's composites estimated from the other holes with the run's settings`,
      `${r.n} of ${r.totalPoints} composites, ${r.holesScored} of ${r.totalHoles} holes scored${r.capped ? " (a stable sample)" : ""}${r.skipped ? `; checked but not estimated: composites ${r.skipped}, whole holes ${r.holesNoEstimate}` : ""} | mean error ${sig(r.meanError)} | RMSE ${sig(r.rmse)} (the plain average of the other holes: ${sig(r.averageRmse)}) | correlation ${sig(r.correlation)}`,
      ...(by ? [`Of the ${r.n} composites: ${krigedLine(by, sig)}`] : []), // #6128
      ...crossValSettings(state.refitted ? { ...run, opts: { ...run.opts, refitVariogram: true } } : run, params, r.keptFit, r), // #5481, #5554; r: #5990
    ] });
    saveFile({ suggestedName: `${symbol}_${method}_hole_out.csv`.replace(/[^a-z0-9_.-]+/gi, "_"), filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(crossValRows(r, { symbol })), stamp) });
  };
  // the scatter: estimate against actual, the 1:1 line
  const W = 300, H = 300, P = 8, u = gradeUnitLabel(symbol, unit), withU = (v) => (u ? `${v} ${u}` : v);
  let plot = null, ends = null;
  if (r?.n) {
    let lo = Infinity, hi = -Infinity;
    for (const a of [r.actual, r.estimate]) for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
    ends = [sig(lo), withU(sig(hi))]; // the plot's own corners: both axes run between them
    const s = (v) => (v - lo) / (hi - lo || 1);
    const step = Math.max(1, Math.ceil(r.n / 1500)); // at most ~1,500 dots drawn
    const dots = [];
    for (let k = 0; k < r.n; k += step) dots.push(<circle key={k} cx={(P + s(r.actual[k]) * (W - 2 * P)).toFixed(1)} cy={(H - P - s(r.estimate[k]) * (H - 2 * P)).toFixed(1)} r="1.6" fill="#2f6fe0" fillOpacity="0.5" />);
    plot = (
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={line} style={{ display: "block", flex: "none", border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg-subtlest)" }} dir="ltr">
        <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} fill="none" stroke="#94a1b0" />
        <line x1={P} y1={H - P} x2={W - P} y2={P} stroke="#55606e" strokeDasharray="4 3" />
        {dots}
      </svg>
    );
  }
  const s2 = (v) => <bdi dir="ltr">{v}</bdi>, busy = state?.progress != null;
  return (
    <div data-hole-out-check="" style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <b title={tr("Estimates each hole from the others, to compare variograms, methods and the plain average")}>{tr("Hole-out check")}</b>
        {canRefit && <label title={tr("Without each tested hole: takes minutes.")} style={{ display: "flex", alignItems: "center", gap: 4 }}><input type="checkbox" checked={refit} disabled={busy || disabled} onChange={(e) => { setRefit(e.target.checked); setState(null); }} />{tr("Per-hole refit")}</label>}{/* #5554 */}
        {!state && <button type="button" className="gs-btn gs-btn--sm" disabled={disabled} onClick={go}>{tr("Run")}</button>}
        {busy && <span role="status">{Math.round(100 * state.progress)} %</span>}
        {busy && <button type="button" className="gs-btn gs-btn--sm" onClick={() => { ac.current?.abort(); setState(null); }}>{tr("Cancel")}</button>}
        {r?.n > 0 && <button type="button" className="gs-btn gs-btn--sm" disabled={disabled} style={{ marginInlineStart: "auto" }} onClick={exportCsv}><Download size={12} />{" "}{tr("CSV")}</button>}
        {state?.error && <span style={{ color: "var(--color-warn-text)" }}><ErrorDetails error={state.error} /></span>}
      </div>
      {r && <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
        {plot && <div>
          <div dir="ltr" data-hole-out-axes="" style={{ display: "grid", gridTemplateColumns: "auto auto", columnGap: 4, width: "fit-content", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-end" }}><span>{ends[1]}</span><span>{ends[0]}</span></div>{plot}
            <span /><div style={{ display: "flex", justifyContent: "space-between" }}><span>{ends[0]}</span><span>{ends[1]}</span></div>
          </div>
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: 4 }}>{tr("Across: assayed. Up: estimated from other holes.")}</div></div>}
        <div style={{ flex: "1 1 240px", color: "var(--color-text)" }}>
          <Figures tight data-hole-out-line="" tiles={[
            [tr("Composites"), s2(`${r.n.toLocaleString()} / ${r.totalPoints.toLocaleString()}`), tr("{n} holes", { n: r.holesScored })],
            [tr("Correlation (r)"), s2(sig(r.correlation))],
            [tr("Typical error (RMSE)"), s2(withU(sig(r.rmse))), tr("plain average: {v}", { v: withU(sig(r.averageRmse)) }), noBetter(r) ? "some" : null, noBetterTip()],
            [tr("Mean error"), s2(withU(sig(r.meanError)))],
            by && [tr("Inverse distance"), s2(by.idw.toLocaleString()), by.rmse == null ? null : tr("RMSE, kriged alone: {v}", { v: withU(sig(by.rmse)) }), "some", tr("No unique kriging solution there.")], // #6128
            r.keptFit > 0 && [tr("Full fit kept"), s2(r.keptFit), tr("holes")],
            r.holesNoEstimate > 0 && [tr("Holes with no estimate"), s2(r.holesNoEstimate), null, "some"], // #5481
          ]} />
          {canRefit && !state.refitted && <div style={{ marginTop: 8, color: "var(--color-text-secondary)" }}>{tr("Variogram fitted with the tested hole too: error can read low.")}</div>}{/* #5988: as the CSV says (#5481) */}
          {sawAll(r) && <div data-surface-saw-all="" style={{ marginTop: 8, color: "var(--color-text-secondary)" }}>{tr("The surface used every hole: error reads low.")}</div>}{/* #5990 */}
        </div>
      </div>}
      {r?.n > 0 && <ErrorsByHole result={r} unit={u} />}
    </div>
  );
}
