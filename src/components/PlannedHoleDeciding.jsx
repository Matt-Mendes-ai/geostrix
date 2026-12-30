// TASKS.csv #5303 — "Deciding hole" (Targeting > Planned holes): where the next hole would best tell two interpretations of the same holes apart
// (Adnan Afa, LinkedIn), or, with one interpretation and its sensitivity ensemble (#757), where the model is most uncertain. The scorer is
// lib/drillPlanner/decidingHole.js, run in the drill planner's worker on the planner's own candidates (every drilled pad x the program's bearings and dips);
// each solved model is the compact block of #5301b. Matt's decisions (2026-12-21): disagreement per metre drilled, per dollar when drilling rates are set,
// two interpretations at a time. Lazy: nothing here is in the startup bundle (PlannedHoleParts renders it only when there is something to compare).
import React, { useMemo } from "react";
import { useKeptPane, keptRef, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5483
import { useStore } from "../lib/store.jsx";
import { t as trRaw } from "../lib/i18n.js";
import { currencyOf, withCurrency, moneyText } from "../lib/currency.js";
import { drilledCollars } from "../lib/collarStatus.js";
import { unitBlockOf } from "../lib/interpretations.js";
import { nextHoleId, namedHoles } from "../lib/holeSeries.js";
import { padsFromCollars, candidateHoles, PROGRAM_DEFAULTS } from "../lib/drillPlanner/program.js";
import { runPlanner } from "../lib/drillPlanner/drillPlannerClient.js";
import { columnText, withGround } from "../lib/drillPlanner/decidingHole.js"; // TASKS.csv #6097
import { terrainGroundAt } from "../lib/viewer/geomath.js"; // TASKS.csv #6105
import { own } from "../lib/bidiText.js";
import AdvancedFold from "./AdvancedFold.jsx";
import { PickBox } from "./tileParts.jsx"; // TASKS.csv #5946
import { decidingOrigin } from "../lib/plannedOrigin.js"; // TASKS.csv #6001
import { Note } from "./plannedHoleFields.jsx";

const english = (k, v) => String(k).replace(/\{(\w+)\}/g, (_, n) => (v && v[n] != null ? v[n] : "")); // project data stays English (CLAUDE.md)
const isEntropy = (m) => m?.source === "gempy-ensemble" && /^Entropy/.test(m.name || "");

export default function DecidingHolePane({ collars }) {
  const { project, interpretations, terrain, voxelModels, plannedHoles, addPlannedHole, undoCheckpoint, getProjectToken } = useStore();
  const cur = currencyOf(project), tr = (k, v) => withCurrency(trRaw(k, v), cur);
  const rates = project?.drillRates || {};
  const list = interpretations?.list || [];
  const entropies = useMemo(() => (voxelModels || []).filter(isEntropy), [voxelModels]);
  const bases = useMemo(() => {
    const out = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) out.push({ key: `p:${list[i].id}:${list[j].id}`, label: `${list[i].name} / ${list[j].name}`, a: list[i], b: list[j] });
    for (const m of entropies) out.push({ key: `e:${m.id}`, label: m.name, model: m });
    return out;
  }, [interpretations, entropies]);
  // #5483 — the run and what it found stay with the project: a change of language or another tab mounts this pane again
  const scope = scopeOf(getProjectToken()), useKept = (k, v) => useKeptPane(scope, `deciding.${k}`, v);
  const [pick, setPick] = useKept("pick", ""), [busy, setBusy] = useKept("busy", false), [error, setError] = useKept("error", null), [result, setResult] = useKept("result", null), [sent, setSent] = useKept("sent", null);
  const abort = keptRef(scope, "deciding.abort");
  const basis = bases.find((b) => b.key === pick) || bases[0];
  if (!basis) return null;

  const run = async () => {
    setError(null); setResult(null); setSent(null);
    const unsolved = basis.model ? null : [basis.a, basis.b].find((r) => !unitBlockOf(r)); // a block only from a model solved since #5301: not scored without one
    if (unsolved) { setError(tr("Run the model for {name} first.", { name: unsolved.name })); return; }
    setBusy(true);
    const ac = new AbortController(); abort.current = ac;
    try {
      const drilled = drilledCollars(collars).collars;
      const L = drilled.map((c) => Number(c.length)).filter((v) => v > 0).sort((a, b) => a - b);
      const maxLength = L.length ? Math.max(100, Math.round(L[L.length >> 1] / 50) * 50) : PROGRAM_DEFAULTS.maxLength; // the program's own start (#4269)
      const azimuths = []; for (let a = 0; a < 360 - 1e-9; a += PROGRAM_DEFAULTS.azStep) azimuths.push(a);
      const pads = padsFromCollars(drilled);
      const { candidates, capped } = candidateHoles(pads, { azimuths, dips: PROGRAM_DEFAULTS.dips, maxLength });
      if (capped) { setError(tr("More than {n} candidates: tick fewer pads or a coarser step.", { n: PROGRAM_DEFAULTS.maxCandidates })); return; }
      const job = basis.model
        ? { kind: "decide", mode: "entropy", a: { type: "cells", cells: basis.model.cells, origin: { x: 0, y: 0, z: 0 } }, candidates, opts: { top: 5, rates } }
        : { kind: "decide", mode: "pair", a: { type: "block", block: unitBlockOf(basis.a) }, b: { type: "block", block: unitBlockOf(basis.b) }, candidates: terrain ? candidates.map((c) => ({ ...c, trace: withGround(c.trace, (x, y) => terrainGroundAt(terrain, x, y)) })) : candidates /* #6105 */, opts: { top: 5, rates } };
      const { rows, none } = await runPlanner(job, { signal: ac.signal });
      const byId = new Map(candidates.map((c) => [c.id, c])), from = new Map(pads.map((p) => [p.id, p.holes[0]]));
      setResult({ basis, none, rows: rows.map((r) => ({ ...r, c: byId.get(r.id), from: from.get(byId.get(r.id).pad) })) });
    } catch (e) {
      if (!e?.cancelled) setError(e?.message || String(e));
    } finally { setBusy(false); abort.current = null; }
  };

  const noteOf = (r, b) => b.model
    ? english("Where the model is most uncertain ({model}): the most uncertain ground is {m} m down, {bits} bits on average.", { model: b.model.name, m: Math.round(r.peakMd ?? 0), bits: (r.metres / Math.max(1, r.length)).toFixed(2) })
    : english("Deciding hole ({a} vs {b}): decides by {m} m. {a}: {ta}. {b}: {tb}.", { a: b.a.name, b: b.b.name, m: Math.round(r.decidesBy ?? 0), ta: r.a, tb: r.b });
  const send = (r) => {
    const name = nextHoleId(namedHoles(collars, plannedHoles), r.c) /* #6000 */ || `PLAN-${(plannedHoles || []).length + 1}`;
    try { undoCheckpoint?.(); } catch { /* no history */ }
    addPlannedHole({ name, x: r.c.x, y: r.c.y, z: r.c.z, azimuth: r.c.azimuth, dip: r.c.dip, length: r.c.length, status: "proposed", notes: noteOf(r, result.basis), origin: decidingOrigin(result.basis.model ? { model: result.basis.model } : { name: result.basis.label }) /* #6001 */ });
    setSent(name);
  };
  const score = (r) => (result.basis.model ? tr("{b} bits", { b: (r.metres / Math.max(1, r.length)).toFixed(2) })
    : r.money ? tr("{m} m per {cost}", { m: Math.round(r.score * 1000 * 10) / 10, cost: moneyText(cur, "1,000") }) : tr("{p} % decides", { p: Math.round(r.score * 100) }));
  const when = (r) => (result.basis.model ? tr("Peak at {m} m", { m: Math.round(r.peakMd ?? 0) }) : tr("Decides by {m} m", { m: Math.round(r.decidesBy ?? 0) }));

  const restWords = { above: (u) => own(tr("above {u}", { u })), below: (u) => own(tr("below {u}", { u })), either: () => own(tr("none of its units")) }; // #6105 — ground a model knows only as none of its units

  return (
    <AdvancedFold summary={tr("Deciding hole")} data-fine-tune="deciding" note="" style={{ marginBottom: 0 }}><div className="sp-stack">
      <PickBox label={basis.model ? tr("Model") : tr("Compare")} name={tr("Deciding hole")} value={basis.key} onChange={(v) => { setPick(v); setResult(null); }} options={bases.map((b) => [b.key, b.label])} />
      {busy ? <button type="button" className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }} onClick={() => abort.current?.abort()}>{tr("Cancel")}</button>
        : <button type="button" className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }} onClick={run}>{tr("Find")}</button>}
      {error && <div role="alert" className="tl-fails">{error}</div>}
      {result && !result.rows.length && <Note role="status">{result.none === "uncovered" ? tr("The models do not cover these holes: nothing was compared.") : result.none === "certain" ? tr("The model shows no uncertainty along these holes, or does not reach them.") : tr("No hole tells these two models apart.")}</Note>}
      {result && result.rows.length > 0 && <ol className="tl-holes" style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {result.rows.map((r, i) => (
          <li key={r.id} className="tl-result" data-deciding-row="">
            <div className="tl-line"><b><bdi>{`${i + 1}. ${r.from}`}</bdi></b><b>{score(r)}</b></div>
            <div className="tl-line"><small dir="ltr">{`${Math.round(r.c.azimuth)}° / ${Math.round(r.c.dip)}° / ${Math.round(r.c.length)} m`}</small><small>{when(r)}</small></div>
            {!result.basis.model && [[result.basis.a, r.columns.a, r.rest.a], [result.basis.b, r.columns.b, r.rest.b]].map(([m, units, rest]) => <Note key={m.id}><bdi dir="ltr">{`${m.name}: ${columnText(units, own(tr("not modelled")) /* the metres stay left to right after an Arabic word */, rest, restWords)}`}</bdi></Note>)}
            <button type="button" className="gs-btn" onClick={() => send(r)}>{tr("Send to Planned holes")}</button>
          </li>))}
      </ol>}
      {sent && <Note role="status">{tr("Added {name}.", { name: sent })}</Note>}
    </div></AdvancedFold>
  );
}
