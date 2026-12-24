import { tickedHoles } from "../lib/holeFilter.js"; // TASKS.csv #1315
import { unitIntercepts, interceptCheckPoints, scoreIntercepts } from "../lib/geomlIntercepts.js"; // TASKS.csv #1318
import GeomlMissedIntercepts, { GeomlRunAdvice, mixText } from "./GeomlMissedIntercepts.jsx"; // TASKS.csv #1318; advice: #4019
import { unitMix, runAdvice } from "../lib/geomlIntercepts.js"; // TASKS.csv #4019 — why intercepts are missed, and what to change
import { enclosedBodies, interceptsInsideBodies, suggestShape, modelBox, bodiesExtraSeconds, gradeExtraSeconds, gradeShells, gradeCutoffSuggestion, readShellCutoffs, shellCutoffKey, shellEmptyReason, BODY_LEVEL } from "../lib/geomlBodies.js"; // TASKS.csv #4017 — closed bodies from the probability blocks
import GeomlBlockSize from "./GeomlBlockSize.jsx"; // TASKS.csv #4054 — the Block size boxes
import { resolveBlockM, blockSizePlan } from "../lib/geomlBlockSize.js";
import { useGeomlBlockSize } from "../lib/useGeomlBlockSize.js";
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { subscribeRun, getRun, getRunHistory, beginRun, updateRun, endRun, cancelRun, quietFor, formatElapsed } from "../lib/geomlRun.js"; // TASKS.csv #1142
import { rangeExtraSeconds } from "../lib/geomlBodies.js"; // TASKS.csv #5344 — the P10 - P90 range
import { RANGE_METHOD, rangeParams, trendUsed } from "../lib/geomlRange.js";
import { newResult, setResult, extendResult, getResult } from "../lib/geomlResult.js"; // TASKS.csv #4028 - a run lands in a Result, and the Add buttons put it in the project
import { planDomain, planGrade, roughTime, INDUCING_CAP, INDUCING_LIMIT_NO_CAP, FOCUS_SPACING, FOCUS_OTHER, gradeRunCounts } from "../lib/geomlPlan.js"; // TASKS.csv #1146; #1312; gradeRunCounts: #5065
import { heldOutSplit, heldOutPlan, heldOutRequest, heldOutDistance } from "../lib/geomlHoldout.js"; // TASKS.csv #5579, #5580
import { useSetTaskProgress, useStartProjectJob } from "../lib/store.jsx"; // useStartProjectJob: TASKS.csv #3953 (stable, like the progress setter)
import { noJob, isProjectGone } from "../lib/projectJobs.js"; // TASKS.csv #3953 — a geoML model lands only in the project it was run for
import { addonStatus, addonCpuCheck, addonInstall, addonCancelInstall, addonUninstall, onAddonEvent, addonReady, runJob, cancelJob, addonHas, addonWarm, addonHold, addonRelease, takeFreedNote, addonCanRange } from "../lib/geomlAddon.js";
import { gradeStops, labStopsAt, sequentialStops } from "../lib/inversion.js";
import { trendToGeoml } from "../lib/trend.js"; // TASKS.csv #650
import { beddingBothWays, beddingPlanes } from "../lib/foldedLayers.js"; // TASKS.csv #5244
import { outcropBeddingRows } from "../lib/viewer/outcropBedding.js"; // TASKS.csv #5244
import { isOverturnedValue } from "../lib/layers.js"; // TASKS.csv #5244
import { smallSel } from "../lib/sidebarStyles.js"; // TASKS.csv #704
import { rawSampleIntervals } from "../lib/geochem.js"; // TASKS.csv #658
import { excludeQAQC } from "../lib/qaqc.js"; // TASKS.csv #658
import { limitCounts, limitText, limitParams } from "../lib/limitCounts.js"; // TASKS.csv #5582
import { checkBlocks, blockPoints, blockCells, supportIntervals, withRange } from "../lib/geomlClip.js"; // TASKS.csv #741; supportIntervals: #5051
import { errorNotice, notice, asFailure } from "../lib/notices.js"; // TASKS.csv #739
import { describeError } from "../lib/describeError.js"; // TASKS.csv #5217 B4
import { percentileSorted, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #740
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import StepPane, { StepChoices } from "./StepPane.jsx"; // TASKS.csv #4070 — the panel as steps
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #5398
import MoreFold from "./MoreFold.jsx";
import { fig } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340

// TASKS.csv #638 — the Predictive tab (Matt: "a predictive modelling tab that will also do all modelling, but with its own
// geoML tools. That way I can compare both models in app"). It drives the optional geoML add-on (addons/geoml, GPL-3.0):
// install it on request, then model a rock unit (contact surface + probability blocks, each with uncertainty) or a
// grade (blocks with P10 / P90 and uncertainty). Results go into the 3D view beside the other models, named "geoML — …".
const QUALITY = {
  fast: { label: "Fast", domain: { iterations: 150, train_spacing: 10, inducing_spacing: 80, surface_block: 80, refine_levels: 1, block_size: 60 }, grade: { iterations: 150, composite: 5, inducing: 200, block_size: 50, simulations: 50 } },
  standard: { label: "Standard", domain: { iterations: 300, train_spacing: 5, inducing_spacing: 40, surface_block: 60, refine_levels: 2, block_size: 40 }, grade: { iterations: 300, composite: 5, inducing: 300, block_size: 30, simulations: 50 } },
  detailed: { label: "Detailed", domain: { iterations: 600, train_spacing: 2.5, inducing_spacing: 25, surface_block: 40, refine_levels: 2, block_size: 25 }, grade: { iterations: 600, composite: 2.5, inducing: 500, block_size: 20, simulations: 100 } },
};
// TASKS.csv #5381 — the trend's ratios as the model uses them, when they are clearly not those asked for
const trendLine = (R, report) => { const u = trendUsed(report); if (u) R.line(tr("Trend used: {used} (asked {asked})", u)); };
const fmtMB = (b) => (b ? `${Math.round(b / 1e6).toLocaleString()} MB` : "—");
const PROB_STOPS = labStopsAt([{ value: 0, color: "#f4f1de" }, { value: 0.5, color: "#f2b134" }, { value: 0.8, color: "#d9601a" }, { value: 1, color: "#8f1f3d" }]); // #702 — Lab, like the other ramps

// TASKS.csv #5053 — the add-on traces every hole by minimum curvature (geoML's DrillholeData; the request carries no method), so everything a
// geoML run places here (the clip's support, the intercept check points) uses it too, whatever the project's desurvey method: with another
// method the same interval sat on a different path in training and in the checks (43 m apart at 50 m in a hole turning from 90 to 30 degrees)
const GEOML_DESURVEY = "minimumCurvature";

export default function PredictivePanel({ structure = null, surfaceStructures = null /* #5244 */, lithoGroups = [], modellingCodes = null /* #4019 */, visibleHoles, collars: allCollars, survey: allSurvey, litho: allLitho, assays: allAssays, assayElements, terrain, desurveyMethod, trend, setNotices, clipToTopo = true /* TASKS.csv #4017 - the Grade shell's "end the shell at the terrain" setting, read here */ }) {
  // TASKS.csv #1315 — Matt: "geoML is modelling unseen holes". Every hole in the project was sent, whatever the hole list said. Now only the ticked ones, unless asked.
  const [useHidden, setUseHidden] = useState(false);
  const hiddenCount = useMemo(() => allCollars.length - tickedHoles(allCollars, visibleHoles).length, [allCollars, visibleHoles]);
  const follow = hiddenCount > 0 && !useHidden;
  const collars = useMemo(() => (follow ? tickedHoles(allCollars, visibleHoles) : allCollars), [follow, allCollars, visibleHoles]);
  const survey = useMemo(() => (follow ? tickedHoles(allSurvey || [], visibleHoles) : allSurvey), [follow, allSurvey, visibleHoles]);
  const litho = useMemo(() => (follow ? tickedHoles(allLitho || [], visibleHoles) : allLitho), [follow, allLitho, visibleHoles]);
  const assays = useMemo(() => (follow ? tickedHoles(allAssays || [], visibleHoles) : allAssays), [follow, allAssays, visibleHoles]);
  // TASKS.csv #1845 (review #1754, Kodiak) — the 554 MB install was offered on a project with no placed hole to model: say so first
  const modelableHoles = useMemo(() => { const withData = new Set([...(allLitho || []), ...(allAssays || [])].map((r) => r.hole_id)); return (allCollars || []).filter((c) => withData.has(c.hole_id) && Number.isFinite(Number(c.x)) && Number.isFinite(Number(c.y))).length; }, [allCollars, allLitho, allAssays]);
  const [st, setSt] = useState(null);
  const [busyJob, setBusyJob] = useState(null);
  const [denseNear, setDenseNear] = useState(null); // TASKS.csv #1312 — null: by the rule (thin runs)
  const [heldOut, setHeldOut] = useState(false); // #1312 — also test on holes left out of training
  const [confirmInstall, setConfirmInstall] = useState(false); // #688 — one confirm step before a 553 MB download // TASKS.csv #691 — an orphaned job's id (from a 409)
  const [inst, setInst] = useState(null); // install progress { phase, got, total } | { error }
  // TASKS.csv #1142 — the run and its history live in lib/geomlRun.js: they outlive this panel when another pane is opened
  const job = useSyncExternalStore(subscribeRun, getRun);
  const runs = useSyncExternalStore(subscribeRun, getRunHistory);
  const setTaskProgress = useSetTaskProgress();
  const startProjectJob = useStartProjectJob(); // TASKS.csv #3953
  const [cpu, setCpu] = useState(null); // TASKS.csv #689 — { avx: true | false | null }, asked once the add-on is known to be missing
  useEffect(() => { if (st && st.available !== false && !st.installed && !cpu) addonCpuCheck().then(setCpu); }, [st, cpu]);
  const refresh = () => addonStatus().then(setSt).catch(() => setSt({ available: false }));
  useEffect(() => { addonHold(); return () => addonRelease(); }, []); // TASKS.csv #4055 — the add-on is freed 3 minutes after the panel goes; back sooner, kept
  useEffect(() => { if (st?.installed && !job && modelableHoles > 0) addonWarm(); }, [st?.installed, modelableHoles > 0]); // TASKS.csv #4055 — TensorFlow loads while the codes are picked
  useEffect(() => { refresh(); return onAddonEvent((ev) => { if (ev.phase === "download" || ev.phase === "unpack") setInst(ev); if (ev.phase === "done") { setInst(null); refresh(); } if (ev.phase === "stopped") refresh(); }); }, []);

  // ---- rock unit ----
  const lithoMetres = useMemo(() => {
    const m = new Map();
    for (const r of litho || []) { if (r.value == null || r.value === "") continue; const k = String(r.value); m.set(k, (m.get(k) || 0) + Math.max(0, (r.to ?? 0) - (r.from ?? 0))); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [litho]);
  const [unit, setUnit] = useState(new Set());
  useEffect(() => setDenseNear(null), [unit]); // a tick is for one unit: another goes back to the rule
  const [leaveOut, setLeaveOut] = useState(new Set(["OB", "OVB", "CAS", "CASING"]));
  const [unitName, setUnitName] = useState("");
  const [deep, setDeep] = useState(false);
  const [quality, setQuality] = useState("fast"); // TASKS.csv #4125 — as the note and Help say: start with Fast (was Standard)
  // TASKS.csv #4054 — the block sizes the person typed (rock units, grade), kept on this computer; null = the quality's (halved for closed solids). #4019's
  // 'smaller blocks' fix after a run fills the rock-unit one
  const blockSizes = useGeomlBlockSize();
  // #4019 — the codes ticked for one run that differ (litho groups, Modelling-codes roles, intercept lengths): said before the run
  const mix = useMemo(() => (unit.size > 1 ? unitMix({ codes: [...unit], intervals: (litho || []).filter((r) => Number.isFinite(r.from) && Number.isFinite(r.to)).map((r) => ({ hole_id: String(r.hole_id), from: r.from, to: r.to, value: r.value })), lithoGroups, modellingCodes }) : null), [unit, litho, lithoGroups, modellingCodes]);
  const applyFix = (f) => { // #4019 — a fix changes the settings; Model runs it
    if (f.key === "oneUnit" && f.unit) setUnit(new Set([f.unit]));
    else if (f.key === "smaller") blockSizes.setUnit(f.blockM);
    else if (f.key === "standard") setQuality("standard");
    else if (f.key === "heldOut") setHeldOut(true);
  };
  // TASKS.csv #4017 — what the run draws for the unit: closed bodies (from the probability blocks, with a volume) or the add-on's open contact (layers). "" = the suggestion from the intercepts
  const [shapePick, setShapePick] = useState("");
  const [bodyPct, setBodyPct] = useState(Math.round(BODY_LEVEL * 100)); // the probability the body is drawn at, in per cent
  const [suggestion, setSuggestion] = useState(null);
  // TASKS.csv #4017 (b) — a grade run's closed shells at cut-offs (typed, else the one the samples suggest), and the P10 / P90 shells beside them
  const [shellsOn, setShellsOn] = useState(true);
  const [cutoffsBy, setCutoffsBy] = useState({}); // TASKS.csv #5058 — typed cut-offs per element and unit (cutKey, below)
  const [bandsOn, setBandsOn] = useState(false);
  const [rangeTick, setRangeTick] = useState(false); // TASKS.csv #5344 — the P10 - P90 range: a second prediction, off by default
  const canRange = addonCanRange(st), rangeOn = canRange && rangeTick;
  const cutAtTopo = clipToTopo && (!!terrain || (collars || []).length >= 3); // the Grade shell's setting: the shell ends at the terrain, else the collar surface
  useEffect(() => setShapePick(""), [unit]); // a pick is for one unit: another goes back to the suggestion
  // TASKS.csv #5244 — bedding that dips both ways (or is marked overturned): a unit cut twice in most holes is then folded layers, not bodies
  const foldedBedding = useMemo(() => { const b = beddingBothWays(beddingPlanes(structure, outcropBeddingRows(surfaceStructures), isOverturnedValue)); return b.both || b.overturned >= 2; }, [structure, surfaceStructures]);
  useEffect(() => {
    if (!unit.size) { setSuggestion(null); return undefined; }
    let dead = false;
    const timer = setTimeout(async () => {
      const { desurveyHole, pointOnTrace } = await import("../lib/desurvey.js");
      const iv = (litho || []).filter((r) => r.value != null && r.value !== "" && Number.isFinite(r.from) && Number.isFinite(r.to)).map((r) => ({ hole_id: String(r.hole_id), from: r.from, to: r.to, value: String(r.value) }));
      const c = interceptCheckPoints(unitIntercepts(iv, new Set([...unit].map(String))), collars, survey || [], desurveyHole, pointOnTrace, GEOML_DESURVEY);
      if (!dead) setSuggestion(suggestShape(c.spans, c.points, collars.length, { foldedBedding }));
    }, 300);
    return () => { dead = true; clearTimeout(timer); };
  }, [unit, litho, collars, survey, foldedBedding]);
  const shape = shapePick || suggestion?.shape || "bodies";
  // TASKS.csv #4054 — the block size each run asks for: what was typed, else the quality's, halved for closed solids (bodies, grade shells); and what it makes of the model box
  const blockBox = useMemo(() => modelBox((collars || []).map((c) => ({ x: c.x, y: c.y, z: c.z, length: c.length }))), [collars]);
  const unitSize = resolveBlockM({ qualityM: QUALITY[quality].domain.block_size, halved: shape === "bodies", user: blockSizes.unit });
  const gradeSize = resolveBlockM({ qualityM: QUALITY[quality].grade.block_size, halved: shellsOn, user: blockSizes.grade });
  const unitBlocks = blockSizePlan(blockBox, unitSize), gradeBlocks = blockSizePlan(blockBox, gradeSize);
  // ---- grade ----
  const elements = (assayElements || []).map((e) => e.symbol);
  // TASKS.csv #4070 — which model the steps are about: a rock unit when there is a lithology log, else a grade
  const [kind, setKind] = useState(() => (lithoMetres.length || !elements.length ? "rock" : "grade"));
  const rockEmpty = !collars.length || !lithoMetres.length, gradeEmpty = !collars.length || !elements.length;
  const [element, setElement] = useState("");
  useEffect(() => { if (!element && elements.length) setElement(elements.includes("Cu") ? "Cu" : elements.includes("Au") ? "Au" : elements[0]); }, [elements.join(",")]);
  const cutKey = shellCutoffKey(element, (assayElements || []).find((e) => e.symbol === element)?.unit || ""); // #5058
  const cutoffText = cutoffsBy[cutKey] ?? "";
  const setCutoffText = (text) => setCutoffsBy((m) => ({ ...m, [cutKey]: text }));

  // TASKS.csv #1146 — what a run would be, before it is sent
  const unitPlan = useMemo(() => {
    if (!unit.size) return null;
    const q = QUALITY[quality].domain;
    const iv = (litho || []).filter((r) => r.value != null && r.value !== "" && Number.isFinite(r.from) && Number.isFinite(r.to)).map((r) => ({ hole_id: String(r.hole_id), from: r.from, to: r.to, value: r.value }));
    return planDomain({ collars, intervals: iv, targets: new Set([...unit].map(String)), exclude: new Set([...leaveOut].filter((v) => !unit.has(v)).map(String)), trainSpacing: q.train_spacing, inducingSpacing: q.inducing_spacing, iterations: q.iterations, dense: denseNear, deep });
  }, [collars, litho, unit, leaveOut, quality, denseNear, deep]);
  const gradePlan = useMemo(() => {
    if (!element) return null;
    const units = Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit]));
    const rows = excludeQAQC(assays || []);
    const { intervals } = rawSampleIntervals(rows, element, units[element] || "ppm", units);
    const samples = intervals.filter((iv) => Number.isFinite(iv.avgGrade));
    const q = QUALITY[quality].grade;
    return samples.length ? { ...planGrade({ samples, composite: q.composite, inducing: q.inducing, iterations: q.iterations }), cutSuggestion: gradeCutoffSuggestion(samples.map((s) => s.avgGrade)), limits: limitText(limitCounts(rows, element, units[element] || "ppm", units)) /* #5582 */ } : null;
  }, [assays, assayElements, element, quality]);

  // TASKS.csv #644 — GeoStrix stores dips as degrees BELOW horizontal (positive down: importHelpers turns a
  // "-70" into 70); the add-on's API takes them negative-down (dip_positive_down=False). Sent as stored, every
  // hole was traced upward and the models came out mirrored above the collars (Woodjam MT23-118: toe at
  // 1,395 m instead of 536 m).
  const downDip = (d) => (Number.isFinite(d) ? -d : -90);
  const holes = (only = null) => ({ // only: a Set of hole ids (#1146), or every hole
    collars: collars.filter((c) => !only || only.has(String(c.hole_id))).map((c) => ({ hole_id: String(c.hole_id), x: c.x, y: c.y, z: c.z, azimuth: c.azimuth ?? 0, dip: downDip(c.dip), length: c.length ?? null })),
    survey: (survey || []).filter((s) => Number.isFinite(s.depth) && Number.isFinite(s.dip) && (!only || only.has(String(s.hole_id)))).map((s) => ({ hole_id: String(s.hole_id), depth: s.depth, azimuth: s.azimuth, dip: -s.dip })),
  });

  // TASKS.csv #646 — which returned blocks to keep: below the ground (terrain, else a surface through the collars)
  // and within the model's range of a sample (lib/geomlClip.js). `intervals`: [{hole_id, from, to}] the model saw.
  const clipper = async (intervals, range) => {
    const [{ samplePointsFromIntervals }, { desurveyHole }, { makeGround, makeNearData, clipBlocks }] = await Promise.all([
      import("../lib/estimation.js"), import("../lib/desurvey.js"), import("../lib/geomlClip.js")]);
    const place = (list) => samplePointsFromIntervals(list.map((r) => ({ ...r, avgGrade: Number.isFinite(r.value) ? r.value : 1 })), collars, survey || [], desurveyHole, GEOML_DESURVEY);
    const { points, dropped } = place(intervals);
    // TASKS.csv #5054 — with no support point the distance test was skipped and the whole box kept: stop instead
    if (intervals.length && !points.length) throw new Error(tr("No interval matches a collar: check the hole ids."));
    const ground = makeGround({ terrain, collars }), near = points.length ? makeNearData(points.map((q) => [q.x, q.y, q.z]), range) : null;
    const clip = (blocks) => clipBlocks(blocks, { ground, near });
    clip.ground = ground; // TASKS.csv #4017 — the body is cut at it
    clip.points = points; // and a grade run's samples (with their values) are checked against its shells
    clip.place = place; // #5581
    clip.dropped = dropped; // #5054 — intervals that could not be placed (no collar, past the trace)
    return clip;
  };
  // #673 — says whether the range is the one the model learnt or only training's starting value (add-on < 0.1.2)
  // TASKS.csv #4137 — the blocks a run left out, as whole sentences through tr() (was English glued into the notice): " A. B." or ""
  const clipNote = (r, range) => {
    const out = [];
    if (r.air) out.push(tr("{n} blocks above the ground left out.", { n: r.air.toLocaleString() })); // the ground: the terrain, else through the collars
    if (r.far) out.push(tr("{n} blocks over {range} m from any sample left out.", { n: r.far.toLocaleString(), range })); // range: the learnt one, else the start (params keep which)
    return out.length ? ` ${out.join(" ")}` : "";
  };

  // onResult(res, pj, again): again(extra, land) runs a second job of the same run with `extra` in its parameters, then land(res2, pj2) (TASKS.csv #5344);
  // `twice`: there will be one, so each job fills half of the bar
  const run = async (label, kind, params, onResult, twice = false) => {
    const blocked = metresBlock(); if (blocked) { setNotices((p) => [...p, errorNotice(blocked)]); return; } // TASKS.csv #5340
    const ctrl = new AbortController();
    beginRun(label, ctrl, tr("Starting the add-on"));
    const pj = startProjectJob ? startProjectJob({ label: tr("geoML: {label}", { label }), cancel: () => ctrl.abort() }) : noJob(label); // TASKS.csv #3953 — closing its project stops the run; onResult lands it
    // #1142 — in the status bar with its Cancel, so a long run stays visible and stoppable from any pane
    const statusLabel = tr("geoML: {label}", { label }), toBar = (progress) => setTaskProgress({ label: statusLabel, pct: (progress || 0) * 100, onCancel: () => cancelRun(tr("Cancelling…")) });
    toBar(0);
    let record = null;
    const t0 = Date.now();
    try {
      const health = await addonReady((s) => updateRun({ message: tr("Starting the add-on ({s} s; slower the first time)", { s }) }));
      if (ctrl.signal.aborted) throw new Error("Cancelled."); // TASKS.csv #5066 — cancelled while the add-on started: no job
      // TASKS.csv #650 — the structural trend chosen for geoML (Model settings → Structural trends); add-on 0.1.0 ignores it
      const oldAddon = !addonHas(health, "trend"); // #692 — asked, not guessed from the version string
      // TASKS.csv #1158 — an add-on that cannot cap the inducing points would fill the memory and sit at 8 %: say so instead of starting
      if (kind === "domain" && (unitPlan?.inducingBuilt || 0) > INDUCING_LIMIT_NO_CAP && !addonHas(health, "max_inducing")) {
        throw new Error(tr("{c} contacts need {n} inducing points; add-on {v} holds fewer: update it, merge thin codes or choose fewer holes.", { c: unitPlan.contacts.toLocaleString(), n: unitPlan.inducingBuilt.toLocaleString(), v: health?.version || "?" }));
      }
      if (params.held_out_plan && !addonHas(health, "held_out_plan")) { params = { ...params }; delete params.held_out_plan; } // TASKS.csv #5579
      if (trend) params = { ...params, trend: trendToGeoml(trend) };
      const part = twice ? 0.5 : 1;
      const step = (from) => (s) => { const progress = from + part * (s.progress || 0); if (!getRun()?.cancelling) updateRun({ progress, message: s.message, elapsed: from ? (Date.now() - t0) / 1000 : s.elapsed }); toBar(progress); };
      const res = await runJob(kind, params, step(0), ctrl.signal);
      if (ctrl.signal.aborted) throw new Error("Cancelled."); // #5066 — never publish a run cancelled while its result arrived
      const again = async (extra, land) => { // #5344
        if (!addonHas(health, "grade_range")) throw new Error(tr("Needs add-on {v}", { v: "0.1.9" }));
        const pj2 = startProjectJob ? startProjectJob({ label: tr("geoML: {label}", { label }), cancel: () => ctrl.abort() }) : noJob(label); // its own: the first has landed, so a closed project no longer stops it
        try { return await land(await runJob(kind, { ...params, ...extra }, step(part), ctrl.signal), pj2); }
        catch (e) { throw pj2.gone || e; }
        finally { pj2.end(); }
      };
      const note = `${await onResult(res, pj, again)}${trend ? (oldAddon ? tr(" — the trend \"{name}\" was NOT applied: add-on {v} predates trends", { name: trend.name, v: health?.version || "?" }) : tr("; following the trend \"{name}\"", { name: trend.name })) : ""}${res.reused_training ? ` ${tr("Training skipped: same as the last run.")}` : takeFreedNote() ? ` ${tr("Trained again: the add-on had been freed.")}` : ""}${Object.values(getResult()?.added || {}).some(Boolean) ? "" /* #5344: added while the range ran */ : ` ${tr("Nothing is added yet: use the Result block.")}`}`; // TASKS.csv #4055 — the model kept from the last run
      const secs = Math.round((Date.now() - t0) / 1000);
      record = { label, note, secs, at: new Date().toLocaleTimeString(), intercepts: res.intercepts || null, advice: res.advice || null, mix: res.mix || null, blockM: res.blocks?.cell ?? null, tested: res.tested }; // tested: the held-back score's point counts (#5580); advice, mix, blockM: #4019
      setNotices((p) => [...p, notice("geoML — {label}: {note} ({secs} s).", { label, note, secs })]);
    } catch (e) {
      if (e.busyJobId) setBusyJob(e.busyJobId); // #691 — a model left running earlier: offer to cancel it
      if (!isProjectGone(e) && !pj.gone) setNotices((p) => [...p, failedNotice(tr("geoML — {label} failed.", { label }), e)]); // #739, #5288; its project closed: the store said so (TASKS.csv #3953)
    } finally { endRun(record); setTaskProgress(null); refresh(); pj.end(); } // pj: TASKS.csv #3953
  };

  // TASKS.csv #4017 — why the suggestion is what it is, from the intercepts only (lib/geomlBodies.js suggestShape)
  const extraTime = (sec) => tr("{n} s", { n: Math.max(5, Math.round(sec / 5) * 5) }); // TASKS.csv #4017 - the finer blocks of a body: at most 100,000 of them, so about a minute at most

  const shapeWhy = (s) => {
    const a = { n: s.holesCut, total: s.holes, t: s.thicknessM, s: s.spreadM };
    return s.reason === "horizon" ? tr("{n} of {total} holes cut it once, as a band about {t} m thick.", a)
      : s.reason === "partial" ? tr("Only {n} of {total} holes cut it.", a)
        : s.reason === "several" ? tr("Most holes cut it more than once.")
          : s.reason === "folded" ? tr("Repeats; bedding dips both ways.") // #5244
          : s.reason === "collar" ? tr("It starts at the collar in most holes.")
            : s.reason === "uneven" ? tr("Its level changes by about {s} m between holes.", a)
              : tr("Only {n} of {total} holes cut it.", a);
  };
  const runUnit = async () => {
    const runMix = mix; // #4019 — the codes' mix as this run was asked
    const name = unitName.trim() || [...unit].join(" + ");
    const intervals = (litho || []).filter((r) => r.value != null && r.value !== "" && Number.isFinite(r.from) && Number.isFinite(r.to)).map((r) => ({ hole_id: String(r.hole_id), from: r.from, to: r.to, value: String(r.value) }));
    // #1146 — sized before it is sent: holes near the unit only, then a coarser spacing, when the whole project will not fit
    const plan = unitPlan;
    const sent = plan?.holeIds ? intervals.filter((r) => plan.holeIds.has(r.hole_id)) : intervals;
    const leftOut = new Set([...leaveOut].filter((v) => !unit.has(v)).map(String)), targets = new Set([...unit].map(String)), dq = QUALITY[quality].domain;
    const params = { ...holes(plan?.holeIds), intervals: sent, target_values: [...unit], exclude_values: [...leaveOut].filter((v) => !unit.has(v)), model: deep ? "deep" : "stationary", ...QUALITY[quality].domain, ...(plan ? { train_spacing: plan.trainSpacing, inducing_spacing: plan.inducingSpacing } : {}), max_inducing: INDUCING_CAP, ...(plan?.denseOn ? { focus_spacing: FOCUS_SPACING, focus_other: FOCUS_OTHER } : {}), ...(heldOut ? { held_out: true } : {}) }; // #1312: an older add-on ignores these
    params.block_size = unitSize.m; // TASKS.csv #4054 — what was typed (a #4019 fix fills it), else the quality's, halved for a body (#4017)
    // TASKS.csv #5579 — the test's own plan, from the training holes alone (the same quality and dense tick); run() drops it for an add-on that cannot read it
    const ownTest = heldOut ? heldOutPlan({ collars, intervals, targets, exclude: leftOut, trainSpacing: dq.train_spacing, inducingSpacing: dq.inducing_spacing, iterations: dq.iterations, dense: denseNear, deep }) : null;
    if (ownTest) params.held_out_plan = heldOutRequest(ownTest, params, holes, intervals);
    const { desurveyHole, pointOnTrace } = await import("../lib/desurvey.js");
    const check = interceptCheckPoints(unitIntercepts(sent, unit), collars, survey || [], desurveyHole, pointOnTrace, GEOML_DESURVEY); // #1318
    params.check_points = check.points;
    const sizing = plan && (plan.focused || plan.factor > 1) ? { holesSent: plan.nHoles, holesInProject: plan.totalHoles, focusM: plan.focused ? plan.focusM : null, trainSpacingM: plan.trainSpacing, inducingSpacingM: plan.inducingSpacing, pointsWithoutSizing: plan.wanted.points } : null;
    const runLabel = `${name} (${deep ? "fold-following" : "stationary"}, ${QUALITY[quality].label.toLowerCase()})`;
    run(runLabel, "domain", params, async (res, pj) => { // pj: TASKS.csv #3953
      const parts = [], R = newResult(runLabel, "domain"); // TASKS.csv #4028 - what the run built waits in R; the Result block adds it
      const intercepts = res.intercepts = scoreIntercepts(check.spans, res.check_probability, check.untestable); // #1318; untestable: #5055
      // #4019 — the reasons: each missed intercept against the run's block, the fit's causes and the fixes (kept with the run in This session)
      if (intercepts) intercepts.blockM = res.blocks?.cell;
      res.advice = runAdvice({ fit: res.fit, intercepts, blockM: res.blocks?.cell, secs: res.seconds, quality, heldOut, mix: runMix }); res.mix = runMix;
      // #673 — clip to the transform's longest axis when the add-on reports it (0.1.2+), else training's start; not the model's range (#5346)
      const range = Math.round(res.range?.trained || 400);
      const clip = await clipper(supportIntervals(sent, { exclude: params.exclude_values, spacing: params.train_spacing ?? 5 }), range); // #5051 — the intervals training used; #5052 — along them at its spacing
      await pj.landing(); // TASKS.csv #3953 — into the project it started in (its project gone: throws, and run says nothing more)
      if (shape === "layers" && res.surface?.triangles?.length) { // TASKS.csv #4017 — the add-on's open contact is the picture of layers; a body is built below from the blocks
        // #646 — triangles above the ground or beyond the range are left out (vertices kept; unused ones are harmless)
        const v = res.surface.vertices;
        const tri = res.surface.triangles.filter((t) => { const c = [0, 1, 2].map((k) => (v[t[0]][k] + v[t[1]][k] + v[t[2]][k]) / 3); return clip([{ x: c[0], y: c[1], z: c[2] }]).keep[0]; });
        const pos = new Float64Array(v.flat()), idx = new Uint32Array(tri.flat()); // #5064 — world coordinates stay double until the viewer takes the origin off
        R.surface("contact", { name: `geoML — ${name} contact`, positions: pos, indices: idx, values: res.surface.uncertainty, params: { unit: [...unit], model: res.model, quality, seconds: res.seconds, contacts: res.contacts, area_m2: Math.round(res.surface.area) } });
        parts.push(tr("contact surface {tri} triangles (darker = less certain)", { tri: tri.length.toLocaleString() }));
      }
      const b = res.blocks;
      checkBlocks(b, ["probability", "uncertainty"]); // #741
      const r = clip(blockPoints(b));
      const cells = blockCells(b, r.keep, (i) => b.probability[i]), ucells = blockCells(b, r.keep, (i) => b.uncertainty[i]);
      // TASKS.csv #677 — what produced the model travels with it (panel, exports)
      const dparams = { tool: "geoML domain model", ...(clip.dropped ? { supportDropped: clip.dropped } : {}) /* #5054 */, ...(follow ? { holesLeftOutByHoleList: hiddenCount } : {}) /* #1315 */, ...(sizing ? { sizing } : {}) /* #1146 */, ...(plan?.denseOn ? { denseNearUnit: { spacingM: FOCUS_SPACING, otherPoints: FOCUS_OTHER } } : {}), ...(res.held_out ? { heldOutCheck: res.held_out } : {}) /* #1312 */, ...(intercepts ? { interceptsLogged: intercepts.logged, interceptsReached: intercepts.reached, interceptsMissed: intercepts.missed.slice(0, 500).map((m) => `${m.hole_id} ${+m.from.toFixed(2)}-${+m.to.toFixed(2)} m`) } : {}) /* #1318 */, unitCodes: [...unit], leftOut: [...leaveOut].filter((v) => !unit.has(v)), model: deep ? "deep (fold-following)" : "stationary", quality: QUALITY[quality].label, ...QUALITY[quality].domain, ...rangeParams(res.range, range), trend: trend?.name || null, addonVersion: st?.version || null, trainingPoints: res.training_points, contacts: res.contacts, generatedAt: new Date().toISOString() };
      R.voxel("blocks", { name: `geoML — P(${name})`, source: "geoml", cells, min: 0, max: 1, colorMode: "continuous", stops: PROB_STOPS, threshold: 0.5, opacity: 0.6, params: { ...dparams, value: "probability of the unit (0-1)" } });
      const um = ucells.reduce((m, c) => Math.max(m, c.value), 0);
      R.voxel("blocks", { name: `geoML — uncertainty (${name})`, source: "geoml", cells: ucells, min: 0, max: um, colorMode: "continuous", stops: sequentialStops(0, um), visible: false, params: { ...dparams, value: "uncertainty of the indicator" } });
      parts.push(tr("{cells} blocks of {cell} m with the probability of {name} (showing ≥ 50%) and its uncertainty (hidden)", { cells: cells.length.toLocaleString(), cell: +Number(b.cell).toFixed(1), name }));
      const clipped = clipNote(r, range); // #4137: sentences, after the parts
      if (shape === "bodies") { // TASKS.csv #4017 — closed round the unit, from the same probability blocks, cut at the ground like the other shells
        const body = enclosedBodies(b, { level: bodyPct / 100, dropped: r.outOfRange, groundAt: cutAtTopo ? clip.ground : null });
        if (body.positions.length && body.closed) {
          const chk = interceptsInsideBodies(body.positions, body.indices, check.points, check.spans);
          const wall = body.closingShare > 0 ? "artificial" : "natural";
          R.surface("bodies", { name: `geoML — ${name} body`, positions: body.positions, indices: body.indices, type: "unit_body", closure: wall, color: "#d98c3a", opacity: 0.55,
            params: { tool: "geoML enclosed body", unit: [...unit], model: res.model, quality, seconds: res.seconds, levelPct: bodyPct, volumeM3: Math.round(body.volumeM3), bodies: body.bodies, voids: body.voids, blockM: b.cell, closingShare: +body.closingShare.toFixed(3), droppedSpecks: body.droppedSpecks, ...(chk ? { interceptsInside: { points: chk.inside, of: chk.points, intercepts: chk.reached, ofIntercepts: chk.spans } } : {}), cutAtGround: true } });
          const bv = { k: body.bodies, name, v: fig(Number(body.volumeM3.toPrecision(3)).toLocaleString()), p: bodyPct, c: b.cell, w: (body.closingShare > 0 ? tr("; part of its boundary is the model's edge") : "") + (cutAtTopo ? "" : tr("; not cut at the ground")) };
          parts.push(body.bodies === 1 ? tr("closed body of {name}: {v} m³ at {p}% ({c} m blocks){w}", bv) : tr("{k} closed bodies of {name}: {v} m³ at {p}% ({c} m blocks){w}", bv));
          if (chk) parts.push(chk.pointShare >= 0.5 ? tr("{a} of {n} intercepts inside it", { a: chk.reached, n: chk.spans }) : tr("WARNING: only {a} of {n} intercepts are inside: it does not enclose the unit", { a: chk.reached, n: chk.spans }));
        } else parts.push(tr("no closed body: nowhere at {p}%", { p: bodyPct }));
      }
      if (sizing) parts.push(sizing.focusM ? tr("only the {n} of {total} holes within {d} m of the unit were modelled", { n: sizing.holesSent, total: sizing.holesInProject, d: sizing.focusM.toLocaleString() }) : tr("spacing widened to {s} m to fit in memory", { s: sizing.trainSpacingM }));
      // #1158 — a finished run is not a good model: the fit to the logs, plainly (add-on 0.1.3+)
      // #1312 — that is on the points it trained on, which flatters it (PS_POR 66% there, 24% on unseen holes): said, and tested if asked
      const ho = res.held_out, why = ho?.unavailable; // #5060 — the add-on says why there is no score
      // TASKS.csv #5580 — which holes it was tested on: the test's own plan, else the add-on's rule on the holes sent (an add-on before #5059 picked others: no distance)
      const old = ho?.holes_scored != null && !ho.own_plan ? heldOutSplit({ collars: params.collars, intervals: sent, targets, exclude: leftOut }) : null;
      const pair = ho?.own_plan ? ownTest : old && old.held.size === ho.holes_left_out ? { test: old.held, train: [...old.withUnit, ...old.without].filter((h) => !old.held.has(h)) } : null;
      if (ho && !why && pair) { const d = heldOutDistance({ ...pair, intervals: intervals.filter((r) => !leftOut.has(String(r.value))), collars, survey, desurveyHole, pointOnTrace, method: GEOML_DESURVEY }); if (d != null) ho.nearest_trained_m = +d.toFixed(d < 10 ? 1 : 0); }
      if (ho?.n_in_unit != null) res.tested = tr("{a} unit points, {b} others", { a: ho.n_in_unit.toLocaleString(), b: ho.n_other.toLocaleString() });
      const unseen = ho && !why ? ` ${tr("Tested on {k} of {h} held-back holes ({n} in the model): {a}% of unit points inside, {b}% of others outside.", { k: ho.holes_scored ?? ho.holes_left_out /* #5059: the holes actually scored */, h: ho.holes_left_out, n: ho.holes, a: Math.round(ho.in_unit * 100), b: Math.round(ho.other * 100) })}${ho.nearest_trained_m != null ? ` ${tr("Nearest trained hole: about {d} m.", { d: ho.nearest_trained_m })}` : ""}` : why === "failed" ? ` ${tr("Held-back score failed: {message}.", { message: ho.message || "?" })}` : why === "no_class" ? ` ${tr("No held-back score: those holes lack unit or other rock.")}` : heldOut ? ` ${tr("No held-back score: it needs 4 holes with the unit and an up-to-date add-on.")}` : ` ${tr("Unseen holes usually score lower: tick the held-back score.")}`;
      const fit = res.fit ? ` ${tr("On its training points: {a}% of unit points inside, {b}% of others outside.", { a: Math.round(res.fit.in_unit * 100), b: Math.round(res.fit.other * 100) })}${res.fit.in_unit < 0.3 ? ` ${tr("That is weak. Try a higher quality, fewer holes or a merged code.")}` : ""}` : "";
      const reach = intercepts ? ` ${intercepts.missed.length ? tr("It reaches {a} of {n} logged intercepts; misses listed below.", { a: intercepts.reached, n: intercepts.logged }) : tr("It reaches all {n} logged intercepts.", { n: intercepts.logged })}${intercepts.untestable ? ` ${intercepts.untestable === 1 ? tr("{n} intercept off its trace: untested.", { n: 1 }) : tr("{n} intercepts off their traces: untested.", { n: intercepts.untestable })}` : ""}` : ""; // #5055
      parts.forEach((p) => R.line(p)); trendLine(R, res.range); setResult(R.done()); // TASKS.csv #4028 — pending until a button of the Result block adds it
      return `${parts.join("; ")}. ${tr("Trained on {p} points, {c} contacts.", { p: res.training_points.toLocaleString(), c: Number(res.contacts ?? 0).toLocaleString() })}${clipped}${reach}${fit}${unseen}`; // #4137
    });
  };

  const runGrade = () => {
    const el = assayElements.find((e) => e.symbol === element);
    // TASKS.csv #658 — the same samples the block model and grade shell use: QA/QC rows (standards, blanks, field
    // duplicates) left out (#266), exact duplicate rows dropped and overlapping rows resolved into one interval
    // carrying their mean (#286 / #532 / #571), values read with the element's unit and detection-limit rules. Raw
    // rows were sent before: on Harry Au geoML warned of 92 overlapping intervals and composited them anyway
    // (120 of 1,760 five-metre composites off, by up to 41 %), and that warning never reached GeoStrix.
    const all = assays || [];
    const regular = excludeQAQC(all);
    const elementUnits = Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit]));
    const { intervals, stats } = rawSampleIntervals(regular, element, el?.unit || "ppm", elementUnits);
    const samples = intervals.filter((iv) => Number.isFinite(iv.avgGrade)).map((iv) => ({ hole_id: String(iv.hole_id), from: iv.from, to: iv.to, value: iv.avgGrade }));
    const conflicts = intervals.filter((iv) => iv.conflict).length;
    const left = all.length - regular.length;
    const cleaned = [
      left ? tr(left === 1 ? "{n} QA/QC row left out." : "{n} QA/QC rows left out.", { n: left.toLocaleString() }) : "",
      stats.duplicatesSkipped ? tr("Duplicate rows dropped: {n}.", { n: stats.duplicatesSkipped.toLocaleString() }) : "",
      conflicts ? tr("Overlapping intervals averaged: {n}.", { n: conflicts.toLocaleString() }) : "",
      stats.negativeValues ? tr("Negative lab codes read as unassayed: {n}.", { n: stats.negativeValues.toLocaleString() }) : "",
    ].filter(Boolean).join(" "); // TASKS.csv #4137 — sentences through tr()
    if (!samples.length) { setNotices((q) => [...q, asFailure(notice("geoML grade model: no {element} samples to model after QA/QC rows were left out.", { element }))]); return; }
    // TASKS.csv #5057 — a typed cut-off that is not a positive number stops here, before training; only a blank box takes the suggestion
    const typedCuts = readShellCutoffs(cutoffText);
    if (shellsOn && typedCuts.bad.length) { setNotices((q) => [...q, describeError({ what: tr("Cut-offs not positive: {list}.", { list: typedCuts.bad.join(", ") }), next: tr("Type cut-offs above zero, or leave the box blank.") })]); return; }
    const unitTxt = el?.unit ? ` ${el.unit}` : "";
    const gq = planGrade({ samples, composite: QUALITY[quality].grade.composite, inducing: QUALITY[quality].grade.inducing, iterations: QUALITY[quality].grade.iterations }); // #1146
    const gradeLabel = `${element} grade (${QUALITY[quality].label.toLowerCase()})`;
    const gradeParams = { ...holes(), samples, element, ...QUALITY[quality].grade, composite: gq.composite };
    gradeParams.block_size = gradeSize.m; // TASKS.csv #4054 — what was typed, else the quality's, halved when shells are drawn (#4029: a shell is as fine as its blocks, as a unit's body is, #4017)
    run(gradeLabel, "grade", gradeParams, async (res, pj, again) => { // pj: TASKS.csv #3953; again: #5344
      const R = newResult(gradeLabel, "grade"); // TASKS.csv #4028
      const b = res.blocks;
      checkBlocks(b, ["prediction"]); // #741 (p10 / p90 are optional)
      const range = Math.round(res.range?.trained || 150); // #673, #5346 — as for a unit, above
      const gclip = await clipper(supportIntervals(samples, { spacing: gq.composite }), range), r = gclip(blockPoints(b)); // TASKS.csv #5581 — along each interval, as the model composited it: a 100 m interval counted from its middle alone
      const own = gclip.place(samples).points; // one point a sample, for the counts of samples in a shell
      await pj.landing(); // TASKS.csv #3953 — into the project it started in (its project gone: throws, and run says nothing more)
      const keep = r.keep.map((k, i) => k && Number.isFinite(b.prediction[i])); // a spread only where there is a grade
      // TASKS.csv #5344 — the P10 / P90 this job returns are too narrow and are not used: the range is a second job, below
      const cells = blockCells(b, keep, (i) => b.prediction[i]);
      if (!cells.length) throw new Error(tr("no block is below ground and within {range} m of a sample.", { range }));
      const vals = cells.map((c) => c.value).sort((p, q) => p - q); // the top quarter of the blocks kept
      const min = vals[0], max = vals[vals.length - 1], p75 = percentileSorted(vals, 0.75); // #740
      // TASKS.csv #677 — a geoML grade model is a grade estimate by another engine: its parameters, unit and the
      // "not a resource" statement go with it (exporters treat source "geoml" like estimate-*). #678 — the number of
      // simulations behind P10 / P90 is stated (20 draws gave P10 a 47 % relative error at a grade CV of 131 %).
      const nsim = QUALITY[quality].grade.simulations;
      const gparams = { tool: "geoML grade model", element, unit: el?.unit || null, quality: QUALITY[quality].label, compositeLengthM: gq.composite, ...gradeRunCounts(res, QUALITY[quality].grade) /* #5065 */, blockSizeM: b.cell, simulations: nsim, ...rangeParams(res.range, range), kernel: res.kernel || "gaussian" /* #4106: an add-on before 0.1.7 used geoML's default */, trend: trend?.name || null, sampleIntervals: samples.length, ...limitParams(limitCounts(regular, element, el?.unit || "ppm", elementUnits)) /* #5582 */, composites: res.composites, qaqcExcluded: all.length - regular.length, addonVersion: st?.version || null, generatedAt: new Date().toISOString() };
      R.voxel("blocks", { name: `geoML — ${element}${unitTxt}`, source: "geoml", cells, min, max, colorMode: "continuous", stops: gradeStops(min, max) /* #702 — the same ramp an IDW estimate gets */, threshold: p75, opacity: 0.6, params: { ...gparams, value: "predicted grade (back-transformed mean)" } });
      // TASKS.csv #4017 (b) — closed shells at the cut-offs, from the predicted grade (and the P10 / P90 of its simulations), cut at the ground like the Grade shell
      const cuts = !shellsOn ? [] : typedCuts.blank ? (gradePlan?.cutSuggestion?.first ? [gradePlan.cutSuggestion.first] : []) : typedCuts.cutoffs; // #5057
      const shellOpts = { cutoffs: cuts, dropped: r.outOfRange, groundAt: cutAtTopo ? gclip.ground : null, samples: own, support: gclip.points };
      const addShells = (made, R, key, gparams) => { // -> the lines that say what they are
        const shellParts = [];
        const tag = (k) => (k === "p10" ? " (P10)" : k === "p90" ? " (P90)" : "");
        for (const s of made) {
          const u = unitTxt, sv = { element, cutoff: s.cutoff, unit: u, v: fig(Number(s.body.volumeM3.toPrecision(3)).toLocaleString()), a: s.inside?.inside ?? 0, n: s.inside?.of ?? 0 };
          const far = s.farLeftOut ? tr("{k} blocks over {cutoff}{unit} left out: no such sample within 2 blocks", { ...sv, k: s.farLeftOut.toLocaleString() }) : ""; // TASKS.csv #4106
          if (!(s.body.positions.length && s.body.closed)) { // #5067 — an empty threshold, specks too small to keep, or a shell that did not close
            const why = shellEmptyReason(s.body);
            shellParts.push(far || (why === "specks" ? tr("{k} blocks reach {cutoff}{unit}, too few for a shell", { ...sv, k: s.body.qualified.toLocaleString() }) : why === "open" ? tr("{cutoff}{unit} shell not closed", sv) : tr("no block reaches {cutoff}{unit}: no shell", sv)) + tag(s.kind));
            continue;
          }
          R.surface(key, { name: `geoML — ${element} ≥ ${s.cutoff}${u} shell${tag(s.kind)}`, positions: s.body.positions, indices: s.body.indices, type: "mineralization_envelope", closure: s.body.closingShare > 0 ? "artificial" : "natural",
            color: s.kind === "mean" ? "#c9552a" : s.kind === "p10" ? "#2a7fc9" : "#c9a22a", opacity: 0.5,
            params: { ...gparams, tool: "geoML grade shell", cutoff: s.cutoff, shellOf: s.kind === "mean" ? "predicted grade" : `${s.kind.toUpperCase()} of ${nsim} simulations`, volumeM3: Math.round(s.body.volumeM3), bodies: s.body.bodies, voids: s.body.voids, closingShare: +s.body.closingShare.toFixed(3), droppedSpecks: s.body.droppedSpecks, cutAtGround: cutAtTopo, reachBlocks: s.reachBlocks, farBlocksLeftOut: s.farLeftOut, samplesAtOrAbove: { n: s.above, inside: s.inside?.inside ?? null, of: s.inside?.of ?? null } } });
          const wall = (s.body.closingShare > 0 ? tr("; part of its boundary is the model's edge") : "") + (cutAtTopo ? "" : tr("; not cut at the ground"));
          shellParts.push(`${tr("shell at {cutoff}{unit}: {v} m³", sv)}${tag(s.kind)}${wall}`);
          if (s.kind === "mean" && s.inside) shellParts.push(s.inside.share >= 0.5 ? tr("{a} of {n} samples above {cutoff}{unit} inside", sv) : tr("WARNING: only {a} of {n} samples above {cutoff}{unit} are inside: check the cut-off", sv));
          if (far) shellParts.push(far);
        }
        return shellParts;
      };
      const shellParts = addShells(gradeShells(b, shellOpts), R, "shells", gparams);
      R.line(tr("{n} blocks of {c} m", { n: cells.length.toLocaleString(), c: +Number(b.cell).toFixed(1) /* #4125: was 48.828125 */ }) + `, ${element} ${min.toPrecision(3)}–${max.toPrecision(3)}${unitTxt}`); shellParts.forEach((p) => R.line(p)); trendLine(R, res.range); setResult(R.done()); // TASKS.csv #4028
      // TASKS.csv #5344 — the grade is there; now the range, from the same trained model. Cancelled or failed, the grade stays
      let rangeNote = "";
      if (rangeOn) {
        try {
          await again({ range_only: true }, async (res2, pj2) => {
            const b2 = withRange(b, res2.blocks);
            await pj2.landing();
            const L = newResult(gradeLabel, "grade"), rparams = { ...gparams, rangeMethod: RANGE_METHOD };
            const noRange = b2.noRange.filter((bad, i) => bad && keep[i]).length; if (noRange) rparams.blocksWithoutRange = noRange; // TASKS.csv #5584
            const spread = blockCells(b2, keep, (i) => b2.p90[i] - b2.p10[i]), smax = arrMax(spread.map((c) => c.value));
            if (spread.length) {
              L.voxel("range", { name: `geoML — ${element} P90 − P10 from ${nsim} simulations`, source: "geoml", cells: spread, min: 0, max: smax, colorMode: "continuous", stops: sequentialStops(0, smax), visible: false, params: { ...rparams, value: `P90 - P10 of ${nsim} simulations` } });
              L.line(tr("P90 − P10 up to {m}{unit} (hidden)", { m: smax.toPrecision(3), unit: unitTxt }));
            }
            if (noRange) { const said = tr("Blocks with no sound range: {n}", { n: noRange.toLocaleString() }); L.line(said); rangeNote = ` ${said}.`; } // #5584
            if (bandsOn) addShells(gradeShells(b2, { ...shellOpts, bands: true, mean: false }), L, "range", rparams).forEach((p) => L.line(p));
            extendResult(R.res.id, L.done());
          });
        } catch (e) {
          if (isProjectGone(e)) throw e;
          if (e.message === "Cancelled.") rangeNote = ` ${tr("No range; grade kept.")}`;
          else setNotices((q) => [...q, failedNotice(tr("No range; grade kept."), e)]);
        }
      }
      // TASKS.csv #4137 — whole sentences through tr(), and shorter: the top quarter shown, the hidden P90 - P10 model and the shells are in
      // the Result block above (was one English paragraph of about 90 words)
      return `${tr("{n} blocks of {c} m from {k} composites: {element} {min}–{max}{unit}.", { n: cells.length.toLocaleString(), c: +Number(b.cell).toFixed(1), k: res.composites.toLocaleString(), element, min: min.toPrecision(3), max: max.toPrecision(3), unit: unitTxt })}${cleaned ? ` ${cleaned}` : ""}${clipNote(r, range)}${res.data_warnings?.length ? ` ${tr("geoML reported: {w}.", { w: res.data_warnings.join("; ") })}` : ""}${rangeNote} ${tr("Not a resource estimate.")}`;
    }, rangeOn);
  };

  const box = { background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, padding: 10, marginBottom: 10, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
  const h = { fontWeight: 600, color: "var(--color-text)", fontSize: "var(--font-size-base)", marginBottom: 6 };
  const ready = st?.installed && !job;

  return (
    <div>
      {!st ? <div style={box}>{tr("Checking the add-on…")}</div> : !st.installed ? (
        <div style={box}>
          <div style={h}>{tr("Install the add-on")}</div>
          {/* TASKS.csv #688 — what you get, what it costs and what the licence means, then ONE confirm step: the button
              used to start a 553 MB download on the click (wrong on a metered camp connection) */}
          {modelableHoles === 0 && <div role="note" style={{ marginBottom: 6, color: "var(--color-warn-text)" }}>{tr("Load drillholes first: geoML needs a hole with a collar and a lithology log or assays.")}</div>}{/* #1845 */}
          <div><strong>{tr("What you get:")}</strong>{" "}{tr("rock-unit and grade models with their uncertainty.")}</div>
          <div style={{ marginTop: 4 }}><strong>{tr("What it costs:")}</strong>{" "}{tr("a download{v} from GitHub, {v2}, about 2 GB of free memory, and a processor with AVX (most since 2012).", { v: st.downloadBytes ? tr(" of about {v}", { v: fmtMB(st.downloadBytes) }) : "", v2: st.installedBytes ? tr("{v} on disk", { v: fmtMB(st.installedBytes) }) : tr("a few GB on disk") })}</div>
          <div style={{ marginTop: 4 }}><strong>{tr("Licence:")}</strong>{" "}{tr("free to use; GPL-3.0 only matters if you redistribute it (")}<a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noreferrer">{tr("licence text")}</a>{tr("). GeoStrix itself stays MIT. Remove it here at any time.")}</div>
          {cpu?.avx === false && (
            <div role="alert" style={{ marginTop: 8, padding: 8, borderRadius: 6, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", color: "var(--color-warn-text)" }}>{tr("This processor lacks AVX, which the add-on needs. GeoStrix's own tools work without it.")}</div>
          )}
          <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
            {confirmInstall && !inst?.phase ? (
              <>
                <span style={{ flex: 1 }}>{cpu?.avx === false ? tr("Download anyway?") : tr("Download{v} now?", { v: st.downloadBytes ? ` ${fmtMB(st.downloadBytes)}` : "" })}</span>
                <button type="button" className="gs-btn gs-btn--primary gs-btn--sm" onClick={async () => { setConfirmInstall(false); setInst({ phase: "download", got: 0, total: st.downloadBytes || 0 }); const r = await addonInstall(); if (!r.ok) setInst({ error: r.error }); refresh(); }}>{tr("Download{v}", { v: st.downloadBytes ? ` ${fmtMB(st.downloadBytes)}` : "" })}</button>
                <button type="button" className="gs-btn gs-btn--sm" onClick={() => setConfirmInstall(false)}>{tr("Not now")}</button>
              </>
            ) : inst?.phase ? (
              <>
                <span style={{ flex: 1 }}>{inst.phase === "unpack" ? tr("Unpacking…") : tr("Downloading {v} of {v2}", { v: fmtMB(inst.got), v2: fmtMB(inst.total) })}</span>
                {inst.phase === "download" && <button type="button" className="gs-btn gs-btn--sm" onClick={() => addonCancelInstall()}>{tr("Cancel")}</button>}
              </>
            ) : (
              <button type="button" className={`gs-btn gs-btn--block${modelableHoles > 0 ? " gs-btn--primary" : ""}`} /* gs-primary-alt: the Install step, before its confirmation (#688); #1845: not the primary action with nothing to model */ disabled={!st.url} onClick={() => setConfirmInstall(true)}>{tr("Install geoML…")}</button>
            )}
          </div>
          {!st.url && !st.browser && <div style={{ marginTop: 6 }}>{tr("The add-on isn't available here yet.")}</div>}
          {st.browser && <div style={{ marginTop: 6 }}>{tr("Browser preview: run the add-on by hand (addons/geoml/README.md).")}</div>}
          {inst?.error && <div style={{ marginTop: 6, color: "var(--color-danger-fg)" }}>{inst.error}</div>}
        </div>
      ) : (
        <>
          {/* TASKS.csv #4046 — an older add-on keeps running after GeoStrix updates; the update is offered, never forced */}
          {st.update && (
            <div style={box}>
              <div>{tr("Add-on {v} still works; {v2} is available.", { v: st.version, v2: st.latestVersion })}</div>
              <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
                {confirmInstall && !inst?.phase ? (
                  <>
                    <span style={{ flex: 1 }}>{tr("Download{v} now?", { v: st.downloadBytes ? ` ${fmtMB(st.downloadBytes)}` : "" })}</span>
                    <button type="button" className="gs-btn gs-btn--primary gs-btn--sm" /* gs-primary-alt: the update confirmation replaces the install one */ onClick={async () => { setConfirmInstall(false); setInst({ phase: "download", got: 0, total: st.downloadBytes || 0 }); const r = await addonInstall(); if (!r.ok) setInst({ error: r.error }); refresh(); }}>{tr("Download{v}", { v: st.downloadBytes ? ` ${fmtMB(st.downloadBytes)}` : "" })}</button>
                    <button type="button" className="gs-btn gs-btn--sm" onClick={() => setConfirmInstall(false)}>{tr("Not now")}</button>
                  </>
                ) : inst?.phase ? (
                  <>
                    <span style={{ flex: 1 }}>{inst.phase === "unpack" ? tr("Unpacking…") : tr("Downloading {v} of {v2}", { v: fmtMB(inst.got), v2: fmtMB(inst.total) })}</span>
                    {inst.phase === "download" && <button type="button" className="gs-btn gs-btn--sm" onClick={() => addonCancelInstall()}>{tr("Cancel")}</button>}
                  </>
                ) : (
                  <button type="button" className="gs-btn gs-btn--sm" disabled={!!job} onClick={() => setConfirmInstall(true)}>{tr("Update to {v}…", { v: st.latestVersion })}</button>
                )}
              </div>
              {inst?.error && <div style={{ marginTop: 6, color: "var(--color-danger-fg)" }}>{inst.error}</div>}
            </div>
          )}
          {/* TASKS.csv #4070 (Matt's layout C) — the panel as steps: 1 Model (a rock unit or a grade, the quality), 2 What, 3 Shape -> Model, 4 Result (this
              session's runs); the rarer options in Fine-tune. What geoML is: the first question's tooltip and Help. */}
          <StepPane id="geoml" label={tr("geoML models")}
            top={<>
            {busyJob && (
              <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "5px 7px", marginBottom: 6 }}>{tr("An earlier model is still running in the add-on.")}{" "}
                <button type="button" onClick={() => cancelJob(busyJob).then((r) => { setBusyJob(null); setNotices((p) => [...p, r?.cancelled === false ? notice("geoML: it had already ended.") : notice("geoML: the earlier model was cancelled.")]); }, (e) => setNotices((p) => [...p, failedNotice(tr("geoML: couldn't cancel it."), e)]))} className="gs-btn gs-btn--sm" style={{ padding: "1px 7px" }}>{tr("Cancel it")}</button>
              </div>
            )}
          {job && (
            <div style={{ ...box, borderColor: "var(--color-accent)" }}>
              <div style={h}>{job.label}</div>
              <div style={{ height: 6, background: "var(--color-border)", borderRadius: 3, overflow: "hidden", margin: "4px 0 6px" }}>
                <div style={{ width: `${Math.round((job.progress || 0) * 100)}%`, height: "100%", background: "var(--color-accent)" }} />
              </div>
              <div>{job.message}{job.elapsed ? ` · ${formatElapsed(job.elapsed)}` : ""}</div>
              {/* #1142 — the add-on's block prediction says nothing until it ends: a still bar is not a frozen app */}
              {!job.cancelling && quietFor(job) >= 60 && <div style={{ marginTop: 4, color: "var(--color-text-muted)" }}>{tr("No progress for {t}: steps can be long. Cancel is safe.", { t: formatElapsed(quietFor(job)) })}</div>}
              <button type="button" disabled={!!job.cancelling} className="gs-btn gs-btn--sm" style={{ marginTop: 6 }} onClick={() => cancelRun(tr("Cancelling…"))}>{tr("Cancel")}</button>
            </div>
          )}
            </>}
            steps={[
              { key: "kind", label: tr("Model"), question: tr("A rock unit or a grade?"), hint: `${tr("Models with")} ${tr("uncertainty")} ${tr("from Gaussian processes (")}geoML${tr(", Ítalo Gonçalves). Results appear in the 3D view. Everything runs on this computer.")}`, body: (<>
                <StepChoices label={tr("Model")} columns={2} value={kind} onChange={setKind} options={[
                  { value: "rock", label: tr("Rock unit"), title: rockEmpty ? tr("Load drillholes with a lithology log first.") : undefined },
                  { value: "grade", label: tr("Grade"), title: gradeEmpty ? tr("Load assays (Geochem tab) first.") : undefined },
                ]} />
                <div style={{ marginTop: 8 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
              <span style={{ flex: 1 }}>{tr("Quality")}</span>
              <select value={quality} onChange={(e) => setQuality(e.target.value)} aria-label={tr("Model quality")} style={{ ...smallSel, flex: 2 }}>
                {Object.entries(QUALITY).map(([k, q]) => <option key={k} value={k}>{tr(q.label)}</option>)}
              </select>
            </div>{tr("Time grows with holes and quality: start with Fast. {v}", { v: st.dev ? tr("(Using a development copy of the add-on.)") : "" })}
                </div>
              </>) },
              { key: "what", label: kind === "rock" ? tr("Codes") : tr("Element"), question: kind === "rock" ? tr("Which codes make up the unit?") : tr("Which element?"), body: kind === "rock" ? (
                rockEmpty ? tr("Load drillholes with a lithology log first.") : (<>
                <div style={{ maxHeight: 150, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 5, padding: 4, background: "var(--color-bg)" }}>
                  {lithoMetres.map(([code, m]) => (
                    // TASKS.csv #687 — the "use / left out" toggle was a span INSIDE the checkbox's <label>, so one click flipped
                    // both (the code ended up in the unit AND left out, and the exclusion was then dropped). Now a real button
                    // outside the label, and the two states exclude each other: leaving a code out takes it out of the unit,
                    // ticking it into the unit brings it back in.
                    <div key={code} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)" }}>
                      <label style={{ display: "flex", gap: 6, alignItems: "center", flex: 1, minWidth: 0 }}>
                        <input type="checkbox" checked={unit.has(code)} onChange={() => {
                          const adding = !unit.has(code);
                          setUnit((u) => { const n = new Set(u); adding ? n.add(code) : n.delete(code); return n; });
                          if (adding) setLeaveOut((s) => { if (!s.has(code)) return s; const n = new Set(s); n.delete(code); return n; });
                        }} />
                        <span style={{ flex: 1 }}>{code}</span><span style={{ color: "var(--color-text-muted)" }}>{Math.round(m).toLocaleString()} m</span>
                      </label>
                      <button type="button" aria-pressed={leaveOut.has(code)} aria-label={`${leaveOut.has(code) ? tr("Use") : tr("Leave out")} ${code}`} title={tr("Leave this code out of the model (e.g. overburden)")}
                        onClick={() => {
                          const leaving = !leaveOut.has(code);
                          setLeaveOut((s) => { const n = new Set(s); leaving ? n.add(code) : n.delete(code); return n; });
                          if (leaving) setUnit((u) => { if (!u.has(code)) return u; const n = new Set(u); n.delete(code); return n; });
                        }}
                        className="gs-btn gs-btn--quiet gs-btn--sm" style={{ padding: "0 2px", ...(leaveOut.has(code) ? { color: "var(--color-warn-text)" } : {}) }}>{leaveOut.has(code) ? tr("left out") : "use"}</button>
                    </div>
                  ))}
                </div>
                <input value={unitName} onChange={(e) => setUnitName(e.target.value)} placeholder={tr("Name (optional)")} aria-label={tr("Unit name")} style={{ ...smallSel, width: "100%", boxSizing: "border-box", marginTop: 6 }} />
                {mix?.mixed && ( /* TASKS.csv #4019 — before the run: one unit (or one package) per run models best */
                  <div role="status" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "5px 7px", marginTop: 6, lineHeight: 1.4 }}>
                    {mixText(mix)}{" "}<button type="button" className="gs-btn gs-btn--sm" onClick={() => setUnit(new Set([mix.largest]))}>{tr("Model {u} alone", { u: mix.largest })}</button>
                  </div>
                )}
                </>)) : (<>
                  {/* TASKS.csv #677 — the one grade-estimation tool that said nothing about what its output is not: one line now (#4070), the rest in its tooltip */}
                  <div role="note" title={tr("A targeting aid with uncertainty: no classification, dilution or recovery. Nothing it produces is a Mineral Resource under NI 43-101 or JORC.")} style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 6 }}><strong>{tr("Not a resource estimate.")}</strong></div>
                  {gradeEmpty ? tr("Load assays (Geochem tab) first.") : (
                <select value={element} onChange={(e) => setElement(e.target.value)} aria-label={tr("Element")} style={{ ...smallSel, width: "100%" }}>
                  {elements.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                  )}
                  {gradePlan?.limits && <div data-lab-limits="" style={{ fontSize: "var(--font-size-xs)", marginTop: 4 }}>{gradePlan.limits}</div>}{/* TASKS.csv #5582 */}
                </>) },
              { key: "shape", label: tr("Shape"), question: kind === "rock" ? tr("Draw it how?") : tr("Shells and blocks"), body: kind === "rock" ? (<>
                {unit.size > 0 && (
                  <div style={{ marginTop: 6, fontSize: "var(--font-size-xs)", lineHeight: 1.4 }}>
                    <div style={{ marginBottom: 2 }}>{tr("Draw the unit as")}</div>
                    {[["bodies", tr("Enclosed bodies (closed solids)")], ["layers", tr("Layers (open contact)")]].map(([k, text]) => (
                      <label key={k} style={{ display: "flex", gap: 6, alignItems: "flex-start", marginTop: 2 }}>
                        <input type="radio" name="geoml-shape" checked={shape === k} onChange={() => setShapePick(k)} />{" "}<span>{text}{suggestion?.shape === k && !shapePick ? ` (${tr("suggested")})` : ""}</span></label>
                    ))}
                    {suggestion && <div style={{ color: "var(--color-text-muted)", marginTop: 2 }}>{shapeWhy(suggestion)}</div>}
                    {shape === "bodies" && (
                      <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
                        <span>{tr("Body level (probability, %)")}</span><NumberInput min={5} max={95} step={5} value={bodyPct} onChange={(v) => setBodyPct(v)} style={{ ...smallSel, width: 56 }} />{/* TASKS.csv #5398 — read on leaving: clamped at every key, a typed 20 became 50 */}</label>
                    )}
                    <GeomlBlockSize size={unitSize} plan={unitBlocks} typed={blockSizes.unit} onChange={blockSizes.setUnit} extra={unitBlocks ? extraTime(bodiesExtraSeconds(unitBlocks.blocks, unitBlocks.baseBlocks)) : ""} smallSel={smallSel} />{/* TASKS.csv #4054 */}
                  </div>
                )}
              </>) : (gradeEmpty ? null : <>
                <div style={{ marginTop: 6, fontSize: "var(--font-size-xs)", lineHeight: 1.4 }}>
                  <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={shellsOn} onChange={(e) => setShellsOn(e.target.checked)} />{tr("Also draw grade shells")}</label>
                  {shellsOn && (() => { const cs = gradePlan?.cutSuggestion, u = (assayElements || []).find((e) => e.symbol === element)?.unit || ""; return (
                    <>
                      <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
                        <span>{tr("Cut-offs ({unit})", { unit: u })}</span><input value={cutoffText} onChange={(e) => setCutoffText(e.target.value)} placeholder={cs?.first != null ? String(cs.first) : ""} aria-invalid={readShellCutoffs(cutoffText).bad.length > 0 || undefined /* #5057 */} style={{ ...smallSel, width: 110, ...(readShellCutoffs(cutoffText).bad.length ? { borderColor: "var(--color-warn-text)" } : {}) }} /></label>
                      {cs?.first != null && <div style={{ color: "var(--color-text-muted)", marginTop: 2 }}>{tr("Median {m}, Q3 {q}, P90 {p}", { m: cs.median, q: cs.q3, p: cs.p90 })}</div>}
                    </>); })()}
                  {/* TASKS.csv #5344 — the range costs a second prediction, so it is asked for; an older add-on cannot make it */}
                  <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4, ...(canRange ? {} : { color: "var(--color-text-muted)" }) }} title={canRange ? tr("About {t} more, up to 3.5 GB of memory.", { t: extraTime(rangeExtraSeconds(gradeBlocks?.blocks || 0, QUALITY[quality].grade.simulations)) }) : undefined}>
                    <input type="checkbox" disabled={!canRange} checked={rangeOn} onChange={(e) => setRangeTick(e.target.checked)} />{tr("P10–P90 range")}{!canRange && ` (${tr("Needs add-on {v}", { v: "0.1.9" })})`}</label>
                  {rangeOn && shellsOn && <label style={{ display: "flex", gap: 6, alignItems: "center", margin: "4px 0 0 18px" }}><input type="checkbox" checked={bandsOn} onChange={(e) => setBandsOn(e.target.checked)} />{tr("P10 and P90 shells")}</label>}
                </div>
                <GeomlBlockSize size={gradeSize} plan={gradeBlocks} typed={blockSizes.grade} onChange={blockSizes.setGrade} extra={gradeBlocks ? extraTime(gradeExtraSeconds(gradeBlocks.blocks, gradeBlocks.baseBlocks)) : ""} smallSel={smallSel} />{/* TASKS.csv #4054 */}
              </>) },
            ]}
            needsMetres action={kind === "rock" ? { label: tr("Model {v}", { v: unit.size ? (unitName.trim() || [...unit].join(" + ")) : tr("the unit") }), onClick: runUnit, disabled: !ready || !unit.size || rockEmpty } : { label: tr("Model {v}", { v: element || tr("a grade") }), onClick: runGrade, disabled: !ready || !element || gradeEmpty }}
            result={{ key: runs.length ? runs.length : null, body: (
            <div style={box}>
              <div style={h}>{tr("This session")}</div>
              {runs.map((r, i) => <div key={i} style={{ marginBottom: 4 }}><strong>{r.label}</strong> · {r.secs} s · {r.at}<br /><span title={r.tested}>{r.note}</span><GeomlRunAdvice advice={r.advice} mix={r.mix} blockM={r.blockM} onFix={applyFix} /* #4019 */ /><GeomlMissedIntercepts result={r.intercepts} label={r.label} /></div>)}
            </div>
            ) }}
            fineTune={<MoreFold summary={tr("Fine-tune…")} data-fine-tune="geoml">
              {kind === "rock" && !rockEmpty && (<>
                <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6 }} title={tr("geoML's deep model (GPWalk): a vector field bends the space so the contact can follow folds. Slower.")}>
                  <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} />{" "}{tr("Follow folds (deep model, slower)")}</label>
                {hiddenCount > 0 && (
                  <label style={{ display: "flex", gap: 6, alignItems: "flex-start", marginTop: 6 }} title={tr("Holes unchecked in the hole list are left out of the model. Tick this to use them anyway.")}>
                    <input type="checkbox" checked={useHidden} onChange={(e) => setUseHidden(e.target.checked)} />{" "}<span>{useHidden ? tr("Also using the {n} holes unchecked in the hole list", { n: hiddenCount }) : tr("Leaving out the {n} holes unchecked in the hole list (tick to use them)", { n: hiddenCount })}</span></label>
                )}
                {unitPlan?.focus?.available && (
                  <label style={{ display: "flex", gap: 6, alignItems: "flex-start", marginTop: 6 }} title={tr("Trains on a point every {s} m in the unit and its contacts, plus a thinned sample of other rock. It helped thin units but not a thick one: check unseen holes.", { s: FOCUS_SPACING })}>
                    <input type="checkbox" checked={!!unitPlan.denseOn} onChange={(e) => setDenseNear(e.target.checked)} />{" "}<span>{tr("Sample densely near the unit")}{unitPlan.focus.thin ? ` ${tr("(on by default: its runs are thin, median {m} m)", { m: unitPlan.focus.medianRunM })}` : ""}</span></label>
                )}
                <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6 }} title={tr("Trains again without every 4th hole and scores the model on those holes. About twice the time.")}>
                  <input type="checkbox" checked={heldOut} onChange={(e) => setHeldOut(e.target.checked)} />{" "}{tr("Also score the model on holes held back from training (about twice the time)")}</label>
                {unitPlan && (
                  <div style={{ marginTop: 6, fontSize: "var(--font-size-xs)", lineHeight: 1.4 }}>
                    {(unitPlan.focused || unitPlan.factor > 1) && <div style={{ color: "var(--color-warn-text)" }}>
                      {tr("The whole project would be {p} points, {t} of training, more than a computer can hold.", { p: unitPlan.wanted.points.toLocaleString(), t: roughTime(unitPlan.wanted.seconds) })}
                      {unitPlan.focused && <>{" "}{tr("So only the {n} of {total} holes within {d} m of this unit go in, and the model covers that area.", { n: unitPlan.nHoles, total: unitPlan.totalHoles, d: unitPlan.focusM.toLocaleString() })}</>}
                      {unitPlan.factor > 1 && <>{" "}{tr("The spacing is widened to {s} m to fit.", { s: unitPlan.trainSpacing })}</>}
                    </div>}
                    <div style={{ color: "var(--color-text-muted)" }}>{tr("This run: {p} points, {t} of training{v}, then the blocks.", { p: unitPlan.points.toLocaleString(), t: roughTime(unitPlan.seconds), v: deep ? tr(", longer with folds") : "" })}</div>
                    {unitPlan.capped && <div style={{ color: "var(--color-text-muted)" }}>{tr("{c} contacts need {n} inducing points; an up-to-date add-on keeps {cap} along the holes, so the model will be coarse. Check its fit to the logs.", { c: unitPlan.contacts.toLocaleString(), n: unitPlan.inducingBuilt.toLocaleString(), cap: INDUCING_CAP })}</div>}
                  </div>
                )}
              </>)}
              {kind === "grade" && !gradeEmpty && (<>
                {gradePlan && (
                  <div style={{ marginTop: 6, fontSize: "var(--font-size-xs)", lineHeight: 1.4 }}>
                    {gradePlan.factor > 1 && <div style={{ color: "var(--color-warn-text)" }}>{tr("{n} composites would be {t} of training, more than a computer can hold, so composites are {c} m here instead of {base} m.", { n: gradePlan.wanted.composites.toLocaleString(), t: roughTime(gradePlan.wanted.seconds), c: gradePlan.composite, base: QUALITY[quality].grade.composite })}</div>}
                    <div style={{ color: "var(--color-text-muted)" }}>{tr("This run: {n} composites, {t} of training, then the blocks.", { n: gradePlan.composites.toLocaleString(), t: roughTime(gradePlan.seconds) })}</div>
                  </div>
                )}
              </>)}
              <div style={{ marginTop: 8 }}>
          {!st.dev && <button type="button" className="gs-btn gs-btn--danger gs-btn--sm" disabled={!!job} onClick={async () => { if (await askConfirm(tr("Remove the predictive-modelling add-on from this computer? Models already in your project stay."))) { await addonUninstall(); refresh(); } }}>{tr("Remove the add-on")}</button>}
              </div>
            </MoreFold>} />
        </>
      )}
    </div>
  );
}
