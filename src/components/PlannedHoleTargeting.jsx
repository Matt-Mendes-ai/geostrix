import { retryLazy } from "../lib/lazyRetry.js";
import React, { useEffect, useMemo, useState } from "react";
import { solveOrientationToTarget, missDistanceToTarget, comparePlannedToActual, solveWithDeviation, plannedTrace, hasDeviation } from "../lib/holePlanning.js";
import { desurveyHole, holeAttitudeAssumed } from "../lib/desurvey.js";
import CollarPicker from "./CollarPicker.jsx"; // TASKS.csv #2104
import { isProposedCollar } from "../lib/collarStatus.js"; // TASKS.csv #4911
import { surveyDeviation } from "../lib/surveyDeviation.js"; // TASKS.csv #1733
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { Fact, Note, NumField } from "./plannedHoleFields.jsx"; // TASKS.csv #5946
import AdvancedFold from "./AdvancedFold.jsx";
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4087 — the explanations behind a closed More
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5362
import { MetresNote } from "./MetresOnly.jsx";

// TASKS.csv #119 — the two planning tools #188 did not build, rendered inside an expanded planned-hole
// row in the Targeting sidebar. Deliberately a SEPARATE component file rather than more code inside
// ViewerModule.jsx (~380 KB): the only change needed there is one <PlannedHoleTargeting/> line inside
// PlannedHoleRow, which keeps this feature out of the way of everything else editing that file.
//
// Both tools store their inputs ON the planned hole itself (`target`, `asDrilledHoleId`) via the same
// onUpdate patch every other field in the row uses. plannedHoles round-trips through the project file
// wholesale (store.jsx snapshotCurrentPayload/loadProjectPayload, TASKS.csv #188), so these new keys
// persist with no store schema change — and a pre-#119 planned hole simply has neither key, which
// both panels below treat as "not configured yet" rather than an error.
//
// DIP SIGN: everything here stays in the user-facing NEGATIVE-below-horizontal convention, matching
// plannedHoles.dip and the form fields beside it. solveOrientationToTarget returns that convention
// directly (see holePlanning.js's header) so the solved value is written straight through.

const TargetField = ({ value, ...box }) => <NumField allowEmpty value={value ?? null} placeholder="—" /* #3926 — '0,05' read as 0.05 */ {...box} onChange={(v) => box.onChange(v === "" ? null : v)} />;

// TASKS.csv #5232 — the one status line under As-drilled: green inside the radius, amber when a bend within the max still reaches the target, red when it cannot
const TRACK_COLOUR = { ok: "#3f8f5f", amber: "#c08a3c", red: "var(--color-danger-fg)", passed: "var(--color-danger-fg)", none: "var(--color-text-secondary)" };
function trackText(k) {
  const miss = k.miss.toFixed(1);
  if (k.state === "passed") return tr("Passed the target by {miss} m", { miss });
  const head = k.tol ? tr("Miss {miss} of {tol} m", { miss, tol: k.tol }) : tr("Miss {miss} m", { miss });
  const n = k.now;
  if (k.state === "ok" || !n) return head;
  if (!n.feasible) return `${head}. ${tr("Too far off the hole's direction")}`;
  const dls = n.dls.toFixed(1), tf = Math.round(n.toolface) % 360;
  if (k.state === "amber" && k.correctBy != null) return `${head}. ${tr("Bend {dls}°/30 m, toolface {tf}°, start by {md} m", { dls, tf, md: Math.round(k.correctBy) })}`;
  return `${head}. ${tr("Needs {dls}°/30 m, toolface {tf}°", { dls, tf })}`;
}
function TrackLine({ track, hold, onHold }) {
  return (
    <div role="status" className="tl-with-btn" style={{ fontSize: "var(--font-size-sm)", lineHeight: 1.4 }}>
      <span style={{ flex: 1, color: TRACK_COLOUR[track.state] || TRACK_COLOR_FALLBACK, fontWeight: 600 }}>{trackText(track)}</span>
      {track.mode !== "actual" && (
        <span role="group" className="tl-seg" title={tr("Hold the last direction, or its recent bend")}>
          <button type="button" data-btn-own="" aria-pressed={hold} onClick={() => onHold(true)}>{tr("Hold")}</button>
          <button type="button" data-btn-own="" aria-pressed={!hold} onClick={() => onHold(false)}>{tr("Trend")}</button>
        </span>
      )}
    </div>
  );
}
const SurveyWatch = retryLazy(() => import("./PlannedHoleSurveyWatch.jsx")); // #5232 phase 5: the folder watch, loaded when the tab is shown
const TRACK_COLOR_FALLBACK = "var(--color-text)";

// tab: "target" | "actual" | "branch" (#5946: a hole's card opens one at a time, PlannedHoleRow)
export default function PlannedHoleTargeting({ tab, hole, onUpdate, plannedPts, collars, survey }) {
  const { desurveyMethod, plannedHoles, addPlannedHole } = useStore(); // TASKS.csv #135 — the as-drilled trace must match the 3D view
  const blocked = metresBlock(); // TASKS.csv #5362: nothing is solved, tracked or branched from a path that is wrong
  // TASKS.csv #5232 — tracking the linked drilled hole against the target radius and max bend (lib/dirTrack.js, loaded on demand: nothing in the startup bundle)
  const [track, setTrack] = useState(null);
  useEffect(() => {
    if (blocked || !hole.target || !(hole.tol > 0 || hole.asDrilledHoleId)) { setTrack(null); return undefined; }
    let live = true;
    import("../lib/dirTrack.js").then((m) => { if (live) setTrack(m.trackPlannedHole(hole, { collars, survey, method: desurveyMethod, plannedPts })); });
    return () => { live = false; };
  }, [hole, collars, survey, desurveyMethod, plannedPts, blocked]);

  // TASKS.csv #5232 phase 2 — Branch off: a daughter hole from the kick-off depth (lib/daughter.js, on demand); the advice is where one bend still reaches the target
  const [kit, setKit] = useState(null), [advice, setAdvice] = useState(null), [kop, setKop] = useState(null);
  useEffect(() => {
    if (tab !== "branch" || blocked) return undefined;
    let live = true;
    import("../lib/daughter.js").then((m) => { if (live) { setKit(m); setAdvice(m.adviseFor(hole, { collars, survey, method: desurveyMethod })); } });
    return () => { live = false; };
  }, [tab, hole, collars, survey, desurveyMethod, blocked]);

  const target = hole.target || null;
  const targetComplete = target && Number.isFinite(target.x) && Number.isFinite(target.y) && Number.isFinite(target.z);
  const setTarget = (patch) => onUpdate(hole.id, { target: { ...(hole.target || {}), ...patch } });

  const solved = useMemo(
    () => (targetComplete ? solveOrientationToTarget({ x: hole.x, y: hole.y, z: hole.z }, target) : null),
    [targetComplete, hole.x, hole.y, hole.z, target?.x, target?.y, target?.z]
  );
  // How close does the plan AS IT STANDS get? This is the number that tells you whether applying the
  // solved orientation would actually change anything — after "Apply" it drops to ~0.
  const miss = useMemo(
    () => (targetComplete && plannedPts?.length ? missDistanceToTarget(plannedPts, target) : null),
    [targetComplete, plannedPts, target?.x, target?.y, target?.z]
  );

  // TASKS.csv #524 — expected lift / drift (°/100 m, saved on the hole) and a tail past the target
  const lift = Number(hole.lift) || 0, drift = Number(hole.drift) || 0;
  const ownDev = useMemo(() => surveyDeviation(survey, { collars }), [survey, collars]); // #1733; collars: #4284 (the set-up row at 0 m is not a station)
  const past = hole.pastTargetM == null ? 30 : Number(hole.pastTargetM) || 0;
  const deviated = hasDeviation(hole);
  const devSolved = useMemo(
    () => (targetComplete && deviated ? solveWithDeviation({ x: hole.x, y: hole.y, z: hole.z }, target, { lift, drift }) : null),
    [targetComplete, deviated, hole.x, hole.y, hole.z, target?.x, target?.y, target?.z, lift, drift]
  );
  // where the STRAIGHT aim really passes once the hole lifts / drifts
  const straightWithDev = useMemo(() => {
    if (!solved || !deviated) return null;
    const pts = plannedTrace({ x: hole.x, y: hole.y, z: hole.z, azimuth: solved.azimuth, dip: solved.dip, length: solved.length + past, lift, drift });
    return missDistanceToTarget(pts, target);
  }, [solved, deviated, hole.x, hole.y, hole.z, past, lift, drift, target?.x, target?.y, target?.z]);

  const applySolved = () => {
    if (!solved) return;
    const s = devSolved || solved; // #524 — aim off for the expected deviation when there is one
    onUpdate(hole.id, {
      azimuth: Math.round(s.azimuth * 10) / 10,
      dip: Math.round(s.dip * 10) / 10,
      length: Math.round((s.length + past) * 10) / 10, // #524 — drill past the target
    });
  };
  const applySolvedStraightOnly = () => {
    if (!solved) return;
    // Rounded to 0.1 deg / 0.1 m: a rig cannot be set up to 9 decimal places, and an unrounded value
    // makes the row's own readout look like spurious precision. The residual miss this introduces is
    // sub-decimetre over a few hundred metres and is shown live by `miss` above.
    onUpdate(hole.id, {
      azimuth: Math.round(solved.azimuth * 10) / 10,
      dip: Math.round(solved.dip * 10) / 10,
      length: Math.round((solved.length + past) * 10) / 10, // #524 — past the target
    });
  };

  // ---- planned vs as-drilled -------------------------------------------------------------------
  const drilledId = hole.asDrilledHoleId || "";
  const traceable = useMemo(() => { // #2104
    const rows = new Map(); // each hole's own stations: a stand-in has no attitude, so no surveyed hole was listed unless its collar had one (#5957)
    for (const s of survey || []) (rows.get(s.hole_id) || rows.set(s.hole_id, []).get(s.hole_id)).push(s);
    // #4911: a collar marked proposed / planned is not drilled, so it is neither offered nor counted among those with no path
    const ids = (collars || []).filter((c) => c.hole_id === drilledId || (!isProposedCollar(c) && !holeAttitudeAssumed(c, rows.get(c.hole_id)))).map((c) => c.hole_id);
    const listed = new Set(ids);
    return { ids, left: (collars || []).filter((c) => !isProposedCollar(c) && !listed.has(c.hole_id)).length };
  }, [collars, survey, drilledId]);
  const comparison = useMemo(() => {
    if (!drilledId || !plannedPts?.length) return null;
    const collar = (collars || []).find((c) => c.hole_id === drilledId);
    if (!collar) return null;
    const hs = (survey || []).filter((s) => s.hole_id === drilledId && !isNaN(s.depth));
    const actual = desurveyHole(collar, hs, desurveyMethod); // #135 — project's method, not a hardcoded one
    if (!actual.length) return null;
    return { ...comparePlannedToActual(plannedPts, actual), stations: hs.length };
  }, [drilledId, plannedPts, collars, survey, desurveyMethod]);

  const Reading = ({ colour = "var(--color-text-secondary)", children }) => <div style={{ fontSize: "var(--font-size-sm)", color: colour, lineHeight: 1.5 }}>{children}</div>;
  const depth = kop ?? (advice?.best ? Math.round(advice.best.md) : Math.round((Number(hole.length) || 0) / 2));

  return (<>
      {tab === "target" && (<>
          <div className="tl-trio">
            <TargetField label={tr("Target E")} value={target?.x} onChange={(v) => setTarget({ x: v })} />
            <TargetField label={tr("Target N")} value={target?.y} onChange={(v) => setTarget({ y: v })} />
            <TargetField label={tr("Target Elev")} value={target?.z} onChange={(v) => setTarget({ z: v })} />
          </div>
          {/* TASKS.csv #5232 — the ring drawn at the target, and the bend the run can deliver; both saved with the hole */}
          <div className="tl-pair">
            <TargetField disabled={!!blocked} label={tr("Target radius (m)")} value={hole.tol} onChange={(v) => onUpdate(hole.id, { tol: v })} />
            <TargetField label={tr("Max bend °/30 m")} value={hole.maxDls} onChange={(v) => onUpdate(hole.id, { maxDls: v })} />
          </div>
          {blocked ? <MetresNote /> : !targetComplete ? (
            <Note>{tr("Fill in all three coordinates to solve.")}</Note>
          ) : !solved ? (
            <Note warn>{tr("The target is the collar itself — no direction is defined.")}</Note>
          ) : (<>
              {miss && (
                <Reading colour={miss.distance < 1 ? "var(--color-success-fg)" : "var(--color-warn-text)"}>{tr("Current plan misses by {distance} m{v}{v2}", { distance: miss.distance.toFixed(1), v: miss.distance >= 1 && miss.beyondToe ? tr(" — right direction, but the hole is too short.") : "", v2: miss.distance < 1 ? tr(" — on target.") : "" })}</Reading>
              )}
              <Reading>{tr("Solved:")}{" "}<b>{tr("Az {azimuth}°", { azimuth: solved.azimuth.toFixed(1) })}</b> / <b>{tr("Dip {dip}°", { dip: solved.dip.toFixed(1) })}</b> / <b>{solved.length.toFixed(1)} m</b>
                <div>{tr("{horizontal} m horizontal, {v} m {v2} the collar", { horizontal: solved.horizontal.toFixed(1), v: Math.abs(solved.vertical).toFixed(1), v2: solved.vertical >= 0 ? tr("below") : tr("above") })}</div>
                {solved.dip > 0 && (
                  <div style={{ color: "var(--color-danger-fg)" }}>{tr("This target is ABOVE the collar — the solved dip is an uphole.")}</div>
                )}
              </Reading>
              {straightWithDev && (
                <Reading colour="var(--color-warn-text)">{tr("Aimed straight, lift / drift pass {distance} m from the target{v}.", { distance: straightWithDev.distance.toFixed(1), v: straightWithDev.beyondToe ? tr(" (and end short of it)") : "" })}</Reading>
              )}
              {devSolved && (
                <Reading>{tr("Aim-off for the deviation:")}{" "}<b>{tr("Az {azimuth}°", { azimuth: devSolved.azimuth.toFixed(1) })}</b> / <b>{tr("Dip {dip}°", { dip: devSolved.dip.toFixed(1) })}</b>{tr(", target reached at {devSolved} m{v}.", { devSolved: devSolved.length.toFixed(1), v: devSolved.miss >= 1 ? tr(" (closest {miss} m — check the lift / drift)", { miss: devSolved.miss.toFixed(1) }) : "" })}</Reading>
              )}
              <button type="button" onClick={applySolved} className="gs-btn gs-btn--block" style={{ margin: 0, justifyContent: "center" }}>{tr("Apply {v} orientation{v2}", { v: devSolved ? tr("aim-off") : tr("solved"), v2: past ? tr(", {past} m past the target", { past }) : "" })}</button>
              {devSolved && (
                <button type="button" onClick={applySolvedStraightOnly} className="gs-btn gs-btn--block" style={{ margin: 0, justifyContent: "center" }}>{tr("Apply the straight aim instead")}</button>
              )}
              <div className="tl-btns">{/* TASKS.csv #5232 phase 3: sections that respect the max bend (lib/sectionPlan.js, on demand) */}
                <button type="button" className="gs-btn" onClick={async () => { const p = (await import("../lib/sectionPlan.js")).planSections(hole); if (p?.sections.length) onUpdate(hole.id, { sections: p.sections, length: Math.round(p.length * 10) / 10 }); }}>{tr("Plan bend")}</button>
                {hole.sections?.length > 0 && <button type="button" className="gs-btn" onClick={() => onUpdate(hole.id, { sections: null })}>{tr("Unbend")}</button>}
              </div>
          </>)}
          {/* TASKS.csv #524 — expected deviation and a tail past the target */}
          <AdvancedFold summary={tr("Lift and drift")} data-fine-tune="plan-lift" style={{ marginBottom: 0 }} note={<bdi dir="ltr">{lift} / {drift} °/100 m</bdi>}><div className="sp-stack">
            <div className="tl-pair">
              <TargetField label={tr("Lift °/100 m")} value={hole.lift} onChange={(v) => onUpdate(hole.id, { lift: v })} />
              <TargetField label={tr("Drift °/100 m")} value={hole.drift} onChange={(v) => onUpdate(hole.id, { drift: v })} />
              <TargetField label={tr("Past target (m)")} value={hole.pastTargetM ?? 30} onChange={(v) => onUpdate(hole.id, { pastTargetM: v })} />
            </div>
            {/* TASKS.csv #1733 — the project's own lift / drift, one click */}
            {ownDev && <div className="tl-with-btn">
              <span className="tl-note">{tr("Surveyed holes here: lift {l}, drift {d} °/100 m (median of {n} holes).", { l: ownDev.lift.toFixed(2), d: ownDev.drift.toFixed(2), n: ownDev.holes })}</span>
              <button type="button" onClick={() => onUpdate(hole.id, { lift: +ownDev.lift.toFixed(2), drift: +ownDev.drift.toFixed(2) })} className="gs-btn gs-btn--sm">{tr("Use them")}</button>
            </div>}
          </div></AdvancedFold>
          <MoreFold style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", margin: 0, lineHeight: 1.4 }}>{/* #4087 */}
            {/* The New hole form (TASKS.csv #188) can solve a target when a hole is first created, but
                only then, and it keeps nothing. This does it for a hole that already exists — the target
                is SAVED on the hole, so the miss readout stays live while you nudge the collar or angles. */}{tr("The 3D point this hole should reach (a modelled contact, a block-model anomaly's centre, a projected intercept). It is saved with the hole, so the miss distance below stays live as you edit. The solved orientation is the shallowest way there.")}
            {" "}{tr("Lift: the hole flattens with depth (+). Drift: its azimuth turns clockwise (+). Use your own holes' surveys for these (diamond holes often run 1–3°/100 m). Both curve the planned hole in 3D too.")}</MoreFold>
      </>)}

      {tab === "actual" && (<>
          {/* TASKS.csv #2104 — sorted with a filter; only holes with a survey or their own azimuth / dip (an assumed vertical trace is not
              an as-drilled path to compare with) */}
          <CollarPicker ids={traceable.ids} value={drilledId} onChange={(id) => onUpdate(hole.id, { asDrilledHoleId: id || null })} first={tr("— not drilled yet —")} label={tr("As-drilled hole")} ariaLabel={tr("As-drilled hole")} />
          {traceable.left > 0 && <Note>{tr("{n} collar(s) with no survey or direction are not listed.", { n: traceable.left })}</Note>}
          {drilledId && track && track.state !== "plan" && <TrackLine track={track} hold={!!hole.trackHold} onHold={(v) => onUpdate(hole.id, { trackHold: v })} />}{/* TASKS.csv #5232 */}
          {blocked && <MetresNote />}
          {!blocked && drilledId && !comparison && (
            <Note warn>{tr("No trace for {drilledId}: check its collar azimuth and dip.", { drilledId })}</Note>
          )}
          {comparison && (<>
              <Fact name={tr("Collar offset:")} value={`${comparison.collarOffset.toFixed(1)} m`} />
              <Fact name={tr("Toe offset:")} value={`${comparison.toeOffset.toFixed(1)} m`} />
              <Fact name={tr("Max separation:")} value={`${comparison.maxSeparation.toFixed(1)} m`} />
              <Note>{tr("at {maxSeparationMd} m (mean {meanSeparation} m)", { maxSeparationMd: comparison.maxSeparationMd.toFixed(0), meanSeparation: comparison.meanSeparation.toFixed(1) })}</Note>
              <Reading>{tr("Length: planned {plannedLength} m, drilled {actualLength} m", { plannedLength: comparison.plannedLength.toFixed(0), actualLength: comparison.actualLength.toFixed(0) })}{Math.abs(comparison.lengthDiff) >= 0.5 && (
                  <span style={{ color: "var(--color-warn-text)" }}> ({comparison.lengthDiff > 0 ? "+" : ""}{comparison.lengthDiff.toFixed(0)} m)</span>
                )}</Reading>
              {comparison.azimuthDiff != null && (
                <Reading>{tr("Attitude drift at {sharedDepth} m: Az {v}{azimuthDiff}°, Dip {v2}{dipDiff}°", { sharedDepth: comparison.sharedDepth.toFixed(0), v: comparison.azimuthDiff > 0 ? "+" : "", azimuthDiff: comparison.azimuthDiff.toFixed(1), v2: comparison.dipDiff > 0 ? "+" : "", dipDiff: comparison.dipDiff.toFixed(1) })}</Reading>
              )}
              <Note>
                {/* Separation is measured only over the depth the two holes SHARE (see holePlanning.js) so a
                    hole drilled deeper or shallower than planned doesn't manufacture a false deviation. */}{tr("Separation measured over the shared")}{" "}{comparison.sharedDepth.toFixed(0)} m
                {comparison.stations === 0
                  ? tr(" · no survey stations — the as-drilled trace is a straight line from its collar.")
                  : tr(comparison.stations === 1 ? " · {stations} survey station." : " · {stations} survey stations.", { stations: comparison.stations })}
              </Note>
          </>)}
          <React.Suspense fallback={null}><SurveyWatch /></React.Suspense>{/* #5232 phase 5 */}
          <MoreFold style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", margin: 0, lineHeight: 1.4 }}>{tr("Once this hole has been drilled and its collar + survey imported, link it here to see how far the real hole wandered from the design.")}</MoreFold>{/* #4087 */}
      </>)}

      {tab === "branch" && (<>
          {blocked && <MetresNote />}
          <div className="tl-with-btn">{/* TASKS.csv #5232 phase 2 */}
            <TargetField label={tr("Kick-off (m)")} value={depth} onChange={setKop} />
            <button type="button" className="gs-btn" disabled={!kit} title={tr("New hole at the kick-off")} onClick={() => { const d = kit.branchOff(hole, depth, { holes: plannedHoles, collars, survey, method: desurveyMethod }); addPlannedHole(d); }}>{tr("Branch off")}</button>
          </div>
          {advice && <Note>{advice.range ? tr("Kick off {from}-{to}, best {md} m", { from: Math.round(advice.range[0]), to: Math.round(advice.range[1]), md: Math.round(advice.best.md) }) : tr("No kick-off")}</Note>}
      </>)}
  </>);
}
