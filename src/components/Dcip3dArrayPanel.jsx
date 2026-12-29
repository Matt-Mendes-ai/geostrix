// TASKS.csv #1967 — a true 3D DC / IP survey inverted from its raw readings. Matt (2026-11-04): "I want to invert raw IP data and
// see if I get a similar block model as theirs" (Kodiak, SJ Geophysics' 2023 3D IP export). The readings carry every electrode's
// coordinates (offline diamond dipoles, fixed remote current electrodes), so the line-based 3D route cannot place them; here the
// file is read as it is (lib/dcipArray.js), the same 3D engine runs on it (each reading's own geometric factor from the file), an
// estimate comes first, and the result lands as block models that can be compared with the contractor's model.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useKeptOutcome, useKeptPane, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5476
import { Upload } from "./icons.js";
import { useAskCrs } from "../modules/viewer/useAskCrs.js"; // TASKS.csv #6051
import { boxCorners } from "../modules/viewer/importPipelineCrs.js";
import { useStore, useSetTaskProgress } from "../lib/store.jsx";
import { parseElectrodeArrayText, selectArrayReadings, buildArrayRequest, suggestArrayMesh, medianRelErrorPct, compareBlockModels } from "../lib/dcipArray.js";
import { voxel3dModels, SEEN, supportCut, supportRecord, planDefaultCell } from "../lib/dcip3d.js";
import { addedText, aboveTargetHint, fellBackNote } from "./Dcip3dPanel.jsx";
import { ensureSidecarUp } from "../lib/desktop.js";
import { sidecarPlanDcip3d } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { subscribeInversionJob, startInversionJob } from "../lib/inversionJobs.js";
import { terrainElevationAt, ipFitRecord } from "../lib/inversion.js";
import { version as APP_VERSION } from "../../package.json";
import { t as tr } from "../lib/i18n.js";
import { startError } from "../lib/memoryRefusal.js"; // TASKS.csv #5862
import CardPane, { Chip, FoldCard } from "./CardPane.jsx"; // TASKS.csv #5779
import { PickBox, StepBox } from "./tileParts.jsx";
import { useStopped } from "./StoppedWhy.jsx";
import { text, said, jobFailed, trust, sizeStep, runAction, stopButton, Trust, SupportBox } from "./Dcip3dParts.jsx";
import { doneText, doneNotes } from "./Dcip3dSaid.js"; // TASKS.csv #5980, #5982
import MoreFold from "./MoreFold.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214
import { arrayReadingsOf, runOf, savedRuns } from "../lib/dcip3dReadings.js"; // TASKS.csv #5984
import Dcip3dCard, { RESULT } from "./Dcip3dCard.jsx";

const num = (v) => (v === "" || v == null ? NaN : Number(v));
const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : +v.toPrecision(3));

// a block model's unit as its property gives it, "Chargeability (ms)", or its record; "": it states none (#5983)
const unitOf = (m) => /\(([^()]+)\)\s*$/.exec(m.property || "")?.[1] || m.params?.unit || "";

export default function Dcip3dArrayPanel() {
  const { terrain, voxelModels = [], addVoxelModelToTab, getProjectToken, startProjectJob /* #3953 */, project } = useStore(), asking = useAskCrs(project); // #6051
  const setTaskProgress = useSetTaskProgress();
  const fileRef = useRef(null);
  const scope = scopeOf(getProjectToken()); // #5476 — the file, the settings, the outcome and the block to compare stay with the project
  const [file, setFile] = useKeptPane(scope, "dcip3dArray.file", null); // { name, parsed }
  const [readMsg, setReadMsg] = useState(null);
  const [o, setO] = useKeptPane(scope, "dcip3dArray.options", { core: "", depth: "", step: 1, honour: true, fileErr: true, pct: "", floor: "", useIp: true, ipUnits: "ms", ipPct: "", ipFloor: "", maxIter: 12, cutoff: SEEN });
  const [plan, setPlan] = useState(null);
  const [msg, setMsg, sayDone] = useKeptOutcome(scope, "dcip3dArray.done");
  const [job, setJob] = useState(null);
  const [made, setMade] = useKeptPane(scope, "dcip3dArray.made", null); // { resistivity: model, chargeability: model } of the last run
  const [at, setAt] = useKeptPane(scope, RESULT, {}), shown = useMemo(() => (at.key && savedRuns(voxelModels).find((r) => r.key === at.key && r.tool === "array")) || null, [at.key, voxelModels]); // #5984 — as in Dcip3dPanel.jsx
  const [against, setAgainst] = useState({ resistivity: "", chargeability: "" });
  useEffect(() => subscribeInversionJob((j) => setJob(j ? { ...j } : null)), []);
  const running = job?.status?.state === "running";
  const set = (k, v) => { setO((p) => ({ ...p, [k]: v })); setPlan(null); };
  const parsed = file?.parsed || null;
  const sel = useMemo(() => (parsed ? selectArrayReadings(parsed, { honourDeleted: o.honour, step: Number(o.step) || 1 }) : null), [parsed, o.honour, o.step]);
  const sug = parsed ? suggestArrayMesh(parsed) : { core: 50, depth: 300 };
  const cell = plan?.suggested === sug.core ? plan.core : sug.core; // #5432: the default, or what the estimate fell back to
  const relErr = parsed && sel ? medianRelErrorPct(parsed, sel.idx) : null;
  const hasIp = !!parsed?.mx;
  // #4970 — readings the IP fit leaves out: no Mx, or flagged deleted
  const ipLeft = parsed?.mx && sel ? sel.idx.filter((i) => !Number.isFinite(parsed.mx[i]) || (o.honour && parsed.mxDeleted?.[i])).length : 0;
  const ipCount = hasIp && sel ? sel.idx.length - ipLeft : 0; // #4979
  const ipUnitLabel = o.ipUnits === "mVV" ? "mV/V" : "ms";

  const read = async (f) => {
    if (!f) return;
    const ask = asking();
    setReadMsg({ ok: true, text: tr("Reading {name}…", { name: f.name }) }); setPlan(null); setMade(null); setAt((a) => ({ ...a, key: null }));
    try {
      const text = await f.text();
      const p = parseElectrodeArrayText(text);
      if (!p.ok) { setFile(null); setReadMsg({ ok: false, text: tr("{name} is not a 3D array file GeoStrix can read: {reason}.", { name: f.name, reason: tr(p.reason) }) }); return; }
      if (p.coords === "utm" && await ask(f.name, boxCorners(p.receiverBox)) === undefined) return; // #6051 — local X / Y columns are no place
      setFile({ name: f.name, parsed: p }); setReadMsg(null);
    } catch (e) { setFile(null); setReadMsg({ ok: false, text: e.message }); }
  };

  const request = (core = o.core !== "" ? o.core : cell) => buildArrayRequest(parsed, sel.idx, {
    core: num(core), depth: num(o.depth !== "" ? o.depth : sug.depth), maxIter: Number(o.maxIter) || 12,
    pct: o.pct, floor: o.floor, useFileErrors: o.fileErr, useIp: o.useIp && hasIp, honourIpDeleted: o.honour, ipUnits: o.ipUnits, ipPct: o.ipPct, ipFloor: o.ipFloor,
    terrain, terrainAt: terrainElevationAt,
  });
  const problems = () => { // to: where it is answered (#5973)
    const list = [];
    if (!sel?.idx.length) list.push({ text: tr("No reading is left to invert."), to: { card: "file", need: "deleted" } });
    if (!(num(o.pct) > 0) && !(num(o.floor) > 0)) list.push({ text: tr("Enter the resistivity uncertainty (%, floor)."), to: { card: "cells", need: "rho" } });
    if (o.useIp && ipCount > 0 && !(num(o.ipPct) > 0) && !(num(o.ipFloor) > 0)) list.push({ text: tr("Enter the chargeability uncertainty (%, floor {u}).", { u: ipUnitLabel }), to: { card: "cells", need: "ip" } });
    if (!(num(o.core !== "" ? o.core : sug.core) >= 5)) list.push({ text: tr("Cell size: at least 5 m."), to: { card: "cells", need: "mesh" } });
    if (o.useIp && ipCount > 0 && o.ipUnits === "mVV" && !parsed?.mxWindowMs) list.push({ text: tr("No usable chargeability window in the file: keep ms."), to: { need: "ip-unit" } });
    return list;
  };
  const why = useStopped("dcip3d-array", { of: file, quiet: running, failed: jobFailed(job, "array"), reasons: problems });
  const estimate = async () => {
    if (problems().length) { setMsg(null); why.stop(); return; }
    why.clear(); setMsg({ ok: true, text: tr("Building the 3D mesh…") });
    await ensureSidecarUp();
    const r = await planDefaultCell(o.core === "" ? sug : { core: num(o.core), coarse: num(o.core) }, (c) => sidecarPlanDcip3d(request(c))); // #5432
    if (!r.ok) { setMsg(null); why.stop(r.error); setPlan(null); return; }
    setPlan({ ...r.data, suggested: sug.core, fewer }); setMsg(null);
  };
  const fewer = { 1: 2, 2: 4 }[o.step] || 0; // #5905 — half the readings again, where the box below has it
  const run = async () => {
    if (problems().length) { setMsg(null); why.stop(); return; }
    why.clear();
    const req = request(), fellBack = plan?.fellBack, from = { dc: arrayReadingsOf(parsed, sel.idx), ip: arrayReadingsOf(parsed, sel.idx, true) };
    const token = getProjectToken();
    const params = {
      tool: "3D DC resistivity / IP inversion of a 3D array from its electrode coordinates (SimPEG, octree mesh, reciprocity)", file: file.name,
      readingsInFile: parsed.n, readings: req.rho.length, electrodes: parsed.electrodes,
      remoteElectrodes: parsed.remotes.map((r) => `${r.x.toFixed(1)} E, ${r.y.toFixed(1)} N, ${r.z} m (${r.outsideM} m outside the receivers; a real electrode at its coordinates)`),
      leftOut: { contractorDeleted: o.honour ? sel.leftDeleted : 0, nonPositiveResistivity: sel.leftNonPositive, noGeometricFactor: sel.leftNoFactor, currentPositions: Number(o.step) > 1 ? `every ${o.step} of ${sel.currentPairs} current-electrode positions` : "none" },
      geometricFactor: `per reading from the file (P / Ra) for ${parsed.gFromFile.toLocaleString()} readings; half-space from the electrode coordinates for the rest`,
      coordinates: parsed.coords === "utm" ? `easting / northing columns${parsed.crsText ? ` (${parsed.crsText})` : ""}` : "local X / Y columns",
      mesh: { coreM: req.mesh.core, verticalCoreM: req.mesh.core / 2, coreDepthM: req.mesh.depth }, ...(req.spacing ? { electrodeSpacingM: req.spacing } : {}) /* #5411 */,
      uncertainty: { resistivityPercent: req.uncertainty.percent, resistivityFloor: req.uncertainty.floor, fileErrorsAsFloors: !!req.uncertainty.floorPerReadingPercent,
        ...(req.ipUncertainty ? { chargeabilityPercent: req.ipUncertainty.percent, chargeabilityFloor: req.ipUncertainty.floor, chargeabilityUnit: ipUnitLabel, fileErrorsAsFloors: !!req.ipUncertainty.floorPerReadingMvV } : {}) },
      ...(req.chargeability ? { chargeability: o.ipUnits === "mVV" ? `Mx (ms) x 1000 / ${parsed.mxWindowMs[1] - parsed.mxWindowMs[0]} ms window = mV/V` : "Mx in ms as the file gives it (the decay integrated over the window): comparable with a contractor model made from the same Mx", ...(req.ipUse ? { readingsLeftOutOfIp: req.ipUse.filter((v) => !v).length } : {}) } : {}),
      interpretation: "One smooth 3D model fitting the readings to the stated uncertainty.",
    };
    const base = file.name.replace(/\.[^.]+$/, "");
    const res = await startInversionJob(req, { label: tr("3D DC/IP inversion ({name})", { name: base }), dcip3d: "array" }, {
      kind: "dcip3d", setTaskProgress, startJob: startProjectJob, // #3953 — into its own project only
      onDone: (result) => {
        const cut = supportCut(result, o.cutoff); // #5896
        const runParams = { ...params, fit: { phiD: result.phi_d, target: result.target, reachedTarget: result.reachedTarget, iterations: result.iterations, maxIterations: Number(o.maxIter) || 12, ...(result.ip ? { ip: ipFitRecord(result) /* #5978, #5982 */ } : {}) },
          solver: result.solver, versions: result.versions, ...supportRecord(result), ...(result.mesh?.smoothingM ? { smoothingLengthM: result.mesh.smoothingM } : {}) /* #5411 */, runSeconds: Math.round(result.seconds), supportCutoff: cut, generatedAt: new Date().toISOString(), app: APP_VERSION };
        const made = voxel3dModels(result, { cut, request: req, params: runParams, from /* #5984 */,
          fields: [["resistivity", "dc", "Resistivity (ohm·m)", `Resistivity (ohm·m) — 3D inversion of ${base}`], ["chargeability", "ip", `Chargeability (${ipUnitLabel})`, `Chargeability (${ipUnitLabel}) — 3D inversion of ${base}`]] });
        const models = {};
        for (const m of made) { addVoxelModelToTab(token, m.model); models[m.field] = m.model; }
        setMade({ ...models, key: runParams.generatedAt });
        setAt({ key: runParams.generatedAt, tab: "3d", field: "dc", zoom: true }); // #5984
        sayDone({ ok: true, key: runParams.generatedAt, ...doneNotes(made, { unit: ipUnitLabel, ip: result.ip }) /* #5980 */, text: doneText(result, { cells: addedText(made, cut) }), hint: aboveTargetHint(result, req.mesh.core, sug.core, fellBack) }); // #5395
      },
    });
    if (!res.ok) { setMsg(null); why.stop(startError(res, plan, { fewer })); }
    else setMsg({ ok: true, run: true, text: tr("Inverting {n} readings in 3D…", { n: req.rho.length.toLocaleString() }) });
  };

  // TASKS.csv #5989 — not the run's own models, by the run and not the name: the store numbers a repeated name, so the new one was offered against itself and the earlier run hidden
  const others = (field) => voxelModels.filter((m) => m.cells?.length && runOf(m) !== made?.key && (field === "resistivity" ? /resist|conduct|ohm|\(res\)|\(con\)|\.res|\.con|dcinv/i.test(`${m.property || ""} ${m.name}`) : /charg|\(chg\)|\.chg|ipinv|\bmx\b/i.test(`${m.property || ""} ${m.name}`)));
  const compare = (field, b) => {
    if (!made?.[field] || !b) return null;
    const conductivity = field === "resistivity" && /conduct|\(con\)|\.con\b|S\/m/i.test(`${b.property || ""} ${b.name}`); // a UBC .con model: 1 / conductivity
    const bCells = conductivity ? b.cells.map((c) => ({ ...c, value: c.value > 0 ? 1 / c.value : NaN })) : b.cells;
    const c = compareBlockModels(made[field].cells, bCells, { log: field === "resistivity" }); // its blocks inside the sensitivity limit, #5863, #5907
    return c && { ...c, units: [unitOf(made[field]), conductivity ? "ohm·m" : unitOf(b)] }; // #5983
  };
  const pick = (<>
    <button type="button" className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }} onClick={() => fileRef.current?.click()} disabled={running}><Upload size={14} />{" "}{tr("Read a 3D array file…")}</button>
    <input ref={fileRef} type="file" accept=".txt,.csv,.dat,.xyz" style={{ display: "none" }} onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} aria-label={tr("3D array file")} />
  </>);
  const leftText = parsed && [
    parsed.damaged > 0 && tr("Damaged rows skipped: {n}.", { n: parsed.damaged.toLocaleString() }),
    sel.leftDeleted > 0 && tr("{n} flagged deleted, left out.", { n: sel.leftDeleted.toLocaleString() }),
    sel.leftNonPositive > 0 && tr("{n} with zero or negative resistivity, left out.", { n: sel.leftNonPositive.toLocaleString() }),
    sel.leftNoFactor > 0 && tr("No geometric factor: {n}.", { n: sel.leftNoFactor.toLocaleString() }),
    o.useIp && hasIp && ipLeft > 0 && tr("Resistivity only (no usable chargeability): {n}.", { n: ipLeft.toLocaleString() }),
  ].filter(Boolean).join(" ");
  const leftN = parsed ? parsed.damaged + sel.leftDeleted + sel.leftNonPositive + sel.leftNoFactor : 0;
  const fileCard = !parsed ? (<>
    <div className="cp-note">{tr("Each reading needs its C1, C2, P1 and P2 coordinates.")}</div>
    {pick}
  </>) : (<>
    <div className="cp-chips"><Chip>{tr("{n} readings", { n: parsed.n.toLocaleString() })}</Chip><Chip>{tr("{n} electrodes", { n: parsed.electrodes })}</Chip><Chip warn={parsed.coords !== "utm"}>{parsed.coords === "utm" ? (parsed.crsText || tr("easting / northing")) : tr("local X / Y: check they match the project")}</Chip><Chip>{tr("receiver dipole {d} m", { d: parsed.dipoleM })}</Chip></div>
    <label className="cp-tick" data-need="deleted"><input type="checkbox" checked={o.honour} onChange={(e) => set("honour", e.target.checked)} /><span>{tr("Leave out readings flagged as deleted")}</span></label>
    <div className="cp-note"><b>{tr("{n} readings go in.", { n: sel.idx.length.toLocaleString() })}</b>{leftText && ` ${leftText}`}</div>
    <MoreFold style={{ marginBottom: 0 }}>
      {tr("Geometric factor from the file for {k} readings.", { k: parsed.gFromFile.toLocaleString() })}{" "}
      {parsed.remotes.length > 0 && tr("Remote current electrode(s): {list}.", { list: parsed.remotes.map((r) => tr("{m} m outside the receivers ({n} readings)", { m: r.outsideM.toLocaleString(), n: r.readings.toLocaleString() })).join("; ") })}{" "}
      {hasIp && parsed.mxWindowMs && tr("Chargeability Mx over {a}–{b} ms.", { a: parsed.mxWindowMs[0], b: parsed.mxWindowMs[1] })}
    </MoreFold>
    {pick}
  </>);
  const cellsCard = parsed && (<>
    <div className="tl-two" data-need="mesh">
      <StepBox allowEmpty label={tr("Cell size (m)")} title={tr("At the electrodes, half as tall. Smaller is much slower.")} min={5} value={o.core} placeholder={String(cell)} onChange={(v) => set("core", text(v))} />
      <StepBox allowEmpty label={tr("Depth (m)")} title={tr("Of the fine cells.")} min={10} value={o.depth} placeholder={String(sug.depth)} onChange={(v) => set("depth", text(v))} />
    </div>
    <PickBox label={tr("Current positions")} title={tr("About half the time, coarser model.")} value={String(o.step)} onChange={(v) => set("step", Number(v))}
      options={[["1", tr("All ({n})", { n: sel.currentPairs })], ["2", tr("Every 2nd (faster)")], ["3", tr("Every 3rd")], ["4", tr("Every 4th (quick look)")]]} />
    {hasIp && <label className="cp-tick"><input type="checkbox" checked={o.useIp} onChange={(e) => set("useIp", e.target.checked)} /><span>{tr("Invert the chargeability too")}</span></label>}
    <Trust need="rho" name={tr("Resistivity ±")} unit="ohm·m" pct={[o.pct, tr("Resistivity uncertainty (%)")]} floor={[o.floor, tr("Resistivity uncertainty floor (ohm·m)")]} onPct={(v) => set("pct", v)} onFloor={(v) => set("floor", v)} />
    {hasIp && o.useIp && <Trust need="ip" name={tr("Chargeability ±")} unit={ipUnitLabel} pct={[o.ipPct, tr("Chargeability uncertainty (%)")]} floor={[o.ipFloor, tr("Chargeability uncertainty floor")]} onPct={(v) => set("ipPct", v)} onFloor={(v) => set("ipFloor", v)} />}
  </>);
  const compareCard = made && Object.keys(made).length > 0 && (<FoldCard label={tr("Compare with a loaded model")}>
    <MoreFold style={{ marginBottom: 0 }}>{tr("Load the contractor's model under Block models (UBC mesh with .con / .res and .chg), then pick it here. The eye on its card there hides either one.")}</MoreFold>{/* #4089 */}
    {["resistivity", "chargeability"].filter((k) => made[k]).map((field) => {
      const opts = others(field), b = opts.find((m) => String(m.id) === String(against[field])), c = compare(field, b), dc = field === "resistivity";
      return (<React.Fragment key={field}>
        <PickBox label={dc ? tr("Resistivity vs") : tr("Chargeability vs")} name={dc ? tr("Compare the resistivity with") : tr("Compare the chargeability with")} value={b ? against[field] : ""} onChange={(v) => setAgainst((a) => ({ ...a, [field]: v }))}
          options={[["", opts.length ? tr("Choose a block model…") : tr("No other model of this kind is loaded")], ...opts.map((m) => [m.id, `${m.name}${m.property ? ` (${m.property})` : ""}`])]} />
        {b && (c ? (
          <div className="cp-note">
            {c.rank == null ? tr("One model is constant: nothing to correlate.") : tr("{n} of {all} blocks have a partner: rank correlation {r}{log}, medians {a} here and {b} there.", {
              n: c.n.toLocaleString(), all: c.of.toLocaleString(), r: c.rank.toFixed(2), log: dc ? tr(" (on the logs)") : "", a: `${fmt(c.medianA)} ${c.units[0]}`.trim(), b: `${fmt(c.medianB)} ${c.units[1] || `(${tr("unit not stated")})`}` })}
            {!dc && o.ipUnits === "mVV" ? " " + tr("This model is in mV/V: a contractor model made from Mx in ms differs by the window factor.") : ""}
            {c.rank != null && [[tr("Highest 2 %"), c], c.low && [tr("Lowest 2 %"), c.low]].filter(Boolean).map(([what, { offsetM, groups }]) => <div key={what}>{/* #5983 */}
              {tr("{what}: {d} m apart in plan, {v} m in elevation.", { what, d: Math.round(offsetM.plan), v: Math.round(Math.abs(offsetM.vertical)) })}{groups.a > 1 || groups.b > 1 ? ` ${tr("Groups: {a} here, {b} there; a centre can lie between them.", groups)}` : ""}</div>)}
          </div>
        ) : <div className="cp-note">{tr("Too few cells of the two models overlap to compare.")}</div>)}
      </React.Fragment>);
    })}
  </FoldCard>);
  return (
    <CardPane key={file?.name || ""} id="dcip3d-array" label={tr("3D array")} message={((shown && msg?.key === shown.key) || (msg?.run && job?.error) ? null : said(msg)) || said(readMsg)}
      steps={[
        { key: "file", label: tr("File"), name: file?.name, head: !!parsed, open: parsed?.coords !== "utm", sum: parsed && [tr("{n} readings", { n: sel.idx.length.toLocaleString() }), leftN > 0 && tr("{n} left out", { n: leftN.toLocaleString() })].filter(Boolean).join(" · "), body: fileCard },
        parsed && { key: "cells", label: tr("Cells"), head: false, open: !plan /* folded once the estimate stands under it: the gold button stays in view */, sum: [`${o.core || cell} m`, `${o.depth || sug.depth} m`, trust(o.pct, o.floor, "ohm·m"), hasIp && o.useIp && trust(o.ipPct, o.ipFloor, ipUnitLabel)].filter(Boolean).join(" · "), body: cellsCard },
        parsed && sizeStep({ plan, ready: !!shown, note: plan && fellBackNote(plan), estimate, running }),
      ].filter(Boolean)}
      needsMetres action={parsed ? runAction({ plan, estimate, run, running }) : null}
      result={shown ? { key: shown.key, body: <Dcip3dCard run={shown} said={msg?.key === shown.key ? msg : null} onFit={(field) => setAt((a) => ({ ...a, tab: "fit", field, reading: null }))} /> } : null}
      after={<>{stopButton(running, job)}{compareCard}</>}
      fineTune={/* TASKS.csv #4089 — the settings with a filled-in answer */
      <>{parsed && <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="dcip3d-array" changes={changedOf([["Uncertainty", o.fileErr, true], ["Chargeability units", o.ipUnits, "ms"], ["Support cut-off", Number(o.cutoff), SEEN]])} note={hasIp && o.useIp ? tr("units, support") : tr("Support cut-off")}>
        {parsed.rhoErr && <label className="cp-tick"><input type="checkbox" checked={o.fileErr} onChange={(e) => set("fileErr", e.target.checked)} /><span>{tr("Each reading's uncertainty is at least its own error from the file (median {p} % of the value)", { p: relErr != null ? relErr.toFixed(1) : "?" })}</span></label>}
        {hasIp && o.useIp && (<>
          <label className="tl-field" data-need="ip-unit" title={tr("ms: Mx as in the file, to compare with a contractor model made from it; mV/V: divided by the window length.")}><span>{tr("Chargeability in")}</span>
            <select value={o.ipUnits} onChange={(e) => set("ipUnits", e.target.value)} style={{ width: "100%", minWidth: 0 }} aria-label={tr("Chargeability units")}>
              <option value="ms">{tr("ms, as the file (comparable with the contractor's model)")}</option>
              <option value="mVV" disabled={!parsed.mxWindowMs}>{parsed.mxWindowMs ? tr("mV/V (Mx × 1000 / {w} ms)", { w: parsed.mxWindowMs[1] - parsed.mxWindowMs[0] }) : tr("mV/V (needs the window in the file)")}</option>
            </select>
          </label>
        </>)}
        <SupportBox value={o.cutoff} onChange={(v) => set("cutoff", v)} />
      </AdvancedFold>}{why.shown}</>} />
  );
}
