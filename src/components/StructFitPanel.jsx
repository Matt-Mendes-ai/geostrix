// TASKS.csv #2640 (Stage 1) — "Which contacts can this survey see?": the sensitivity pass of a structure-based inversion, inside Geophysics >
// Gravity / Magnetics beside the geology forward model (#760). It reads the last GemPy run of this project (store.lastImplicitRequest), asks for
// the properties of its units and the interpreted points to test (drillhole contacts never move), and runs the engine's 'structfit' job
// (python-sidecar/app/geophys/structfit.py): for each point, how much the survey's response changes per metre the contact moves, in the survey's
// own uncertainty, and the shift that would move the data by one uncertainty. Vertical moves only.
// TASKS.csv #2640 Stage 2 — then 'Fit the seen points': the same job in 'fit' mode moves the seen points (each within the distance typed) until the
// model's response matches the readings to their stated uncertainty, and lists the moves (from, to, metres) for audit.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { useKeptState, useKeptPane, keptRef } from "../lib/keptState.js";
import { saveFile } from "../lib/desktop.js";
import { runStructfitJob } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { requestModuleAction } from "../lib/menuRequests.js"; // #2640 Stage 2 — the fitted model as a new version
import { movableSurfaces, propertyUnits, modelProblem, buildStructfitRequest, everyNth, resultRows, verdictPoints, recordIsFull, buildFitRequest, fitRows, fitPointsCsv, FIT_STOPPED, MAX_FIT_POINTS, recordWithFit } from "../lib/structFit.js";
import { SURVEY_METHODS, surveyKey } from "../lib/geophysSurveys.js";
import { t as tr } from "../lib/i18n.js";
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #3939 — detail behind a closed More
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";
import InResultArea from "./InResultArea.jsx"; // TASKS.csv #5779: the points' table is in the main area
import InfoButton from "./InfoButton.jsx";
import { FoldCard } from "./CardPane.jsx";
import { PanelFigures, PickBox, UnitBox } from "./tileParts.jsx";
import { figure, livePicks, movedShown, notices, pointTable, tenths } from "../lib/structFitTable.js";

const MAX_PICKED = 20, FIT_ROUNDS = 6;
const intoView = (el) => el?.scrollIntoView?.({ block: "nearest" }); // what is missing is said under the buttons, which can be at the panel's bottom edge

const NO_VALUES = { props: {}, resolve: false, bounds: {} };
// of: the survey and its method; what: the choice of forward model, first in the first card; fineTune: the pane's own fold, over the buttons; resultSlot: the main area
export default function StructFitPanel({ method, of: runOf = "", unit, keptScope, prepareForward, unc, setUnc, what = null, fineTune = null, resultSlot = null }) {
  const { lastImplicitRequest: record, setLayers, updateGeophysSurvey, goToModule } = useStore(); // goToModule: #2640 Stage 2
  // #5779: the units' values are the method's own (a density is not a susceptibility), the test and the fit their survey's and method's own
  const [form, setSt] = useKeptState(keptScope, "inversion.structfit", { surface: "", picked: [], maxM: "", by: {} }), st = { ...form, ...(form.by?.[method] || NO_VALUES) };
  // #5483 — a run, its progress and its tables stay with the project: this pane is mounted again by a tab switch and a change of language
  const [busy, setBusy] = useKeptPane(keptScope, "structfit.busy", null);
  const [msg, setMsg] = useKeptPane(keptScope, `structfit.msg|${runOf}`, null);
  const [out, setOut] = useKeptPane(keptScope, `structfit.out|${runOf}`, null); // { result, rows, units, request }
  const [fit, setFit] = useKeptPane(keptScope, `structfit.fit|${runOf}`, null); // #2640 Stage 2 — { result, rows }
  const abort = keptRef(keptScope, "structfit.abort");
  const surfaces = useMemo(() => movableSurfaces(record), [record]);
  const units = useMemo(() => propertyUnits(record), [record]);
  const problem = modelProblem(record);
  const surf = surfaces.find((s) => s.name === st.surface) || surfaces.find((s) => s.points.length) || null;
  const set = (patch) => setSt((p) => ({ ...p, ...patch }));
  const setValues = (patch) => setSt((p) => ({ ...p, by: { ...p.by, [method]: { ...NO_VALUES, ...p.by?.[method], ...patch } } }));
  const picked = useMemo(() => livePicks(surfaces, st.picked), [surfaces, st.picked]);
  const [shown, setShown] = useState(0); // "Show the points in 3D" also turns the main area to the 3D view: one more each time
  const [open, setOpen] = useState(""); // the folded card that is open: values | points
  useEffect(() => { setOpen(""); }, [out]); // a new test folds them

  // TASKS.csv #3632 — the tested points into the 3D View, coloured by their sensitivity (a geophysics point survey, replaced by a new run)
  const show3d = () => {
    const name = `${method === "mag" ? "Magnetics" : "Gravity"} · contact sensitivity`;
    const rows = verdictPoints(out.rows, name);
    if (!rows.length) { setMsg({ ok: false, text: tr("No tested point has a sensitivity to show.") }); return; }
    setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...rows] }));
    updateGeophysSurvey(name, { method: "structfit_sens", units: SURVEY_METHODS.structfit_sens.units });
    setShown((n) => n + 1);
    setMsg({ ok: true, text: tr("Added \"{name}\": {n} tested points in StrixViewer, coloured by log₁₀ σ per m (the warm end: the survey sees that contact).", { name, n: rows.length }) });
  };
  const blocked = metresBlock(); // TASKS.csv #5340
  const run = async () => {
    setMsg(null);
    if (blocked) { setMsg({ ok: false, text: blocked }); return; }
    const p = prepareForward?.();
    if (!p || p.problems) { setMsg({ ok: false, text: (p?.problems || [tr("Set up the survey first.")]).join(" ") }); return; }
    const built = buildStructfitRequest({
      record, method, stations: p.request.stations, observed: p.request.observed, uncertainty: unc, field: p.request.field,
      props: st.props, movable: picked, maxM: st.maxM,
      resolve: st.resolve ? Object.fromEntries(units.map((u) => [u.id, [st.bounds?.[u.id]?.lo ?? "", st.bounds?.[u.id]?.hi ?? ""]])) : null,
    });
    if (built.problems) { setMsg({ ok: false, text: built.problems.map((x) => tr(x)).join(" ") }); return; }
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy({ text: tr("Starting the Python engine…") });
    const res = await runStructfitJob(built.request, { signal: ctl.signal, onProgress: (ev) => setBusy({ text: ev.stage === "points" && ev.iter && ev.maxIter ? tr("Point {k} of {n}.", { k: ev.iter, n: ev.maxIter - 1 }) + (Number.isFinite(ev.etaS) ? " " + tr("About {s} s left.", { s: ev.etaS }) : "") : ev.message || tr("Working…") }) }).catch((e) => ({ ok: false, error: e.message })); // #5483: never left 'busy'
    abort.current = null;
    setBusy(null);
    if (!res.ok) { setMsg({ ok: false, text: res.cancelled ? tr("Cancelled.") : res.error }); return; }
    setOut({ result: res.data, rows: resultRows(res.data, record), units, request: built.request, at: Date.now() });
    setFit(null);
    setMsg({ ok: true, text: tr("Tested {n} point(s) in {s} s.", { n: res.data.points.length, s: Math.round(res.data.seconds) }) });
  };

  // TASKS.csv #2640 Stage 2 — the fit of the points the pass found seen (at most MAX_FIT_POINTS, each with the distance it was tested with)
  // #5779: a seen point whose tick was taken off since is left where it is
  const ticked = useMemo(() => new Set(pointTable({ surfaces, picked, tested: out?.rows }).rows.filter((r) => r.on).map((r) => r.test)), [surfaces, picked, out]);
  const seenPoints = (out?.rows || []).filter((r) => r.verdict === "seen" && ticked.has(r)).slice(0, MAX_FIT_POINTS);
  const runFit = async () => {
    setMsg(null);
    if (blocked) { setMsg({ ok: false, text: blocked }); return; }
    const p = prepareForward?.();
    if (!p || p.problems) { setMsg({ ok: false, text: (p?.problems || [tr("Set up the survey first.")]).join(" ") }); return; }
    const built = buildFitRequest({
      record, method, stations: p.request.stations, observed: p.request.observed, uncertainty: unc, field: p.request.field,
      props: out?.result?.resolved ? { ...out.result.properties } : st.props, // the re-solved values when the pass re-solved them
      movable: seenPoints.map((r) => ({ surface: r.surface, index: r.index, maxM: r.maxM })), maxM: st.maxM,
    }, { maxIter: FIT_ROUNDS });
    if (built.problems) { setMsg({ ok: false, text: built.problems.map((x) => tr(x)).join(" ") }); return; }
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy({ text: tr("Starting the Python engine…") });
    const res = await runStructfitJob(built.request, { signal: ctl.signal, onProgress: (ev) => setBusy({ text: (ev.message || tr("Working…")) + (Number.isFinite(ev.etaS) ? " " + tr("About {s} s left.", { s: ev.etaS }) : "") }) }).catch((e) => ({ ok: false, error: e.message })); // #5483: never left 'busy'
    abort.current = null;
    setBusy(null);
    if (!res.ok) { setMsg({ ok: false, text: res.cancelled ? tr("Cancelled.") : res.error }); return; }
    setFit({ result: res.data, rows: fitRows(res.data, record), record, at: Date.now() }); // record: the run the fit started from
    setMsg({ ok: true, text: tr("Fit in {s} s ({n} model solves).", { s: Math.round(res.data.seconds), n: res.data.solves }) });
  };
  const saveFitCsv = () => saveFile({ suggestedName: "structure_fit_points.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: fitPointsCsv(fit.rows) });
  // the fitted heights run through the app's own model run, at its full resolution, as '<surface> (fitted)' beside the original (never over it)
  const runFittedVersion = () => { requestModuleAction("run-fitted-model", { record: recordWithFit(fit.record || record, fit.rows) }); goToModule?.("viewer"); };

  // TASKS.csv #5779 (group 14, Matt's yes of 2026-12-27) — as drawn: the choices in the side panel, and one table in the main area where a point keeps its row from the tick to the
  // test and the fit. After a test the two cards of choices are one line each, over the figures.
  const grav = method === "grav", nameOf = (u) => (u.label == null ? tr("Background") : u.label), text = (n) => (n == null ? "" : String(n)), boxed = (v) => (v === "" || v == null ? null : v);
  const ready = !!method && !problem, unitOf = grav ? "g/cm³" : "SI";
  const toggle = useCallback((r) => setSt((p) => { const has = (p.picked || []).some((m) => m.surface === r.surface && m.index === r.index);
    return { ...p, picked: has ? p.picked.filter((m) => !(m.surface === r.surface && m.index === r.index)) : [...(p.picked || []), { surface: r.surface, index: r.index }] }; }), [setSt]);
  const table = useMemo(() => pointTable({ surfaces, picked, tested: out?.rows, fitted: fit?.rows }), [surfaces, picked, out, fit]);
  const seen = (out?.rows || []).filter((r) => r.verdict === "seen").length, loose = (out?.rows || []).filter((r) => r.verdict === "not constrained").length, none = (out?.rows || []).filter((r) => r.verdict === "none").length;
  const ofAll = out?.rows?.length === 1 ? tr("of {n} point", { n: 1 }) : tr("of {n} points", { n: out?.rows?.length ?? 0 });
  const of = [record?.at, out?.at, fit?.at].join("|"); // the model run, the test and the fit on screen: a new one brings the table back from the 3D view

  const valuesForm = (<>
    <div className="tl-two">
      <UnitBox label={`${tr("Data uncertainty")} (${unit})`} min="0" value={boxed(unc?.floor)} onChange={(n) => setUnc?.((u) => ({ ...u, floor: text(n) }))} aria-label={tr("Uncertainty floor ({unit})", { unit })} />
      <UnitBox label={`${tr("+ percent")} (%)`} min="0" placeholder="0" value={boxed(unc?.percent)} onChange={(n) => setUnc?.((u) => ({ ...u, percent: text(n) }))} aria-label={tr("Uncertainty, percent of each reading")} />
    </div>
    <div role="group" aria-label={`${grav ? tr("Density") : tr("Susceptibility")} (${unitOf})`}>
      <div className="sf-name">{grav ? tr("Density") : tr("Susceptibility")}, <bdi dir="ltr">{unitOf}</bdi></div>
      <div className="cp-three cp-three--even">{units.map((u) => (
        <label key={u.id} className="tl-field"><span title={nameOf(u)}>{nameOf(u)}</span><div className="tl-box" dir="ltr"><NumberInput allowEmpty value={boxed(st.props?.[u.id])} onChange={(n) => setValues({ props: { ...st.props, [u.id]: text(n) } })} aria-label={`${nameOf(u)} (${unitOf})`} /></div></label>))}</div>
    </div>
    <label className="cp-tick"><input type="checkbox" checked={!!st.resolve} onChange={(e) => setValues({ resolve: e.target.checked })} /><span>{grav ? tr("Also re-solve the densities") : tr("Also re-solve the susceptibilities")}</span></label>
    {st.resolve && (<>
      {units.filter((u) => u.id > 1).map((u) => (
        <div key={u.id} className="sf-bounds"><span title={nameOf(u)}>{nameOf(u)}</span>
          <div className="tl-box" dir="ltr"><NumberInput placeholder={tr("from")} allowEmpty value={boxed(st.bounds?.[u.id]?.lo)} onChange={(n) => setValues({ bounds: { ...st.bounds, [u.id]: { ...st.bounds?.[u.id], lo: text(n) } } })} aria-label={tr("Lowest value of {u}", { u: nameOf(u) })} /></div>
          <div className="tl-box" dir="ltr"><NumberInput placeholder={tr("to")} allowEmpty value={boxed(st.bounds?.[u.id]?.hi)} onChange={(n) => setValues({ bounds: { ...st.bounds, [u.id]: { ...st.bounds?.[u.id], hi: text(n) } } })} aria-label={tr("Highest value of {u}", { u: nameOf(u) })} /></div>
        </div>))}
      <MoreFold style={{ marginBottom: 0 }}><span className="cp-note">{tr("Keep the entered values unless you know better: free re-solving can hide a geometry misfit, and densities are often measured. Needs the readings; contacts are tested with the re-solved values, against the background as entered.")}</span></MoreFold>{/* #4090 */}
    </>)}
  </>);
  const pointsForm = (head) => (<>
    <div className="sf-points">{head && <b>{tr("Points")}</b>}<bdi dir="ltr">{picked.length} / {MAX_PICKED}</bdi><i />
      <button className="gs-btn gs-btn--sm" type="button" disabled={!surf} title={tr("Spread up to 20 over this surface")} onClick={() => set({ picked: [...picked.filter((m) => m.surface !== surf.name), ...everyNth(surf.points, surf.name, 20)].slice(0, 20) })}>{tr("Spread out")}</button>
      <button className="gs-btn gs-btn--sm" type="button" onClick={() => set({ picked: [] })}>{tr("Clear")}</button></div>
    <div className="tl-two">
      <PickBox label={tr("Surface")} name={tr("Surface to test")} value={surf?.name || ""} onChange={(v) => set({ surface: v })} options={surfaces.filter((s) => s.points.length).map((s) => [s.name, `${s.name} (${s.points.length})`])} />
      <UnitBox label={tr("Each may move (m)")} min="0" value={boxed(st.maxM)} onChange={(n) => set({ maxM: text(n) })} aria-label={tr("Distance each point may move (m)")} />
    </div>
  </>);
  const values = [`${unc?.floor || "–"} ${unit}${Number(unc?.percent) > 0 ? ` + ${unc.percent} %` : ""}`, ...units.map((u) => boxed(st.props?.[u.id]) ?? "–")].join(" · ") + ` ${unitOf}`;

  return (<>
    <div className="tl-card">{what}
      {/* TASKS.csv #4090 — the caution in view; how it works behind the ? */}
      <div className="sf-caution"><span className="cp-note">{tr("Potential fields cannot fix a depth: this never says where a contact is.")}</span>
        <InfoButton title={tr("Which contacts can this survey see?")} width={420} text={[
          tr("Each ticked point is nudged up a quarter cell and the response computed again: the table gives the move the survey would notice."),
          tr("Points move vertically only. Points from drillhole contacts are observations and never move."),
          recordIsFull(record) ? tr("The model is rebuilt from this project's last model run as sent: relation (erode or onlap), conformable packages, fault offsets, potential-field range and precision.") : tr("The model is rebuilt from this project's last model run with each unit eroding those below; a run with onlap, conformable packages or a custom range may differ."),
          tr("The background is the space above every top, outside the model."),
          tr("The floor is required and never assumed: it sets how much a change in the data counts. The same values as the inversion's."),
          tr("Each point costs one model solve; a run estimated over 10 minutes is refused before it starts."),
          tr("Fit moves the seen points within your distance until the response matches the readings to their stated uncertainty; steps that change which units touch are refused. Each of its rounds (at most {n}) solves the model once per point. Cancel stops it between solves.", { n: FIT_ROUNDS }),
          tr("The fit uses at most 32 cells a side. A new version runs the fitted model at full resolution in 3D Modelling, each surface named '(fitted)'; the original model is not changed."),
        ].map((s, i) => <p key={i} style={{ margin: "0 0 6px" }}>{s}</p>)} /></div>
      {ready && !out && valuesForm}
    </div>
    {ready && !out && <div className="tl-card">{pointsForm(true)}</div>}
    {out && (<>
      {ready && <><FoldCard label={grav ? tr("Uncertainty and density") : tr("Uncertainty and susceptibility")} sum={<bdi dir="ltr">{values}</bdi>} open={open === "values"} onOpen={(o) => setOpen(o ? "values" : "")}>{valuesForm}</FoldCard>
      <FoldCard label={tr("Points to test")} sum={<>{tr("{n} of at most {m}", { n: picked.length, m: MAX_PICKED })} · <bdi dir="ltr">±{st.maxM || "–"} m</bdi></>} open={open === "points"} onOpen={(o) => setOpen(o ? "points" : "")}>{pointsForm(false)}</FoldCard></>}
      <div className="tl-card" role="region" aria-label={tr("Result")}>
        <PanelFigures tiles={[[tr("Seen"), String(seen), ofAll], fit ? [tr("Misfit"), figure(fit.result.rmsEnd), tr("from {v}", { v: figure(fit.result.rmsStart) })] : [tr("Not constrained"), String(loose), ofAll], none > 0 && [tr("no contact here"), String(none)]]} />
        {fit ? <div className="cp-note">{tr("The result is one geometry that fits, not the answer.")}</div>
          : seen > 0 && <div className="cp-note">{tr("Moves the seen points (at most {n}) to match the readings. The result is one geometry that fits, not the answer.", { n: MAX_FIT_POINTS })}</div>}
      </div>
    </>)}
    {fineTune}
    {ready && blocked && <MetresNote />}
    {ready && (busy ? (
      <div className="tl-card" role="status"><div>{busy.text}</div><button className="gs-btn gs-btn--block" style={{ marginBottom: 0 }} type="button" onClick={() => abort.current?.abort()}>{tr("Cancel")}</button></div>
    ) : (
      <div className="cp-go">
        <button className={out && seenPoints.length ? "gs-btn" : "gs-btn gs-btn--primary"} style={{ justifyContent: "center", marginBottom: 0 }} type="button" disabled={!!blocked} onClick={run}>{out ? tr("Test again") : tr("Test the points")}</button>
        {seenPoints.length > 0 && <button className="gs-btn gs-btn--primary" style={{ justifyContent: "center", marginBottom: 0, flexGrow: 1.3 }} type="button" disabled={!!blocked} onClick={runFit} /* gs-primary-alt: once points are seen the fit is the next step, and Test again is plain */>{seenPoints.length === 1 ? tr("Fit the point") : tr("Fit the {n} points", { n: seenPoints.length })}</button>}
      </div>))}
    {msg && <div key={msg.text} ref={msg.ok ? undefined : intoView} role={msg.ok ? "status" : "alert"} className="cp-note" style={msg.ok ? undefined : { color: "var(--color-danger-fg)" }}>{msg.text}</div>}
    <InResultArea slot={resultSlot} wide view={tr("Points")} id="contacts" of={of} scene={shown} head={<><b>{tr("Contacts")}</b>{ready && <span className="sf-of">{record.surfaces.length === 1 ? tr("model from {tool}, 1 surface", { tool: record.tool || tr("last run") }) : tr("model from {tool}, {n} surfaces", { tool: record.tool || tr("last run"), n: record.surfaces.length })}</span>}</>}>
      <div className="cp-main" data-tiles="">
        {!ready && <div className="tl-card" role="status">{!method ? tr("Choose magnetics or gravity first.") : tr(problem)}</div>}
        {(ready || out) && (<>{/* a result stays when the model or the survey behind it is gone */}
          <div className="tl-card">
            {fit ? (<>
              <div style={{ color: "var(--color-text)" }}>{tr(FIT_STOPPED[fit.result.stopped] || fit.result.stopped)} {tr("Misfit in uncertainties: {a} at the start, {b} after ({r} round(s)).", { a: figure(fit.result.rmsStart), b: figure(fit.result.rmsEnd), r: fit.result.history.length - 1 })}</div>
              {fit.rows.some((r) => r.atLimit) && <div>{tr("A point at the limit of its distance: the survey would move it further. Check the unit values and the uncertainty before allowing more.")}</div>}
              {fit.result.history.some((h) => h.reasons?.length) && <div>{tr("Steps refused: {list}", { list: [...new Set(fit.result.history.flatMap((h) => h.reasons || []))].slice(0, 3).join("; ") })}</div>}
            </>) : out ? <div>{tr("Seen: the survey would notice a move within your distance. Not constrained: it would not, so a fit could move that contact freely.")}</div>
              : surf?.fromHoles > 0 && <div>{tr("{n} of the {surface} points come from drillhole contacts and cannot move.", { n: surf.fromHoles, surface: surf.name })}</div>}
            {out?.result?.resolved && (<div>
              <div>{tr("Unit values re-solved from the survey, beside the ones entered (misfit in uncertainties: {a} re-solved, {b} entered):", { a: figure(out.result.resolved.rms), b: figure(out.result.resolved.rmsEntered) })}</div>
              <div style={{ color: "var(--color-text)" }}>{out.units.filter((u) => u.id > 1 && out.result.resolved.properties[String(u.id)] != null).map((u, i) => <React.Fragment key={u.id}>{i > 0 && " · "}{nameOf(u)}: <bdi dir="ltr">{figure(+out.request.properties[String(u.id)])} → {figure(out.result.resolved.properties[String(u.id)])}</bdi></React.Fragment>)}</div>
              <div>{tr("Base level removed: {v} ({unit}).", { v: figure(out.result.resolved.baseLevel), unit })}</div>
            </div>)}
            {table.more && <div>{tr("The first 400 points are listed; use the button to spread points over all of them.")}</div>}
            <PointTable rows={table.rows} tested={!!out} fitted={!!fit} full={picked.length >= MAX_PICKED} onToggle={toggle} />
          </div>
          {out && <div className="cp-bar">
            {fit?.rows.some((r) => r.constrained && Math.abs(r.movedM) > 1e-6) && <button className="gs-btn" type="button" disabled={!!blocked} onClick={runFittedVersion}>{tr("Run the fitted model as a new version")}</button>}
            <button className="gs-btn" type="button" onClick={show3d}>{tr("Show the points in 3D")}</button><i />
            {fit && <button className="gs-btn" type="button" title={tr("Save the moved points (CSV)")} onClick={saveFitCsv}>{tr("CSV")}</button>}
          </div>}
        </>)}
      </div>
    </InResultArea>
  </>);
}

// its own component: typing in the side panel does not draw a long table again
const PointTable = React.memo(function PointTable({ rows, tested, fitted, full, onToggle }) {
  const num = (v) => <bdi dir="ltr">{v}</bdi>, whole = (v) => num(Math.round(v).toLocaleString());
  return (
    <div className="sf-scroll"><table className={tested ? "sf-table sf-table--tested" : "sf-table"} aria-label={tr("Which contacts the survey can see")}>
      <thead><tr><th /><th>{tr("Point")}</th><th className="sf-n sf-xy">{tr("Easting")}</th><th className="sf-n sf-xy">{tr("Northing")}</th><th className="sf-n">{tr("Elevation (m)")}</th>
        {tested && <><th title={tr("The shift that moves the readings by one uncertainty")}>{tr("Notices a move of (m)")}</th><th>{tr("Verdict")}</th></>}
        {fitted && <><th className="sf-n">{tr("Fitted (m)")}</th><th className="sf-n">{tr("Moved (m)")}</th></>}</tr></thead>
      <tbody>{rows.map((r) => { const t = r.test, f = r.fit, isSeen = t?.verdict === "seen"; return (
        <tr key={r.key} title={tested ? `${Math.round(r.x).toLocaleString()}, ${Math.round(r.y).toLocaleString()}` : undefined}>
          <td>{r.current && <input type="checkbox" checked={r.on} disabled={!r.on && full} onChange={() => onToggle(r)} aria-label={`${r.surface} #${r.index + 1}`} />}</td>
          <td><bdi>{r.surface} #{r.index + 1}</bdi></td><td className="sf-n sf-xy">{whole(r.x)}</td><td className="sf-n sf-xy">{whole(r.y)}</td><td className="sf-n">{num(tenths(r.z))}</td>
          {tested && (t ? <><td title={`${tr("σ per m")}: ${figure(t.rmsPerM)}`} className={isSeen ? undefined : "sf-dim"}><span className="sf-move">{num(notices(t))}{isSeen && <i style={{ "--share": Math.min(1, t.shiftForOneSigma / t.maxM) || 0 }} aria-hidden="true" />}</span></td>
            <td className={isSeen ? undefined : "sf-dim"}>{isSeen ? <b>{tr("seen")}</b> : t.verdict === "none" ? tr("no contact here") : tr("not constrained")}</td></> : <><td /><td /></>)}
          {fitted && (f ? <><td className="sf-n">{num(tenths(f.z))}</td><td className={f.constrained ? "sf-n" : "sf-n sf-dim"} title={`${tr("Allowed (m)")}: ${figure(f.maxM)}`}>{f.constrained ? <b>{num(movedShown(f.zStart, f.z))}</b> : tr("not constrained")}{f.atLimit && <> {tr("(at the limit)")}</>}</td></>
            : <><td className="sf-n sf-dim">–</td><td className="sf-n sf-dim">–</td></>)}
        </tr>); })}</tbody>
    </table></div>
  );
});
