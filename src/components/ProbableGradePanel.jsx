// TASKS.csv #3962 (P1) — "Probable grade", opened from Targeting > Planned drillholes by its button and with a way back (#5779, group 10: a page of its own): each planned hole's chance of an intercept and the low /
// middle / high (P10 / P50 / P90) of what it cuts, from the drilled composites (Review data\Drill planner\design.md, 1.1-1.2, 3.1 and 5).
// The grade model takes Grade estimation's settings (lib/drillPlanner/predictionInputs.js); the composites are made here as Grade
// estimation makes them (compositeSliced.js), and the model is fitted and sampled in a worker (drillPlannerClient.js). Each prediction is
// frozen on its hole (`prediction`): Predict again replaces it on purpose, a drilled hole keeps its own. Loaded with the pane, not at start.
import React, { useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #5860
import { setKept, useKeptResult } from "../lib/keptState.js"; // #5337
import { landed, noJob } from "../lib/projectJobs.js"; // #5337
import { t as tr } from "../lib/i18n.js";
import { rowsOf } from "../lib/rowTable.js";
import { excludeQAQC } from "../lib/qaqc.js";
import { desurveyHole } from "../lib/desurvey.js";
import { plannedTrace } from "../lib/plannedTrace.js";
import { compositeDownholeSliced, samplePointsSliced } from "../lib/compositeSliced.js";
import { preferredElement } from "../lib/preferredElement.js";
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // #1523 — the project's lead commodity opens the list
import { compositesByHole } from "../lib/drillPlanner/plannedPatches.js";
import { estimateSources, freshSource, suggestedCutoff, modelStamp, predictionRecord, predictionState, predictionId, activeActual, fmt } from "../lib/drillPlanner/predictionInputs.js";
import { runPlanner } from "../lib/drillPlanner/drillPlannerClient.js";
import { prepareKey, prepareWithCache } from "../lib/drillPlanner/prepareCache.js"; // TASKS.csv #5134 / #5135
import { askConfirm } from "../lib/confirmDialog.js";
import { asDrilledOffers, compareToActual, calibration } from "../lib/drillPlanner/adaptive.js"; // TASKS.csv #3962 (P3)
import { drilledCollars } from "../lib/collarStatus.js";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Target } from "./icons.js";
import StepPane from "./StepPane.jsx";
import { StepBox, UnitBox, Squares, NotedBox } from "./tileParts.jsx"; // TASKS.csv #5779 (Matt, 2026-12-26: "as drawn"): style A
import { DetailsIcon, WandIcon } from "./TargetRows.jsx";
import { RightMark } from "./foldMarks.jsx";
import { Caution, HoleChances } from "./PlannedHoleGradeRows.jsx";
import DrillProgramSection from "./DrillProgramSection.jsx"; // TASKS.csv #3962 (P2) — the suggested program, in the same chunk

const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", lineHeight: 1.4 };

export default function ProbableGradePanel({ plannedHoles, collars, survey, voxelModels, desurveyMethod, surfaces = [], onBack, onClose }) {
  const { assays, assayElements, updatePlannedHole, updatePlannedHoles, undoCheckpoint, startProjectJob, getProjectToken } = useStore();
  const projectKey = getProjectToken?.().key ?? ""; // #5337 — a run's result belongs to the project it started in
  const elementUnits = useMemo(() => Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit])), [assayElements]);
  const estimates = useMemo(() => estimateSources(voxelModels), [voxelModels]);
  const symbols = useMemo(() => (assayElements || []).map((e) => e.symbol), [assayElements]);
  const options = useMemo(() => [...estimates, ...symbols.map((s) => freshSource(s, elementUnits[s]))], [estimates, symbols, elementUnits]);
  const lead = useLeadCommodity();
  const [pick, setPick] = useState(null); // null: the newest Grade estimation run, else the lead commodity fitted now
  const source = options.find((o) => o.id === pick) || options.find((o) => o.id === (estimates[0]?.id || `fit:${preferredElement(symbols, "intercepts", lead)}`)) || options[0] || null;
  const unit = source ? source.unit || elementUnits[source.element] || "" : "";
  const shown = source && unit ? gradeUnitLabel(source.element, unit) : unit; // TASKS.csv #5860 — gold in ppm reads g/t; the calculation and the saved record keep `unit`
  const [cutoff, setCutoff] = useState(null), [minLength, setMinLength] = useState(null), [dilution, setDilution] = useState(null);
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0);
  const note = useKeptResult(projectKey, "drill.note"), setNote = (v) => setKept(projectKey, "drill.note", v);
  const error = useKeptResult(projectKey, "drill.error"), setError = (v) => setKept(projectKey, "drill.error", v);
  const newJob = (ac) => (startProjectJob ? startProjectJob({ label: tr("Drill planner"), cancel: () => ac.abort() }) : noJob(tr("Drill planner")));
  const abort = useRef(null);
  const [page, setPage] = useState(plannedHoles.length ? "holes" : "program"), [details, setDetails] = useState(false); // the switch: the planned holes, or a new program
  const step = source?.compositeLengthM || 2;
  const minL = minLength ?? 2 * step, dil = dilution ?? step;
  const todo = plannedHoles.filter((h) => predictionState(h) !== "kept");
  const kept = plannedHoles.length - todo.length;
  // TASKS.csv #3962 (P3) — the adaptive loop: a drilled collar named as a planned hole, or within 10 m of it, offered as its as-drilled hole;
  // the linked holes compared with their real composites (each keeps `actual`), and the calibration over them
  const offers = useMemo(() => asDrilledOffers(plannedHoles, drilledCollars(collars).collars, undefined, survey), [plannedHoles, collars, survey]);
  const toCompare = plannedHoles.filter((h) => h.asDrilledHoleId && h.prediction && !h.prediction.beyond);
  // #5178-#5180: only the results of the grade model and composite length on screen, each still linked to the collar and forecast it was read from, one per drilled hole
  const cal = calibration(plannedHoles.map((h) => activeActual(h, { element: source?.element, step })));
  const link = (o) => updatePlannedHole(o.holeId, { asDrilledHoleId: o.collarId, status: "drilled" });
  const compare = async () => {
    if (!source || !toCompare.length) return;
    setBusy(true); setError(null); setNote(null);
    const ac = new AbortController(); abort.current = ac;
    const done = () => { if (abort.current !== ac) return; setBusy(false); abort.current = null; };
    const job = newJob(ac);
    try {
      const prep = await prepare(ac.signal, setError, false);
      if (!prep) return;
      done(); if (!(await landed(job))) return; // #5337 — into the project it started in; nothing awaited from here to the writes
      const date = new Date().toISOString();
      let n = 0, other = 0;
      try { undoCheckpoint?.(); } catch { /* no history */ }
      const byHole = compositesByHole(prep.points), patches = []; // #5169: the composites grouped once, not scanned for every hole; #5170: the results applied in one update
      for (const h of toCompare) {
        if (h.prediction.element !== source.element || h.prediction.step !== step) { other++; continue; }
        const r = compareToActual(h.prediction, byHole.get(String(h.asDrilledHoleId)) || []);
        if (!r) continue;
        if (r.where !== "none") n++; // #5126: a result with no like-for-like depths is kept (where "none") but not counted as compared
        patches.push([h.id, { actual: { date, pred: predictionId(h.prediction), element: source.element, hole: h.asDrilledHoleId, gt: Number(r.gt.toPrecision(4)), where: r.where, extension: Math.round(r.extension * 100) / 100, short: Math.round(r.short * 100) / 100, values: r.values.map(([m, v]) => [Math.round(m * 100) / 100, Number(v.toPrecision(4))]) } }]);
      }
      updatePlannedHoles(patches);
      try { undoCheckpoint?.(tr("Compare drilled holes")); } catch { /* no history */ }
      setNote({ compared: n, other });
    } catch (e) {
      if (!e?.cancelled) setError(e?.message || String(e));
    } finally { job.end(); done(); }
  };

  // the composites and the fitted model, kept for the session while the data and the source are the same (the program below reuses them).
  // -> { model, values, points } | null (said in `error`, or the weak fit declined)
  // #5134 / #5135: the work is cached by everything it depends on (source settings, unit, step, desurvey method); the weak-fit question is asked on its own
  const prepared = useRef(null);
  const prepare = (signal, onError, ask = true, src = source) => {
    const u = src.unit || elementUnits[src.element] || "", st = src.compositeLengthM || 2;
    return prepareWithCache(prepared, {
      key: prepareKey(src, u, st, desurveyMethod), refs: [assays, collars, survey], ask,
      build: async () => {
        const rows = excludeQAQC(rowsOf(assays));
        const intervals = await compositeDownholeSliced(rows, src.element, u, elementUnits, { length: st, minCoverage: src.minCoverage, capValue: src.capValue }, { signal });
        const { points } = await samplePointsSliced(intervals, collars, survey, desurveyHole, desurveyMethod, { signal });
        const values = points.map((p) => p.value).filter(Number.isFinite);
        const model = await runPlanner({ kind: "fit", points: points.map((p) => ({ x: p.x, y: p.y, z: p.z, value: p.value, hole_id: p.hole_id })), modelType: src.vgModel, searchTrend: src.searchTrend }, { signal });
        if (model.error) { onError(model.error === "few" ? tr("Too few {element} composites for a grade model ({n}).", { n: model.n, element: src.element }) : tr("No variogram range for the {element} normal scores.", { element: src.element })); return null; }
        return { model, values, points };
      },
      confirmWeak: (model) => askConfirm(tr("The variogram of the {element} normal scores fits weakly (r² {r2}): the ranges will be less reliable. Predict anyway?", { element: src.element, r2: fmt(model.fit.rSquared) })),
    });
  };
  const rulesOf = (values) => ({ cutoff: cutoff ?? suggestedCutoff(values), minLength: minL, maxInternalDilution: dil });

  const run = async () => {
    if (!source || !todo.length) return;
    setBusy(true); setError(null); setNote(null); setProgress(0);
    const ac = new AbortController(); abort.current = ac;
    const done = () => { if (abort.current !== ac) return; setBusy(false); abort.current = null; };
    const job = newJob(ac);
    try {
      const prep = await prepare(ac.signal, setError);
      if (!prep) return;
      const { model, values } = prep;
      const cut = rulesOf(values).cutoff;
      const rules = { cutoff: cut, minLength: minL, maxInternalDilution: dil };
      const holes = todo.map((h) => ({ id: h.id, trace: plannedTrace(h).map((p) => ({ md: p.md, x: p.x, y: p.y, z: p.z })) }));
      const preds = await runPlanner({ kind: "predict", model, holes, rules, opts: { step, searchRadius: source.searchRadiusM || model.vg.range } }, { signal: ac.signal, onProgress: setProgress });
      done(); if (!(await landed(job))) return; // #5337
      const stamp = modelStamp(source, model, values), date = new Date().toISOString();
      let beyond = 0;
      const patches = []; // #5170: one update for every hole's forecast
      for (const h of todo) { const p = preds[h.id]; if (!p) continue; if (p.beyond) beyond++; patches.push([h.id, { prediction: predictionRecord(p, { source, model, rules, hole: h, stamp, date }) }]); }
      updatePlannedHoles(patches);
      if (cutoff == null) setCutoff(cut);
      setNote({ n: todo.length, beyond, model, cut });
    } catch (e) {
      if (!e?.cancelled) setError(e?.message || String(e));
    } finally { job.end(); done(); }
  };

  if (!symbols.length) return null;
  const last = plannedHoles.map((h) => h.prediction).filter((p) => p && !p.beyond).sort((x, y) => String(y.date).localeCompare(String(x.date)))[0] || null; // the newest: its rules are the line above the rows
  const newest = plannedHoles.reduce((d, h) => (h.prediction && String(h.prediction.date) > d ? String(h.prediction.date) : d), "");
  const madeOf = source && [tr("{m} m composites of {element}; the variogram is fitted when you press Predict.", { m: fmt(step), element: source.element }),
    source.capValue ? tr("Capped at {v} {unit}, as in Grade estimation.", { v: source.capValue, unit: shown }) : "",
    source.searchTrend ? tr("In the trend \"{name}\".", { name: source.searchTrend.name }) : ""].filter(Boolean).join(" ");
  const modelField = (half) => <label className="tl-field" title={madeOf || undefined}><span>{tr("Grade model")}</span><NotedBox note={!half && source?.id.startsWith("fit:") ? tr("2 m composites") : null}><select value={source?.id || ""} onChange={(e) => { setPick(e.target.value); setCutoff(null); }} disabled={busy}>
    {estimates.length > 0 && <optgroup label={tr("Grade estimation")}>{estimates.map((e) => <option key={e.id} value={e.id}>{`${e.element}: ${e.name}`}</option>)}</optgroup>}
    <optgroup label={tr("2 m composites")}>{options.filter((o) => o.id.startsWith("fit:")).map((o) => <option key={o.id} value={o.id}>{o.element}</option>)}</optgroup>
  </select></NotedBox></label>;
  const offerRows = offers.map((o) => (
    <div key={o.holeId} data-as-drilled-offer="" style={{ ...small, display: "flex", gap: 6, alignItems: "center", color: "var(--color-text)" }}>
      <span style={{ flex: 1 }}>{tr("{plan} looks like {hole}, {d} m away.", { plan: o.holeName, hole: o.collarId, d: Math.round(o.distance) })}</span>
      <button className="gs-btn gs-btn--sm" type="button" onClick={() => link(o)} disabled={busy}>{tr("Link")}</button>
    </div>));
  const ruleFields = (<>
    <UnitBox label={tr("Cut-off ({unit})", { unit: shown })} value={cutoff ?? ""} placeholder={tr("upper quartile")} onChange={(v) => setCutoff(v == null ? null : Math.max(0, v))} disabled={busy} />
    <div className="tl-pair">
      <StepBox label={tr("Min. length (m)")} value={minL} onChange={(v) => setMinLength(Math.max(0, v ?? 0))} disabled={busy} />
      <StepBox label={tr("Dilution (m)")} title={tr("Internal dilution (m)")} value={dil} onChange={(v) => setDilution(Math.max(0, v ?? 0))} disabled={busy} />
    </div>
  </>);
  return (
    <div data-probable-grade="" data-tool-page="">
      <TaskPaneHeader title={tr("Probable grade")} helpId="planned-drillholes" icon={Target} tone="model" onClose={onClose} sub={<small title={tr("Exploration targeting, not a resource estimate: no figure here is a Mineral Resource under NI 43-101 or JORC.")}>{tr("Not a resource estimate")}</small>} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {onBack && <button type="button" data-btn-own="" className="tl-back" autoFocus onClick={onBack}><RightMark />{tr("Planned holes")}</button>}
        <div className="tl-seg tl-seg--page" role="group" aria-label={tr("Probable grade")}>
          <button type="button" data-btn-own="" aria-pressed={page === "holes"} disabled={!plannedHoles.length} onClick={() => setPage("holes")}>{tr("Planned holes")} <bdi>{plannedHoles.length}</bdi></button>
          <button type="button" data-btn-own="" aria-pressed={page === "program"} data-find-door={tr("Drill program")} onClick={() => setPage("program")}>{tr("New program")}</button>
        </div>
        <Caution />
        <div hidden={page !== "holes"}>
          <StepPane id="probable" label={tr("Probable grade")} column top={error && <div role="alert" style={{ ...small, color: "var(--color-danger-fg)" }}>{error}</div>}
            fold={last ? <><b><bdi>{last.element} ≥ {fmt(last.rules.cutoff)} {last.unit ? gradeUnitLabel(last.element, last.unit) : ""}</bdi></b> <span><bdi>{fmt(last.rules.minLength)} m</bdi> · {tr("Dilution")} <bdi>{fmt(last.rules.maxInternalDilution)} m</bdi></span></> : <b>{source?.element}</b>}
            steps={[{ key: "model", label: tr("Grade model"), body: <>{modelField()}{ruleFields}</> }]}
            fineTune={busy && (
              <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                <span style={{ flex: 1 }} role="status">{tr("Predicting… {p} %", { p: Math.round(progress * 100) })}</span>
                <button className="gs-btn" type="button" onClick={() => abort.current?.abort()}>{tr("Cancel")}</button>
              </div>)}
            action={busy ? null : { label: tr(todo.length === 1 ? "Predict {n} hole" : "Predict {n} holes", { n: todo.length }), onClick: run, disabled: !todo.length || !source, icon: <WandIcon size={17} /> }}
            result={{ key: newest || null, body: newest && <HoleChances holes={plannedHoles} />, after: newest && (<>
              {(kept > 0 || offers.length > 0 || toCompare.length > 0 || cal.n > 0) && <div className="tl-card">
                {kept > 0 && <div style={small}>{tr("Drilled holes keep their predictions ({n}).", { n: kept })}</div>}
                {offerRows}
                {toCompare.length > 0 && !busy && <button className="gs-btn gs-btn--block" style={{ marginBottom: 0 }} type="button" onClick={compare}>{tr("Compare drilled holes ({n})", { n: toCompare.length })}</button>}
                {cal.n > 0 && <div data-calibration="" role="status" style={{ ...small, color: cal.overconfident ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>
                  {tr("Calibration: {k} of {n} drilled holes inside their range.", { k: cal.inside, n: cal.n })}
                  {cal.overconfident && " " + tr("Too few: the model is overconfident (check the variogram range).")}
                </div>}
                {note?.compared != null && <div role="status" style={small}>{note.other > 0 ? tr("Compared {n}; {o} are for another element or length.", { n: note.compared, o: note.other }) : tr("Compared {n}.", { n: note.compared })}</div>}
              </div>}
              <Squares items={[{ id: "details", Icon: DetailsIcon, label: tr("Details"), onClick: () => setDetails(!details), on: details }]} />
              {details && <details open><summary style={{ display: "none" }} /><div data-probable-details="" className="tl-card" style={small}>
                {note && note.compared == null && <div role="status">
                  {tr(note.n === 1 ? "Predicted {n} hole at a cut-off of {c} {unit}." : "Predicted {n} holes at a cut-off of {c} {unit}.", { n: note.n, c: fmt(note.cut), unit: shown })}
                  {note.beyond > 0 && " " + tr(note.beyond === 1 ? "{n} hole is beyond the drilling: no prediction." : "{n} holes are beyond the drilling: no prediction.", { n: note.beyond })}
                </div>}
                <div>{madeOf}</div>
                {note && note.compared == null && <div>{tr("From {d} composites in {h} holes. Normal-score variogram: {model}, range {r} m, nugget {nug} % of the sill (r² {r2}).", { d: note.model.n, h: note.model.holes, model: note.model.vg.model, r: fmt(note.model.vg.range), nug: Math.round(note.model.vg.nugget * 100), r2: fmt(note.model.fit.rSquared) })}</div>}
              </div></details>}
            </>) }} />
          {!newest && offers.length > 0 && <div className="tl-card" style={{ marginTop: 10 }}>{offerRows}</div>}
        </div>
        {source && <DrillProgramSection hidden={page !== "program"} modelField={modelField(true)} ruleFields={ruleFields} source={source} unit={unit} step={step} prepare={prepare} rulesOf={rulesOf} onCutoff={(c) => { if (cutoff == null) setCutoff(c); }}
          collars={collars} survey={survey} plannedHoles={plannedHoles} surfaces={surfaces} busyElsewhere={busy} sources={options} unitFor={(o) => o.unit || elementUnits[o.element] || ""} stepFor={(o) => o.compositeLengthM || 2} method={desurveyMethod} />}{/* TASKS.csv #3962 (P2) */}
      </div>
    </div>
  );
}
