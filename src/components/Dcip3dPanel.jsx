// TASKS.csv #643 — "True 3D inversion": every saved line's readings in ONE 3D model (python-sidecar app/geophys/dcip3d.py).
// Matt: "Is it possible to make a true 3d inversion?" The lines are placed as they were for 2D (#602 / #634); an estimate
// (mesh, memory, time, solver) comes first, then the job runs in the engine like the 2D one (progress and Cancel in the
// status bar), and the result lands as resistivity / chargeability block models. The 2D lines and their merge (#640)
// stay the quick route; this is the thorough one.
import React, { useEffect, useMemo, useState } from "react";
import { useKeptOutcome, useKeptPane, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5476
import { Play, Box } from "./icons.js";
import { useStore, useSetTaskProgress } from "../lib/store.jsx";
import { lineIn3d, suggest3d, build3dRequest, voxel3dModels, SEEN, supportRecord, aboveTarget, linesHaveIp, planDefaultCell } from "../lib/dcip3d.js";
import { ensureSidecarUp } from "../lib/desktop.js";
import { sidecarPlanDcip3d } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { subscribeInversionJob, startInversionJob, cancelInversionJob } from "../lib/inversionJobs.js";
import { ipFitOf, ipFitStored } from "../lib/inversion.js";
import { version as APP_VERSION } from "../../package.json";
import { t as tr } from "../lib/i18n.js";
import { planReasons, startError } from "../lib/memoryRefusal.js"; // TASKS.csv #5862
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4089 — the intro and the filled-in settings behind folds
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";
import BlockPicture, { pictureOf } from "./DcipBlockPicture.jsx"; // TASKS.csv #5601

const num = (v) => (v === "" || v == null ? NaN : Number(v));
const minutes = (s) => (s < 90 ? tr("{s} s", { s: Math.round(s) }) : s < 5400 ? tr("{m} min", { m: Math.round(s / 60) }) : tr("{h} h", { h: (s / 3600).toFixed(1) }));
const REASONS = { "not placed": "not placed", "slope distances need stations or a terrain": "slope distances need stations or a terrain", "no ground elevation (stations, terrain or a flat ground)": "no ground elevation (stations, terrain or a flat ground)" };

// TASKS.csv #1978 — the 2D lines' "3D voxels" choice, for the 3D runs too (here and Dcip3dArrayPanel)
export const voxKinds = (o) => [o.voxObserved !== false && "observed", o.voxExtrapolated && "extrapolated"].filter(Boolean);
export function addedText(made, cut, phase = false) { // phase: TASKS.csv #4059 — the IP model is of a frequency-domain phase
  return made.map((m) => {
    const n = m.model.cells.length.toLocaleString(), what = m.field === "resistivity" ? tr("resistivity") : phase ? tr("IP phase") : tr("chargeability");
    return m.kind === "observed" ? tr("{n} {what} blocks (support ≥ {cut})", { n, what, cut }) : tr("{n} {what} blocks extrapolated to the model depth", { n, what });
  }).join(" + ");
}
export function aboveTargetHint(result, core, half, refused) { // TASKS.csv #5395
  const a = aboveTarget(result, core, half, refused);
  return !a ? "" : a.m ? tr("Above the target misfit: try a {m} m cell.", { m: a.m }) : tr("Above the target misfit.") + (a.check ? ` ${tr("Check for bad readings.")}` : "");
}
export const fellBackNote = (plan) => (plan.fellBack ? ` ${tr("{m} m cells: {h} m is too heavy.", { m: plan.core, h: plan.fellBack })}` : ""); // #5432
export function VoxelChoice({ o, setO, lbl, row }) {
  return (
    <div style={{ ...row, alignItems: "flex-start" }}><span style={lbl}>{tr("3D voxels")}</span>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
        <label title={tr("Only cells the data see (support cut-off above).")}><input type="checkbox" checked={o.voxObserved !== false} onChange={(e) => setO((p) => ({ ...p, voxObserved: e.target.checked }))} />{" "}{tr("Observed (the cells the data see)")}</label>
        <label title={tr("Every cell down to the model depth. Below the depth of investigation the values are the inversion's smoothing, not data: a prediction to test.")}><input type="checkbox" checked={!!o.voxExtrapolated} onChange={(e) => setO((p) => ({ ...p, voxExtrapolated: e.target.checked }))} />{" "}{tr("Extrapolated (the whole model, to its depth)")}</label>
      </div>
    </div>
  );
}

export default function Dcip3dPanel({ numInput }) {
  const { terrain, dcipLines, addVoxelModelToTab, getProjectToken, startProjectJob /* #3953 */ } = useStore();
  const setTaskProgress = useSetTaskProgress();
  const placed = useMemo(() => dcipLines.map((e) => ({ e, l: lineIn3d(e, terrain) })), [dcipLines, terrain]);
  const usable = placed.filter((p) => p.l.ok);
  const [off, setOff] = useState({}); // line id -> left out
  const chosen = usable.filter((p) => !off[p.e.id]);
  const sug = suggest3d(chosen.map((p) => p.l)); // cheap: a few numbers per line
  // TASKS.csv #929 — an option the chosen lines share (their 2D settings), else nothing: the first line's value used to stand
  // in for all of them, the geometric-factor mode included
  const common = (k) => { const v = chosen.map((p) => p.e.opts?.[k] ?? ""); return v.length && v.every((x) => String(x) === String(v[0])) && v[0] !== "" ? v[0] : undefined; };
  const first = { pct: common("pct"), floor: common("floor"), ipPct: common("ipPct"), ipFloor: common("ipFloor") };
  const gfModes = [...new Set(chosen.map((p) => p.e.opts?.geomFactor || "flat"))];
  const errLines = (kind) => chosen.filter((p) => p.l.err && p.l.errKind === kind).map((p) => p.e.name);
  const [o, setO] = useState({ core: "", depth: "", step: 1, pct: "", floor: "", ipPct: "", ipFloor: "", maxIter: 12, cutoff: SEEN, voxObserved: true, voxExtrapolated: true }); // cutoff: #926 — the 2D default; vox*: #1978
  const set = (k, v) => { setO((p) => ({ ...p, [k]: v })); setPlan(null); };
  const val = (k, fallback) => (o[k] !== "" && o[k] != null ? o[k] : fallback);
  // TASKS.csv #4059 — lines whose IP column is a phase (mrad) and lines with a chargeability (mV/V) are not inverted together
  const ipKindsIn = new Set(chosen.filter((p) => Array.isArray(p.l.ip) && p.l.ip.length === p.l.rho.length).map((p) => (p.e.ipKind === "phase" ? "phase" : "chargeability")));
  const mixedIp = ipKindsIn.size > 1, phaseIp = ipKindsIn.size === 1 && ipKindsIn.has("phase");
  const withIp = linesHaveIp(chosen.map((p) => p.l)) && !mixedIp; // #929 — the request's own rule
  const noIp = withIp ? [] : chosen.filter((p) => !(Array.isArray(p.l.ip) && p.l.ip.length === p.l.rho.length)).map((p) => p.e.name);
  const ipLeftOut = !withIp && !mixedIp && noIp.length < chosen.length; // some lines have chargeability, not all
  const [plan, setPlan] = useState(null);
  const scope = scopeOf(getProjectToken()), [msg, setMsg, sayDone] = useKeptOutcome(scope, "dcip3d.done"); // #5476
  const [picture, setPicture] = useKeptPane(scope, "dcip3d.picture", null); // #5601
  const [job, setJob] = useState(null);
  useEffect(() => subscribeInversionJob((j) => setJob(j ? { ...j } : null)), []);
  const running = job?.status?.state === "running";
  const cell = plan?.suggested === sug.core ? plan.core : sug.core; // #5432: the default, or what the estimate fell back to

  if (usable.length < 2) {
    return dcipLines.length >= 2 ? (
      <div style={{ marginTop: 14 }}>
        <div className="ge-section-label">{tr("True 3D inversion")}</div>
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 }}>{tr("Needs two saved lines placed in the project (GPS / station file, or two points each).")}</div>
      </div>
    ) : null;
  }

  const request = (core = val("core", cell)) => build3dRequest(chosen.map((p) => p.l), terrain, {
    core: num(core), depth: num(val("depth", sug.depth)), step: Number(o.step) || 1, maxIter: Number(o.maxIter) || 12,
    pct: val("pct", first.pct), floor: val("floor", first.floor), ipPct: val("ipPct", first.ipPct), ipFloor: val("ipFloor", first.ipFloor),
    geometricFactor: gfModes[0] || "flat", useIp: withIp,
  });
  const problems = () => {
    const p = [];
    if (!(num(val("pct", first.pct)) > 0) && !(num(val("floor", first.floor)) > 0)) p.push(tr("Enter the resistivity uncertainty (% and / or a floor): how far you trust each reading."));
    if (withIp && !(num(val("ipPct", first.ipPct)) > 0) && !(num(val("ipFloor", first.ipFloor)) > 0)) p.push(phaseIp ? tr("Enter the IP phase uncertainty (%, floor mrad).") : tr("Enter the chargeability uncertainty (% and / or a floor in mV/V)."));
    if (!(num(val("core", sug.core)) >= 5)) p.push(tr("The cell size must be at least 5 m."));
    if (!voxKinds(o).length) p.push(tr("Tick Observed and / or Extrapolated under 3D voxels: with neither, the run would add no block model.")); // #1978
    if (gfModes.length > 1) p.push(tr("The chosen lines compute apparent resistivity differently (flat-ground or draped, in each line's options). Make them match, or leave one out.")); // #929
    return p;
  };
  const estimate = async () => {
    const p = problems();
    if (p.length) { setMsg({ ok: false, text: p.join(" ") }); return; }
    setMsg({ ok: true, text: tr("Building the 3D mesh…") });
    await ensureSidecarUp();
    const r = await planDefaultCell(o.core === "" ? sug : { core: num(o.core), coarse: num(o.core) }, (c) => sidecarPlanDcip3d(request(c))); // #5432
    if (!r.ok) { setMsg({ ok: false, text: r.error }); setPlan(null); return; }
    setPlan({ ...r.data, suggested: sug.core }); setMsg(null);
  };
  const run = async () => {
    const p = problems();
    if (p.length) { setMsg({ ok: false, text: p.join(" ") }); return; }
    const req = request();
    const names = chosen.map((x) => x.e.name), fellBack = plan?.fellBack;
    const token = getProjectToken();
    const left = chosen.filter((x) => x.l.left).map((x) => `${x.e.name} (${x.l.left})`).join(", "); // #5403
    const dropped = chosen.filter((x) => x.l.dropped).map((x) => `${x.e.name} (${x.l.dropped})`).join(", ");
    const params = {
      ...(left ? { leftOutNoGeometricFactor: left } : {}), ...(dropped ? { leftOutByUserIn2d: dropped } : {}), // #5625
      tool: "3D DC resistivity / IP inversion of several lines (SimPEG, octree mesh, reciprocity)", lines: names.join(", "), lineCount: names.length, readings: req.rho.length,
      currentPositions: Number(o.step) > 1 ? `every ${o.step}nd current position of each line` : "all", mesh: { coreM: req.mesh.core, verticalCoreM: req.mesh.core / 2, coreDepthM: req.mesh.depth }, ...(req.spacing ? { electrodeSpacingM: req.spacing } : {}) /* #5411 */,
      uncertainty: { resistivityPercent: req.uncertainty.percent, resistivityFloor: req.uncertainty.floor, ...(req.ipUncertainty ? { chargeabilityPercent: req.ipUncertainty.percent, chargeabilityFloorMvV: req.ipUncertainty.floor, ipKind: phaseIp ? "phase" : "chargeability" /* #4059 */ } : {}), source: errLines("rhoPct").length || (req.ipUncertainty && errLines("ipMvV").length) ? `entered by user; per-reading floors from the error columns of ${[errLines("rhoPct").length ? `${errLines("rhoPct").join(", ")} (resistivity error, %)` : "", req.ipUncertainty && errLines("ipMvV").length ? `${errLines("ipMvV").join(", ")} (chargeability error, mV/V)` : ""].filter(Boolean).join("; ")}` : "entered by user" }, // #929
      ...(req.topoSkipped ? { terrainSamplesSkipped: `${req.topoSkipped} (off the terrain or over its filled nodes; the station elevations define the ground there)` } : {}), // TASKS.csv #927
      geometricFactor: req.geometricFactor, interpretation: "One smooth 3D model fitting every line's readings to the stated uncertainty. In each column, cells below the deepest one the data see (support at or above the cut-off) are left out of the block model: below that the values are the regularization's extrapolation, not data. No depth-of-investigation (DOI) index is computed in 3D.",
    };
    const res = await startInversionJob(req, { label: tr("3D DC/IP inversion ({n} lines)", { n: names.length }), dcip3d: true }, {
      kind: "dcip3d", setTaskProgress, startJob: startProjectJob, // #3953 — into its own project only
      onDone: (result) => {
        const cut = Number(o.cutoff) || 0;
        const runParams = { ...params, fit: { phiD: result.phi_d, target: result.target, reachedTarget: result.reachedTarget, iterations: result.iterations, fitChoice: result.fitChoice, ...(result.ip ? { ip: { phiD: result.ip.phi_d, iterations: result.ip.iterations, ...ipFitStored(result) } } : {}) } /* #970 — the #682 rule */,
          solver: result.solver, versions: result.versions, ...supportRecord(result), ...(result.mesh?.smoothingM ? { smoothingLengthM: result.mesh.smoothingM } : {}) /* #5411 */, runSeconds: Math.round(result.seconds), supportCutoff: cut, generatedAt: new Date().toISOString(), app: APP_VERSION };
        // TASKS.csv #1978 — Observed and / or Extrapolated, as the 2D lines' "3D voxels"
        const made = voxel3dModels(result, { cut, request: req, kinds: voxKinds(o), params: runParams,
          fields: [["resistivity", "dc", "Resistivity (ohm·m)", `Resistivity (ohm·m) — 3D inversion (${names.length} lines)`], ["chargeability", "ip", phaseIp ? "IP phase (mrad)" : "Chargeability (mV/V)", `${phaseIp ? "IP phase (mrad)" : "Chargeability (mV/V)"} — 3D inversion (${names.length} lines)`]] });
        made.forEach((m) => addVoxelModelToTab(token, m.model));
        setPicture(pictureOf(made)); // #5601
        const fit = result.phi_d / result.target;
        sayDone({ ok: true, text: tr("3D inversion done in {t}: resistivity misfit {fit}x the target{ip}; added {cells}.", { t: minutes(result.seconds), fit: fit.toFixed(2), ip: result.ip ? (ipFitOf(result).dcUnfitted ? (phaseIp ? tr(", IP phase {v}x (resistivity model unfitted: unfinished)", { v: (result.ip.phi_d / result.target).toFixed(2) }) : tr(", chargeability {v}x but computed on a resistivity model that did not fit, so treat it as unfinished too", { v: (result.ip.phi_d / result.target).toFixed(2) })) : (phaseIp ? tr(", IP phase {v}x", { v: (result.ip.phi_d / result.target).toFixed(2) }) : tr(", chargeability {v}x", { v: (result.ip.phi_d / result.target).toFixed(2) }))) : "", cells: addedText(made, cut, phaseIp) }) + " " + aboveTargetHint(result, req.mesh.core, sug.core, fellBack) + (left ? ` ${tr("Left out, no geometric factor: {list}.", { list: left })}` : "") }); // #5395
      },
    });
    if (!res.ok) setMsg({ ok: false, text: startError(res, plan) });
    else setMsg({ ok: true, text: tr("Inverting {n} readings from {k} lines in 3D…", { n: req.rho.length.toLocaleString(), k: names.length }) + (req.topoSkipped ? " " + tr("{n} terrain samples left out (off the terrain or no data): the station elevations define the ground.", { n: req.topoSkipped.toLocaleString() }) : "") });
  };

  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  const row = { display: "flex", alignItems: "center", gap: 6, marginTop: 5 };
  const lbl = { width: 104, flexShrink: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
  const inp = { ...numInput, width: 70, flex: "0 1 70px", minWidth: 0 };
  const ram = plan ? plan.peakRamBytes / 1e9 : 0;
  return (
    <div style={{ marginTop: 14 }}>
      <div className="ge-section-label">{tr("True 3D inversion")}</div>
      <MoreFold style={{ ...small, marginBottom: 0 }}>{tr("Inverts every reading of the chosen lines, cross lines included, in one 3D model. Far heavier than 2D: check the estimate.")}</MoreFold>{/* #4089 */}
      <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
        {placed.map(({ e, l }) => (
          <label key={e.id} style={{ fontSize: "var(--font-size-xs)", color: l.ok ? "var(--color-text-secondary)" : "var(--color-text-faint)" }} title={l.ok ? "" : tr(REASONS[l.reason] || l.reason)}>
            <input type="checkbox" disabled={!l.ok} checked={l.ok && !off[e.id]} onChange={(ev) => { setOff((p) => ({ ...p, [e.id]: !ev.target.checked })); setPlan(null); }} />{" "}
            {tr("{name} — {n} readings", { name: e.name, n: e.readings.length - (l.dropped || 0) })}{l.dropped ? ` (${tr("{n} left out in 2D", { n: l.dropped })})` : ""}{/* #5625 */}{l.ok ? "" : ` (${tr(REASONS[l.reason] || l.reason)})`}
          </label>
        ))}
      </div>
      <div style={row} title={tr("Smallest cell, at the electrodes (half as tall). Cost grows quickly as it shrinks.")}><span style={lbl}>{tr("Cell size (m)")}</span><NumberInput allowEmpty min={5} value={o.core} placeholder={String(cell)} onChange={(v) => set("core", (v == null ? "" : String(v)))} style={inp} aria-label={tr("3D cell size (m)")} /></div>
      <div style={row} title={tr("How deep the fine cells reach under the lines.")}><span style={lbl}>{tr("Depth (m)")}</span><NumberInput allowEmpty min={10} value={o.depth} placeholder={String(sug.depth)} onChange={(v) => set("depth", (v == null ? "" : String(v)))} style={inp} aria-label={tr("3D model depth (m)")} /></div>
      <div style={row} title={tr("Every 2nd current position halves the readings and about halves the time; the model is coarser in what it resolves.")}><span style={lbl}>{tr("Current positions")}</span>
        <select value={o.step} onChange={(e) => set("step", Number(e.target.value))} style={{ ...numInput, flex: 1, minWidth: 0 }} aria-label={tr("Current positions")}><option value={1}>{tr("All")}</option><option value={2}>{tr("Every 2nd (faster)")}</option></select>
      </div>
      {mixedIp && <div style={{ ...small, marginTop: 4, color: "var(--color-warn-text)" }}>{tr("IP left out: the lines mix phase (mrad) and chargeability (mV/V).")}</div>}{/* #4059 */}
      {ipLeftOut && <div style={{ ...small, marginTop: 4, color: "var(--color-warn-text)" }}>{tr("Chargeability is left out: {names} lack it for some readings. Leave them out to invert IP in 3D.", { names: noIp.join(", ") })}</div>}
      {metresBlock() && <MetresNote />}
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <button className="gs-btn" style={{ flex: 1 }} onClick={estimate} disabled={running}><Box size={14} />{" "}{tr("Estimate")}</button>
        <button className="gs-btn" style={{ flex: 1 }} onClick={run} disabled={running || !plan?.ok || !!metresBlock()} title={plan ? "" : tr("Estimate first")}><Play size={14} />{" "}{tr("Invert in 3D")}</button>
        {running && job?.meta?.dcip3d && <button className="gs-btn" onClick={() => cancelInversionJob()}>{tr("Cancel")}</button>}
      </div>
      {/* TASKS.csv #4089 — the settings with a filled-in answer, behind Fine-tune… below the run buttons */}
      <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="dcip3d" changes={changedOf([["Uncertainty", `${o.pct}|${o.floor}`, "|"], ...(withIp ? [["IP uncertainty", `${o.ipPct}|${o.ipFloor}`, "|"]] : []), ["Support cut-off", Number(o.cutoff), SEEN], ["3D voxels", `${o.voxObserved !== false}|${!!o.voxExtrapolated}`, "true|true"]])} style={{ marginTop: 6, marginBottom: 0 }}>
        <div style={row}><span style={lbl}>{tr("Uncertainty")}</span><NumberInput allowEmpty min={0} value={o.pct} placeholder={first.pct ? String(first.pct) : "%"} onChange={(v) => set("pct", (v == null ? "" : String(v)))} style={inp} aria-label={tr("Resistivity uncertainty (%)")} /><span style={small}>%</span><NumberInput allowEmpty min={0} value={o.floor} placeholder={first.floor ? String(first.floor) : tr("floor")} onChange={(v) => set("floor", (v == null ? "" : String(v)))} style={inp} aria-label={tr("Resistivity uncertainty floor (ohm·m)")} /></div>
        {withIp && <div style={row}><span style={lbl}>{tr("IP uncertainty")}</span><NumberInput allowEmpty min={0} value={o.ipPct} placeholder={first.ipPct ? String(first.ipPct) : "%"} onChange={(v) => set("ipPct", (v == null ? "" : String(v)))} style={inp} aria-label={phaseIp ? tr("IP phase uncertainty (%)") : tr("Chargeability uncertainty (%)")} /><span style={small}>%</span><NumberInput allowEmpty min={0} value={o.ipFloor} placeholder={first.ipFloor ? String(first.ipFloor) : phaseIp ? "mrad" : "mV/V"} onChange={(v) => set("ipFloor", (v == null ? "" : String(v)))} style={inp} aria-label={phaseIp ? tr("Phase floor (mrad)") : tr("Chargeability uncertainty floor (mV/V)")} /></div>}
        {(errLines("rhoPct").length > 0 || (withIp && errLines("ipMvV").length > 0)) && <div style={{ ...small, marginTop: 4 }}>{tr("Each reading's floor is also at least its own error, from the error column of: {lines}.", { lines: [errLines("rhoPct").length ? tr("{names} (resistivity, %)", { names: errLines("rhoPct").join(", ") }) : "", withIp && errLines("ipMvV").length ? (phaseIp ? tr("{names} (IP phase, mrad)", { names: errLines("ipMvV").join(", ") }) : tr("{names} (chargeability, mV/V)", { names: errLines("ipMvV").join(", ") })) : ""].filter(Boolean).join("; ") })}</div>}
        <div style={row} title={tr("0.5 = seen as well as the ground at the depth the deepest readings sense. In each column, cells below the deepest one that reaches this are left out: their values are extrapolated, not data.")}><span style={lbl}>{tr("Support cut-off")}</span><NumberInput allowEmpty min={0} max={1} step={0.05} value={o.cutoff} onChange={(v) => setO((p) => ({ ...p, cutoff: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Support cut-off")} /></div>
        <VoxelChoice o={o} setO={setO} lbl={lbl} row={row} />{/* #1978 */}
      </AdvancedFold>
      {plan && (
        <div style={{ ...small, marginTop: 6, color: plan.ok ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>
          {tr("{readings} readings, {electrodes} electrodes; mesh {cells} cells ({active} below ground). Memory about {ram} GB; time about {t} on a typical laptop.", {
            readings: plan.readings.toLocaleString(), electrodes: plan.electrodes, cells: plan.cells.toLocaleString(), active: plan.active.toLocaleString(), ram: ram.toFixed(1), t: minutes(plan.seconds),
          })}{plan.ok ? "" : ` ${planReasons(plan)}`}{fellBackNote(plan)}
        </div>
      )}
      {msg && <div role="status" style={{ ...small, marginTop: 6, color: msg.ok ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{msg.text}</div>}
      {picture && <BlockPicture {...picture} />}{/* #5601 */}
    </div>
  );
}
