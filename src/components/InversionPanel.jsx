// TASKS.csv #321 — SimPEG potential-field modelling in the Geophysics tab ("Magnetics / gravity
// modelling (SimPEG)"). Scope and rules come from the #321 specialist panel; the short version:
//   * Two tools on one survey: TEST A BODY (forward-model a dipping plate against the data — deterministic,
//     the most honest answer to "does this body explain the anomaly?") and INVERT (one smooth L2 model).
//   * Every physical input is entered by the user and nothing is defaulted: data type/units, what the
//     station z means, the inducing field (or "Compute from IGRF-14" for a stated date, which fills the
//     boxes and is recorded as such), and the data uncertainty. Run stays disabled until they are all set.
//   * Cost is estimated and checked BEFORE running (the sidecar refuses an oversize run); progress is real
//     (stage, iteration, misfit vs target) and Cancel really stops the worker process.
//   * Output says what it is: "one smooth model of many that fit", a plain fit verdict, a misfit curve,
//     observed / predicted / residual maps, provenance on the model, and no volume or tonnage anywhere.
// The job itself lives in lib/inversionJobs.js so it survives tab switches.
import { retryLazy } from "../lib/lazyRetry.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { confirmReplaceTerrain, replacedTerrainNote } from "../lib/terrainReplace.js"; // TASKS.csv #2554
import InResultArea from "./InResultArea.jsx"; // TASKS.csv #1199
import { useKeptBy, useKeptState, useKeptResult, setKept, scopeOf } from "../lib/keptState.js"; // TASKS.csv #1174; setKept, useKeptResult: #5476
import { useFarOffStations } from "./InversionFarOff.jsx"; // TASKS.csv #5600
import { openAnomaly } from "../lib/inversionOpen.js"; // TASKS.csv #5601
import { ChevronDown, ChevronRight, Activity, Square, Compass, Play, Gauge } from "./icons.js";
import StepPane, { StepNumbers } from "./StepPane.jsx"; // TASKS.csv #4070 part 2 — the inversion as steps
import MoreFold from "./MoreFold.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214
import { useStore, useSetTaskProgress } from "../lib/store.jsx";
import InfoButton from "./InfoButton.jsx";
import { activateOnKey } from "../lib/a11y.js";
import { pythonHealth, ensureSidecarUp } from "../lib/desktop.js";
import { noJob } from "../lib/projectJobs.js"; // TASKS.csv #5487
import { sidecarPlanPotential } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { toLonLat } from "../lib/reproject.js";
import { igrfField, decimalYear, igrfYearRange } from "../lib/igrf.js"; // igrfYearRange: TASKS.csv #2563
import {
  gridDeclination, terrainElevationAt, terrainPoints, thinStationIndices, crsProblem, formatBytes,
  fitVerdict, resultToVoxelModel, trueDeclination, modelLostShares, simpegMagFloorHint, afterBaseLevel, emptyModelFit, sequentialStops, spectrumStops, divergingStops, f32ToB64, suggestThinSpacing, MAX_STATIONS,
  forwardMapValues, residualScale, // TASKS.csv #537
  withStationGround, // TASKS.csv #4131
  surveyNameForGround, // TASKS.csv #4138
} from "../lib/inversion.js";
import { remanenceText } from "../lib/geophysDirectionText.js"; // #5496
import { subscribeInversionJob, startInversionJob, cancelInversionJob } from "../lib/inversionJobs.js";
import { orientationAt } from "../lib/mapLayers.js";
import { arrMin, arrMax, percentile } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { constraintSamples, SUSC_UNITS, suscUnitHint, PHYSICAL_MAX_SI, EXTREME_X, suscUnitFromRows } from "../lib/drillholeConstraints.js"; // suscUnitFromRows: #2668 // TASKS.csv #323; suscUnitHint: #1435; EXTREME_X: #1713
import { categoricalModels, modelUnits, unitMedians, modelBody } from "../lib/geologyForward.js"; // TASKS.csv #760
const StructFitPanel = retryLazy(() => import("./StructFitPanel.jsx")); // TASKS.csv #2640 Stage 1 — loaded when the section is opened
import { t as tr } from "../lib/i18n.js";
import { planReasons, startError } from "../lib/memoryRefusal.js"; // TASKS.csv #5862
import { surveyChecksFor, surveyChecksKey } from "../lib/surveyChecksClient.js"; // TASKS.csv #3803 — the survey checks in a worker (downholeLikeness #1709, the spacing, the core cell, the thinning)
import { SURVEY_METHODS } from "../lib/geophysSurveys.js";
import { methodIsInvertible, inversionSurveyCounts, inversionSurveyChoices } from "../lib/geophysSurveyTools.js"; // TASKS.csv #3590 // TASKS.csv #1151; inversionSurveyCounts: #2403
import { terrainFromSurveyElevations } from "../lib/terrainFromPoints.js"; // TASKS.csv #1589
import { defaultPlannedExtent, generatePlannedStations, DEFAULT_PLANNED, fitPlannedSpacing } from "../lib/plannedGrid.js"; // TASKS.csv #1710; fit: #2969
import { SURVEY_METHODS as SM } from "../lib/geophysSurveys.js";
import { replaceSurveyPoints } from "../lib/geophysSurveyTools.js"; // TASKS.csv #3590 // TASKS.csv #1710 — the predicted anomaly as a survey
import { requestModuleAction } from "../lib/menuRequests.js"; // TASKS.csv #1429
import { inversionLogSources, defaultLogSource, logReadingCounts } from "../lib/inversionLogSources.js"; // TASKS.csv #2950
import { inversionAreaBox, rowsInBox } from "../lib/inversionArea.js"; // TASKS.csv #4250 — the area to invert
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
import { stationCoverage, coverageCount } from "../lib/stationCoverage.js"; // TASKS.csv #4104 — one station count, the plan's when it has one
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340

const METHODS = {
  mag: { label: "Magnetics (TMI)", unit: "nT", confirm: "These values are the measured total field in nT (not RTP, not a derivative). Over a larger area, Remove base level > Subtract the IGRF field takes the computed IGRF-14 out first.", property: "susceptibility (SI)", contrastLabel: "Susceptibility (SI)" },
  grav: { label: "Gravity (gz)", unit: "mGal", confirm: "These values are Bouguer/residual gravity in mGal, positive over dense rock (terrain-corrected, regional removed).", property: "density contrast (g/cc)", contrastLabel: "Density contrast (g/cc)" },
};

const num = (v) => (v === "" || v == null ? NaN : Number(v));
const NO_UNC = { floor: "", percent: "" }, NO_BOUNDS = { lower: "", upper: "" }, NO_MESH = { coreCell: "", depth: "", type: "tensor", octree: { fine: "4", fine2: "4", maxFactor: "4" } };
const short = (v) => (v >= 10 ? String(Math.round(v)) : v >= 1 ? v.toFixed(1) : String(Number(v.toPrecision(2)))); // 0.019 mGal, not 0.0
const rmsOf = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / (a.length || 1));

const NO_ROWS = []; // #5600
export default function InversionPanel({ numInput, inPane = false, resultSlot = null }) { // inPane: TASKS.csv #458
  const { layers, customLayers /* #2950 */, terrain: projectTerrain /* #2638 — the run may use its own ground, below */, project, surfaceStructures, getProjectToken, startProjectJob /* #3953 */, addVoxelModelToTab, collars, survey: drillSurvey, desurveyMethod, geophysSurveys, voxelModels, addTerrain, goToModule } = useStore(); // goToModule: #1429 // addTerrain: #1589
  const keptScope = scopeOf(getProjectToken()); // TASKS.csv #1284 — survives a tab switch
  const setTaskProgress = useSetTaskProgress();
  // TASKS.csv #364 — every imported point file lands in the one geophys_pts layer, so a mag survey and a
  // gravity or radiometric survey used to be inverted TOGETHER as "TMI in nT". The inversion now uses
  // exactly one imported survey (by source file); with more than one loaded, the user must pick.
  const allRows = useMemo(() => (layers.geophys_pts || []).filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.value) && !geophysSurveys?.[r._src || ""]?.positionsOnly /* TASKS.csv #3447 — no measured value */), [layers.geophys_pts, geophysSurveys]);
  const surveys = useMemo(() => inversionSurveyChoices(allRows, geophysSurveys), [allRows, geophysSurveys]); // TASKS.csv #3664 — the invertible ones only
  const [survey, setSurvey] = useKeptState(keptScope, "inversion.survey", "");
  const activeSurvey = surveys.length === 1 ? surveys[0] : survey; // (the planned grid stands in below, #1710)
  // TASKS.csv #2638 — a ground from the stations' own elevations is this run's ground (passed to the engine, named in the run's record), not
  // the project's terrain: a fetched DEM over a whole airborne survey no longer has to be given up to invert a small ground survey.
  // 'terrain' below is that ground when set (for this survey), else the project's.
  const [runGround, setRunGround] = useState(null); // { survey, t: terrain-shaped, stats }
  const terrain = runGround && runGround.survey === activeSurvey ? runGround.t : projectTerrain;
  const surveyRowsAll = useMemo(() => (surveys.length === 1 || survey ? allRows.filter((r) => (r._src || "(unnamed import)") === (surveys.length === 1 ? surveys[0] : survey)) : []), [allRows, surveys, survey]);
  // TASKS.csv #4250 (Kendal review) — the area to invert: the whole survey, the drillholes plus a margin, or typed corners. It limits the stations, so the mesh, the size estimate and the run all follow it.
  const [area, setArea] = useKeptState(keptScope, "inversion.area", { mode: "all", pad: "500", xmin: "", ymin: "", xmax: "", ymax: "" });
  const areaBox = useMemo(() => inversionAreaBox(area, collars), [area, collars]);
  const surveyRows = useMemo(() => rowsInBox(surveyRowsAll, areaBox), [surveyRowsAll, areaBox]);
  // TASKS.csv #1710 (review #1645, Copley) — a planned station grid instead of a survey: a drilled prospect with no survey can
  // forward-model its block model or a plate on the grid it would walk, before spending on the survey
  const [planned, setPlanned] = useKeptState(keptScope, "inversion.planned", { on: false, open: false, xmin: "", ymin: "", xmax: "", ymax: "", ...DEFAULT_PLANNED });
  const plannedExtent = useMemo(() => { const typed = [planned.xmin, planned.ymin, planned.xmax, planned.ymax].map(Number); return typed.every(Number.isFinite) && typed[2] > typed[0] && typed[3] > typed[1] ? { xmin: typed[0], ymin: typed[1], xmax: typed[2], ymax: typed[3] } : defaultPlannedExtent(collars); }, [planned.xmin, planned.ymin, planned.xmax, planned.ymax, collars]);
  const plannedGrid = useMemo(() => {
    if (!plannedExtent) return { rows: [], stats: null };
    const zs = (collars || []).map((c) => Number(c.z)).filter(Number.isFinite), meanZ = zs.length ? zs.reduce((a, b) => a + b, 0) / zs.length : 0;
    const groundAt = terrain ? (x, y) => { const g = terrainElevationAt(terrain, x, y); return Number.isFinite(g) ? g : meanZ; } : () => meanZ;
    return generatePlannedStations({ ...plannedExtent, line: planned.line, station: planned.station, dir: planned.dir, height: planned.height }, groundAt);
  }, [plannedExtent, planned.line, planned.station, planned.dir, planned.height, collars, terrain]);

  const [open, setOpen] = useState(inPane);
  const [engine, setEngine] = useState(null); // null = checking, {ok, available, simpeg} otherwise
  const [method, setMethod] = useKeptState(keptScope, "inversion.method", "");
  const far = useFarOffStations(keptScope, activeSurvey, planned.on ? NO_ROWS : surveyRows, method); // TASKS.csv #5600
  const rows = planned.on ? plannedGrid.rows : far.rows;
  const [confirmed, setConfirmed] = useKeptState(keptScope, "inversion.confirmed", false);
  const [zMode, setZMode] = useKeptState(keptScope, "inversion.zMode", ""); // "sensor" | "drape"
  const [sensorHeight, setSensorHeight] = useKeptState(keptScope, "inversion.sensorHeight", "");
  const [zDatum, setZDatum] = useKeptState(keptScope, "inversion.zDatum", "same"); // TASKS.csv #369 — "same" (as the terrain) | "ellipsoidal" | "unknown"
  const [baseChoice, setBaseLevel] = useKeptState(keptScope, "inversion.baseLevel", ""); // TASKS.csv #368 — "none" | "mean" | "plane"; "" = the default
  // TASKS.csv #5607 — a raw total field starts on the best-fit plane, which the Fit step advises; an anomaly or gravity on the mean
  const rawTotal = useMemo(() => method === "mag" && rows.length > 0 && Math.abs(rows.reduce((a, r) => a + r.value, 0) / rows.length) > 10000, [method, rows]);
  const usualBase = rawTotal ? "plane" : "mean", baseLevel = baseChoice || usualBase;
  const [regStyle, setRegStyle] = useKeptState(keptScope, "inversion.regStyle", "smooth"); // TASKS.csv #769 — "smooth" | "compact"
  const [magModel, setMagModel] = useKeptState(keptScope, "inversion.magModel", "scalar"); // TASKS.csv #770 — "scalar" (induced) | "vector" (remanence possible)
  // TASKS.csv #5599 — typed for one survey, in its unit and at its spacing: never carried to another survey or method (1.7 nT became 1.7 mGal)
  const runKey = `${planned.on ? "(planned grid)" : activeSurvey}|${method}`;
  const [thin, setThin] = useKeptBy(keptScope, "inversion.thin", runKey, "");
  const [field, setField] = useKeptState(keptScope, "inversion.field", { strength: "", inclination: "", declination: "", date: "", source: "" });
  const [unc, setUnc] = useKeptBy(keptScope, "inversion.unc", runKey, NO_UNC);
  const [mesh, setMesh] = useKeptBy(keptScope, "inversion.mesh", runKey, NO_MESH); // type, octree: TASKS.csv #324 (inversions)
  const octreeSettings = { fine: Math.round(Number(mesh.octree.fine)), fine2: Math.round(Number(mesh.octree.fine2)), maxFactor: Number(mesh.octree.maxFactor) }; // #324 follow-up
  // TASKS.csv #451 — a survey already labelled magnetics / gravity pre-selects the method (still confirmed below)
  // TASKS.csv #1426 (review #1352) — and follows the label when it changes: a survey relabelled Gravity (mGal) stayed a Magnetics
  // (nT) inversion from the kept setting, and ran to the memory check. Picking the other method by hand is refused below.
  const labelled = geophysSurveys?.[activeSurvey]?.method;
  const methodClash = (labelled === "mag" && method === "grav") || (labelled === "grav" && method === "mag");
  useEffect(() => {
    if ((labelled === "mag" || labelled === "grav") && labelled !== method) { setMethod(labelled); setConfirmed(false); setPlan(null); }
  }, [activeSurvey, labelled]);
  // TASKS.csv #1591 (review #1497, Lawyers) — the statement of what the values are belongs to one survey: it stayed ticked when the
  // survey changed (from the diurnal-corrected walk mag to another line set)
  const surveySeen = useRef(activeSurvey);
  useEffect(() => { if (surveySeen.current !== activeSurvey) { surveySeen.current = activeSurvey; setConfirmed(false); } }, [activeSurvey]);
  const groundSeen = useRef(activeSurvey); // #2638 — the station-ground note belongs to one survey
  useEffect(() => { if (groundSeen.current !== activeSurvey) { groundSeen.current = activeSurvey; setGroundNote(null); } }, [activeSurvey]);
  // TASKS.csv #2563 — a note about one survey or method ('Filled from IGRF-14 …') stayed after switching to the gravity survey
  const noteSeen = useRef(`${activeSurvey}|${method}`);
  useEffect(() => { const k = `${activeSurvey}|${method}`; if (noteSeen.current !== k) { noteSeen.current = k; setMsg(null); setIgrfMsg(null); } }, [activeSurvey, method]);
  // TASKS.csv #323 — drillhole logs as constraints: mag susceptibility (units stated) or SG (background stated)
  const [dh, setDh] = useKeptState(keptScope, "inversion.dh", { on: false, units: "", background: "", tolerance: "" });
  const [adv, setAdv] = useKeptState(keptScope, "inversion.adv", { open: false, maxIter: 15, lx: 1, ly: 1, lz: 1, supportCutoff: 0.005 });
  // supportCutoff default 0.005, MEASURED not guessed (TASKS.csv #321): normalised sensitivity falls off
  // steeply with depth (0.97 beside the stations, ~0.017 at 200 m, ~0.005 at 400 m on the synthetic plate
  // test). The first default, 0.02, hid 41% of the strongest recovered cells — the anomaly itself; 0.005
  // hides none of them and still drops the deep, far-edge cells the data genuinely cannot see.
  const [plate, setPlate] = useKeptState(keptScope, "inversion.plate", { open: false, cx: "", cy: "", cz: "", dipDirection: "", dip: "", strikeLength: "", dipExtent: "", thickness: "", contrast: "", sweep: false });
  // TASKS.csv #760 — test a geology model against the survey: a categorical block model, a property per unit, a background
  const [geo, setGeo] = useKeptState(keptScope, "inversion.geo", { open: false, modelId: "", props: {}, background: "" });
  const [sfOpen, setSfOpen] = useKeptState(keptScope, "inversion.sfOpen", false); // TASKS.csv #2640 — which contacts the survey can see
  const [plan, setPlan] = useState(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [forwardRun, setForwardRun] = useState(false); // whose words `msg` and the job are: an inversion's go above Fine-tune…, a forward model's above its fold
  const [igrfMsg, setIgrfMsg] = useState(null); // TASKS.csv #2563 — the IGRF answer beside its button, not at the foot of the pane
  const [job, setJob] = useState(null);
  // { result, prepared, verdict } — TASKS.csv #1431: kept per project, so leaving the pane (or the tab) and coming back shows the
  // fit again. The run's own scope is written even when this pane closed before the run finished; a pane open again picks it up below.
  const lastResult = useKeptResult(keptScope, "inversion.lastResult"); // #5476 — hears the write, whenever and from wherever it comes
  const setLastResult = (v, scope = keptScope) => setKept(scope, "inversion.lastResult", v);

  useEffect(() => subscribeInversionJob((j) => setJob(j ? { ...j } : null)), []);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    ensureSidecarUp().then(pythonHealth).then((h) => { if (alive) setEngine({ ok: h.ok, available: !!h.capabilities?.potentialFields?.available, simpeg: h.capabilities?.potentialFields?.simpeg, apiVersion: h.api_version }); });
    return () => { alive = false; };
  }, [open]);

  const M = METHODS[method];
  const [bounds, setBounds] = useKeptBy(keptScope, "inversion.bounds", runKey, NO_BOUNDS); // #5624: SI, or g/cm3
  // #775; #5599 — for gravity too, and on what the base level leaves: 2 % of a regional gradient would cover the anomaly
  const floorHint = useMemo(() => { const at = rows.filter((r) => Number.isFinite(r.value)); return method ? simpegMagFloorHint(afterBaseLevel(at.map((r) => r.value), at.map((r) => [r.x, r.y]), baseLevel === "plane" ? "plane" : "none")) : null; }, [rows, method, baseLevel]);
  const running = job?.status?.state === "running";
  const xs = useMemo(() => rows.map((r) => r.x), [rows]), ys = useMemo(() => rows.map((r) => r.y), [rows]); // #3803 — not two 250,000-long arrays every render
  // TASKS.csv #3803 (Scottie Gold) — the survey's checks (station spacing, core-cell hint, the share below the ground, the thinning suggestion) in a worker and kept
  // per survey (lib/surveyChecksClient.js): on a 213,270-point IP cloud they froze the window about 9 s every time the survey was chosen. Until they are back the
  // pane says it is checking and Invert waits.
  const checksKey = useMemo(() => surveyChecksKey(planned.on ? "(planned grid)" : activeSurvey, rows, terrain, collars), [planned.on, activeSurvey, rows, terrain, collars]);
  const [checks, setChecks] = useState({ key: null, value: null });
  useEffect(() => {
    let alive = true;
    if (!rows.length) { setChecks({ key: checksKey, value: { spacing: null, coreHint: null, downhole: null, thinSuggestion: null } }); return undefined; }
    surveyChecksFor(checksKey, rows, terrain, collars).then((v) => { if (alive) setChecks({ key: checksKey, value: v }); }, () => { if (alive) setChecks({ key: checksKey, value: { spacing: null, coreHint: null, downhole: null, thinSuggestion: null } }); });
    return () => { alive = false; };
  }, [checksKey]); // the key names rows, terrain and collars
  const checksNow = checks.key === checksKey ? checks.value : null;
  const checking = (!checksNow && rows.length > 0) || far.pending; // far: #5600
  const spacing = checksNow?.spacing ?? null;
  // TASKS.csv #1590 (review #1497, Lawyers) — on line data the nearest neighbour is the next reading along the line (0.6 m on a walk-mag
  // line), not the next line (96.5 m): '≈ half spacing' gave a 5 m core cell and Estimate then refused ~9.5 M cells. With lines much
  // farther apart than the readings, the core cell follows the LINE spacing (about a quarter of it) and the readings are thinned to it.
  const coreHint = checksNow?.coreHint ?? null; // #3803 — from the worker
  // TASKS.csv #1709 — stations that sit down the holes are not survey stations (Copley's susceptibility log was offered as 2,619 TMI stations)
  const downhole = checksNow?.downhole ?? null; // #3803 — from the worker
  const crsIssue = crsProblem(project?.epsg);
  // TASKS.csv #2238 (review #2174) — with the CRS not set, project.epsg is the placeholder (BC UTM 9N): IGRF and the grid convergence were computed
  // for a spot in the Pacific (32,624 nT, +20.5°) instead of the Yilgarn (56,906 nT, -62.7°). Both need the survey's real location.
  const crsUnset = project?.crsSet === false;
  // TASKS.csv #1589 (review #1497, Lawyers) — how much of the survey the terrain covers, said BEFORE Estimate (the review found out
  // after: '275 station(s) fell outside the terrain'); and a ground surface from the stations' own elevations when there is none
  // TASKS.csv #4104 — every station counted (it sampled ~2,000 and called 99.95 % "every station"), the plan's count preferred once it has one
  const coverage = useMemo(() => (terrain && rows.length ? stationCoverage(rows, (x, y) => terrainElevationAt(terrain, x, y)) : null), [terrain, rows]);
  const covered = coverageCount(coverage, plan);
  const [groundNote, setGroundNote] = useState(null);
  // TASKS.csv #5603 — z is the sensor and the ground comes from the stations: the ground is the sensor less its height, so the height is asked for (the
  // ground was built AT the sensor, clearance 0.0 m, and every station refused; a gravity station may sit on its ground). A ground built for another height or meaning of z goes
  const lowTerrain = !terrain || (coverage && coverage.pct < 90), ownGroundShown = !!runGround && runGround.survey === activeSurvey;
  const needsHeight = method === "mag" && zMode === "sensor" && !planned.on && (lowTerrain || ownGroundShown);
  const dropGround = () => { if (runGround) { setRunGround(null); setGroundNote(null); } };
  const groundFromStations = () => {
    if (needsHeight && !(num(sensorHeight) > 0)) { setGroundNote(tr("First enter Height above ground (Data step).")); return; }
    try {
      const sh = zMode === "ground" ? 0 : num(sensorHeight) > 0 ? num(sensorHeight) : 0;
      const t = terrainFromSurveyElevations(rows, { sensorHeight: sh });
      // TASKS.csv #4138 — a survey named "... stations" read "Ground from the Blake River gravity stations stations": its own last word dropped
      const name = tr("Ground from the {survey} stations", { survey: surveyNameForGround(activeSurvey) || tr("survey") });
      // #2638 — this run's ground; the project's terrain is left as it is
      setRunGround({ survey: activeSurvey, t: { name, bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask, source: { kind: "survey station elevations", survey: activeSurvey, ...t.stats } }, stats: t.stats });
      setGroundNote(tr("Ground from {n} station elevations: {w} × {h} nodes at {cell} m, blank beyond {blank} m ({zmin} to {zmax} m).", { n: t.stats.stations.toLocaleString(), w: t.gridW, h: t.gridH, cell: +t.stats.cellM.toFixed(1), blank: Number.isFinite(t.stats.blankM) ? Math.round(t.stats.blankM) : "—", zmin: Math.round(t.stats.zmin), zmax: Math.round(t.stats.zmax) })
        + (t.stats.outliers ? " " + tr("{n} station(s) over {m} m off their neighbours' elevations (up to {max} m): left out of the ground.", { n: t.stats.outliers.toLocaleString(), m: Math.round(t.stats.outlierThresholdM), max: Math.round(t.stats.outlierMaxM) }) : "") // #4139
        + " " + (projectTerrain ? tr("The project's terrain (\"{name}\") is kept for everything else.", { name: projectTerrain.name || tr("loaded") }) : tr("Used for this inversion only.")));
    } catch (e) { setGroundNote(e.message); }
  };
  // #2638 — the old behaviour, now a choice: the station ground as the project's terrain (asks before replacing one)
  const groundToProject = async () => {
    if (!runGround) return;
    const t = runGround.t;
    if (!(await confirmReplaceTerrain(projectTerrain, t.name))) return; // #2554
    const replaced = replacedTerrainNote(projectTerrain);
    addTerrain({ ...t });
    setRunGround(null);
    setGroundNote(replaced + tr("\"{name}\" is now the project's terrain.", { name: t.name }));
  };
  const thinSuggestion = checksNow?.thinSuggestion ?? null; // #3803 — from the worker
  // #3803 — Invert is not offered for points the pane has just said must not be inverted: a survey of another method, or points that are not stations
  const notInvertible = !planned.on && !!(activeSurvey && geophysSurveys?.[activeSurvey]?.method && !methodIsInvertible(geophysSurveys[activeSurvey].method));
  const invertBlocked = checking ? tr("Still checking the survey's stations (spacing, height above the ground)…") : downhole?.isDownhole ? tr("These points are not survey stations (see above): nothing to invert.") : notInvertible ? tr("This survey's method is not one this tool inverts (see above).") : null;

  // TASKS.csv #323 — the log layer that constrains this method, and its samples in model units
  // TASKS.csv #2950 — any numeric log can be it: the built-in layer, or a custom log layer (the downhole-log import's channels), chosen in 'Log'
  const dhSources = useMemo(() => (method ? inversionLogSources({ layers, customLayers }, method) : []), [layers, customLayers, method]);
  const dhPick = dh[`source_${method}`]; // kept per method: a susceptibility log is no choice for gravity
  const dhSource = dhSources.find((s) => s.key === dhPick) || (dhPick ? null : defaultLogSource(dhSources));
  const dhLayer = dhSource?.key || (method === "grav" ? "sg" : "magsusc");
  const dhRows = useMemo(() => (dhSource ? dhSource.rows() : []), [dhSource]);
  const logCounts = useMemo(() => logReadingCounts({ layers, customLayers }), [layers, customLayers]); // #2950 — the empty state counts the custom logs too
  const suscHint = useMemo(() => (method === "mag" ? suscUnitHint(dhRows.map((r) => r.value)) : null), [method, dhRows]); // #1435
  // TASKS.csv #2668 — the unit the log's own rows name (an instrument column kept at import: KT-10 reads in x10^-3 SI), set while none is chosen
  const suscSaid = useMemo(() => (method === "mag" ? suscUnitFromRows(dhRows) : null), [method, dhRows]);
  useEffect(() => { if (dh.on && !dh.units && suscSaid) setDh((p) => (p.units ? p : { ...p, units: suscSaid.unit })); }, [dh.on, dh.units, suscSaid]);
  const dhConstraintPoints = () => {
    if (!dhRows.length && dhSources.length) return { problem: tr("Choose the log that holds the {v} readings (Log).", { v: method === "grav" ? tr("specific gravity") : tr("susceptibility") }) }; // #2950
    if (!dhRows.length) return { problem: tr("Drillhole constraints need a {v} log layer — import one, or untick the constraints.", { v: method === "grav" ? tr("Specific gravity") : tr("Mag. susceptibility") }) };
    if (method === "mag" && !SUSC_UNITS[dh.units]) return { problem: tr("Say what units the susceptibility log is in.") };
    if (method === "grav" && !(num(dh.background) >= 1 && num(dh.background) <= 5)) return { problem: tr("Enter the background density (g/cc) the density contrast is measured from — usually the one used for the Bouguer correction.") };
    if (!(num(dh.tolerance) >= 0)) return { problem: tr("Enter how far the model may depart from the logs ({v}).", { v: method === "grav" ? "g/cc" : "SI" }) };
    const r = constraintSamples({ collars, survey: drillSurvey, rows: dhRows, method, units: dh.units, background: num(dh.background), desurveyMethod, step: Math.max(1, num(mesh.coreCell) / 2 || 5) });
    if (!r.points.length) return { problem: tr("None of the log rows could be placed on a drillhole trace (check collars and hole IDs).") };
    return { points: r.points, meta: { layer: dhLayer, units: method === "mag" ? SUSC_UNITS[dh.units].label : null, backgroundDensity: method === "grav" ? num(dh.background) : null, tolerance: num(dh.tolerance), samples: r.points.length, holes: r.holes, skipped: r.skipped } };
  };

  // ---------- data preparation (all in the renderer; the sidecar only ever sees clean numbers) ----------
  const prepare = (kind) => {
    const problems = [];
    const zModeEff = planned.on ? "sensor" : zMode; // #1710 — a planned grid's z is the ground plus the sensor height
    if (planned.on && kind === "inversion") problems.push(tr("A planned grid has no measured values to invert: untick it, or import a survey."));
    if (!M) problems.push(tr("Choose magnetics or gravity."));
    if (!confirmed && !planned.on) problems.push(tr("Confirm what the data values are."));
    if (surveys.length > 1 && !activeSurvey && !planned.on) problems.push(tr("Choose which imported survey to model — several are loaded and they must not be mixed."));
    if (!zModeEff) problems.push(tr("Say what the station z values mean."));
    if (zModeEff === "ground" && !(num(sensorHeight) > 0)) problems.push(tr("Enter the sensor height above the ground elevation in the z column.")); // #1969
    // TASKS.csv #1969 — a derivative, a filtered product or another method is not the field this inverts: blocked, not only warned
    if (activeSurvey && geophysSurveys?.[activeSurvey]?.method && !methodIsInvertible(geophysSurveys[activeSurvey].method)) problems.push(tr("This survey is labelled {label}: only measured total field and Bouguer gravity are inverted here. If the label is wrong, change its Method in Point survey.", { label: tr(SURVEY_METHODS[geophysSurveys[activeSurvey].method]?.label || geophysSurveys[activeSurvey].method) }));
    // TASKS.csv #1969 — the raw total field with nothing removed is not an anomaly: the run would model the Earth's field
    if (method === "mag" && baseLevel === "none" && rows.length) { const mean = rows.reduce((a, r) => a + r.value, 0) / rows.length; if (Math.abs(mean) > 10000) problems.push(tr("Raw total field (mean {v} nT): choose Best-fit plane under Remove base level, or remove the regional first; otherwise the Earth's field is modelled.", { v: Math.round(mean).toLocaleString() })); }
    if (zModeEff === "drape" && !(num(sensorHeight) > 0)) problems.push(tr("Enter the sensor height above the terrain."));
    if (zModeEff === "drape" && !terrain) problems.push(tr("A terrain surface is needed to drape the stations on."));
    if (kind === "inversion" && !terrain) problems.push(tr("An inversion needs a terrain surface (Maps > Terrain) to know which cells are underground."));
    if (crsIssue) problems.push(crsIssue);
    if (checking) problems.push(tr("Still checking the survey's stations (spacing, height above the ground)…")); // #3803
    if (downhole?.isDownhole) problems.push(tr("Not survey stations: {pct}% sit over 10 m below the {ground} (typically {med} m): points at depth, a downhole log, an inversion model or a pseudo-section as points.", { pct: Math.round(100 * downhole.share), ground: terrain ? tr("terrain") : tr("nearest collar"), med: Math.round(downhole.medianDropM) })); // #1709
    if (method === "mag") {
      if (!(num(field.strength) > 20000 && num(field.strength) < 70000)) problems.push(tr("Enter the field strength (nT, e.g. from IGRF for the survey date)."));
      if (!(Math.abs(num(field.inclination)) <= 90)) problems.push(tr("Enter the field inclination."));
      if (!(Math.abs(num(field.declination)) <= 180)) problems.push(tr("Enter the field declination."));
    }
    if (method === "mag" && baseLevel === "igrf" && !(field.igrfPlane && field.igrfPlane.date === field.date)) problems.push(tr("'Subtract the IGRF field' needs the field computed for this survey's date: press 'Compute from IGRF-14 for the survey date'.")); // #1591
    if (kind === "inversion" && !(num(unc.floor) > 0)) problems.push(tr("Enter the data uncertainty floor ({v}).", { v: M?.unit || "units" }));
    // TASKS.csv #2640 — "structfit" (which contacts the survey can see) works on the geology model's own grid: no mesh to size here
    if (kind !== "structfit" && !(num(mesh.coreCell) >= 1)) problems.push(tr("Enter the core cell size."));
    if (kind !== "structfit" && !(num(mesh.depth) >= num(mesh.coreCell))) problems.push(tr("Enter the model depth (at least one cell)."));
    if (problems.length) return { problems };

    let idx = rows.map((_, i) => i);
    if (num(thin) > 0) idx = thinStationIndices(xs, ys, num(thin));
    // TASKS.csv #375 — say it here, with a spacing that fits, instead of the engine's bare 400
    if (idx.length > MAX_STATIONS) {
      const sug = suggestThinSpacing(xs, ys);
      return { problems: [tr("{idx} stations is more than the {MAX_STATIONS} an inversion can take (each one is a row of the sensitivity matrix).{v}", { idx: idx.length.toLocaleString(), MAX_STATIONS: MAX_STATIONS.toLocaleString(), v: sug ? tr(" Thin to one per {spacing} m (→ {stations} stations) — use the button beside \"Thin to one per\".", { spacing: sug.spacing, stations: sug.stations.toLocaleString() }) : "" })] };
    }
    let dropped = 0;
    const stations = [], observed = [];
    const ownGround = runGround && runGround.survey === activeSurvey && terrain === runGround.t && !planned.on ? [] : null; // TASKS.csv #4131
    // TASKS.csv #1591 — 'Subtract the IGRF field': the field computed below as a plane over the survey (three IGRF-14 evaluations; it
    // changes ~9 nT over 3 km at Lawyers), taken from every reading before the remaining mean is removed
    const P = method === "mag" && baseLevel === "igrf" && field.igrfPlane ? field.igrfPlane : null;
    const igrfAt = (x, y) => P.f0 + P.fx * (x - P.x0) + P.fy * (y - P.y0);
    let igrfSub = null;
    idx.forEach((i) => {
      const r = rows[i];
      const z = zModeEff === "sensor" ? r.z : zModeEff === "ground" ? r.z + num(sensorHeight) /* #1969 — a ground survey's z is the ground */ : terrainElevationAt(terrain, r.x, r.y) + num(sensorHeight);
      if (!Number.isFinite(z)) { dropped++; return; }
      stations.push([r.x, r.y, z]);
      // #4131 — with this run's ground from the stations, each station's own ground goes to the engine as an exact point (below)
      if (ownGround) ownGround.push([r.x, r.y, zModeEff === "sensor" ? r.z - (runGround.stats.sensorHeight || 0) : zModeEff === "ground" ? r.z : z - num(sensorHeight)]);
      if (P) { const g = igrfAt(r.x, r.y); observed.push(r.value - g); igrfSub = igrfSub ? { lo: Math.min(igrfSub.lo, g), hi: Math.max(igrfSub.hi, g) } : { lo: g, hi: g }; } else observed.push(r.value);
    });
    if (!stations.length) return { problems: [tr("No usable stations (none inside the terrain surface?).")] };
    const cx = stations.reduce((s, p) => s + p[0], 0) / stations.length;
    const cy = stations.reduce((s, p) => s + p[1], 0) / stations.length;
    let decl = null;
    if (method === "mag" && crsUnset) return { problems: [tr("Set the project CRS in the status bar first: a magnetic inversion turns the declination to grid north at the survey's real location.")] }; // #2238
    if (method === "mag") { decl = gridDeclination(num(field.declination), cx, cy, project.epsg); if (!decl) return { problems: [tr("Could not compute grid convergence for this CRS.")] }; }
    const cell = num(mesh.coreCell);
    const padReach = cell * (1.3 + 1.69 + 2.197 + 2.856 + 3.713 + 4.827) + 3 * cell;
    const sx = stations.map((p) => p[0]), sy = stations.map((p) => p[1]);
    const box = [arrMin(sx) - padReach, arrMin(sy) - padReach, arrMax(sx) + padReach, arrMax(sy) + padReach];
    const topo = terrain && kind !== "structfit" ? terrainPoints(terrain, box, 40000) : null;
    let dhMeta = null; // #323
    const request = {
      method, kind, stations, stationsDraped: zModeEff === "drape", // #1173
      ...(zModeEff === "ground" ? { stationsOnGround: true, sensorHeight: num(sensorHeight) } : {}), // #2556 — the clearance is the entered height
      ...(topo ? { topo: ownGround ? withStationGround(topo.points, ownGround) : topo.points } : {}), // #4131
      ...(method === "mag" ? { field: { strength: num(field.strength), inclination: num(field.inclination), declination: decl.grid } } : {}),
      mesh: { coreCell: cell, depth: num(mesh.depth), padCells: 6, padFactor: 1.3, ...(kind === "inversion" ? { type: mesh.type, ...(mesh.type === "octree" ? { octree: octreeSettings } : {}) } : {}) }, // #324 — the forward tool stays tensor
    };
    if (kind === "inversion") {
      // TASKS.csv #5599 — an empty model already fits within these uncertainties: refused, with the two sizes
      const left = afterBaseLevel(observed, stations, baseLevel === "igrf" ? "mean" : baseLevel), percent = Number.isFinite(num(unc.percent)) ? num(unc.percent) : 0;
      if (emptyModelFit(left, { floor: num(unc.floor), percent }) <= 1.05) return { problems: [tr("Uncertainty {u} {unit}, readings vary by {a} {unit}: an empty model already fits. Lower it.", { u: short(num(unc.floor) + (percent / 100) * rmsOf(left)), a: short(rmsOf(left)), unit: M.unit })] };
      request.observed = observed;
      request.uncertainty = { floor: num(unc.floor), percent: Number.isFinite(num(unc.percent)) ? num(unc.percent) : 0 };
      request.reg = { maxIter: Number(adv.maxIter) || 15, lengthX: Number(adv.lx) || 1, lengthY: Number(adv.ly) || 1, lengthZ: Number(adv.lz) || 1, style: regStyle };
      if (method === "mag") request.magModel = magModel; // #770
      const lo = num(bounds.lower), up = num(bounds.upper);
      request.bounds = { ...(Number.isFinite(lo) ? { lower: lo } : {}), ...(Number.isFinite(up) ? { upper: up } : {}) };
      request.baseLevel = baseLevel === "igrf" ? "mean" : baseLevel; // #368; igrf: subtracted above, then the mean (#1591)
      if (dh.on && method === "mag" && magModel === "vector") return { problems: [tr("Drillhole susceptibility logs can't constrain a vector (remanence) inversion — turn the constraints off, or choose induced magnetization.")] }; // #770
      if (dh.on) { // #323
        const cp = dhConstraintPoints();
        if (cp.problem) return { problems: [cp.problem] };
        request.constraints = { points: cp.points, tolerance: num(dh.tolerance) };
        dhMeta = cp.meta;
      }
    } else {
      request.observed = observed;
    }
    const notes = [];
    // TASKS.csv #1196 — the confirm box says "anomaly"; a mean of 53,959 nT says raw total field. A warning, not a block: the field may be removed by the base level
    if (method === "mag" && observed.length) { const mean = observed.reduce((a, b) => a + b, 0) / observed.length; if (Math.abs(mean) > 10000) notes.push(baseLevel === "plane" /* #1591 — it said 'Consider the best-fit plane' with the plane chosen */ ? tr("Raw total field (mean {v} nT): the best-fit plane works like the IGRF over a small area; over a larger one, subtract the IGRF.", { v: Math.round(mean).toLocaleString() }) : tr("Raw total field (mean {v} nT): use the best-fit plane, or remove the regional first. Removing the mean leaves the regional gradient.", { v: Math.round(mean).toLocaleString() })); }
    if (igrfSub) notes.push(tr("Subtracted the IGRF-14 total field for {date} from every reading ({lo} to {hi} nT across the stations), then the remaining mean.", { date: field.igrfPlane.date, lo: Math.round(igrfSub.lo).toLocaleString(), hi: Math.round(igrfSub.hi).toLocaleString() })); // #1591
    if (dhMeta && (dhMeta.skipped.noTrace || dhMeta.skipped.badValue || dhMeta.skipped.beyondTrace)) notes.push(tr("Drillhole constraints: {samples} samples from {holes} hole(s); left out {noTrace} log row(s) with no collar/trace, {badValue} with no value, {beyondTrace} sample(s) beyond the surveyed hole length.", { samples: dhMeta.samples, holes: dhMeta.holes, noTrace: dhMeta.skipped.noTrace, badValue: dhMeta.skipped.badValue, beyondTrace: dhMeta.skipped.beyondTrace }));
    if (dropped) notes.push(tr("{dropped} station(s) fell outside the terrain and were left out.", { dropped }));
    if (topo && !topo.covers) notes.push(tr("Load a larger terrain for honest edges: it does not cover the whole mesh, so cells beyond it follow its nearest edge."));
    if (topo && topo.spacing > cell) notes.push(tr("The terrain grid ({v} m) is coarser than the core cell ({cell} m), so ground level between terrain samples is interpolated.", { v: Math.round(topo.spacing), cell }));
    return { request, meta: { drillholeConstraints: dhMeta, stationsUsed: stations.length, stationsTotal: rows.length, thinnedTo: num(thin) > 0 ? num(thin) : null, dropped, convergence: decl?.convergence ?? null, gridDeclination: decl?.grid ?? null, centre: [cx, cy], topoSpacing: topo?.spacing ?? null, terrainCovers: topo?.covers ?? null }, notes, stations, observed };
  };

  const computeIgrf = async () => {
    if (!rows.length) return;
    if (crsUnset) { setIgrfMsg({ ok: false, text: tr("IGRF needs the survey's real location: set the project CRS in the status bar first.") }); return; } // #2238
    const d = decimalYear(field.date);
    const range = igrfYearRange(); // #2563 — refused here, with the date as typed
    if (Number.isFinite(d) && (d < range.first || d > range.last)) { setIgrfMsg({ ok: false, text: tr("IGRF-14 covers {first} to {last}; {date} is outside it.", { first: range.first, last: range.last, date: field.date }) }); return; }
    if (!Number.isFinite(d)) { setIgrfMsg({ ok: false, text: tr("Enter the survey date first — the field changes by tens of nT per year.") }); return; }
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length;
    const ll = await toLonLat(cx, cy, project.epsg);
    if (!ll) { setIgrfMsg({ ok: false, text: tr("Can't convert EPSG:{epsg} to longitude/latitude for IGRF.", { epsg: project.epsg }) }); return; }
    const lon = ll.lon ?? ll[0], lat = ll.lat ?? ll[1];
    const zs = rows.map((r) => r.z).filter(Number.isFinite);
    const hKm = zs.length ? zs.reduce((a, b) => a + b, 0) / zs.length / 1000 : 0;
    try {
      const f = igrfField(lon, lat, hKm, d);
      // #1591 — the total field as a plane over the survey, for 'Subtract the IGRF field': two more evaluations 1 km east and north
      const llE = await toLonLat(cx + 1000, cy, project.epsg), llN = await toLonLat(cx, cy + 1000, project.epsg);
      const at = (q) => igrfField(q.lon ?? q[0], q.lat ?? q[1], hKm, d).total;
      const igrfPlane = llE && llN ? { x0: cx, y0: cy, f0: f.total, fx: (at(llE) - f.total) / 1000, fy: (at(llN) - f.total) / 1000, date: field.date } : null;
      setField((p) => ({ ...p, igrfPlane, strength: f.total.toFixed(0), inclination: f.inclination.toFixed(2), declination: f.declination.toFixed(2),
        source: `IGRF-14 for ${field.date} at ${lat.toFixed(3)}, ${lon.toFixed(3)}, ${Math.round(hKm * 1000)} m (survey centre)` }));
      setIgrfMsg({ ok: true, text: tr("Filled from IGRF-14 for {date}: {total} nT, inclination {inclination}°, declination {declination}° (true north). Your survey report's values win.", { date: field.date, total: f.total.toFixed(0), inclination: f.inclination.toFixed(2), declination: f.declination.toFixed(2) }) });
    } catch (e) { setIgrfMsg({ ok: false, text: e.message }); }
  };

  // `extra` is merged into the request BEFORE the sidecar sees it: the forward tool's plates must be part of
  // the planned request (the sidecar validates a forward request as a whole and rejects one with no body).
  const doPlan = async (kind, extra = {}) => {
    setForwardRun(kind === "forward");
    const p = prepare(kind);
    if (p.problems) { setPlan(null); setMsg({ ok: false, text: p.problems.join(" ") }); return null; }
    Object.assign(p.request, extra);
    setPlanBusy(true);
    const r = await sidecarPlanPotential(p.request);
    setPlanBusy(false);
    if (!r.ok) { setPlan(null); setMsg({ ok: false, text: r.error }); return null; }
    setPlan({ ...r.data, kind, notes: p.notes });
    setMsg(r.data.ok ? null : { ok: false, text: planReasons(r.data, { stationsRun: true }) });
    return r.data.ok ? { ...p, clearance: r.data.clearance || null, octree: r.data.octree || null } : null; // clearance: #369; octree: #324
  };

  // TASKS.csv #5487 — a run is its project's from the press of the button: the job is registered (and the result's token taken) before the plan,
  // which takes seconds, long enough to show another project. startInversionJob takes this job instead of making one then.
  const claimRun = () => {
    const token = getProjectToken(), job = startProjectJob ? startProjectJob({ label: `${M.label} inversion` }) : noJob();
    return { token, job, startJob: (o) => Object.assign(job, o) };
  };

  const runInversion = async () => {
    const own = claimRun();
    const p = await doPlan("inversion");
    if (!p || own.job.gone) { own.job.end(); return; }
    const vector = method === "mag" && magModel === "vector"; // #770
    const meta = { label: `${M.label} inversion${vector ? " (vector)" : regStyle === "compact" ? " (compact)" : ""}`, surveyName: `${activeSurvey}: ${p.meta?.stationsUsed != null && p.meta.stationsUsed !== rows.length ? `${p.meta.stationsUsed} of ${rows.length}` : rows.length} ${M.unit} stations`, ...p.meta }; // #364; #1195
    const params = {
      tool: `${method === "mag" ? "magnetic" : "gravity"} inversion (SimPEG)`,
      interpretation: vector
        ? "One vector (MVI) model that fits the data to the stated uncertainty — not the only one. Each cell has a magnetization amplitude and direction, so a body magnetized away from today's field (remanence) is placed where it is rather than where a susceptibility inversion would push it. Depth is still weakly resolved and amplitudes are approximate. Not a geological boundary, not an orebody, not a volume."
        : regStyle === "compact"
        ? "One compact (sparse-norm) model that fits the data to the stated uncertainty — not the only one. It assumes the source is a few compact bodies with sharp edges, so it draws them tighter and nearer their true depth than the smooth model, but the peak value can overshoot. Compare it with the smooth model: what both agree on is better supported. Not a geological boundary, not an orebody, not a volume."
        : "One smooth (L2) model that fits the data to the stated uncertainty — not the only one. Amplitudes are underestimated and bodies are smeared with depth. Not a geological boundary, not an orebody, not a volume.",
      dataUnits: M.unit, dataStatement: M.confirm, stationZ: zMode === "sensor" ? "sensor elevation (z column)" : zMode === "ground" ? `ground elevation (z column) + ${num(sensorHeight)} m sensor height` : `terrain + ${num(sensorHeight)} m (draped — an assumption)`,
      stationZDatum: zMode === "sensor" || zMode === "ground" ? { same: "same vertical datum as the terrain (stated by user)", ellipsoidal: "GPS ellipsoidal heights (stated by user) — the terrain is geoid-based, so clearance is off by the local geoid height", unknown: "not known" }[zDatum] : "draped on the terrain", // #369
      sensorClearanceM: p.clearance || null, // #369
      ...(far.left ? { farOffStationsLeftOut: far.left } : {}), // TASKS.csv #5600
      stationsUsed: p.meta.stationsUsed, stationsTotal: p.meta.stationsTotal, thinnedToM: p.meta.thinnedTo, droppedOutsideTerrain: p.meta.dropped,
      uncertainty: { floor: num(unc.floor), percent: Number.isFinite(num(unc.percent)) ? num(unc.percent) : 0, units: M.unit, source: "entered by user" },
      ...(method === "mag" ? { inducingField: { strengthNT: num(field.strength), inclination: num(field.inclination), declinationTrue: num(field.declination), declinationGrid: p.meta.gridDeclination, gridConvergence: p.meta.convergence, gridConvergenceMeaning: "the bearing of true north measured from grid north (+ = east of grid north); the surveying convergence is the same angle with the opposite sign" /* TASKS.csv #2969 */, surveyDate: field.date || null, source: field.source || "entered by user" } } : { signConvention: "positive gz over dense rock (converted to/from SimPEG's up-positive gz)" }),
      ground: runGround && runGround.survey === activeSurvey ? `this run's own: ${runGround.stats.stations} station elevations of ${activeSurvey}, ${runGround.t.gridW} x ${runGround.t.gridH} nodes at ${Math.round(runGround.stats.cellM)} m (the project's terrain was not used)` : terrain ? `the project's terrain: ${terrain.name || "unnamed"}` : null, // TASKS.csv #2638
      mesh: { type: mesh.type, coreCellM: num(mesh.coreCell), depthM: num(mesh.depth), padCells: 6, padFactor: 1.3, terrainSpacingM: p.meta.topoSpacing, terrainCoversMesh: p.meta.terrainCovers,
        ...(mesh.type === "octree" ? { octree: { fineLayers: octreeSettings.fine, doubledLayers: octreeSettings.fine2, maxCellInModel: `${octreeSettings.maxFactor * num(mesh.coreCell)} m`, cellSizesM: p.octree?.cellSizes || null, how: `core cell in the first ${octreeSettings.fine} layers under the terrain over the survey, then ${octreeSettings.fine2} layers of 2x, never coarser than ${octreeSettings.maxFactor}x inside the model volume` } } : {}) }, // #324
      regularization: vector
        ? { type: "Magnetic vector inversion (SimPEG, Fournier, Heagy & Oldenburg 2020): Cartesian sparse (norms 0) then spherical sparse — amplitude norms 0/1/1/1, angles 1/1/1 — with IRLS", sensitivityWeighting: true, beta0Ratio: 10, stages: "10 + 20 iterations" }
        : regStyle === "compact"
        ? { type: "Sparse (compact): lp norms p = 0 on the model, 1 on its gradients, IRLS (Fournier & Oldenburg 2019)", lengthScales: [Number(adv.lx) || 1, Number(adv.ly) || 1, Number(adv.lz) || 1], sensitivityWeighting: true, beta0Ratio: 10, cooling: "x0.5 until the target, then IRLS re-weighting (up to 40 passes)", maxIterations: Math.max(Number(adv.maxIter) || 15, 60) /* #971 — the engine raises it to 60 */, boundsRequested: p.request.bounds }
        : { type: "WeightedLeastSquares (smooth L2)", lengthScales: [Number(adv.lx) || 1, Number(adv.ly) || 1, Number(adv.lz) || 1], sensitivityWeighting: true, beta0Ratio: 10, cooling: "x0.5 per iteration", maxIter: Number(adv.maxIter) || 15, boundsRequested: p.request.bounds },
      crs: `EPSG:${project.epsg}`,
      drillholeConstraints: p.meta.drillholeConstraints ? { ...p.meta.drillholeConstraints, how: "each cell a hole passes through: reference = mean of the log samples in it, bounds = that mean ± tolerance" } : null, // #323
    };
    const res = await startInversionJob(p.request, meta, {
      setTaskProgress, startJob: own.startJob, // #3953, #5487
      onDone: (result) => {
        const verdict = fitVerdict(result);
        const model = resultToVoxelModel(result, meta);
        const vals = model.cells.map((c) => c.value);
        const vmin = arrMin(vals), vmax = arrMax(vals);
        const absMax = Math.max(Math.abs(vmin), Math.abs(vmax));
        // TASKS.csv #5600 — a few cells far above the rest (under a bad station, say) do not take the colour scale: it ends at the 99.5th
        // percentile when the maximum is over 1.5 times that, and the legend says ≥ there (lib/legendScale.js)
        const p995 = percentile(vals, 0.995), colourTop = p995 > Math.max(0, vmin) && vmax > 1.5 * p995 ? p995 : vmax;
        const where = addVoxelModelToTab(own.token, { // #466 — the project that started the run
          ...model,
          stops: method === "mag" ? spectrumStops(Math.max(0, vmin), colourTop) : divergingStops(absMax),
          colorMode: "continuous",
          supportCutoff: Number(adv.supportCutoff) || 0,
          ...openAnomaly(vals), // TASKS.csv #5601 — opens with the anomalous part, not as a closed box
          // TASKS.csv #368 — what was actually applied: the bounds (the susceptibility default lower = 0 was
          // recorded as {}) and the base level removed from the data before inverting.
          params: { ...params, ...(result.direction ? { magnetisationDirection: { ...result.direction, declinationTrue: trueDeclination(result.direction.declinationGrid, p.meta.convergence), gridConvergence: p.meta.convergence, cellDirections: "per cell: inc (positive down), dec (grid north)" } } : {}), constraintsApplied: result.constraintsApplied || null, boundsApplied: result.boundsApplied || null, baseLevelRemoved: result.baseLevelRemoved || null, versions: result.versions, fit: { phiD: result.phi_d, target: result.target, chiFactor: verdict.chi, reachedTarget: result.reachedTarget, iterations: result.iterations, verdict: verdict.text }, localOrigin: result.localOrigin, generatedAt: new Date().toISOString(), runSeconds: Math.round(result.seconds) },
          history: result.history,
          // TASKS.csv #328 — the stations and data this model was fitted to, so it can be exported as UBC
          // .obs later (float32, x/y as offsets from the first station: ~4 bytes per number in the project)
          stationData: (() => {
            const st = p.stations, b = [st[0][0], st[0][1]];
            return { base: b, x: f32ToB64(st.map((s) => s[0] - b[0])), y: f32ToB64(st.map((s) => s[1] - b[1])), z: f32ToB64(st.map((s) => s[2])),
              observed: f32ToB64(result.observedUsed || p.observed), predicted: f32ToB64(result.predicted), std: f32ToB64(result.standardDeviation) };
          })(),
        });
        // #466 — say where it went when that is not the open project
        if (where === "tab") setMsg({ ok: true, text: tr("The inversion is in the project tab it was started from (unsaved).") });
        else if (where === "gone") setMsg({ ok: false, text: tr("Run it again: its project was closed before the inversion finished.") });
        setLastResult({ result, prepared: p, verdict });
      },
    });
    if (!res.ok) { own.job.end(); setMsg({ ok: false, text: startError(res, plan, { stationsRun: true }) }); }
  };

  const platesFor = () => {
    const base = { cx: num(plate.cx), cy: num(plate.cy), cz: num(plate.cz), dipDirection: num(plate.dipDirection), strikeLength: num(plate.strikeLength), dipExtent: num(plate.dipExtent), thickness: num(plate.thickness), contrast: num(plate.contrast) };
    if (!Object.values(base).every(Number.isFinite) || !(Math.abs(num(plate.dip)) <= 90)) return null;
    if (!plate.sweep) return [{ ...base, dip: num(plate.dip) }];
    return [10, 20, 30, 40, 50, 60, 70, 80, 90].map((d) => ({ ...base, dip: d }));
  };

  const runForward = async () => {
    setForwardRun(true);
    const plates = platesFor();
    if (!plates) { setMsg({ ok: false, text: tr("Fill in every plate field (centre, dip, dip direction, sizes and the contrast).") }); return; }
    const own = claimRun(); // #5487
    const p = await doPlan("forward", { plates });
    if (!p || own.job.gone) { own.job.end(); return; }
    const meta = { label: `${M.label} forward model`, surveyName: `${planned.on ? tr("Planned grid") : activeSurvey}: ${rows.length} stations`, ...p.meta, plannedGrid: planned.on ? plannedGrid.stats : null }; // #364; plannedGrid: #1710
    const res = await startInversionJob(p.request, meta, { setTaskProgress, startJob: own.startJob /* #3953, #5487 */, onDone: (result) => setLastResult({ result, prepared: p, verdict: null, meta }) }); // meta: #1710
    if (!res.ok) { own.job.end(); setMsg({ ok: false, text: startError(res, plan, { stationsRun: true }) }); }
  };

  // TASKS.csv #760 — the geology model's units, and the downhole logs' median in each (a hint, applied only on request)
  const geoModels = useMemo(() => categoricalModels(voxelModels), [voxelModels]);
  const geoModel = geoModels.find((m) => m.id === geo.modelId) || (geoModels.length === 1 ? geoModels[0] : null);
  const geoUnits = useMemo(() => (geoModel ? modelUnits(geoModel) : []), [geoModel]);
  const geoMedians = useMemo(() => {
    if (!geo.open || !geoModel || !method || !dhRows.length) return null;
    if (method === "mag" && !SUSC_UNITS[dh.units]) return { needUnits: true };
    // gravity: the SG log as densities (background 0); magnetics: the susceptibility log converted to SI
    const r = constraintSamples({ collars, survey: drillSurvey, rows: dhRows, method, units: dh.units, background: 0, desurveyMethod, step: 5 });
    return { by: unitMedians(geoModel, r.points), samples: r.points.length };
  }, [geo.open, geoModel, method, dhRows, dh.units, collars, drillSurvey, desurveyMethod]);

  const runGeoForward = async () => {
    setForwardRun(true);
    if (!geoModel) { setMsg({ ok: false, text: tr("Choose a block model whose cells are units (3D Modelling: Add as block model, on a finished model).") }); return; }
    const props = Object.fromEntries(Object.entries(geo.props).map(([k, v]) => [k, num(v)]));
    const body = modelBody(geoModel, props, num(geo.background));
    if (body.problem) { setMsg({ ok: false, text: body.problem }); return; }
    if (method === "grav" && [num(geo.background), ...Object.values(props)].some((v) => !(v >= 1 && v <= 6))) { setMsg({ ok: false, text: tr("Densities are in g/cm³ (between 1 and 6) — check the values entered.") }); return; }
    const own = claimRun(); // #5487
    const p = await doPlan("forward", { model: { cells: body.cells } });
    if (!p || own.job.gone) { own.job.end(); return; }
    const meta = { label: `${M.label}: geology model "${geoModel.name}"`, surveyName: `${planned.on ? tr("Planned grid") : activeSurvey}: ${rows.length} stations`, ...p.meta, plannedGrid: planned.on ? plannedGrid.stats : null }; // plannedGrid: #1710
    const geoInfo = { modelName: geoModel.name, units: body.units, background: num(geo.background), cellsSent: body.cells.length };
    const res = await startInversionJob(p.request, meta, { setTaskProgress, startJob: own.startJob /* #3953, #5487 */, onDone: (result) => setLastResult({ result, prepared: p, verdict: null, geo: geoInfo, meta }) }); // meta: #1710
    if (!res.ok) { own.job.end(); setMsg({ ok: false, text: startError(res, plan, { stationsRun: true }) }); }
  };

  const nearestOrientation = () => {
    setForwardRun(true);
    const meas = (surfaceStructures || []).flatMap((s) => s.rows || []);
    const cx = num(plate.cx), cy = num(plate.cy);
    if (!meas.length || !Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const o = orientationAt(cx, cy, meas, 1000);
    if (!o) { setMsg({ ok: false, text: tr("No outcrop measurement within 1 km of the plate centre.") }); return; }
    setPlate((q) => ({ ...q, dip: o.dip.toFixed(0), dipDirection: o.dipDir.toFixed(0) }));
    setMsg({ ok: true, text: tr("Dip set from {count} outcrop measurement(s) within 1 km (nearest {v} m): {dip}° toward {dipDir}°.", { count: o.count, v: Math.round(o.nearestM), dip: o.dip.toFixed(0), dipDir: o.dipDir.toFixed(0) }) });
  };

  // ---------- rendering ----------
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  const row = { display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
  const lbl = { width: 104, flexShrink: 0 };
  const inp = { ...numInput, width: 78, flex: "none" };
  const status = job?.status;
  const prog = status?.progress || {};

  // the progress, the error and a refusal: they stood under Fine-tune…, off the screen when it was open, and Invert seemed to do nothing
  const runNotes = (<>
              {running && (
                <div style={{ marginTop: 8, padding: "7px 9px", border: "1px solid var(--color-border)", borderRadius: 6 }}>
                  <div style={{ color: "var(--color-text)" }}>{job.meta.label}: {prog.stage === "iterating" && prog.iter ? tr("iteration {iter} of {maxIter}", { iter: prog.iter, maxIter: prog.maxIter }) : prog.message || prog.stage || "starting"}</div>
                  {prog.phi_d != null && <div style={small}>{tr("Misfit {v}× the target", { v: (prog.phi_d / prog.target).toFixed(2) })}</div>}
                  <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} onClick={() => cancelInversionJob()}><Square size={12} />{" "}{tr("Cancel")}</button>
                </div>
              )}
              {job && !running && job.error && <div role="alert" style={{ ...small, color: "var(--color-danger-fg)", marginTop: 6 }}>{job.error}</div>}
              {job && !running && job.status?.state === "cancelled" && <div style={{ ...small, marginTop: 6 }}>{tr("Cancelled.")}</div>}
              {msg && <div role={msg.ok ? "status" : "alert"} style={{ ...small, marginTop: 6, color: msg.ok ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{msg.text}</div>}
  </>);
  const stepsShown = engine?.available && (rows.length > 0 || surveyRowsAll.length > 0);
  return (
    <>
      {!inPane && (<>
      {/* TASKS.csv #457 — a real, visibly clickable header card (was a grey uppercase caption that did not
          read as a control, and the user did not find the feature). */}
      <div style={{ marginTop: 18, marginBottom: 6, display: "flex", alignItems: "flex-start", gap: 6, padding: "8px 10px", border: `1px solid ${open ? "var(--color-selected-border)" : "var(--color-border)"}`, borderRadius: 6, background: open ? "var(--color-selected-bg)" : "var(--color-bg-subtle)" }}>
        <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setOpen((v) => !v)} aria-expanded={open} style={{ display: "flex", alignItems: "flex-start", gap: 6, cursor: "pointer", flex: 1, minWidth: 0 }}>
          <span style={{ marginTop: 2, display: "flex" }}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: "var(--font-size-base)", fontWeight: 600, color: "var(--color-text)" }}>{tr("Mag / gravity inversion (SimPEG)")}</span>
            <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Invert a survey to a 3D model, or test a body against it")}</span>
          </span>
        </span>
        <InfoButton title={tr("Magnetics / gravity modelling")} width={420} text={tr("Uses SimPEG in the Python engine on Point survey data. Test a body: compare a dipping plate's response with the data. Invert: one smooth model of many that fit; bodies look blurred, deeper, weaker. Remanence breaks susceptibility inversions.")} />
      </div>
      </>)}
      {/* TASKS.csv #4070 part 2 (side 2, Matt's layout C) — the survey's inversion as steps: 1 Data (the survey, its field, its heights), 2 Field (magnetics:
          the inducing field), 3 Fit (uncertainty, cell, depth, the estimate) -> Invert, the one gold primary; 4 Result in numbers, the maps in the result area.
          The mesh, base level, magnetization, model style, drillhole constraints and the advanced settings are in Fine-tune; the forward models in their own fold. */}
      {open && (
        <div style={{ fontSize: "var(--font-size-sm)" }}>
          {engine === null && <div style={small}>{tr("Starting the Python engine…")}</div>}
          {engine && !engine.ok && <div style={small}>{tr("The Python engine could not start: click \"Py\" in the status bar.")}</div>}
          {engine && engine.ok && !engine.available && <div style={small}>{tr("This Python engine has no SimPEG: update GeoStrix.")}</div>}
          {/* TASKS.csv #1429 (review #1352, Silvertip) — what an inversion needs, up front: the terrain was found missing only after Estimate */}
          {engine?.available && (
            <div aria-label={tr("What an inversion needs")} style={{ ...small, border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 7px", marginBottom: 6, display: "flex", flexDirection: "column", gap: 3 }}>
              <div>{(() => { // #2403 — counted per survey: only a magnetic or gravity survey can be inverted, and surveys are never mixed
                if (!allRows.length) return "○ " + tr("Survey: none yet (Geophysics › Point survey: x, y, z and the value per station).");
                const c = inversionSurveyCounts(allRows, geophysSurveys);
                if (c.n === 1 && !c.skipped.length) return "✓ " + tr("Survey: {n} reading(s) loaded.", { n: c.total.toLocaleString() });
                if (!c.usable.length) return "○ " + tr("{k} survey(s) loaded, none of them measured total magnetic field or Bouguer gravity, the two inverted here.", { k: c.n });
                return "✓ " + tr("{k} survey(s) loaded; {u} can be inverted (magnetic or gravity): {list}.", { k: c.n, u: c.usable.length, list: c.usable.slice(0, 3).map((x) => `${x.key} (${x.count.toLocaleString()})`).join(", ") + (c.usable.length > 3 ? "…" : "") });
              })()}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span>{terrain ? "✓ " + tr("Terrain: {name}.", { name: terrain.name || tr("loaded") }) : "○ " + tr("Terrain: none yet.")}</span>
                {!terrain && <button className="gs-btn gs-btn--sm" type="button" onClick={() => { goToModule("maps"); requestModuleAction("maps-terrain"); }}>{tr("Go to Maps › Terrain")}</button>}
              </div>
            </div>
          )}
          {engine?.available && !allRows.length && !planned.on && <div style={small}>{/* TASKS.csv #1710 — what the pane can do, not one line pointing elsewhere */}
            <div>{tr("No survey loaded. With a magnetic or gravity survey (Geophysics › Point survey) you can:")}</div>
            <ul style={{ margin: "4px 0 4px 16px", padding: 0 }}>
              <li>{tr("invert it into a susceptibility or density model;")}</li>
              <li>{tr("constrain that inversion with the {ms} mag-susc and {sg} SG log readings in the drillholes;", { ms: logCounts.ms.toLocaleString(), sg: logCounts.sg.toLocaleString() })}</li>
              <li>{tr("test a body or a geology block model against it.")}</li>
            </ul>
            <div>{tr("To design a survey, tick \"Forward model on a planned grid\": a block model or plate predicts its anomaly.")}</div>
          </div>}
          {/* TASKS.csv #364 — one survey per model; imported surveys are never mixed. */}
          {engine?.available && surveys.length > 1 && (
            <label style={{ ...small, display: "flex", flexDirection: "column", gap: 4, marginBottom: 8 }}>{tr("Survey to model ({surveys} imported — they are never mixed)", { surveys: surveys.length })}<select value={survey} onChange={(e) => { setSurvey(e.target.value); setPlan(null); }} style={{ ...numInput, width: "100%" }}>
                <option value="">{tr("— choose one —")}</option>
                {surveys.map((sv) => <option key={sv} value={sv}>{tr("{sv} ({n} stations)", { sv, n: allRows.filter((r) => (r._src || tr("(unnamed import)")) === sv).length.toLocaleString() })}</option>)}
              </select>
            </label>
          )}
          {/* TASKS.csv #1151 — a derivative, a filtered product or another method is not the field this tool inverts */}
          {engine?.available && activeSurvey && geophysSurveys?.[activeSurvey]?.method && !methodIsInvertible(geophysSurveys[activeSurvey].method) && (
            <div style={{ ...small, color: "var(--color-warn-text)", marginBottom: 8 }}>{tr("\"{survey}\" is labelled {label}. Only measured total magnetic field and Bouguer gravity are inverted: never a derivative, a filtered product or another method.", { survey: activeSurvey, label: tr(SURVEY_METHODS[geophysSurveys[activeSurvey].method].label) })}</div>
          )}
          {stepsShown && (() => {
            const fitOf = lastResult && lastResult.result.kind !== "forward" ? fitVerdict(lastResult.result) : null;
            return (
            <StepPane id="inversion" label={tr("Mag / gravity inversion")}
              steps={[
                { key: "data", label: tr("Data"), question: tr("What was measured?"), body: (<>
              {!planned.on && surveyRowsAll.length > 0 && (<>{/* TASKS.csv #4250 — the area to invert */}
                <div style={row}>
                  <span style={lbl}>{tr("Area")}</span>
                  <select value={area.mode} onChange={(e) => setArea((p) => ({ ...p, mode: e.target.value }))} style={{ ...inp, width: "auto", flex: 1, minWidth: 0, maxWidth: "100%" }} aria-label={tr("Area")}>
                    <option value="all">{tr("Whole survey")}</option>
                    <option value="holes" disabled={!(collars || []).length}>{tr("Holes + margin")}</option>
                    <option value="typed">{tr("Typed corners")}</option>
                  </select>
                </div>
                {area.mode === "holes" && <div style={row}><span style={lbl}>{tr("Margin")}</span><NumberInput allowEmpty min={0} value={area.pad} onChange={(v) => setArea((p) => ({ ...p, pad: v == null ? "" : String(v) }))} style={inp} aria-label={tr("Margin")} /> m</div>}
                {area.mode === "typed" && <div style={{ ...row, flexWrap: "wrap" }}>{[["xmin", tr("East from")], ["ymin", tr("North from")], ["xmax", tr("East to")], ["ymax", tr("North to")]].map(([k, t]) => <label key={k} style={{ ...small, display: "flex", alignItems: "center", gap: 4 }}>{t}<NumberInput allowEmpty value={area[k]} onChange={(v) => setArea((p) => ({ ...p, [k]: v == null ? "" : String(v) }))} style={{ ...inp, width: 84 }} /></label>)}</div>}
                {areaBox && <div style={{ ...small, color: areaBox.error || !rows.length ? "var(--color-warn-text)" : undefined }}>{areaBox.error ? (areaBox.error === "no collars" ? tr("No drillholes: whole survey used.") : tr("Incomplete corners: whole survey used.")) : tr("{n} of {total} stations in the area.", { n: rows.length.toLocaleString(), total: surveyRowsAll.length.toLocaleString() })}</div>}
              </>)}
              {far.note}{/* #5600 */}
              <div style={small}>{tr("{rows} survey stations loaded{v}. SimPEG {simpeg}.", { rows: rows.length.toLocaleString(), v: spacing ? tr(", median spacing {spacing} m", { spacing: spacing.toFixed(spacing < 10 ? 1 : 0) }) + (coreHint?.lineSpacing ? tr(" along lines {l} m apart", { l: Math.round(coreHint.lineSpacing) }) : "") : checking ? tr(" (checking the stations…)") : "", simpeg: engine.simpeg })}</div>
              {downhole?.isDownhole && <div style={{ ...small, color: "var(--color-warn-text)", marginBottom: 8 }}>{tr("Not survey stations: {pct}% sit over 10 m below the {ground} (typically {med} m): points at depth, a downhole log, an inversion model or a pseudo-section as points.", { pct: Math.round(100 * downhole.share), ground: terrain ? tr("terrain") : tr("nearest collar"), med: Math.round(downhole.medianDropM) })}</div>}{/* #1709 */}
                <div role="radiogroup" aria-label={tr("Survey type")} style={{ display: "flex", gap: 10, marginTop: 4 }}>
                  {Object.entries(METHODS).map(([k, m]) => (
                    <label key={k} style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                      <input type="radio" name="inv-method" checked={method === k} onChange={() => { setMethod(k); setConfirmed(false); setPlan(null); }} /> {tr(m.label)}
                    </label>
                  ))}
                </div>
                {methodClash && <div style={{ ...small, color: "var(--color-danger-fg)", marginTop: 4 }}>{tr("\"{survey}\" is labelled {label}: invert it as {label}, or change its label under Point survey first.", { survey: activeSurvey, label: tr(SURVEY_METHODS[labelled]?.label || labelled) })}</div>}
                {M && (
                  <label style={{ ...row, alignItems: "flex-start", cursor: "pointer" }}>
                    <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} style={{ marginTop: 2 }} />
                    <span style={small}>{tr(M.confirm)}</span>
                  </label>
                )}
                <div role="radiogroup" aria-label={tr("What the station z values are")} style={{ marginTop: 6 }}>
                  <div style={small}>{tr("Station heights:")}</div>
                  <label style={{ ...row, marginTop: 2, cursor: "pointer" }}><input type="radio" name="inv-z" checked={zMode === "sensor"} onChange={() => { setZMode("sensor"); dropGround(); }} />{" "}{tr("z column is the sensor elevation")}</label>
                  <label style={{ ...row, marginTop: 2, cursor: "pointer" }} title={tr("A ground survey: the z column is the ground at each station (GPS or surveyed), and the sensor sits a set height above it.")}><input type="radio" name="inv-z" checked={zMode === "ground"} onChange={() => { setZMode("ground"); dropGround(); }} />{" "}{tr("z column is the ground; add the sensor height")}</label>{/* #1969 */}
                  <label style={{ ...row, marginTop: 2, cursor: "pointer" }}><input type="radio" name="inv-z" checked={zMode === "drape"} onChange={() => setZMode("drape")} />{" "}{tr("Sensor is a fixed height above terrain")}</label>
                  {(zMode === "drape" || zMode === "ground" || needsHeight) && <div style={row}><span style={lbl}>{tr("Height above ground")}</span><NumberInput allowEmpty min={0} value={sensorHeight} onChange={(v) => { setSensorHeight((v == null ? "" : String(v))); if (zMode === "sensor") dropGround(); }} style={inp} /> m</div>}
                  {/* TASKS.csv #369 — GPS heights are usually ellipsoidal; SRTM/most DEMs are geoid (EGM96) based. */}
                  {(zMode === "sensor" || zMode === "ground") && (
                    <div style={row} title={tr("SRTM and most DEMs give heights above the geoid (EGM96); raw GPS heights are above the ellipsoid, 15-20 m different in northwest BC.")}>
                      <span style={lbl}>{tr("z datum")}</span>
                      <select value={zDatum} onChange={(e) => setZDatum(e.target.value)} style={{ ...inp, width: "auto" }} aria-label={tr("Vertical datum of the station z values")}>
                        <option value="same">{tr("Same as the terrain")}</option>
                        <option value="ellipsoidal">{tr("GPS ellipsoidal")}</option>
                        <option value="unknown">{tr("Not known")}</option>
                      </select>
                    </div>
                  )}
                  {(zMode === "sensor" || zMode === "ground") && zDatum !== "same" && <div style={{ ...small, color: "var(--color-danger-fg)" }}>{tr("Heights and terrain on different datums shift every clearance by the geoid height (15-20 m here): compare with the contractor's survey height.")}</div>}
                </div>
                <div style={row} title={tr("One station per cell of this size: each costs a matrix row. Empty: every station.")}>
                  <span style={lbl}>{tr("Thin to one per")}</span><NumberInput allowEmpty min={0} value={thin} onChange={(v) => setThin((v == null ? "" : String(v)))} style={inp} /> m
                  {num(thin) > 0 && <span style={small}>{tr("→ {n} stations", { n: thinStationIndices(xs, ys, num(thin)).length.toLocaleString() })}</span>}
                  {thinSuggestion && !(num(thin) >= thinSuggestion.spacing) && (
                    <button className="gs-btn gs-btn--sm" style={{ marginLeft: 6 }} type="button" onClick={() => setThin(String(thinSuggestion.spacing))}
                      title={tr("{rows} stations is over the {MAX_STATIONS} an inversion takes", { rows: rows.length.toLocaleString(), MAX_STATIONS: MAX_STATIONS.toLocaleString() })}>{tr("Thin to {spacing} m", { spacing: thinSuggestion.spacing })}</button>
                  )}
                </div>
                </>) },
                ...(method === "mag" ? [{ key: "field", label: tr("Field"), question: tr("Inducing field"), body: (<>
                <div style={row}><span style={lbl}>{tr("Survey date")}</span><input type="date" value={field.date} onChange={(e) => { const date = e.target.value; setIgrfMsg(null); setField((p) => ({ ...p, date, ...(String(p.source || "").startsWith("IGRF") && !String(p.source).startsWith(`IGRF-14 for ${date} `) ? { source: "" } : {}) })); /* #2563 — an IGRF source for another date is dropped */ }} style={{ ...numInput, flex: "none" }} /></div>
                {[["strength", tr("Strength (nT)")], ["inclination", tr("Inclination (°)")], ["declination", tr("Declination (° true)")]].map(([k, l]) => (
                  <div key={k} style={row}><span style={lbl}>{l}</span><NumberInput allowEmpty value={field[k]} onChange={(v) => setField((p) => ({ ...p, [k]: (v == null ? "" : String(v)), source: "entered by user" }))} style={inp} /></div>
                ))}
                <button className="gs-btn gs-btn--block" style={{ marginTop: 7, marginBottom: 0 }} onClick={computeIgrf} disabled={!field.date || !rows.length || crsUnset} title={tr("Fill the three values from the IGRF-14 model for the survey date at the survey centre. Your survey report's values take precedence.")}>
                  <Compass size={14} />{" "}{tr("Compute from IGRF-14 for the survey date")}</button>
                {crsUnset && <div style={{ ...small, marginTop: 4, color: "var(--color-warn-text)" }}>{tr("IGRF needs the survey's real location: set the project CRS in the status bar first.")}</div>}{/* #2238 */}
                {field.source && <div style={{ ...small, marginTop: 4 }}>{tr("Source: {source}", { source: field.source })}</div>}
                {igrfMsg && <div role={igrfMsg.ok ? "status" : "alert"} style={{ ...small, marginTop: 4, color: igrfMsg.ok ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{igrfMsg.text}</div>}{/* #2563 */}
                </>) }] : []),
                { key: "fit", label: tr("Fit"), question: tr("How far do you trust each reading?"), body: (<>
                <div style={row} title={tr("How far you trust each reading: too small chases noise, too large smooths real bodies away.")}><span style={lbl}>{tr("Uncertainty floor")}</span><NumberInput allowEmpty min={0} value={unc.floor} onChange={(v) => setUnc((p) => ({ ...p, floor: (v == null ? "" : String(v)) }))} style={inp} /> {M?.unit || ""}</div>
                {/* TASKS.csv #775 — what SimPEG's own tutorials use, as a hint only */}
                {(() => { const h = floorHint; return h ? <div style={{ ...small, marginTop: -2, marginBottom: 4 }}>{tr("A floor of 2% of the largest anomaly: about {v} {unit} here.", { v: short(h), unit: M.unit })}{!unc.floor && <>{" "}<button className="gs-btn gs-btn--sm" onClick={() => setUnc((p) => ({ ...p, floor: String(+short(h)) }))}>{tr("Use it")}</button></> /* #4253 (8): the suggestion fills the box when asked, as the core cell's does */}</div> : null; })()}
                <div style={row}><span style={lbl}>{tr("+ percent of value")}</span><NumberInput allowEmpty min={0} value={unc.percent} onChange={(v) => setUnc((p) => ({ ...p, percent: (v == null ? "" : String(v)) }))} style={inp} /> %</div>
                <div style={row} title={tr("Cell size in the core of the model. Around half the station spacing is usual; smaller cells cost memory (data x cells).")}>
                  <span style={lbl}>{tr("Core cell")}</span><NumberInput allowEmpty min={1} value={mesh.coreCell} onChange={(v) => setMesh((p) => ({ ...p, coreCell: (v == null ? "" : String(v)) }))} style={inp} /> m
                  {coreHint && !mesh.coreCell && <button className="gs-btn gs-btn--sm" onClick={() => { setMesh((p) => ({ ...p, coreCell: String(coreHint.cell) })); if (coreHint.lineSpacing && !(num(thin) > 0)) setThin(String(coreHint.cell)); }}>{coreHint.lineSpacing ? tr("≈ quarter line spacing") : tr("≈ half spacing")}</button>}
                </div>
                {coreHint?.lineSpacing && !mesh.coreCell && <div style={{ ...small, marginTop: -2, marginBottom: 4 }}>{tr("Readings {s} m apart on lines {l} m apart: the core cell follows the lines ({c} m, a quarter of their spacing) and readings are thinned to it.", { s: spacing.toFixed(spacing < 10 ? 1 : 0), l: Math.round(coreHint.lineSpacing), c: coreHint.cell })}</div>}{/* #1590 */}
                <div style={row} title={tr("How deep below the stations the model extends. Potential-field data lose resolution quickly with depth.")}><span style={lbl}>{tr("Model depth")}</span><NumberInput allowEmpty min={1} value={mesh.depth} onChange={(v) => setMesh((p) => ({ ...p, depth: (v == null ? "" : String(v)) }))} style={inp} /> m</div>
              {rows.length > 0 && ( // TASKS.csv #1589
                <div style={{ ...small, marginTop: 6 }}>
                  {terrain
                    ? (covered && <span style={{ color: covered.outside > 0.1 * covered.total ? "var(--color-warn-text)" : "var(--color-text-secondary)" }}>{covered.outside === 0 ? tr("The terrain covers every station.") : tr("{n} of {total} stations are outside the terrain and would be left out.", { n: covered.outside.toLocaleString(), total: covered.total.toLocaleString() }) /* #2247; #4104: 'every' only when none is outside, and the plan's own count */}</span>)
                    : <span style={{ color: "var(--color-warn-text)" }}>{tr("No terrain yet: an inversion needs one to know which cells are underground.")}</span>}
                  {lowTerrain && !ownGroundShown && <div><button className="gs-btn gs-btn--block" style={{ marginTop: 4, marginBottom: 0 }} onClick={groundFromStations}>{tr("Ground from the stations' own elevations…")}</button></div>}
                  {runGround && runGround.survey === activeSurvey && ( /* #2638 */
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                      {projectTerrain && <button className="gs-btn gs-btn--sm" onClick={() => { setRunGround(null); setGroundNote(null); }}>{tr("Use the project's terrain instead")}</button>}
                      <button className="gs-btn gs-btn--sm" onClick={groundToProject}>{tr("Make it the project's terrain…")}</button>
                    </div>
                  )}
                  {groundNote && <div style={{ marginTop: 4 }}>{groundNote}</div>}
                </div>
              )}
              <button className="gs-btn gs-btn--block" style={{ marginTop: 8, marginBottom: 4 }} onClick={() => doPlan("inversion")} disabled={planBusy || running || methodClash}><Gauge size={14} /> {planBusy ? tr("Estimating…") : tr("Estimate size and memory")}</button>
              {plan && (
                <div style={{ ...small, marginBottom: 6 }} aria-live="polite">
                  {tr("{nData} stations × {v}{nActiveEst} underground cells", { nData: plan.nData.toLocaleString(), v: plan.octree ? "" : "≈ ", nActiveEst: plan.nActiveEst.toLocaleString() })}{" "}
                  {plan.octree
                    ? <>{tr("(adaptive mesh, cells {v} m; a uniform mesh would need ≈ {tensorActiveEst} — {v2}× more memory).", { v: plan.octree.cellSizes.map((h) => `${h}`).join(" / "), tensorActiveEst: plan.octree.tensorActiveEst.toLocaleString(), v2: (plan.octree.tensorActiveEst / Math.max(1, plan.nActiveEst)).toFixed(1) })}{" "}</>
                    : <>{tr("({meshShape} mesh).", { meshShape: plan.meshShape.join(" × ") })}{" "}</>}
                  {plan.kind === "inversion"
                    ? <>{tr("Matrix {v} of {v2} allowed; peak memory ≈ {v3}, ≈ {v4} s to build it, then a few seconds per iteration." /* #5862 */, { v: formatBytes(plan.sensitivityBytes), v2: formatBytes(plan.ramCapBytes), v3: formatBytes(plan.peakRamEstimateBytes), v4: Math.max(1, Math.round(plan.buildSecondsEstimate)) })}</>
                    : <>{tr("Forward only — no matrix is stored.")}</>}{" "}
                  {plan.ok ? tr("OK to run.") : ""}
                  {plan.clearance && <div style={{ marginTop: 3 }}>{tr("Sensor clearance above the terrain: median {median} m, 5th percentile {p5} m, lowest {min} m ({n} stations). A steady offset from the survey height means different vertical datums.", { median: plan.clearance.median.toFixed(1), p5: plan.clearance.p5.toFixed(1), min: plan.clearance.min.toFixed(1), n: plan.clearance.n.toLocaleString() })}</div>}
                  {plan.notes?.map((n) => <div key={n} style={{ marginTop: 3 }}>⚠ {n}</div>)}
                </div>
              )}
                </>) },
              ]}
              needsMetres action={{ label: tr("Invert"), onClick: runInversion, disabled: running || planBusy || !!invertBlocked, title: invertBlocked || undefined, icon: <Play size={14} /> }}
              result={lastResult && !running ? { key: lastResult, body: (<>
                {lastResult.result.kind === "forward" ? <StepNumbers rows={[{ label: tr("Forward runs"), value: String((lastResult.result.runs || []).length) }, { label: tr("Stations"), value: lastResult.prepared.stations.length.toLocaleString() }]} />
                  : <StepNumbers rows={[
                    fitOf ? { label: tr("Fit"), value: tr("{x}× the target", { x: fitOf.chi.toFixed(2) }), level: fitOf.level === "ok" ? undefined : fitOf.level === "under" ? "high" : "some", title: fitOf.shown } : null,
                    { label: tr("Iterations"), value: String(lastResult.result.iterations ?? "—") },
                    { label: tr("Stations"), value: lastResult.prepared.stations.length.toLocaleString() },
                  ]} />}
                <InResultArea slot={resultSlot}><FitView last={lastResult} method={method} mapSize={resultSlot ? 260 : 78} /></InResultArea>
              </>) } : null}
              fineTune={<>{!forwardRun && runNotes}<AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="inversion" changes={changedOf([["Mesh", `${mesh.type}|${mesh.octree?.fine}|${mesh.octree?.fine2}`, "tensor|4|4"], ["Remove base level", baseLevel, usualBase], ...(method === "mag" ? [["Magnetization", magModel, "scalar"]] : []), ["Model style", regStyle, "smooth"], ["Drillholes", !!dh.on, false], ["Max iterations", adv.maxIter, 15], ["Smoothness x/y/z", `${adv.lx}|${adv.ly}|${adv.lz}`, "1|1|1"], ["Bounds (optional)", `${bounds.lower}|${bounds.upper}`, "|"], ["Hide cells below support", Number(adv.supportCutoff), 0.005]])}>
                {/* TASKS.csv #324 — adaptive (octree) mesh */}
                <div style={row} title={tr("Uniform: every cell at core size. Octree: fine cells near the surface only, 4-6× less memory; exports as a cell list and OcTree files.")}>
                  <span style={lbl}>{tr("Mesh")}</span>
                  <select value={mesh.type} onChange={(e) => setMesh((p) => ({ ...p, type: e.target.value }))} style={{ ...inp, width: "auto", flex: 1, minWidth: 0, maxWidth: "100%" /* #4251 - the control takes the rest of the row and clips its text, as the survey card's selects do */ }} aria-label={tr("Inversion mesh")}>
                    <option value="tensor">{tr("Uniform (tensor)")}</option>
                    <option value="octree">{tr("Adaptive (octree) — less memory")}</option>
                  </select>
                </div>
                {/* TASKS.csv #324 follow-up — the octree's shape; the plan shows the resulting cells and memory */}
                {mesh.type === "octree" && (
                  <div style={row} title={tr("Layers of core cells under the survey, then 2× cells, then no coarser than the chosen size. More fine layers: more surface detail and memory.")}>
                    <span style={lbl}>{tr("Octree layers")}</span>
                    <NumberInput allowEmpty min={1} max={16} value={mesh.octree.fine} onChange={(v) => setMesh((p) => ({ ...p, octree: { ...p.octree, fine: (v == null ? "" : String(v)) } }))} style={{ ...inp, width: 40 }} aria-label={tr("Layers of the core cell")} /> ×1,
                    <NumberInput allowEmpty min={0} max={16} value={mesh.octree.fine2} onChange={(v) => setMesh((p) => ({ ...p, octree: { ...p.octree, fine2: (v == null ? "" : String(v)) } }))} style={{ ...inp, width: 40 }} aria-label={tr("Then layers of 2x the core cell")} />{" "}{tr("×2, then ≤")}<select value={mesh.octree.maxFactor} onChange={(e) => setMesh((p) => ({ ...p, octree: { ...p.octree, maxFactor: e.target.value } }))} style={{ ...inp, width: "auto" }} aria-label={tr("Coarsest cell inside the model")}>
                      {["1", "2", "4", "8"].map((f) => <option key={f} value={f}>×{f}</option>)}
                    </select>
                  </div>
                )}
                <div style={row} title={tr("Removes the arbitrary base level of levelled TMI and Bouguer gravity, which the inversion would fit with false edge material. Stored with the model.")}>
                  <span style={lbl}>{tr("Remove base level")}</span>
                  <select value={baseLevel} onChange={(e) => setBaseLevel(e.target.value)} style={{ ...inp, width: "auto", flex: 1, minWidth: 0, maxWidth: "100%" /* #4251 - the control takes the rest of the row and clips its text, as the survey card's selects do */ }} aria-label={tr("Base level removed before inverting")}>
                    <option value="mean">{tr("Mean of the data")}</option>
                    <option value="plane">{tr("Best-fit plane (regional tilt)")}</option>
                    <option value="none">{tr("None (data already levelled)")}</option>
                    {method === "mag" && <option value="igrf">{tr("Subtract the IGRF field (computed above), then the mean")}</option>}{/* #1591 */}
                  </select>
                </div>
                {/* TASKS.csv #770 — induced only, or a vector inversion when remanence is possible */}
                {method === "mag" && (
                  <div style={row} title={tr("Induced: solves for susceptibility (fast). Remanence possible: solves for magnetization amplitude and direction, for pyrrhotite- or magnetite-bearing rock; about 3× the memory, 5-30× the time.")}>
                    <span style={lbl}>{tr("Magnetization")}</span>
                    <select value={magModel} onChange={(e) => setMagModel(e.target.value)} style={{ ...inp, width: "auto", flex: 1, minWidth: 0, maxWidth: "100%" /* #4251 - the control takes the rest of the row and clips its text, as the survey card's selects do */ }} aria-label={tr("Magnetization")}>
                      <option value="scalar">{tr("Induced (susceptibility)")}</option>
                      <option value="vector">{tr("Remanence possible (vector, slower)")}</option>
                    </select>
                  </div>
                )}
                {/* TASKS.csv #769 — smooth (L2) or compact (sparse norms) */}
                {!(method === "mag" && magModel === "vector") && <div style={row} title={tr("Smooth: bodies blurred, too deep, too weak. Compact: tighter, nearer the true depth, may overshoot, slower. Both fit equally: trust what they agree on.")}>
                  <span style={lbl}>{tr("Model style")}</span>
                  <select value={regStyle} onChange={(e) => setRegStyle(e.target.value)} style={{ ...inp, width: "auto", flex: 1, minWidth: 0, maxWidth: "100%" /* #4251 - the control takes the rest of the row and clips its text, as the survey card's selects do */ }} aria-label={tr("Model style")}>
                    <option value="smooth">{tr("Smooth (L2)")}</option>
                    <option value="compact">{tr("Compact (sparse norms, slower)")}</option>
                  </select>
                </div>}
                {/* TASKS.csv #323 — drillhole logs as constraints */}
                <label style={{ ...row, cursor: "pointer" }} title={tr("Holds each model cell a drillhole passes through close to what the hole logged. Cells no hole touches are inverted as before.")}>
                  <input type="checkbox" checked={dh.on} onChange={(e) => setDh((p) => ({ ...p, on: e.target.checked }))} />{tr("Constrain with drillhole {v} logs ({dhRows} rows)", { v: method === "grav" ? tr("specific gravity") : tr("susceptibility"), dhRows: dhRows.length.toLocaleString() })}</label>
                {dh.on && dhSources.length > 0 && ( /* TASKS.csv #2950 — which log: the built-in layer or a custom log layer */
                  <div style={row}><span style={lbl}>{tr("Log")}</span>
                    <select value={dhSource?.key || ""} onChange={(e) => setDh((p) => ({ ...p, [`source_${method}`]: e.target.value }))} style={{ ...inp, width: "auto", maxWidth: 220 }} aria-label={tr("Log that constrains the inversion")}>
                      {!dhSource && <option value="">{tr("Choose…")}</option>}
                      {dhSources.map((s) => <option key={s.key} value={s.key}>{s.builtIn ? tr(s.label) : s.label} ({s.n.toLocaleString()})</option>)}
                    </select>
                  </div>
                )}
                {dh.on && <>
                  {method === "mag" && (
                    <div style={row}><span style={lbl}>{tr("Log units")}</span>
                      <select value={dh.units} onChange={(e) => setDh((p) => ({ ...p, units: e.target.value }))} style={{ ...inp, width: "auto" }} aria-label={tr("Susceptibility log units")}>
                        <option value="">{tr("Choose…")}</option>
                        {Object.entries(SUSC_UNITS).map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}
                      </select>
                    </div>
                  )}
                  {method === "mag" && suscSaid && <div style={{ ...small, marginTop: 2 }}>{tr("The log's own rows say {said} ({field}): {unit}.", { said: suscSaid.said, field: suscSaid.field, unit: SUSC_UNITS[suscSaid.unit].label })}</div>}{/* #2668 */}
                  {method === "mag" && suscHint && ( // #1435 — what the readings say about their unit, and a log no rock could have
                    <div style={{ ...small, marginTop: 2 }}>
                      {tr("The log reads {lo} to {hi}, median {med}: most likely {unit}.", { lo: +suscHint.min.toPrecision(3), hi: +suscHint.max.toPrecision(3), med: +suscHint.median.toPrecision(3), unit: SUSC_UNITS[suscHint.likely].label })}
                      {SUSC_UNITS[dh.units] && suscHint.max * SUSC_UNITS[dh.units].factor > PHYSICAL_MAX_SI && (
                        <div style={{ color: "var(--color-danger-icon-strong)" }}>{tr("In {unit} the log reaches {v} SI, more than any rock (about {max} SI): check the unit.", { unit: SUSC_UNITS[dh.units].label, v: +(suscHint.max * SUSC_UNITS[dh.units].factor).toPrecision(3), max: PHYSICAL_MAX_SI })}</div>
                      )}
                      {/* TASKS.csv #1713 — what goes into the constraint as read */}
                      {suscHint.negative && <div style={{ color: "var(--color-warn-text)" }}>{tr("{n} reading(s) below 0 (down to {min}): instrument noise or drift, not rock. They constrain their cells as read unless removed from the log.", { n: suscHint.negative.n.toLocaleString(), min: +suscHint.negative.min.toPrecision(3) })}</div>}
                      {suscHint.extreme && <div style={{ color: "var(--color-warn-text)" }}>{tr("{n} reading(s) are more than {x} times the median (up to {max}): check them before they constrain their cells.", { n: suscHint.extreme.n.toLocaleString(), x: EXTREME_X, max: +suscHint.extreme.max.toPrecision(3) })}</div>}
                    </div>
                  )}
                  {method === "grav" && (
                    <div style={row} title={tr("The logged SG minus this is the density contrast the inversion models.")}><span style={lbl}>{tr("Background density")}</span><NumberInput allowEmpty step={0.01} value={dh.background} onChange={(v) => setDh((p) => ({ ...p, background: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Background density")} />{" "}{tr("g/cc")}</div>
                  )}
                  <div style={row} title={tr("How far a cell a hole crosses may depart from the log: 0 = exactly; larger allows for a log sampling only part of the cell.")}><span style={lbl}>{tr("Allowed departure ±")}</span><NumberInput allowEmpty min={0} step={method === "grav" ? 0.01 : 0.001} value={dh.tolerance} onChange={(v) => setDh((p) => ({ ...p, tolerance: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Allowed departure from the logs")} /> {method === "grav" ? "g/cc" : "SI"}</div>
                </>}
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setAdv((p) => ({ ...p, open: !p.open }))} aria-expanded={adv.open} style={{ ...row, cursor: "pointer" }}>
                  {adv.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{" "}{tr("Advanced")}</div>
                {adv.open && <>
                  {/* TASKS.csv #971 — the vector inversion runs fixed stages and ignores these three; compact runs at least 60 */}
                  {method === "mag" && magModel === "vector"
                    ? <div style={{ ...small, marginBottom: 4 }}>{tr("Vector inversion: fixed 10 + 20 iterations, default smoothness and amplitude bounds of 0 to 10; the iteration, smoothness and bounds settings don't apply.")}</div>
                    : <>
                    <div style={row}><span style={lbl}>{tr("Max iterations")}</span><NumberInput allowEmpty min={1} max={40} value={adv.maxIter} onChange={(v) => setAdv((p) => ({ ...p, maxIter: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Max iterations")} /></div>
                    <div style={row} title={tr("Relative smoothness length along x (east), y (north), z (up). Larger along one axis = smoother (more elongated) that way.")}><span style={lbl}>{tr("Smoothness x/y/z")}</span>
                      {["lx", "ly", "lz"].map((k) => <NumberInput allowEmpty key={k} min={0.1} step={0.5} value={adv[k]} onChange={(v) => setAdv((p) => ({ ...p, [k]: (v == null ? "" : String(v)) }))} style={{ ...inp, width: 44 }} aria-label={tr("Smoothness {v}", { v: k.slice(1) })} />)}
                    </div>
                    <div style={row}><span style={lbl}>{tr("Bounds (optional)")}</span><NumberInput allowEmpty placeholder={tr("lower")} value={bounds.lower} onChange={(v) => setBounds((p) => ({ ...p, lower: (v == null ? "" : String(v)) }))} style={{ ...inp, width: 60 }} aria-label={tr("Lower bound")} /><NumberInput allowEmpty placeholder={tr("upper")} value={bounds.upper} onChange={(v) => setBounds((p) => ({ ...p, upper: (v == null ? "" : String(v)) }))} style={{ ...inp, width: 60 }} aria-label={tr("Upper bound")} /></div>
                      {regStyle === "compact" && <div style={{ ...small, marginBottom: 4 }}>{tr("Compact runs at least 60 iterations whatever is entered above: the sparse re-weighting needs its own after the smooth stage.")}</div>}
                    </>}
                  <div style={row} title={tr("Hides cells the data barely see; their values reflect the regularization. Display only.")}><span style={lbl}>{tr("Hide cells below support")}</span><NumberInput allowEmpty min={0} max={1} step={0.01} value={adv.supportCutoff} onChange={(v) => setAdv((p) => ({ ...p, supportCutoff: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Hide cells below support")} /></div>
                </>}
              </AdvancedFold></>} />
            );
          })()}
          {(forwardRun || !stepsShown) && runNotes}
          {engine?.available && (
            <MoreFold summary={tr("Forward models…")} data-more-forward="" open={!allRows.length}>{/* a body, a geology model, a planned grid: open in a project with no survey (the planned grid is the way in there) */}
              {/* TASKS.csv #1710 — the planned grid the forward models below can run on instead of a survey */}
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setPlanned((p) => (p.open ? { ...p, open: false } : { ...p, open: true, ...fitPlannedSpacing(plannedExtent, p) }))} /* #2969 — opened on the default spacing, a spacing its cap accepts */ aria-expanded={!!planned.open} style={{ ...row, cursor: "pointer", marginTop: 8, color: "var(--color-text)" }}>
                {planned.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{" "}{tr("Forward model on a planned grid")}</div>
              {planned.open && (
                <div style={{ marginLeft: 6, marginTop: 4 }}>
                  <label style={{ ...row, cursor: "pointer" }}><input type="checkbox" checked={!!planned.on} onChange={(e) => { setPlanned((p) => ({ ...p, on: e.target.checked })); setPlan(null); }} /> <span style={{ fontSize: "var(--font-size-sm)" }}>{tr("Use a planned station grid instead of a survey")}</span></label>
                  <div style={small}>{tr("Survey design: the body or geology model below is forward-modelled at these stations, {h} m above the ground{v}. Blank extent: the collars' box, padded.", { h: planned.height, v: terrain ? tr(" (the terrain)") : tr(" (the collars' mean elevation; load a terrain for real ground)") })}</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                    {["xmin", "ymin", "xmax", "ymax"].map((k) => <label key={k} style={{ ...small, display: "flex", alignItems: "center", gap: 4 }}>{k === "xmin" ? tr("E from") : k === "xmax" ? tr("E to") : k === "ymin" ? tr("N from") : tr("N to")}<NumberInput allowEmpty value={planned[k]} placeholder={plannedExtent ? String(plannedExtent[k]) : ""} onChange={(v) => setPlanned((p) => ({ ...p, [k]: (v == null ? "" : String(v)) }))} aria-label={k} style={{ ...numInput, width: 90 }} /></label>)}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                    <label style={{ ...small, display: "flex", alignItems: "center", gap: 4 }}>{tr("Line spacing (m)")}<NumberInput allowEmpty min={1} value={planned.line} onChange={(v) => setPlanned((p) => ({ ...p, line: (v == null ? "" : String(v)) }))} aria-label={tr("Line spacing (m)")} style={{ ...numInput, width: 64 }} /></label>
                    <label style={{ ...small, display: "flex", alignItems: "center", gap: 4 }}>{tr("Station spacing (m)")}<NumberInput allowEmpty min={1} value={planned.station} onChange={(v) => setPlanned((p) => ({ ...p, station: (v == null ? "" : String(v)) }))} aria-label={tr("Station spacing (m)")} style={{ ...numInput, width: 64 }} /></label>
                    <label style={{ ...small, display: "flex", alignItems: "center", gap: 4 }}>{tr("Lines")}<select value={planned.dir} onChange={(e) => setPlanned((p) => ({ ...p, dir: e.target.value }))} aria-label={tr("Line direction")} style={numInput}><option value="NS">{tr("north–south")}</option><option value="EW">{tr("east–west")}</option></select></label>
                    <label style={{ ...small, display: "flex", alignItems: "center", gap: 4 }}>{tr("Sensor height (m)")}<NumberInput allowEmpty min={0} value={planned.height} onChange={(v) => setPlanned((p) => ({ ...p, height: (v == null ? "" : String(v)) }))} aria-label={tr("Planned sensor height (m)")} style={{ ...numInput, width: 56 }} /></label>
                  </div>
                  <div style={{ ...small, marginTop: 4 }}>{plannedGrid.stats ? tr("{n} stations on {lines} line(s) ({dir}), {per} per line{v}.", { n: plannedGrid.stats.n.toLocaleString(), lines: plannedGrid.stats.lines, dir: plannedGrid.stats.dir === "NS" ? tr("north–south") : tr("east–west"), per: plannedGrid.stats.perLine, v: plannedGrid.stats.capped ? tr(" — capped at {cap}; widen the spacings", { cap: (20000).toLocaleString() }) : "" }) : tr("Two collars, or a typed extent, are needed to lay out a grid.")}</div>
                </div>
              )}
              {rows.length > 0 && (<>
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setPlate((p) => ({ ...p, open: !p.open }))} aria-expanded={plate.open} style={{ ...row, cursor: "pointer", marginTop: 8, color: "var(--color-text)" }}>
                {plate.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{" "}{tr("Test a body (forward model)")}</div>
              {plate.open && (
                <div style={{ paddingLeft: 4 }}>
                  <div style={small}>{tr("A rectangular plate with a {v} contrast. Uses steps 1{v2} and the mesh settings; no uncertainty or inversion.", { v: M ? String(M.property).replace(/^density contrast/, "density") /* #2563 — 'a density contrast (g/cc) contrast' */ : tr("property"), v2: method === "mag" ? "–2" : "" })}</div>
                  {[["cx", tr("Centre easting")], ["cy", tr("Centre northing")], ["cz", tr("Centre elevation")], ["dipDirection", tr("Dip direction (°)")], ["dip", tr("Dip (°)")], ["strikeLength", tr("Strike length (m)")], ["dipExtent", tr("Down-dip extent (m)")], ["thickness", tr("Thickness (m)")], ["contrast", M ? M.contrastLabel : tr("Contrast")]].map(([k, l]) => (
                    // TASKS.csv #4136 — a <label> row: its visible text names the input (they had no accessible name, and were typed into by position)
                    <label key={k} style={row} data-plate-field={k}><span style={lbl}>{l}</span><NumberInput allowEmpty value={plate[k]} onChange={(v) => setPlate((p) => ({ ...p, [k]: (v == null ? "" : String(v)) }))} style={inp} /></label>
                  ))}
                  {(surfaceStructures || []).length > 0 && <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} onClick={nearestOrientation}>{tr("Use nearest outcrop measurements for dip")}</button>}
                  <label style={{ ...row, cursor: "pointer" }} title={tr("Runs the same plate at dips 10°-90° and shows the misfit for each. A flat curve means these data cannot tell the dip.")}><input type="checkbox" checked={plate.sweep} onChange={(e) => setPlate((p) => ({ ...p, sweep: e.target.checked }))} />{" "}{tr("Dip sweep (10°–90°)")}</label>
                  <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} onClick={runForward} disabled={running || planBusy || !!metresBlock()}><Activity size={14} />{" "}{tr("Forward model")}</button>
                </div>
              )}
              {/* TASKS.csv #760 — test a geology model against the survey */}
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setGeo((g) => ({ ...g, open: !g.open }))} aria-expanded={geo.open} style={{ ...row, cursor: "pointer", marginTop: 8, color: "var(--color-text)" }}>
                {geo.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{" "}{tr("Test a geology model (forward model)")}</div>
              {geo.open && (
                <div style={{ paddingLeft: 4 }}>
                  <div style={small}>{tr("Gives each block-model unit a {v} and computes its {v2} response at these stations, to compare with the data. Uses steps 1{v3} and the mesh; no inversion.", { v: method === "grav" ? tr("density") : tr("susceptibility"), v2: M ? M.unit : "", v3: method === "mag" ? "–2" : "" })}</div>
                  {!M ? <div style={small}>{tr("Choose magnetics or gravity first.")}</div> : !geoModels.length ? (
                    <div style={small}>{tr("No block model has unit cells yet. In 3D Modelling, run a geology model and use Add as block model.")}</div>
                  ) : (<>
                    <div style={row}><span style={lbl}>{tr("Model")}</span>
                      <select value={geoModel?.id || ""} onChange={(e) => setGeo((g) => ({ ...g, modelId: e.target.value, props: {} }))} style={{ ...inp, width: "auto", maxWidth: 220 }} aria-label={tr("Geology block model")}>
                        {geoModels.length > 1 && <option value="">{tr("Choose…")}</option>}
                        {geoModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                    </div>
                    {geoModel && (<>
                      {geoUnits.map((u) => {
                        const h = geoMedians?.by?.[u.value];
                        return (
                          <div key={u.value} style={row} title={tr("{cells} cells", { cells: u.cells.toLocaleString() })}>
                            <span style={lbl}>{u.label}</span>
                            <NumberInput allowEmpty value={geo.props[u.value] ?? ""} onChange={(v) => setGeo((g) => ({ ...g, props: { ...g.props, [u.value]: (v == null ? "" : String(v)) } }))} style={inp} aria-label={`${u.label} ${method === "grav" ? tr("density (g/cm³)") : tr("susceptibility (SI)")}`} />
                            <span style={small}>{h ? tr("logs: {v} ({n})", { v: +h.median.toPrecision(3), n: h.n }) : ""}</span>
                          </div>
                        );
                      })}
                      <div style={row}><span style={lbl}>{tr("Background")}</span><NumberInput allowEmpty value={geo.background} onChange={(v) => setGeo((g) => ({ ...g, background: (v == null ? "" : String(v)) }))} style={inp} aria-label={tr("Background value")} /><span style={small}>{method === "grav" ? "g/cm³" : "SI"}</span></div>
                      <div style={small}>{method === "grav"
                        ? tr("Densities in g/cm³; background: rock around the model, often the Bouguer density. Sediments 1.9–2.4, felsic 2.5–2.7, mafic 2.8–3.0, massive sulphide 3.5–4.5.")
                        : tr("Susceptibilities in SI; the background is the rock around the model. Typical: sediments under 0.001, felsic 0.001–0.01, mafic 0.01–0.1. Remanence is not modelled.")}</div>
                      {geoMedians?.needUnits && <div style={small}>{tr("A susceptibility log is loaded: choose its units under the drillhole constraints in the inversion settings to see each unit's median here.")}</div>}
                      {geoMedians?.by && Object.keys(geoMedians.by).length > 0 && (
                        <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} onClick={() => setGeo((g) => ({ ...g, props: { ...g.props, ...Object.fromEntries(Object.entries(geoMedians.by).map(([k, v]) => [k, String(+v.median.toPrecision(3))])) } }))} title={tr("Fills each unit that has log samples with their median; a median of a few samples is weak. Units without samples stay as entered.")}>{tr("Use the log medians")}</button>
                      )}
                      <button className="gs-btn gs-btn--block" style={{ marginTop: 6, marginBottom: 0 }} onClick={runGeoForward} disabled={running || planBusy || !!metresBlock()}><Activity size={14} />{" "}{tr("Forward model the geology")}</button>
                    </>)}
                  </>)}
                </div>
              )}
              {/* TASKS.csv #2640 Stage 1 — which contacts of the last geology model this survey can see (a sensitivity pass; no fit) */}
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setSfOpen((o) => !o)} aria-expanded={sfOpen} style={{ ...row, cursor: "pointer", marginTop: 8, color: "var(--color-text)" }}>
                {sfOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{" "}{tr("Which contacts can this survey see?")}</div>
              {sfOpen && (
                <React.Suspense fallback={<div style={small}>{tr("Loading…")}</div>}>
                  <StructFitPanel method={method} unit={M?.unit || ""} keptScope={keptScope} prepareForward={() => prepare("structfit")} unc={unc} setUnc={setUnc} field={field} ui={{ small, inp, row, lbl }} />
                </React.Suspense>
              )}
              </>)}
            </MoreFold>
          )}
        </div>
      )}
    </>
  );
}

// ---------- "did it fit?" view ----------
function FitView({ last, method, mapSize = 78 }) {
  const { setLayers, updateGeophysSurvey } = useStore(); // TASKS.csv #1710 — the predicted anomaly as a survey
  const [addedPlanned, setAddedPlanned] = useState(false);
  const { result, prepared, verdict, geo } = last;
  const unit = METHODS[result.method]?.unit || "";
  const st = prepared.stations, obs = result.observedUsed || prepared.observed; // #368 — after base-level removal
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  if (result.kind === "forward") {
    const runs = result.runs || [];
    return (
      <div style={{ marginTop: 10 }}>
        <div style={{ color: "var(--color-text)", fontSize: "var(--font-size-sm)" }}>{result.body === "model" ? tr("Geology model against the data") : tr("Forward model result")}</div>
        {result.body === "model" && runs[0] && <GeoModelFit run={runs[0]} rmsObserved={result.rmsObserved} geo={geo} unit={unit} />}
        {last.meta?.plannedGrid && runs.length === 1 && (() => { // TASKS.csv #1710 — no observed values: the prediction is the answer
          const pred = forwardMapValues(obs, runs[0]).predicted, fin = pred.filter(Number.isFinite), lo = fin.length ? arrMin(fin) : NaN, hi = fin.length ? arrMax(fin) : NaN;
          const name = `${tr("Planned grid")}: ${tr("predicted")} ${method === "grav" ? "gz" : "TMI"}`;
          const add = () => { const pts = st.map((s, i) => ({ x: s[0], y: s[1], z: s[2], value: pred[i], _src: name, line: `L${Math.round(s[0])}` })); setLayers((l) => ({ ...l, geophys_pts: replaceSurveyPoints(l.geophys_pts, pts).rows })); updateGeophysSurvey(name, { method: method === "grav" ? "grav" : "mag", units: SM[method === "grav" ? "grav" : "mag"].units, predicted: true }); setAddedPlanned(true); };
          return (<div style={small}>
            {tr("Predicted anomaly over the {n} planned stations: {lo} to {hi} {unit} (peak-to-peak {pp} {unit}). Worth walking if clearly above the noise.", { n: st.length.toLocaleString(), lo: Number.isFinite(lo) ? lo.toFixed(1) : "—", hi: Number.isFinite(hi) ? hi.toFixed(1) : "—", pp: Number.isFinite(hi - lo) ? (hi - lo).toFixed(1) : "—", unit })}
            {" "}<button className="gs-btn gs-btn--sm" onClick={add} disabled={addedPlanned}>{addedPlanned ? tr("Added ✓") : tr("Add the predicted anomaly as a survey")}</button>
          </div>);
        })()}
        {!last.meta?.plannedGrid && runs.length === 1 && result.body !== "model" && <div style={small}>{tr("RMS about the mean {v} {unit}; after the plate and a base level of {v2} {unit}: {v3} {unit} ({plateCells} cells). Nearer zero: this body explains more.", { v: result.rmsObserved?.toFixed(2), unit, v2: runs[0].baseLevel?.toFixed(2), v3: runs[0].rmsResidual?.toFixed(2), plateCells: runs[0].plateCells })}</div>}
        {runs.length > 1 && <DipSweep runs={runs} unit={unit} />}
        {/* TASKS.csv #367 — say how faithfully the mesh holds the plate (fractional cells keep its volume). */}
        {runs[0]?.thinnerThanCell && <div style={small}>{tr("The plate is thinner than a mesh cell: partly filled cells carry it ({v}% of its volume{v2}).", { v: Math.round((runs[0].volumeRatio || 0) * 100), v2: runs.length > 1 ? `, ${runs[0].dip}°` : "" })}</div>}
        {result.body !== "model" && runs.some((r) => r.volumeRatio != null && r.volumeRatio < 0.9) && <div role="alert" style={{ ...small, color: "var(--color-danger-fg)" }}>{tr("At some dips part of the plate is above ground or outside the mesh ({v}% modelled at worst): the response of a smaller body.", { v: Math.round(arrMin(runs.map((r) => r.volumeRatio ?? 1)) * 100) })}</div>}
        {runs.length === 1 && <PointMaps stations={st} observed={obs} predicted={forwardMapValues(obs, runs[0]).predicted} unit={unit} size={mapSize} predictedOnly={!!last.meta?.plannedGrid} />}
        {runs.length === 1 && !last.meta?.plannedGrid && Number.isFinite(runs[0].baseLevel) && <div style={small}>{tr("The predicted map includes the base level ({baseLevel} {unit}); the RMS above is of the residual map.", { baseLevel: runs[0].baseLevel.toFixed(2), unit })}</div>}
      </div>
    );
  }
  const std = result.standardDeviation;
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ color: "var(--color-text)", fontSize: "var(--font-size-sm)" }}>{tr("Did it fit?")}</div>
      <div role="status" style={{ ...small, color: verdict.level === "ok" ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{verdict.shown ?? verdict.text}</div>
      <MisfitChart history={result.history} target={result.target} />
      {result.baseLevelRemoved && result.baseLevelRemoved.mode !== "none" && (
        <div style={small}>{tr("Removed before inverting and from the maps below: {v}. Bounds applied: {v2}.", { v: result.baseLevelRemoved.mode === "mean" ? tr("the data mean, {constant} {unit}", { constant: result.baseLevelRemoved.constant.toFixed(2), unit }) : tr("a best-fit plane ({constant} {unit} at the survey centre, {v} / {v2} {unit} per km east / north)", { constant: (result.baseLevelRemoved.atStationsCentre ?? result.baseLevelRemoved.constant).toFixed(2), unit, v: (result.baseLevelRemoved.perMetreX * 1000).toFixed(2), v2: (result.baseLevelRemoved.perMetreY * 1000).toFixed(2) }), v2: result.boundsApplied ? `${result.boundsApplied.lower ?? tr("none")} to ${result.boundsApplied.upper ?? tr("none")}` : "—" })}</div>
      )}
      <PointMaps stations={st} observed={obs} predicted={result.predicted} std={std} unit={unit} size={mapSize} />
      {result.constraintsApplied && (
        <div style={small}>{tr("Drillhole constraints: {cells} cell(s) held within ±{tolerance} of the logs ({pointsUsed} of {points} samples used{v}{v2}{v3}).", { cells: result.constraintsApplied.cells, tolerance: result.constraintsApplied.tolerance, pointsUsed: result.constraintsApplied.pointsUsed, points: result.constraintsApplied.points, v: result.constraintsApplied.inAirOrInactive ? tr(", {inAirOrInactive} above the terrain", { inAirOrInactive: result.constraintsApplied.inAirOrInactive }) : "", v2: result.constraintsApplied.outsideMesh ? tr(", {outsideMesh} outside the model", { outsideMesh: result.constraintsApplied.outsideMesh }) : "", v3: result.constraintsApplied.clippedToBounds ? tr(", {clippedToBounds} cell(s) with a logged value outside the bounds held at the bound", { clippedToBounds: result.constraintsApplied.clippedToBounds }) : "" })}</div>
      )}
      {result.direction && <div role="status" style={{ ...small, color: "var(--color-text-secondary)", marginTop: 6 }}>{remanenceText(result.direction, prepared.meta?.convergence) ?? tr("Directions disagree: no mean direction.") /* #5493 */}</div>}
      <div style={{ ...small, marginTop: 6 }}>{tr("Added to Voxel / block models as \"{property}\". {v}; cells the data barely see are hidden. No volume or tonnage is computed from it.", { property: resultToVoxelModel({ ...result, cells: { value: [], x: [], y: [], z: [], dx: [], dy: [], dz: [], support: [] } }, { surveyName: "" }).property, v: result.magModel === "vector" ? tr("It is one vector model of many that fit these data — amplitude in each cell, with its own direction; depth is weakly resolved") : result.style === "compact" ? tr("One compact model of many that fit: it assumes a few sharp-edged bodies, tighter than the smooth model, and peaks can overshoot; compare the two") : tr("It is one smooth model of many that fit these data — amplitudes are underestimated and bodies smeared with depth") })}</div>
    </div>
  );
}

// TASKS.csv #760 — how far a geology model explains the data: share of the anomaly left over, correlation, what was entered
function GeoModelFit({ run, rmsObserved, geo, unit }) {
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
  const left = rmsObserved > 0 && Number.isFinite(run.rmsResidual) ? run.rmsResidual / rmsObserved : null;
  return (
    <>
      <div role="status" style={{ ...small, color: "var(--color-text-secondary)" }}>{tr("RMS about the mean {v} {unit}; after the model and a base level of {v2} {unit}: {v3} {unit}{v4}{v5}.{v6} A good fit does not prove the model; a poor one disproves it.", { v: rmsObserved?.toFixed(2), unit, v2: run.baseLevel?.toFixed(2), v3: run.rmsResidual?.toFixed(2), v4: left != null ? tr(" ({v}% of it)", { v: Math.round(100 * left) }) : "", v5: Number.isFinite(run.correlation) ? tr("; correlation between the data and the model's response {correlation}", { correlation: run.correlation.toFixed(2) }) : "", v6: left != null && (left < 0.5 ? tr(" The model explains most of the anomaly with these properties.") : left < 0.9 ? tr(" The model explains part of the anomaly.") : left <= 1.02 ? tr(" The model explains almost none of the anomaly.") : tr(" The fit is WORSE than with no model: its anomaly is in the wrong place or far too strong.")) })}</div>
      {geo && <div style={small}>{tr("{modelName}: {v}; background {background}. {cells} mesh cells carry the model.", { modelName: geo.modelName, v: geo.units.map((u) => tr("{unit} {value} (contrast {contrast})", { unit: u.label, value: u.value, contrast: (u.contrast >= 0 ? "+" : "") + +u.contrast.toPrecision(3) })).join(", "), background: geo.background, cells: run.modelCells.toLocaleString() })}</div>}
      {run.sampled && <div role="status" style={small}>{tr("Too many blocks to lay exactly: sampled, so approximate.") /* #5492 */}</div>}
      {Object.entries(modelLostShares(run)).map(([cause, v]) => (
        <div key={cause} role="alert" style={{ ...small, color: "var(--color-danger-fg)" }}>{cause === "aboveGround" ? tr("{v}% of the contrast is above the terrain, left out.", { v }) : cause === "outside" ? tr("{v}% of the contrast is outside the mesh: deepen the model.", { v }) : tr("{v}% of the contrast is in overlapping or very thin blocks.", { v })}</div>
      ))}
    </>
  );
}

function MisfitChart({ history, target }) {
  if (!history?.length) return null;
  const W = 250, H = 90, P = 26;
  const vals = history.map((h) => h.phi_d).concat(target);
  const lo = Math.log10(arrMin(vals)) - 0.1, hi = Math.log10(arrMax(vals)) + 0.1;
  const x = (i) => P + ((W - P - 6) * i) / Math.max(1, history.length - 1);
  const y = (v) => 6 + (H - 20) * (1 - (Math.log10(v) - lo) / (hi - lo || 1));
  const path = history.map((h, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(h.phi_d).toFixed(1)}`).join(" ");
  return (
    <svg width={W} height={H} role="img" aria-label={tr("Data misfit by iteration, from {phi_d} to {phi_d2}; target {target}", { phi_d: history[0].phi_d.toFixed(0), phi_d2: history[history.length - 1].phi_d.toFixed(0), target: target.toFixed(0) })} style={{ display: "block", marginTop: 6 }}>
      <line x1={P} x2={W - 6} y1={y(target)} y2={y(target)} stroke="var(--color-text-muted)" strokeDasharray="4 3" />
      <text x={W - 8} y={y(target) - 3} textAnchor="end" style={{ fontSize: "var(--font-size-xs)", fill: "var(--color-text-muted)" }}>{tr("target")}</text>
      <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} />
      {history.map((h, i) => <circle key={i} cx={x(i)} cy={y(h.phi_d)} r={2.2} fill="var(--color-accent)" />)}
      <text x={2} y={12} style={{ fontSize: "var(--font-size-xs)", fill: "var(--color-text-muted)" }}>{tr("misfit (log)")}</text>
      <text x={W - 6} y={H - 2} textAnchor="end" style={{ fontSize: "var(--font-size-xs)", fill: "var(--color-text-muted)" }}>{tr("iteration {n}", { n: history.length })}</text>
    </svg>
  );
}

function DipSweep({ runs, unit }) {
  const W = 250, H = 90, P = 30;
  const r = runs.map((q) => q.rmsResidual);
  const lo = arrMin(r), hi = arrMax(r);
  const best = runs[r.indexOf(lo)];
  const spread = hi > 0 ? (hi - lo) / hi : 0;
  const x = (i) => P + ((W - P - 6) * i) / Math.max(1, runs.length - 1);
  const y = (v) => 6 + (H - 22) * (1 - (v - lo) / (hi - lo || 1));
  return (
    <>
      <svg width={W} height={H} role="img" aria-label={tr("Residual RMS by dip; lowest {lo} {unit} at {dip} degrees", { lo: lo.toFixed(2), unit, dip: best.dip })} style={{ display: "block", marginTop: 6 }}>
        <path d={runs.map((q, i) => `${i ? "L" : "M"}${x(i)},${y(q.rmsResidual)}`).join(" ")} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} />
        {runs.map((q, i) => <g key={i}><circle cx={x(i)} cy={y(q.rmsResidual)} r={2.2} fill="var(--color-accent)" /><text x={x(i)} y={H - 3} textAnchor="middle" style={{ fontSize: 10, fill: "var(--color-text-muted)" }}>{q.dip}°</text></g>)}
      </svg>
      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Best fit at {dip}° (residual RMS {lo} {unit}, after removing a best-fit base level of {v} {unit}). {v2}", { dip: best.dip, lo: lo.toFixed(2), unit, v: best.baseLevel?.toFixed(1), v2: spread < 0.05 ? tr("The curve is almost flat: these data cannot tell this body's dip.") : tr("Residual varies {v}% across dips.", { v: (spread * 100).toFixed(0) }) })}
      </div>
    </>
  );
}

// Observed / predicted share one colour scale; residual is normalised by the uncertainty and diverging,
// fixed at +-3 (visual-design review). Stations are drawn as dots, never gridded, so gaps stay visible.
function PointMaps({ stations, observed, predicted, std, unit, size = 78, predictedOnly = false }) { // predictedOnly: TASKS.csv #1710 — a planned grid has no observed values
  const refs = [useRef(null), useRef(null), useRef(null)];
  const resid = useMemo(() => observed.map((o, i) => (std ? (o - predicted[i]) / std[i] : o - predicted[i])), [observed, predicted, std]);
  const rScale = useMemo(() => residualScale(resid, !!std), [resid, std]); // #537 — ±3σ, or ±P98 |residual| in data units
  useEffect(() => {
    const xs = stations.map((p) => p[0]), ys = stations.map((p) => p[1]);
    const x0 = arrMin(xs), x1 = arrMax(xs), y0 = arrMin(ys), y1 = arrMax(ys);
    const S = size, pad = 4;
    const sc = Math.min((S - 2 * pad) / (x1 - x0 || 1), (S - 2 * pad) / (y1 - y0 || 1));
    const lo = predictedOnly ? arrMin(predicted) : Math.min(arrMin(observed), arrMin(predicted)), hi = predictedOnly ? arrMax(predicted) : Math.max(arrMax(observed), arrMax(predicted));
    const seq = sequentialStops(lo, hi, 9).map((s) => s.color);
    const div = divergingStops(3, 9).map((s) => s.color);
    const seqC = (v) => seq[Math.max(0, Math.min(8, Math.round(((v - lo) / (hi - lo || 1)) * 8)))];
    const divC = (v) => div[Math.max(0, Math.min(8, Math.round(((v + rScale) / (2 * rScale)) * 8)))];
    [[observed, seqC], [predicted, seqC], [resid, divC]].forEach(([vals, col], k) => {
      const c = refs[k].current;
      if (!c) return;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, S, S);
      const r = Math.max(1, Math.min(3, 200 / Math.sqrt(stations.length))) * Math.sqrt(S / 78);
      stations.forEach((p, i) => { ctx.fillStyle = col(vals[i]); ctx.beginPath(); ctx.arc(pad + (p[0] - x0) * sc, S - pad - (p[1] - y0) * sc, r, 0, Math.PI * 2); ctx.fill(); });
    });
  }, [stations, observed, predicted, resid, rScale, size, predictedOnly]); // #537 — std (via resid) was missing
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
      {[[tr("Observed"), `${arrMin(observed).toFixed(1)}–${arrMax(observed).toFixed(1)} ${unit}`], [tr("Predicted"), `${arrMin(predicted).toFixed(1)}–${arrMax(predicted).toFixed(1)} ${unit}`], [std ? tr("Residual / σ") : tr("Residual"), std ? tr("RMS {v}, ±3 scale", { v: rms(resid).toFixed(2) }) : tr("RMS {v} {unit}, ±{rScale} scale", { v: rms(resid).toFixed(2), unit, rScale: rScale.toPrecision(2) })]].map(([t, cap], k) => predictedOnly && k !== 1 ? null : (
        <figure key={t} style={{ margin: 0, textAlign: "center" }}>
          <canvas ref={refs[k]} width={size} height={size} role="img" aria-label={tr("{t} map: {cap}", { t, cap })} style={{ border: "1px solid var(--color-border)", borderRadius: 4, background: "var(--color-bg)" }} />
          <figcaption style={small}>{t}<br />{cap}</figcaption>
        </figure>
      ))}
    </div>
  );
}
