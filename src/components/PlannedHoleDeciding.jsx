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
import { nextHoleId } from "../lib/holeSeries.js";
import { padsFromCollars, candidateHoles, PROGRAM_DEFAULTS } from "../lib/drillPlanner/program.js";
import { runPlanner } from "../lib/drillPlanner/drillPlannerClient.js";
import MoreFold from "./MoreFold.jsx";

const english = (k, v) => String(k).replace(/\{(\w+)\}/g, (_, n) => (v && v[n] != null ? v[n] : "")); // project data stays English (CLAUDE.md)
const isEntropy = (m) => m?.source === "gempy-ensemble" && /^Entropy/.test(m.name || "");
const cell = { padding: "3px 4px", textAlign: "left", verticalAlign: "top", borderBottom: "1px solid var(--color-border)" };

export default function DecidingHolePane({ collars }) {
  const { project, interpretations, voxelModels, plannedHoles, addPlannedHole, undoCheckpoint, getProjectToken } = useStore();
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
        : { kind: "decide", mode: "pair", a: { type: "block", block: unitBlockOf(basis.a) }, b: { type: "block", block: unitBlockOf(basis.b) }, candidates, opts: { top: 5, rates } };
      const rows = await runPlanner(job, { signal: ac.signal });
      const byId = new Map(candidates.map((c) => [c.id, c])), from = new Map(pads.map((p) => [p.id, p.holes[0]]));
      setResult({ basis, rows: rows.map((r) => ({ ...r, c: byId.get(r.id), from: from.get(byId.get(r.id).pad) })) });
    } catch (e) {
      if (!e?.cancelled) setError(e?.message || String(e));
    } finally { setBusy(false); abort.current = null; }
  };

  const noteOf = (r, b) => b.model
    ? english("Where the model is most uncertain ({model}): the most uncertain ground is {m} m down, {bits} bits on average.", { model: b.model.name, m: Math.round(r.peakMd ?? 0), bits: (r.metres / Math.max(1, r.length)).toFixed(2) })
    : english("Deciding hole ({a} vs {b}): decides by {m} m. {a}: {ta}. {b}: {tb}.", { a: b.a.name, b: b.b.name, m: Math.round(r.decidesBy ?? 0), ta: r.a, tb: r.b });
  const send = (r) => {
    const ids = [...(collars || []).map((c) => c.hole_id), ...(plannedHoles || []).map((h) => h.name)];
    const name = nextHoleId(ids) || `PLAN-${(plannedHoles || []).length + 1}`;
    try { undoCheckpoint?.(); } catch { /* no history */ }
    addPlannedHole({ name, x: r.c.x, y: r.c.y, z: r.c.z, azimuth: r.c.azimuth, dip: r.c.dip, length: r.c.length, status: "proposed", notes: noteOf(r, result.basis) });
    setSent(name);
  };
  const score = (r) => (result.basis.model ? tr("{b} bits", { b: (r.metres / Math.max(1, r.length)).toFixed(2) })
    : r.money ? tr("{m} m per {cost}", { m: Math.round(r.score * 1000 * 10) / 10, cost: moneyText(cur, "1,000") }) : tr("{p} % decides", { p: Math.round(r.score * 100) }));
  const when = (r) => (result.basis.model ? tr("Peak at {m} m", { m: Math.round(r.peakMd ?? 0) }) : tr("Decides by {m} m", { m: Math.round(r.decidesBy ?? 0) }));

  return (
    <MoreFold summary={tr("Deciding hole")} style={{ marginTop: 10 }}>
      <div style={{ display: "flex", gap: 4, marginBottom: 6, alignItems: "center" }}>
        <select value={basis.key} onChange={(e) => { setPick(e.target.value); setResult(null); }} style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-sm)" }}>
          {bases.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
        </select>
        {busy ? <button type="button" className="gs-btn gs-btn--sm" onClick={() => abort.current?.abort()}>{tr("Cancel")}</button>
          : <button type="button" className="gs-btn gs-btn--sm" onClick={run}>{tr("Find")}</button>}
      </div>
      {error && <div role="alert" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-danger-fg)" }}>{error}</div>}
      {result && !result.rows.length && <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>{tr("None decides.")}</div>}
      {result && result.rows.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-xs)", color: "var(--color-text)" }}>
          <tbody>{result.rows.map((r, i) => (
            <tr key={r.id}>
              <td style={cell}>{i + 1}</td>
              <td style={cell}>
                <div>{`${r.from}: ${Math.round(r.c.azimuth)}° / ${Math.round(r.c.dip)}° / ${Math.round(r.c.length)} m · ${when(r)}`}</div>
                <div style={{ color: "var(--color-text-secondary)" }}>{score(r)}</div>
                {!result.basis.model && <div style={{ color: "var(--color-text-secondary)" }}>{`${result.basis.a.name}: ${r.a}`}<br />{`${result.basis.b.name}: ${r.b}`}</div>}
                <button type="button" className="gs-btn gs-btn--sm" style={{ marginTop: 3 }} onClick={() => send(r)}>{tr("Send to Planned holes")}</button>
              </td>
            </tr>))}</tbody>
        </table>
      )}
      {sent && <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginTop: 4 }}>{tr("Added {name}.", { name: sent })}</div>}
    </MoreFold>
  );
}
