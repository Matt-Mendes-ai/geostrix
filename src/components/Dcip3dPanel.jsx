// TASKS.csv #643 — "True 3D inversion": every saved line's readings in ONE 3D model (python-sidecar app/geophys/dcip3d.py).
// Matt: "Is it possible to make a true 3d inversion?" The lines are placed as they were for 2D (#602 / #634); an estimate
// (mesh, memory, time, solver) comes first, then the job runs in the engine like the 2D one (progress and Cancel in the
// status bar), and the result lands as resistivity / chargeability block models. The 2D lines and their merge (#640)
// stay the quick route; this is the thorough one.
import React, { useEffect, useMemo, useState } from "react";
import { useKeptOutcome, useKeptPane, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5476
import { useStore, useSetTaskProgress } from "../lib/store.jsx";
import { lineIn3d, suggest3d, build3dRequest, voxel3dModels, SEEN, supportCut, supportRecord, limitCounts, aboveTarget, linesHaveIp, planDefaultCell, thin } from "../lib/dcip3d.js";
import { ensureSidecarUp } from "../lib/desktop.js";
import { sidecarPlanDcip3d } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { subscribeInversionJob, startInversionJob } from "../lib/inversionJobs.js";
import { ipFitRecord } from "../lib/inversion.js";
import { lineElectrodes } from "../lib/dcip3dReach.js"; // TASKS.csv #5863
import { flagRecord } from "../lib/ipFlag.js"; // TASKS.csv #5960
import { version as APP_VERSION } from "../../package.json";
import { t as tr } from "../lib/i18n.js";
import { startError } from "../lib/memoryRefusal.js"; // TASKS.csv #5862
import CardPane, { Chip } from "./CardPane.jsx"; // TASKS.csv #5779
import { PickBox, StepBox } from "./tileParts.jsx";
import { useStopped } from "./StoppedWhy.jsx";
import { text, said, jobFailed, trust, sizeStep, runAction, stopButton, Trust, SupportBox } from "./Dcip3dParts.jsx";
import { doneText, doneNotes } from "./Dcip3dSaid.js"; // TASKS.csv #5980, #5982
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214
import { lineReadingsOf, savedRuns } from "../lib/dcip3dReadings.js"; // TASKS.csv #5984
import Dcip3dCard, { RESULT } from "./Dcip3dCard.jsx";

const num = (v) => (v === "" || v == null ? NaN : Number(v));
// TASKS.csv #5869 — why lineIn3d leaves a line out: [the word beside its name, what to do]; the sentence is both. The pane named no reason when fewer than two lines were ready
const why = (reason) => ({
  "not placed": [tr("Not placed"), tr("Needs a GPS / station file or two different points, under Place.")],
  "slope distances need stations or a terrain": [tr("Slope distances"), tr("Add station elevations, or terrain under the whole line.")],
  "no ground elevation (stations, terrain or a flat ground)": [tr("No ground elevation"), tr("Add terrain, station elevations or a flat ground.")],
}[reason] || [reason]);
const Names = ({ names }) => <span title={names.length > 6 ? names.join(", ") : undefined}><bdi>{names.slice(0, 6).join(", ")}</bdi>{names.length > 6 && ` ${tr("+ {n} more", { n: names.length - 6 })}`}</span>;

export function addedText(made, cut, phase = false) { // phase: TASKS.csv #4059 — the IP model is of a frequency-domain phase
  return made.map(({ field, model }) => {
    const { inside, below } = limitCounts(model.cells, cut), what = field === "resistivity" ? tr("resistivity") : phase ? tr("IP phase") : tr("chargeability");
    return `${tr("{n} {what} blocks, {m} inside the sensitivity limit", { n: model.cells.length.toLocaleString(), what, m: inside.toLocaleString() })} ${below ? tr("({k} with support ≥ {cut})", { k: (inside - below).toLocaleString(), cut }) : tr("(support ≥ {cut})", { cut })}`; // #5979: the limit is smoothed, so some blocks above it do not reach the cut-off
  }).join(" + ");
}
export function aboveTargetHint(result, core, half, refused) { // TASKS.csv #5395
  const a = aboveTarget(result, core, half, refused);
  return a?.m ? tr("Try a {m} m cell.", { m: a.m }) : a?.check ? tr("Check for bad readings.") : ""; // that it is above the target: the card's own figure (#5984)
}
export const fellBackNote = (plan) => (plan.fellBack ? ` ${tr("{m} m cells: {h} m is too heavy.", { m: plan.core, h: plan.fellBack })}` : ""); // #5432

export default function Dcip3dPanel() {
  const { terrain, dcipLines, voxelModels, addVoxelModelToTab, getProjectToken, startProjectJob /* #3953 */ } = useStore();
  const setTaskProgress = useSetTaskProgress();
  const placed = useMemo(() => dcipLines.map((e) => ({ e, l: lineIn3d(e, terrain) })), [dcipLines, terrain]);
  const usable = placed.filter((p) => p.l.ok);
  const unusable = Object.entries(placed.filter((p) => !p.l.ok).reduce((by, p) => ({ ...by, [p.l.reason]: [...(by[p.l.reason] || []), p.e.name] }), {})); // the lines not offered, by reason
  const [off, setOff] = useState({}), [told, setTold] = useState(null); // line id -> left out; told: the reason whose sentence is open (#5869)
  const chosen = usable.filter((p) => !off[p.e.id]);
  const sug = suggest3d(chosen.map((p) => p.l)); // cheap: a few numbers per line
  // TASKS.csv #929 — an option the chosen lines share (their 2D settings), else nothing: the first line's value used to stand
  // in for all of them, the geometric-factor mode included
  const common = (k) => { const v = chosen.map((p) => p.e.opts?.[k] ?? ""); return v.length && v.every((x) => String(x) === String(v[0])) && v[0] !== "" ? v[0] : undefined; };
  const first = { pct: common("pct"), floor: common("floor"), ipPct: common("ipPct"), ipFloor: common("ipFloor") };
  const gfModes = [...new Set(chosen.map((p) => p.e.opts?.geomFactor || "flat"))];
  const errLines = (kind) => chosen.filter((p) => p.l.err && p.l.errKind === kind).map((p) => p.e.name);
  const [o, setO] = useState({ core: "", depth: "", step: 1, pct: "", floor: "", ipPct: "", ipFloor: "", maxIter: 12, cutoff: SEEN }); // cutoff: #926 — the 2D default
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
  const [at, setAt] = useKeptPane(scope, RESULT, {}), shown = useMemo(() => (at.key && savedRuns(voxelModels).find((r) => r.key === at.key && r.tool === "lines")) || null, [at.key, voxelModels]); // #5984 — the result of a run, or one picked in the main area
  const [job, setJob] = useState(null);
  useEffect(() => subscribeInversionJob((j) => setJob(j ? { ...j } : null)), []);
  const running = job?.status?.state === "running";
  const cell = plan?.suggested === sug.core ? plan.core : sug.core; // #5432: the default, or what the estimate fell back to

  // how far each reading is trusted: the lines' own, when they share one (then behind Fine-tune, filled in); else asked in the card
  const askErr = !(num(first.pct) > 0 || num(first.floor) > 0) || (withIp && !(num(first.ipPct) > 0 || num(first.ipFloor) > 0));
  const problems = () => { // to: where it is answered (#5973)
    const list = [], err = askErr ? "lines" : null;
    if (!(num(val("pct", first.pct)) > 0) && !(num(val("floor", first.floor)) > 0)) list.push({ text: tr("Enter the resistivity uncertainty (%, floor)."), to: { card: err, need: "rho" } });
    if (withIp && !(num(val("ipPct", first.ipPct)) > 0) && !(num(val("ipFloor", first.ipFloor)) > 0)) list.push({ text: phaseIp ? tr("Enter the IP phase uncertainty (%, floor mrad).") : tr("Enter the chargeability uncertainty (%, floor mV/V)."), to: { card: err, need: "ip" } });
    if (!(num(val("core", sug.core)) >= 5)) list.push({ text: tr("Cell size: at least 5 m."), to: { card: "lines", need: "mesh" } });
    if (gfModes.length > 1) list.push({ text: tr("The lines' apparent resistivity differs (flat-ground or draped, in each line's options). Match them, or leave one out."), to: { card: "lines", need: "lines" } }); // #929
    return list;
  };
  const stopped = useStopped("dcip3d", { quiet: running, failed: jobFailed(job, "lines"), reasons: problems });

  if (usable.length < 2) return <div className="tl-card" data-not-ready=""> {/* #5869 */}
    <div className="cp-note">{dcipLines.length < 2 ? tr("Needs two saved lines, placed (GPS / station file, or two points each).") : tr("{n} of {m} lines ready; two needed.", { n: usable.length, m: dcipLines.length })}</div>
    {unusable.map(([reason, names]) => <div key={reason} className="cp-note" role="status"><b><Names names={names} /></b><br />{why(reason).join(". ")}</div>)}
  </div>;

  const request = (core = val("core", cell)) => build3dRequest(chosen.map((p) => p.l), terrain, {
    core: num(core), depth: num(val("depth", sug.depth)), step: Number(o.step) || 1, maxIter: Number(o.maxIter) || 12,
    pct: val("pct", first.pct), floor: val("floor", first.floor), ipPct: val("ipPct", first.ipPct), ipFloor: val("ipFloor", first.ipFloor),
    geometricFactor: gfModes[0] || "flat", useIp: withIp,
  });
  const estimate = async () => {
    if (problems().length) { setMsg(null); stopped.stop(); return; }
    stopped.clear(); setMsg({ ok: true, text: tr("Building the 3D mesh…") });
    await ensureSidecarUp();
    const r = await planDefaultCell(o.core === "" ? sug : { core: num(o.core), coarse: num(o.core) }, (c) => sidecarPlanDcip3d(request(c))); // #5432
    if (!r.ok) { setMsg(null); stopped.stop(r.error); setPlan(null); return; }
    setPlan({ ...r.data, suggested: sug.core, fewer }); setMsg(null);
  };
  const fewer = Number(o.step) > 1 ? 0 : 2; // #5905 — the box below has no choice after every 2nd
  const run = async () => {
    if (problems().length) { setMsg(null); stopped.stop(); return; }
    stopped.clear();
    const req = request();
    const names = chosen.map((x) => x.e.name), fellBack = plan?.fellBack, from = lineReadingsOf(chosen.map((x) => ({ entry: x.e, keep: thin(x.l, Number(o.step) || 1).keep })));
    const token = getProjectToken();
    const left = chosen.filter((x) => x.l.left).map((x) => `${x.e.name} (${x.l.left})`).join(", "); // #5403
    const dropped = chosen.filter((x) => x.l.dropped).map((x) => `${x.e.name} (${x.l.dropped})`).join(", ");
    const params = {
      ...(left ? { leftOutNoGeometricFactor: left } : {}), ...(dropped ? { leftOutByUserIn2d: dropped } : {}), // #5625
      ...(chosen.some((x) => x.e.flag) ? { rowsByFlag: chosen.filter((x) => x.e.flag).map((x) => `${x.e.name}: ${flagRecord(x.e.flag)}`).join("; ") } : {}), // #5960
      tool: "3D DC resistivity / IP inversion of several lines (SimPEG, octree mesh, reciprocity)", lines: names.join(", "), lineCount: names.length, readings: req.rho.length,
      currentPositions: Number(o.step) > 1 ? `every ${o.step}nd current position of each line` : "all", mesh: { coreM: req.mesh.core, verticalCoreM: req.mesh.core / 2, coreDepthM: req.mesh.depth }, ...(req.spacing ? { electrodeSpacingM: req.spacing } : {}) /* #5411 */,
      uncertainty: { resistivityPercent: req.uncertainty.percent, resistivityFloor: req.uncertainty.floor, ...(req.ipUncertainty ? { chargeabilityPercent: req.ipUncertainty.percent, chargeabilityFloorMvV: req.ipUncertainty.floor, ipKind: phaseIp ? "phase" : "chargeability" /* #4059 */ } : {}), source: errLines("rhoPct").length || (req.ipUncertainty && errLines("ipMvV").length) ? `entered by user; per-reading floors from the error columns of ${[errLines("rhoPct").length ? `${errLines("rhoPct").join(", ")} (resistivity error, %)` : "", req.ipUncertainty && errLines("ipMvV").length ? `${errLines("ipMvV").join(", ")} (chargeability error, mV/V)` : ""].filter(Boolean).join("; ")}` : "entered by user" }, // #929
      ...(req.topoSkipped ? { terrainSamplesSkipped: `${req.topoSkipped} (off the terrain or over its filled nodes; the station elevations define the ground there)` } : {}), // TASKS.csv #927
      geometricFactor: req.geometricFactor, interpretation: "One smooth 3D model fitting every line's readings to the stated uncertainty. No depth-of-investigation (DOI) index is computed in 3D.",
    };
    const res = await startInversionJob(req, { label: tr("3D DC/IP inversion ({n} lines)", { n: names.length }), dcip3d: "lines" }, {
      kind: "dcip3d", setTaskProgress, startJob: startProjectJob, // #3953 — into its own project only
      onDone: (result) => {
        const cut = supportCut(result, o.cutoff); // #5896
        const runParams = { ...params, fit: { phiD: result.phi_d, target: result.target, reachedTarget: result.reachedTarget, iterations: result.iterations, maxIterations: Number(o.maxIter) || 12, fitChoice: result.fitChoice, ...(result.ip ? { ip: ipFitRecord(result) /* #5978 */ } : {}) } /* #970 — the #682 rule */,
          solver: result.solver, versions: result.versions, ...supportRecord(result), ...(result.mesh?.smoothingM ? { smoothingLengthM: result.mesh.smoothingM } : {}) /* #5411 */, runSeconds: Math.round(result.seconds), supportCutoff: cut, generatedAt: new Date().toISOString(), app: APP_VERSION };
        const made = voxel3dModels(result, { cut, request: req, lines: lineElectrodes(chosen.map((x) => x.l)), params: runParams, from: { dc: from, ip: from } /* #5984 */,
          fields: [["resistivity", "dc", "Resistivity (ohm·m)", `Resistivity (ohm·m) — 3D inversion (${names.length} lines)`], ["chargeability", "ip", phaseIp ? "IP phase (mrad)" : "Chargeability (mV/V)", `${phaseIp ? "IP phase (mrad)" : "Chargeability (mV/V)"} — 3D inversion (${names.length} lines)`]] });
        made.forEach((m) => addVoxelModelToTab(token, m.model));
        setAt({ key: runParams.generatedAt, tab: "3d", field: "dc", zoom: true }); // #5984
        sayDone({ ok: true, key: runParams.generatedAt, ...doneNotes(made, { phase: phaseIp, unit: phaseIp ? "mrad" : "mV/V", ip: result.ip }) /* #5980 */, text: doneText(result, { cells: addedText(made, cut, phaseIp) }), hint: aboveTargetHint(result, req.mesh.core, sug.core, fellBack), left: left && tr("Left out, no geometric factor: {list}.", { list: left }) }); // #5395
      },
    });
    if (!res.ok) { setMsg(null); stopped.stop(startError(res, plan, { fewer })); }
    else setMsg({ ok: true, run: true, text: tr("Inverting {n} readings from {k} lines in 3D…", { n: req.rho.length.toLocaleString(), k: names.length }) + (req.topoSkipped ? " " + tr("{n} terrain samples left out (off the terrain or no data): station elevations define the ground.", { n: req.topoSkipped.toLocaleString() }) : "") });
  };

  const errOwn = [errLines("rhoPct").length ? tr("{names} (resistivity, %)", { names: errLines("rhoPct").join(", ") }) : "", withIp && errLines("ipMvV").length ? (phaseIp ? tr("{names} (IP phase, mrad)", { names: errLines("ipMvV").join(", ") }) : tr("{names} (chargeability, mV/V)", { names: errLines("ipMvV").join(", ") })) : ""].filter(Boolean).join("; ");
  const errors = <Trust need="rho" name={askErr ? tr("Resistivity ±") : tr("Uncertainty")} unit="ohm·m" pct={[o.pct, tr("Resistivity uncertainty (%)"), first.pct ? String(first.pct) : ""]} floor={[o.floor, tr("Resistivity uncertainty floor (ohm·m)"), first.floor ? String(first.floor) : ""]} onPct={(v) => set("pct", v)} onFloor={(v) => set("floor", v)} />;
  const ipErrors = withIp && <Trust need="ip" name={askErr ? (phaseIp ? tr("IP phase ±") : tr("Chargeability ±")) : tr("IP uncertainty")} unit={phaseIp ? "mrad" : "mV/V"} pct={[o.ipPct, phaseIp ? tr("IP phase uncertainty (%)") : tr("Chargeability uncertainty (%)"), first.ipPct ? String(first.ipPct) : ""]} floor={[o.ipFloor, phaseIp ? tr("Phase floor (mrad)") : tr("Chargeability uncertainty floor (mV/V)"), first.ipFloor ? String(first.ipFloor) : ""]} onPct={(v) => set("ipPct", v)} onFloor={(v) => set("ipFloor", v)} />;
  const tall = askErr || unusable.length > 0 || usable.length > 4; // folded once the estimate stands under it: the gold button stays in view
  const linesCard = (<>
    <div className="cp-list" data-need="lines">
      {usable.map(({ e, l }) => { const n = e.readings.length - (l.dropped || 0); return (
        <label key={e.id} className="cp-tick" title={tr("{name} — {n} readings", { name: e.name, n })}>
          <input type="checkbox" checked={!off[e.id]} onChange={(ev) => { setOff((p) => ({ ...p, [e.id]: !ev.target.checked })); setPlan(null); }} />
          <span><bdi>{e.name}</bdi>{l.dropped ? <small>{tr("{n} left out in 2D", { n: l.dropped })}</small> : null}{/* #5625 */}</span>
          <em>{tr("{n} readings", { n: n.toLocaleString() })}</em>
        </label>); })}
    </div>
    {unusable.map(([reason, names]) => { const words = why(reason), short = words[0], full = words.join(". "), open = told === reason; return (
      <div key={reason} className="cp-note"><div className="cp-chips"><Chip warn title={full} open={open} onClick={() => setTold(open ? null : reason)}>{short}</Chip><Names names={names} /></div>{open && full}</div>); })}
    <div className="tl-two" data-need="mesh">
      <StepBox allowEmpty label={tr("Cell size (m)")} title={tr("At the electrodes, half as tall. Smaller is much slower.")} min={5} value={o.core} placeholder={String(cell)} onChange={(v) => set("core", text(v))} />
      <StepBox allowEmpty label={tr("Depth (m)")} title={tr("Of the fine cells.")} min={10} value={o.depth} placeholder={String(sug.depth)} onChange={(v) => set("depth", text(v))} />
    </div>
    <PickBox label={tr("Current positions")} title={tr("About half the time, coarser model.")} value={String(o.step)} onChange={(v) => set("step", Number(v))} options={[["1", tr("All")], ["2", tr("Every 2nd (faster)")]]} />
    {askErr && <>{errors}{ipErrors}</>}
    {mixedIp && <div className="cp-warn">{tr("IP left out: the lines mix phase (mrad) and chargeability (mV/V).")}</div>}{/* #4059 */}
    {ipLeftOut && <div className="cp-warn">{tr("Chargeability left out: {names} lack it for some readings. Leave them out to invert IP in 3D.", { names: noIp.join(", ") })}</div>}
  </>);
  return (
    <CardPane id="dcip3d" label={tr("3D lines")} message={(shown && msg?.key === shown.key) || (msg?.run && job?.error) ? null : said(msg)}
      steps={[
        { key: "lines", label: tr("Lines"), head: false, open: !plan || !tall, sum: [tr(chosen.length === 1 ? "1 line" : "{n} lines", { n: chosen.length }), `${val("core", cell)} m`, `${val("depth", sug.depth)} m`, trust(o.pct || first.pct, o.floor || first.floor, "ohm·m"), withIp && trust(o.ipPct || first.ipPct, o.ipFloor || first.ipFloor, phaseIp ? "mrad" : "mV/V")].filter(Boolean).join(" · "), body: linesCard },
        sizeStep({ plan, ready: !!shown, note: plan && fellBackNote(plan), estimate, running }),
      ].filter(Boolean)}
      needsMetres action={runAction({ plan, estimate, run, running })}
      result={shown ? { key: shown.key, body: <Dcip3dCard run={shown} said={msg?.key === shown.key ? msg : null} onFit={(field) => setAt((a) => ({ ...a, tab: "fit", field, reading: null }))} onTest={() => setAt((a) => ({ ...a, tab: "test" }))} /> } : null}
      after={stopButton(running, job)}
      fineTune={/* TASKS.csv #4089 — the settings with a filled-in answer */
      <><AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="dcip3d" changes={changedOf([...(askErr ? [] : [["Uncertainty", `${o.pct}|${o.floor}`, "|"]]), ...(withIp && !askErr ? [["IP uncertainty", `${o.ipPct}|${o.ipFloor}`, "|"]] : []), ["Support cut-off", Number(o.cutoff), SEEN]])} note={askErr ? tr("Support cut-off") : tr("uncertainty, support")}>
        {!askErr && errors}
        {!askErr && ipErrors}
        {errOwn && <div className="cp-note">{tr("Each reading's floor is also at least its own error, from the error column of: {lines}.", { lines: errOwn })}</div>}
        <SupportBox value={o.cutoff} onChange={(v) => setO((p) => ({ ...p, cutoff: v }))} />
      </AdvancedFold>{stopped.shown}</>} />
  );
}
