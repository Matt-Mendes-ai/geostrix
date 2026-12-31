// TASKS.csv #1139 — the Targeting pane for undrilled zones: the parts of a modelled unit (a closed solid) farther than a
// chosen distance from every drillhole, as a closed solid in the 3D view with the volumes. Maths in lib/undrilledZones.js.
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx"; // TASKS.csv #5288
import React, { useMemo, useState } from "react";
import { Box, Crosshair } from "./icons.js";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { useStore } from "../lib/store.jsx";
import { useProjectRun } from "../lib/useProjectRun.js"; // TASKS.csv #5486
import { noJob } from "../lib/projectJobs.js";
import { desurveyHole, holeAttitudeAssumed } from "../lib/desurvey.js"; // holeAttitudeAssumed: #2097
import { assayedSpans, cutTrace } from "../lib/assayedTraces.js"; // TASKS.csv #3345
import { excludeQAQC } from "../lib/qaqc.js"; // #3345 — standards and blanks are not assays of the rock
import { drilledCollars } from "../lib/collarStatus.js"; // #2097
import { plannedTrace } from "../lib/holePlanning.js";
import { isMeshClosed } from "../lib/meshQuery.js";
import { useCrossing } from "./useCrossing.js";
import { crossText } from "../lib/solidCrossing.js";
import { solidChoices } from "../lib/solidChoices.js"; // TASKS.csv #1564
import { unitShell } from "../lib/unitVolumes.js";
import { defaultCellSize, defaultCoverM, undrilledBlockCount, shellOwnCells, shellOrigin /* #5727 */, shellFills /* #5758 */, shellCellsVolume /* #2966 */ } from "../lib/undrilledZones.js"; // defaultCoverM: #2452; the run itself is in a worker (#2258)
import { drilledSiteSpacing, holeTraces } from "../lib/evidenceSources.js"; // TASKS.csv #2452; drilledSiteSpacing: #2949; holeTraces: #3820
import { traceSpacing, effectiveSpacing } from "../lib/traceSpacing.js"; // TASKS.csv #3820
import { groundForWorker, collarVerdict, groundRecord /* #6111 */ } from "../lib/collarHandOff.js"; // TASKS.csv #6082
import { collarsLookUnderground } from "../lib/pitShell.js"; // TASKS.csv #1557 — the ground between the collars (collarGround, in the worker since #2258); #2249: unless they are underground
import { unitSupport } from "../lib/unitSupport.js"; // TASKS.csv #1725 — a one-hole / extrapolated shell is said
import { t as tr } from "../lib/i18n.js";
import { runUndrilledZonesAsync } from "../lib/undrilledZonesClient.js"; // TASKS.csv #2258 — off the UI thread
import CollarLevelsNote from "./CollarLevelsNote.jsx"; // TASKS.csv #2584 — the lowest collar used where collars stand on benches
import AdvancedFold from "./AdvancedFold.jsx";
import StepPane from "./StepPane.jsx"; // TASKS.csv #4070 part 3
import { StepBox, UnitBox, PanelFigures, Squares, NotedBox } from "./tileParts.jsx"; // TASKS.csv #5779 (Matt, 2026-12-26: "as drawn"): style A, one column
import PlaceRows, { PlanButton, DetailsIcon, FindIcon } from "./TargetRows.jsx";
import { zoneRows } from "../lib/targetingRows.js";
import { undrilledOrigin } from "../lib/plannedOrigin.js"; // TASKS.csv #6001
import { undrilledNumbers, volumeWithheld /* #5540 */, inheritWithheld /* TASKS.csv #5720 */ } from "../lib/paneSteps.js";

const amber = { color: "var(--color-warn-text)" }, pair = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 6.2em), 1fr))", gap: 8, alignItems: "end" };
const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
// #1564 — what to do with an open mesh: the routes GeoStrix has (there is no general 'close this mesh' tool)
const OPEN_ROUTE = "An open mesh has no inside. For an imported isosurface cut off at its model's edge, make the shell from the block model itself (3D Modelling > Block models > Shell at this range), which closes along the grid's edge; for a unit, build it as a closed volume in 3D Modelling (unit volumes, an envelope, a vein solid, or a solid linked from section outlines). For a Grade shell, tick \"Close at the search radius\" in the Grade shell pane and run it again: the surface closes at the search radius, and its volume becomes an assumption.";
// TASKS.csv #2256 — with the field blank, gaps under this many blocks are not offered as targets (a default, typed over)
const MIN_ZONE_BLOCKS = 8;
const mm3 = (v) => (v >= 1e5 ? `${(v / 1e6).toFixed(2)} Mm³` : `${Math.round(v).toLocaleString()} m³`);

// solids: [{ id, name, positions (world E, N, Z), indices }] (ViewerModule closedShellsForEstimation).
// onAdd({ name, positions, indices, volumeM3, params, tip }) adds the zones as a closed solid.
// TASKS.csv #1456 — the last result outlives the pane (as PitShellPane's does, #1341): "Plan a hole to here" opens the Planned
// holes pane, and coming back should not mean measuring again. #5486: per project, with its run and message (useProjectRun)
// what "covered" means: the unit, and the ground near two holes
const CoverPicture = ({ label }) => (
  <svg viewBox="0 0 240 66" width="100%" height="66" aria-hidden="true">
    <path d="M8 38C22 14 60 12 104 10C150 8 206 8 228 26C240 38 214 54 168 58C110 64 34 62 8 38Z" fill="#f3dfb3" />
    <path d="M56 2H77L99 64H78ZM104 2H125L147 64H126Z" fill="#b5d6c8" />
    <path d="M67 4L88 62M115 4L136 62" stroke="#2f6b55" strokeWidth="2.4" strokeLinecap="round" />
    <text x="185" y="37" textAnchor="middle" fontSize="11" fill="#7a5a1c">{label}</text>
  </svg>
);
let runSeq = 0; // #4070 — numbers each run, for the Result step
export default function UndrilledZonesPane({ solids = [], onAdd, onClose, onPlanTo = null }) {
  const store = useStore();
  const { collars = [], survey = [], plannedHoles = [], desurveyMethod, terrain, assays = [], voxelModels = [], startProjectJob /* #5486 */ } = store; // terrain: #1557; assays: #3345
  const [kept, keep, now] = useProjectRun(store, "undrilled.pane"); // #5486
  // TASKS.csv #1732 (review #1645, Copley) — the restored result brings back the unit and settings it was made with: the unit read 'Modelled
  // unit...' and Find was disabled while the old result showed, so a re-run with planned holes did nothing
  const was = kept.inputs && solids.some((s) => s.id === kept.inputs.unitId) ? kept.inputs : null;
  const [unitId, setUnitId] = useState(() => was?.unitId ?? "");
  // TASKS.csv #2452 (review #2325, WA uranium) — "Covered within" from the drilling: half the median drill-site spacing (sites 77 m apart ->
  // 40 m), not 25 m whatever the spacing (83 % of the 200 ppm sheet "not covered" on the WA grid, as one zone)
  const siteSpacing = useMemo(() => drilledSiteSpacing(collars), [collars]); // #2949 — grid-hashed, kept per collars array
  // TASKS.csv #3820 — on fans the spacing where the holes are (3D, between the traces) is under the spacing of their pads: the default follows the smaller
  const holeSp = useMemo(() => traceSpacing(holeTraces(drilledCollars(collars).collars, survey, desurveyMethod))?.medianM ?? null, [collars, survey, desurveyMethod]);
  const spacing = effectiveSpacing(siteSpacing, holeSp);
  const [coverM, setCoverM] = useState(() => was?.coverM ?? defaultCoverM(spacing));
  const [cellText, setCellText] = useState(() => was?.cellText ?? "");
  const [cellZText, setCellZText] = useState(() => was?.cellZText ?? ""); // #2966 — an optional block height
  const [insideOnly, setInsideOnly] = useState(() => was?.insideOnly ?? false);
  const [assayedOnly, setAssayedOnly] = useState(() => was?.assayedOnly ?? false); // TASKS.csv #3345 — only the assayed parts of the holes test the ground
  const spans = useMemo(() => (assayedOnly ? assayedSpans(excludeQAQC(assays)) : null), [assayedOnly, assays]);
  const [withPlanned, setWithPlanned] = useState(() => was?.withPlanned ?? false);
  const [minText, setMinText] = useState(() => was?.minText ?? "");
  const [details, setDetails] = useState(false); // #5779 — the Details square
  const busy = !!kept.job; // #2258 — the worker run; closing the pane stops it
  const msg = kept.msg ?? null, setMsg = (m) => keep({ msg: m });
  const result = kept.result ?? null;
  const setResult = (r) => keep({ result: r ? { ...r, runKey: r.runKey ?? ++runSeq } : r }); // runKey: a new run opens the Result step (#4070)
  const unit = solids.find((s) => s.id === unitId) || null;
  // TASKS.csv #1564 — closed solids first with their volumes (two 'Au > 1 ppm shell' could not be told apart), open meshes apart and
  // not selectable: Lawyers' 12 imported VLF isosurfaces were offered and each refused only after Run
  const choices = solidChoices(solids);
  const crossing = useCrossing(choices.closed); // #5518
  // TASKS.csv #2966 (review #2876, WA iron) — a shell of a block model's range is tested on its own cells by default (10 x 10 x 4 m, not a
  // 7.5 m cube re-blocking of a body made of 4 m-thick cells); any other unit, cubes as before. A typed size or height wins.
  const own = useMemo(() => shellOwnCells(unit), [unit]);
  const origin = useMemo(() => shellOrigin(unit, voxelModels), [unit, voxelModels]); // TASKS.csv #5727 — on the model's own blocks, not half a block beside them
  const autoCell = useMemo(() => (own ? own.cellM : unit && coverM > 0 ? defaultCellSize(unit.positions, coverM, undefined, undefined, origin /* #5859 */) : null), [unit, coverM, own, origin]);
  const autoZ = Number(cellText) > 0 ? null : own?.cellZM ?? null; // a typed plan size: cubes unless a height is typed too
  const cellZ = Number(cellZText) > 0 ? Number(cellZText) : autoZ;
  const blockCount = useMemo(() => { const c = Number(cellText) > 0 ? Number(cellText) : autoCell; return unit && c > 0 ? undrilledBlockCount(unit.positions, c, cellZ, origin) : 0; }, [unit, cellText, autoCell, cellZ, origin]); // #2258 — said before Run
  const minAuto = useMemo(() => { const c = Number(cellText) > 0 ? Number(cellText) : autoCell; return c > 0 ? MIN_ZONE_BLOCKS * c * c * (cellZ > 0 ? cellZ : c) : null; }, [cellText, autoCell, cellZ]); // #2256 — the placeholder
  const cellsVol = useMemo(() => shellCellsVolume(unit), [unit]); // #2966
  // TASKS.csv #1725 — a grade shell built from one hole, or mostly extrapolated: its undrilled parts are where it is least known
  const support = useMemo(() => (unit ? unitSupport(unit.params) : null), [unit]);
  const pct = (v) => Math.round(100 * v);
  const supportText = support?.weak ? (
    (support.oneHoleShare ?? 0) >= 0.5
      ? tr("\"{name}\" rests on one hole: {p}% of its cells rely on it{e}. Its uncovered parts are where the shell is least known, not where grade is expected.", { name: unit.name, p: pct(support.oneHoleShare), e: support.extrapolatedShare != null ? tr(" and {q}% of its boundary is extrapolated", { q: pct(support.extrapolatedShare) }) : "" })
      : tr("\"{name}\" is mostly extrapolated: {q}% of its boundary lies beyond the data. Its uncovered parts are where the shell is least known, not where grade is expected.", { name: unit.name, q: pct(support.extrapolatedShare) })
  ) : null;

  const traces = () => {
    const by = new Map();
    for (const s of survey) { if (!by.has(s.hole_id)) by.set(s.hole_id, []); by.get(s.hole_id).push(s); }
    const out = [];
    const { collars: drilledList, proposed } = drilledCollars(collars); // #2097 — a collar marked proposed is not drilled ground
    let assumed = 0, unassayed = 0, holesUsed = 0;
    for (const c of drilledList) {
      if (![c.x, c.y, c.z].every(Number.isFinite)) continue;
      const hs = by.get(c.hole_id) || [];
      const t = desurveyHole(c, hs, desurveyMethod);
      if (t.length > 1) {
        if (spans) { const sp = spans.get(c.hole_id) || []; if (!sp.length) unassayed++; else holesUsed++; for (const [a, b] of sp) { const part = cutTrace(t, a, b); if (part.length > 1) out.push(part); } } // #3345 — a hole's assayed parts, each a trace
        else { out.push(t); holesUsed++; }
        if (holeAttitudeAssumed(c, hs)) assumed++;
      }
    }
    const drilledParts = out.length; // #3345 — with the assayed parts only, a hole may give several traces: the holes are counted apart
    if (withPlanned) for (const h of plannedHoles) { const t = plannedTrace(h); if (t.length > 1) out.push(t); }
    return { traces: out, drilled: holesUsed, planned: out.length - drilledParts, assumed, proposed: proposed.length, unassayed, holesDrilled: drilledList.length };
  };

  const run = () => {
    if (!unit) return;
    const closed = isMeshClosed(unit.positions, unit.indices);
    if (!closed.closed) { setMsg({ ok: false, text: tr("\"{name}\" is not a closed solid ({n} open edges), so its inside is not defined.", { name: unit.name, n: closed.boundaryEdges }) + " " + tr(OPEN_ROUTE, { n: 1 }) }); return; }
    // TASKS.csv #2258 — in a worker: the run froze the window 0.7 s on a 1.07 Mm³ shell (seconds near the 2 M block budget)
    const t = traces();
    // #1557 — blocks above the ground are not the unit: the terrain, else the ground between the collars (as the pit shell, #1353)
    // TASKS.csv #2249 — collars drilled from underground are not the ground: 15 % of a 1 g/t shell (48 % of the 3 g/t) was dropped as "air"
    const ug = terrain ? null : collarsLookUnderground(collars, survey);
    const made = terrain ? null : collarVerdict(collars, survey); // #6082 — whether the collars make a ground: the worker's own rule
    const onCollars = !!made && !made.why;
    const args = { solid: { positions: unit.positions, indices: unit.indices }, traces: t.traces, coverM: Number(coverM), cellM: Number(cellText) > 0 ? Number(cellText) : own ? own.cellM : 0, cellZM: cellZ > 0 ? cellZ : 0 /* #2966 */, origin, fills: own && !(Number(cellText) > 0) && !(Number(cellZText) > 0) ? shellFills(unit, voxelModels) : null /* #5758 */, insideOnly, minZoneM3: minText === "" ? null : Number(minText) || 0, minZoneBlocks: MIN_ZONE_BLOCKS /* #2256 — blank: under 8 blocks */ };
    const inputs = { unitId, coverM, cellText, cellZText, insideOnly, withPlanned, minText, assayedOnly /* #3345 */ }, unitName = unit.name;
    now().job?.cancel();
    const j = runUndrilledZonesAsync(args, terrain ? { terrain } : onCollars ? groundForWorker(collars, survey) : null); // #3582
    const pj = startProjectJob ? startProjectJob({ label: tr("Undrilled zones"), cancel: () => j.cancel() }) : noJob(tr("Undrilled zones")); // #5486 — closing its project stops the worker
    keep({ job: j, inputs, result: null, msg: null });
    j.promise.then((r) => {
      if (now().job !== j || r?.cancelled) return;
      setResult({ ...r, groundUsed: groundRecord(terrain, made, r.unitCells > 0 ? r.noGroundCells / r.unitCells : 0) /* #6111: this run's */, unitName, coverM: Number(coverM), insideOnly, holes: t, groundFrom: terrain ? "terrain" : onCollars ? "collars" : null, fewReal: made?.why === "few" ? made : null /* #6082 */, underground: ug?.underground ? ug : null, inputs /* #1732 */ });
    }).catch((e) => { if (now().job === j) setMsg({ ok: false, notice: failedNotice(tr("The undrilled zones run failed."), e) }); })
      .finally(() => { pj.end(); if (now().job === j) keep({ job: null }); });
  };

  const ranOn = (r) => choices.closed.find((s) => s.id === r.inputs?.unitId) || unit; // the body the result is of
  const add = () => {
    const r = result; if (!r) return;
    const s = unitShell(r.block, "not covered");
    if (!s) return;
    const volumeM3 = r.uncoveredCells * r.cellVolume - r.ignored.cells * r.cellVolume, no = inheritWithheld(ranOn(r)); // #5720: part of a body whose volume is withheld
    const name = tr("Not covered by drilling (> {d} m): {unit}", { d: r.coverM, unit: r.unitName });
    onAdd?.({
      name, positions: s.positions, indices: s.indices, volumeM3: no.volumeWithheld ? null : volumeM3,
      tip: no.volumeWithheld ? `${name}\n${part(volumeM3)}` : tr(r.zones.length === 1 ? "{name}\n{v} in 1 zone, {pct}% of the unit" : "{name}\n{v} in {n} zones, {pct}% of the unit", { name, v: mm3(volumeM3), n: r.zones.length, pct: ((100 * volumeM3) / (r.unitCells * r.cellVolume)).toFixed(1) }),
      // project data: English, like every other solid's params (#786)
      params: { tool: "undrilled zones (#1139)", unit: r.unitName, coverageDistanceM: r.coverM, blockSizeM: [r.cellM, r.cellM, r.cellZM || r.cellM].map((v) => +v.toFixed(2)) /* [dx, dy, dz] like a unit volume; dz: #2966 */, onlyHolesInsideUnit: r.insideOnly, ...(r.groundUsed ? { groundUsed: r.groundUsed } : {}) /* #6111 */,
        drilledHoles: r.holes.drilled, plannedHolesCounted: r.holes.planned, ...(r.holes.assumed ? { drilledHolesAssumedVertical: r.holes.assumed } : {}), ...(r.holes.proposed ? { proposedCollarsLeftOut: r.holes.proposed } : {}), /* #2097 */ ...no, ...(no.volumeWithheld ? {} : { unitVolumeM3: Math.round(r.unitCells * r.cellVolume), volumeM3: Math.round(volumeM3) }),
        zones: r.zones.length, smallGapsLeftOut: r.ignored.zones, smallGapUnderM3: Math.round(r.minZoneM3 ?? 0) /* #2256 */, builtAt: new Date().toISOString(),
        note: `The unit more than ${r.coverM} m from every hole trace (3D distance to the desurveyed trace), drawn by its most open blocks; the volume counts a block cut by that distance in part.`
          + ` Not covered by drilling, not a resource or a target ranking.` },
    });
    setMsg({ ok: true, text: tr("Added \"{name}\" to the model surfaces: export it, slice it in sections, or turn it off there. Ctrl+Z takes it back.", { name }) }); // #3437 / #3494: Undo used to remove the planned hole added before the zones and leave the zones; the model surfaces are in the undo history now
  };

  const unitV = result ? result.unitCells * result.cellVolume : 0;
  const openV = result ? (result.uncoveredCells - result.ignored.cells) * result.cellVolume : 0;
  // TASKS.csv #5720 — of a body whose volume is withheld: the share of the body, never m³
  const part = (m3, of = unitV) => (volumeWithheld(ranOn(result)) ? `${(of > 0 ? (100 * m3) / of : 0).toFixed(1)} %` : mm3(m3));
  const nums = undrilledNumbers(result); // TASKS.csv #4070 — the Result step's numbers
  const { rows, more } = zoneRows(result), blockM = Number(cellText) > 0 ? cellText : autoCell;
  const chip = (name, on, set, tip, off = false) => <button type="button" data-btn-own="" aria-pressed={on} disabled={off} title={tip} onClick={() => set(!on)}>{name}</button>;
  return (
    <>
      <TaskPaneHeader title={tr("Undrilled zones")} helpId="undrilled-zones" icon={Crosshair} tone="model" onClose={onClose} sub={<small>{tr("Not a resource estimate")}</small>} />
      <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: "var(--font-size-sm)" }}>
        {/* TASKS.csv #5779 (group 10, as drawn): one column, a card per question, Find as the one gold primary; the run folds them to one line above its figures */}
        <StepPane id="undrilled" label={tr("Undrilled zones")} column fold={<><b><bdi>{unit?.name}</bdi></b> <span>{tr("{n} m", { n: coverM })}</span></>}
          top={<>
            {!solids.length && <div style={{ ...note, color: "var(--color-danger-fg)" }}>{tr("No modelled solids yet. Build a closed unit in 3D Modelling, or a shell of a block model's range (3D Modelling > Block models > Shell at this range).")}</div>}
            {!collars.length && solids.length > 0 && <div style={{ ...note, ...amber }}>{tr(plannedHoles.length ? "No drillholes yet: every part of a unit is undrilled. The {n} planned hole(s) are the only coverage that can be counted." : "No drillholes yet: every part of a unit is undrilled. Plan holes (Targeting > Planned holes) and count them here to see what they leave untested.", { n: plannedHoles.length })}</div>}{/* TASKS.csv #1833 — Kodiak: zero holes, said instead of a 0 % figure */}
          </>}
          steps={[
            { key: "unit", label: tr("Unit"), body: (<>
              <label className="tl-field"><span>{tr("Unit")}</span><NotedBox note={unit && !crossing.has(unit.id) && !volumeWithheld(unit) ? mm3(choices.closed.find((x) => x.id === unitId)?.volumeM3) : null}><select value={unitId} onChange={(e) => { setUnitId(e.target.value); setResult(null); }} aria-label={tr("Modelled unit")} title={unit && !volumeWithheld(unit) ? tr("{name} — {v}", { name: unit.name, v: mm3(choices.closed.find((x) => x.id === unitId)?.volumeM3) }) : undefined}>
                <option value="">{tr("Modelled unit…")}</option>
                {choices.closed.map((s) => <option key={s.id} value={s.id}>{crossing.has(s.id) ? `${s.name} — ${crossText()}` : s.id === unitId /* its volume stands beside it */ ? s.name : volumeWithheld(s) ? s.name : tr("{name} — {v}", { name: s.name, v: mm3(s.volumeM3) })}</option>)}
                {choices.open.length > 0 && (
                  <optgroup label={tr("Open meshes (no inside to search)")}>
                    {choices.open.map((s) => <option key={s.id} value={s.id} disabled>{tr("{name} (open: {n} edges)", { name: s.name, n: s.openEdges.toLocaleString() })}</option>)}
                  </optgroup>
                )}
              </select></NotedBox></label>
              {choices.open.length > 0 && !unit && <div style={note} title={tr(OPEN_ROUTE, { n: choices.open.length })}>{tr("An open mesh has no inside to search. Make a closed shell on a block model's card (3D Modelling > Block models).")}</div>}{/* #3348 (13) — not while a closed shell is chosen; #1564: the routes to a closed one are the tooltip (and the Help page) */}
              {supportText && <div style={{ ...note, ...amber }}>{supportText}</div>}{/* #1725 */}
              {unit && !support && unit.type === "geophysical_shell" && <div style={note}>{tr("\"{name}\" was cut from a block model with no drillhole support per cell (imported or geophysical), so nothing here says how well drilled it is.", { name: unit.name })}</div>}{/* #2096 */}
            </>) },
            { key: "cover", label: tr("Coverage"), named: true /* Find goes to it (#5217) */, body: (<>
              <CoverPicture label={tr("not covered")} />
              <div style={pair}>
                <StepBox label={tr("Covered within (m)")} min={1} value={coverM} onChange={setCoverM} />
                <small style={{ ...note, paddingBottom: 3 }} title={siteSpacing > 0 ? (holeSp > 0 && holeSp < 0.9 * siteSpacing ? tr("Starts at half the smaller typical spacing (holes: nearest other hole, in 3D)") /* #3820 */ : tr("Starts at half the typical site spacing")) : undefined}>
                  {tr("of a hole")}.{siteSpacing > 0 && <> {holeSp > 0 ? tr("Holes are {h} m apart, sites {s} m.", { h: Math.round(holeSp), s: Math.round(siteSpacing) }) : tr("Sites are {s} m apart.", { s: Math.round(siteSpacing) })}</>}{/* #2452 */}</small>
              </div>
            </>) },
          ]}
          action={{ label: busy ? tr("Measuring…") : tr("Find undrilled zones"), onClick: run, disabled: !unit || busy || !(coverM > 0), icon: <FindIcon size={16} /> }}
          result={{ key: result?.runKey ?? null, body: result && nums && (<>
            <PanelFigures tiles={[
              [tr("Not covered"), nums.zones ? part(openV) : tr("none"), null, openV > 0 ? "some" : null],
              [tr("Zones"), nums.zones.toLocaleString()],
              [tr("Covered"), `${nums.coveredPct.toFixed(1)} %`, null, null, volumeWithheld(ranOn(result)) ? undefined : tr("{pct}% of {unit} ({v}) is within {d} m of a hole.", { pct: nums.coveredPct.toFixed(1), unit: result.unitName, v: mm3(unitV), d: result.coverM }), nums.coveredPct / 100],
              [tr("Holes counted"), result.holes.planned ? tr("{drilled} drilled, {planned} planned", { drilled: nums.drilled, planned: nums.planned }) : String(nums.drilled)],
            ]} />
            {supportText && openV > 0 && <div style={{ ...note, ...amber }}>{supportText}</div>}{/* #1725 — beside the zones and their Plan buttons */}
            {(unit?.closure === "artificial" || unit?.params?.closure === "artificial") && <div style={{ ...note, ...amber }}>{tr("The shell was closed where its estimate ended. Beyond that edge the ground is untested too: look there.")}</div>}{/* #2580 */}
            {result.cellM > result.coverM && <div style={{ ...note, ...amber }}>{tr("Type a smaller block size if the box allows: {b} m blocks are coarser than the {c} m coverage distance, so coverage shifts with the grid.", { b: +result.cellM.toFixed(2), c: result.coverM })}</div>}{/* #1568 */}
          </>), after: result && nums && (<>
            {rows.length > 0 && <div className="tl-card">
              <PlaceRows action={onPlanTo && ((z) => <PlanButton n={z.n} onClick={() => onPlanTo({ ...z.to, origin: undrilledOrigin(solids.find((s) => s.id === result.inputs?.unitId), { number: z.n, count: result.zones.length, distance: result.coverM, name: result.unitName }) /* #6001 */ })} title={tr("The zone's point farthest from the drilling; choose a collar, then Solve")} />)} rows={rows.map((z) => {
                const at = { x: Math.round(z.at.x).toLocaleString(), y: Math.round(z.at.y).toLocaleString(), z: Math.round(z.at.z).toLocaleString() }, v = part(z.volumeM3);
                return { n: z.n, figure: v, bar: z.bar, place: tr("E {x} N {y} Elev {z}", at), to: z.at, tip: z.aimed ? tr("{i}. {v}: a hole aims at E {x}, N {y}, elevation {z} (the zone's point farthest from the drilling).", { i: z.n, v, ...at }) /* #2580 — the point handed over, not the centroid */ : tr("{i}. {v} around E {x}, N {y}, elevation {z}", { i: z.n, v, ...at }) };
              })} />
              {more > 0 && <div style={note}>{tr(more === 1 ? "1 smaller zone more" : "{n} smaller zones more", { n: more })}</div>}
            </div>}
            <Squares items={[
              rows.length > 0 && { id: "add", Icon: Box, label: tr("Add to 3D"), title: tr("Add the zones to the 3D view"), onClick: add },
              { id: "details", Icon: DetailsIcon, label: tr("Details"), onClick: () => setDetails(!details), on: details },
            ]} />
            <details open hidden={!details}><summary style={{ display: "none" }} /><div className="tl-card" data-undrilled-details="">
              {result.underground && <div style={note}>{tr("No air was cut: the collars look underground ({upward} hole(s) drilled upward, {stacked} pair(s) stacked). Load a terrain.", { upward: result.underground.upward, stacked: result.underground.stacked })}</div>}{/* #2249 */}
              {result.fewReal && <div style={note}>{tr("No air was cut: only {n} of {m} collars give a ground elevation. Load a terrain.", { n: result.fewReal.real, m: result.fewReal.of })}</div>}{/* #6082 */}
              {result.aboveGroundCells > 0 && <div style={note}>{tr(result.groundFrom === "terrain" ? "{v} of the solid lies above the terrain and was left out (air)." : "{v} of the solid lies above the ground between the collars and was left out (air; load a terrain for the real surface).", { v: part(result.aboveGroundCells * result.cellVolume, unitV + result.aboveGroundCells * result.cellVolume) })}</div>}
              {result.groundFrom === "collars" && <CollarLevelsNote collars={collars} survey={survey} made /* TASKS.csv #3634: #3551's upward / station check too */ />}
              {result.ignored.zones > 0 && <div style={note}>{tr(result.ignored.zones === 1 ? "1 gap under {m} ({v}) left out." : "{n} gaps under {m} ({v}) left out.", { n: result.ignored.zones, v: part(result.ignored.cells * result.cellVolume), m: mm3(result.minZoneM3 ?? 0) }) /* #2256 — the size it was cut at */}</div>}
              <div style={note}>{tr(result.holes.planned ? "{drilled} drilled and {planned} planned holes; {b} m blocks. A block partly within reach of a hole counts in part." : "{drilled} drilled holes; {b} m blocks. A block partly within reach of a hole counts in part.", { drilled: result.holes.drilled, planned: result.holes.planned, b: result.cellZM > 0 && Math.abs(result.cellZM - result.cellM) > 1e-6 ? `${+result.cellM.toFixed(2)} × ${+result.cellM.toFixed(2)} × ${+result.cellZM.toFixed(2)}` : +result.cellM.toFixed(2) /* #2966 */ })}{result.holes.assumed ? " " + tr("{n} of the drilled holes have no survey and no azimuth / dip and are taken as vertical.", { n: result.holes.assumed }) : ""}{result.holes.proposed ? " " + tr("{n} collar(s) whose status is proposed are not counted.", { n: result.holes.proposed }) : ""}</div>
              {result.inputs?.assayedOnly && <div style={note}>{tr("Only the assayed parts of holes were counted: {k} of the {n} drilled holes have no assay.", { k: result.holes.unassayed || 0, n: result.holes.holesDrilled || result.holes.drilled })}</div>}{/* #3345 */}{/* #2097 */}
            </div></details>
          </>) }}
          fineTune={<AdvancedFold summary={tr("Fine-tune…")} style={{ marginBottom: 0 }} data-fine-tune="undrilled" note={blockM > 0 ? tr("blocks {b} m", { b: +(+blockM).toFixed(2) }) : ""}><div className="sp-stack">
            <div style={pair}>
              <UnitBox label={tr("Block size (m)")} min="0" value={cellText === "" || cellText == null ? null : cellText} placeholder={autoCell ? tr("auto {v}", { v: +autoCell.toFixed(2) }) : tr("auto")} onChange={(n) => setCellText(n == null ? "" : String(n))} />
              <UnitBox label={tr("Block height (m)")} title={tr("Optional: a block height of its own, for a flat body. Blank: the block size, or the shell's own cell height for a block-model shell.")} min="0" value={cellZText === "" || cellZText == null ? null : cellZText} placeholder={autoZ ? tr("auto {v}", { v: +autoZ.toFixed(2) }) : tr("= size")} onChange={(n) => setCellZText(n == null ? "" : String(n))} />{/* #2966 */}
            </div>
            {own && !(Number(cellText) > 0) && !(Number(cellZText) > 0) && <div style={note}>{tr("Blocks of {b} m: the shell's own cells.", { b: [own.cellM, own.cellM, own.cellZM].map((v) => +v.toFixed(2)).join(" × ") })}</div>}
            {cellsVol && unit && !volumeWithheld(unit) /* #5720 */ && <div style={note}>{tr("Its {n} cells in the range hold {c}; the run counts its own blocks, so its volume depends on block size.", { n: cellsVol.cells.toLocaleString(), c: mm3(cellsVol.volumeM3) })}</div>}{/* #2966 */}
            {blockCount > 0 && <div style={{ ...note, ...(blockCount > 1_000_000 ? amber : {}) }}>{tr("About {n} blocks in the unit's box at this size.", { n: blockCount.toLocaleString() })}</div>}{/* #2258 */}
            <div style={pair}>
              <UnitBox label={tr("Ignore gaps under (m³)")} title={tr("Gaps smaller than this are left out of the zones (they are counted)")} min="0" value={minText === "" || minText == null ? null : minText} placeholder={minAuto ? Math.round(minAuto).toLocaleString() : "0"} onChange={(n) => setMinText(n == null ? "" : String(n))} />
              <small style={{ ...note, paddingBottom: 3 }} title={tr("Blank: gaps under {n} blocks are left out (a gap of a block or two is the grid, not a target).", { n: MIN_ZONE_BLOCKS })}>{tr("blank: {n} blocks", { n: MIN_ZONE_BLOCKS })}</small>
            </div>
            <div className="tl-field" role="group" aria-label={tr("Count")}><span>{tr("Count")}</span><div className="tl-chips">
              {chip(tr("Only inside the unit"), insideOnly, setInsideOnly, tr("Off: a hole just outside still tests the contact beside it."))}
              {chip(tr("Only assayed parts"), assayedOnly, setAssayedOnly, tr("Off: every metre drilled tests the ground, assayed or not."))}{/* #3345 */}
              {chip(tr("Planned holes {n}", { n: plannedHoles.length }), withPlanned, setWithPlanned, tr("Count planned holes as drilled ({n})", { n: plannedHoles.length }), !plannedHoles.length)}
            </div></div>
          </div></AdvancedFold>} />
        {msg && (msg.notice ? <PaneMsg msg={msg.notice} style={note} /> : <div role="status" style={{ ...note, color: msg.ok ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{msg.text}</div>)}
      </div>
    </>
  );
}
