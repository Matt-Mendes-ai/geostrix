// TASKS.csv #851 — the evidence overlay pane of Targeting mode: evidence layers (value rasters, distance to map-layer
// features, surface geochemistry) on one grid, fuzzy memberships and an operator, optional known occurrences for
// weights of evidence and a prediction-area plot; the score goes on the map as a raster drape (with its values, so
// the Raster module exports it as GeoTIFF, #854). Maths and the caveats in lib/evidence.js.
import { createRecipeWriter } from "../lib/evidenceRecipe.js";
import { placeDepth, chooseDepth, savedChoices, cardId, originOf } from "../lib/evidenceDepth.js"; // TASKS.csv #6006
import DepthLine, { depthText } from "./EvidenceOverlayDepth.jsx"; // TASKS.csv #6006
import React, { useEffect, useMemo, useRef, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3749 — g/t for a precious metal stored in ppm, in the labels
import { collarAttrChoices } from "../lib/holeFilter.js"; import { collarsWithPick } from "../lib/holePick.js"; // TASKS.csv #2577; collarsWithPick: #2960
import { Calculator, ChevronDown, ChevronRight, Download, Layers, Map as MapIcon, Plus, Trash2 } from "./icons.js";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { useStore } from "../lib/store.jsx";
import { useLeadCommodity } from "../lib/useLeadCommodity.js"; // TASKS.csv #4297 (9) — the occurrences open on the lead commodity
import { pickDefaultReachM, drilledSiteSpacing, occurrenceHoles /* #2964 */, notEvidenceCode, CODE_MIN_ROWS /* #3346 */, surveyColumns /* #3421 */ } from "../lib/evidenceSources.js"; // TASKS.csv #1179; #1451; drilledSiteSpacing: #2949
import { drilledCollars } from "../lib/collarStatus.js"; // TASKS.csv #2097
import { mainClusters } from "../lib/dataClusters.js"; // TASKS.csv #1449 / #1450
import { quantileSorted } from "../lib/arrayStats.js"; // TASKS.csv #1281
import { defaultEvidenceEnds, gradeEndsFromSamples, topScoreShare, rampIsLog /* #2975 */ } from "../lib/evidenceEnds.js"; // TASKS.csv #1565; gradeEndsFromSamples: #2099; topScoreShare: #2448
import { topCells, flatScore /* #6008 */, holesInCells /* #2964 */ } from "../lib/evidence.js"; // TASKS.csv #1456
import EndInOreList from "./EndInOreList.jsx"; // TASKS.csv #2965 — holes that stopped in ore
import AdvancedFold from "./AdvancedFold.jsx";
import StepPane from "./StepPane.jsx"; // TASKS.csv #4070 part 3
import { StepBox, UnitBox, PictureChoice, Squares, PanelFigures } from "./tileParts.jsx"; // TASKS.csv #5779 (Matt, 2026-12-26: "as drawn"): style A, one column
import PlaceRows, { DetailsIcon, PlanButton, SpreadIcon } from "./TargetRows.jsx";
import { evidenceNeedsLook, tiedPlaces, weightBars } from "../lib/targetingRows.js";
import { pointOnTrace } from "../lib/desurvey.js"; // TASKS.csv #2964 — each training sample's place, for the hole counts
import { evidenceCoverage, LOW_COVERAGE, scoreBlockers, repeatedEvidence, repeatCounts } from "../lib/evidence.js"; // TASKS.csv #2252; repeatedEvidence: #5961
import { drilledTrainingMask, evidenceGrid, evidenceExtent, rasterEvidence, distanceEvidence, pointEvidence, sampleValues, indexRecipe, indexReport, indexNote, membership, fuzzyCombine, FUZZY_OPERATORS, trainingCells, trainingCoverage, bestCutoff, MIN_SIDE, posterior, predictionArea, scoreImage, scoreTop /* #1731 */, rocAuc, kdeEvidence /* #2001 */, isOverlayOutput, coveringLayers } from "../lib/evidence.js"; // coveringLayers: #1563
import { cachedEvidence, evidenceDeps, gridSignature } from "../lib/evidenceCache.js"; // TASKS.csv #1457, #1560
import { traceSpacing, effectiveSpacing } from "../lib/traceSpacing.js"; // TASKS.csv #3820
import { DRILL_REACH_M, surveyNames, surveyPoints, surveyCloud, reachFromSpacing, reachFromNeighbours, voxelColumnEvidence, voxelColumnRL /* #3822 */, voxelZRange, holeTraces, holeGradePoints, assaysOfHoles, gradeCardReads /* #2577 */, structureCodes, structureParts, drilledParts /* #1456 */, scoreRasterPlacement /* #2447 */, elementsWithValues, numericLayerFields, UNCERTAINTY_FIELD, codeLikeField /* #2260 */, depthTestedPoints /* #2643 */, gtRef, parseGtRef, holeIntervalPoints /* #2653 */, filterSources, groupSources /* #2654 */, siblingCodedFields, siblingRef, parseSiblingRef, siblingRows /* #2655 */, unloggedHoles, occurrenceSymbol /* #2656 */, gtlRef, parseGtlRef, logIntervals /* #2781 */, layerFieldPoints, zoneParts, levelSet, codedFields, foldedCodes, zoneHolePoints, codedRef, parseCodedRef, codedRowsOf /* #2453 */, codesOf /* #2102 */ } from "../lib/evidenceSources.js"; // numericLayerFields, layerFieldPoints, zoneCodes, zoneParts: TASKS.csv #1728 // TASKS.csv #1154; elementsWithValues: #1723
const LEVEL_KINDS = new Set(["grade", "pxrf", "numeric", "zone", "pick", "voxel"]); // TASKS.csv #2326 — the cards a Level filters (and a 3D survey: #3333, levelKind below)
import { categoricalModels } from "../lib/geologyForward.js";
import { PATHFINDER_PRESETS } from "../lib/anomalyMap.js";
import { valueIn } from "../lib/geochem.js";
import { excludeQAQC, isPxrfRow } from "../lib/qaqc.js"; // isPxrfRow: TASKS.csv #1723
import { f32ToB64 } from "../lib/inversion.js";
import { gridToGeoTIFF, saveGeoTIFF } from "../lib/gridExport.js";
import { fontSizes } from "../lib/theme.js";
import { pBtn as sidebarBtn, smallSel } from "../lib/sidebarStyles.js"; // TASKS.csv #997
import { inEnglish, t as tr } from "../lib/i18n.js";
import { valueUnit } from "../lib/blockModelExport.js"; // TASKS.csv #6001
import { groundCounted } from "../lib/unmeasuredText.js"; // TASKS.csv #5863
import { blocksCounted } from "../lib/viewer/geomath.js"; // TASKS.csv #5863
import { computeBestIntercepts } from "../lib/geochem.js"; // TASKS.csv #2653 — Best intercepts' rules
import { holeTotals } from "../lib/accumulation.js"; // TASKS.csv #2653 — #2419's per-hole totals
import { LAYER_META, roleForLithology } from "../lib/layers.js"; // TASKS.csv #1728; roleForLithology: #3346
import { assayedSpans, assayedTraceParts } from "../lib/assayedTraces.js"; // TASKS.csv #3345
const CODED_LAYERS = ["litho", "alt", "vein", "breccia", "weath", "formation", "mnlgy", "structzone", "litho_gc", "alt_gc"]; // TASKS.csv #1455 — the coded logs offered as "distance to"
import { SURVEY_METHODS } from "../lib/geophysSurveys.js"; // TASKS.csv #1209
import { modelListName } from "../lib/modelListName.js"; // TASKS.csv #1839

const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : Math.abs(v) >= 10 ? v.toFixed(1) : Math.abs(v) >= 0.1 || v === 0 ? v.toFixed(d) : v.toPrecision(2)); // a small cutoff keeps its digits, not "-0.00"
const numText = (v) => (Number.isFinite(v) ? String(+v.toPrecision(3)) : ""); // what a number input can hold
let nextId = 1;
let evSeq = 0; // numbers each result, for the Result step (#4070)
// TASKS.csv #3436 / #3438 — the Level in words: its RL band and / or its depth-below-collar band
const rnd = (v) => (v != null ? Math.round(v).toLocaleString() : "…");
const levelBandText = (level) => [level.zMin != null || level.zMax != null ? tr("RL {a} to {b} m", { a: rnd(level.zMin), b: rnd(level.zMax) }) : "", level.dMin != null || level.dMax != null ? tr("{a} to {b} m below the collar", { a: rnd(level.dMin), b: rnd(level.dMax) }) : ""].filter(Boolean).join(", ");
// TASKS.csv #2706 (#2585 (5)) — the last result outlives the pane: a hand-over to Planned holes closed it and the score was gone on return,
// though the cards came back (the recipe, #1003). Kept with the recipe it was computed from, the grid and the data it read; given back only
// when all are the same on reopening (else Compute again, as before).
let keptResult = null;
const DRILL_KINDS = new Set(["grade", "pxrf", "pick", "numeric", "zone"]); // TASKS.csv #1458 — evidence projected up from the holes

import { SOLID_SURFACE_TYPES } from "../lib/viewer/modelHelpers.js"; // TASKS.csv #1567
import { solidFootprintEvidence } from "../lib/evidence.js"; // TASKS.csv #1567
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { acrossLabel, across, acrossFilled, mapUnit } from "../lib/metreUnits.js"; // TASKS.csv #5340, #5592
const circularText = () => tr("Circular: the same samples are evidence and occurrences, so the weights will flatter the evidence."); // TASKS.csv #5288 — one string, said where it is shown
export default function EvidenceOverlayPane({ onClose, onPlanTo = null, solids = [], solidMesh = null, checkedHoleIds = null }) { // onPlanTo: #1456; solids, solidMesh: #1567; checkedHoleIds: #3344
  const { rasters = [], mapLayers = [], surfaceSamples = [], surfaceElements = [], terrain, collars = [], survey = [], assays = [], assayElements = [], layers: projectLayers, customLayers = [], voxelModels = [], project, addRaster, freeRasterName, updateRaster, updateVoxelModel, evidenceOverlay, setEvidenceOverlay, geophysSurveys = {} } = useStore();
  const lead = useLeadCommodity();
  const units = useMemo(() => Object.fromEntries(surfaceElements.map((e) => [e.symbol, e.unit])), [surfaceElements]);
  const assayUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);
  const [layers, setLayers] = useState([]); // [{ id, kind, label, ref, shape, low, high, values }]
  // TASKS.csv #3819 — what each index card was built from (one robust z per element: not worth redoing at every render)
  const indexRefs = layers.filter((l) => l.kind === "index").map((l) => l.ref).sort().join("|");
  const indexReps = useMemo(() => Object.fromEntries(indexRefs.split("|").filter(Boolean).map((ref) => [ref, indexReport(surfaceSamples, ref, units)])), [indexRefs, surfaceSamples, units]);
  const indexNotes = Object.fromEntries(Object.entries(indexReps).map(([ref, r]) => [ref, indexNote(r, tr)]));
  // TASKS.csv #6019 — a card's name counts the elements that count (3 of 7: those with a spread), as the anomaly map's label does; the list to add from counts those assayed
  const nameOf = (l) => { const r = l.kind === "index" && indexReps[l.ref]; return r ? tr("Samples: {name} index ({k} of {n} elements)", { name: tr(r.label), k: r.used.length, n: r.all.length }) : l.label; };
  const [operator, setOperator] = useState("gamma");
  const [gamma, setGamma] = useState(0.9);
  const [floor, setFloor] = useState(0.01); // TASKS.csv #1555 — memberships run 0.01-0.99 so no single evidence vetoes a cell
  const [training, setTraining] = useState({ source: "none", layerId: "", symbol: assayElements[0]?.symbol || surfaceElements[0]?.symbol || "", min: "" });
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState(null);
  const [openEv, setOpenEv] = useState(undefined), [addOpen, setAddOpen] = useState(false), [shown, setShown] = useState("fuzzy"), [details, setDetails] = useState(false); // #5779 — openEv: the evidence whose row is open (null: none; undefined: the one that needs a look)
  const selfOpen = useRef({ id: null, n: 0 }); // #5899 — the row that opened by itself, and how many there were
  const [cover, setCover] = useState(null); // #1563 — { rasters, models } over the score just sent to the map
  const cleanAssays = useMemo(() => excludeQAQC(assays), [assays]); // TASKS.csv #933: standards and blanks are not grades; #1673: nor pXRF
  // TASKS.csv #1723 (review #1645, Copley) — pXRF readings are screening numbers, not assays: two 0 m readings of 5,700 ppm Cu made two
  // barren collars Cu targets as strong as the mineralization. Lab grades only in "grade along the holes" and the occurrences;
  // pXRF offered apart, labelled, for whoever wants it; an element with no lab value is not a grade source.
  const pxrfAssays = useMemo(() => (assays || []).filter(isPxrfRow), [assays]);
  const labElements = useMemo(() => elementsWithValues(cleanAssays, assayElements, assayUnits), [cleanAssays, assayElements, assayUnits]);
  const pxrfElements = useMemo(() => elementsWithValues(pxrfAssays, assayElements, assayUnits), [pxrfAssays, assayElements, assayUnits]);
  // TASKS.csv #1830 (review #1646, Kodiak) — the overlay's own outputs (score / posterior sent to the map) are neither evidence nor
  // extent: offered as a source the score could be fed back into itself, and its half-cell-wider box grew the grid by a column,
  // which cleared the result on screen and re-sampled every layer (2.09 s)
  const valueRasters = useMemo(() => rasters.filter((r) => r.grid && !isOverlayOutput(r)), [rasters]);
  const pointLayers = useMemo(() => mapLayers.filter((l) => l.geomType === "point" && l.features?.length), [mapLayers]);

  const geophysPts = projectLayers?.geophys_pts, structurePicks = projectLayers?.structure;
  const traces = useMemo(() => holeTraces(drilledCollars(collars).collars, survey, project?.desurveyMethod), [collars, survey, project?.desurveyMethod]);
  // TASKS.csv #2644 — a drillhole card's default Reach from the drilling: twice the typical drill-site spacing (as sample and survey cards
  // take theirs from their own spacing), 50-1,000 m; the fixed 250 m when the spacing is unknown (ten spacings on a 25 m grid)
  const [gridArea, setGridArea] = useState("all"); // "all" | "samples" | "drilling" | "model" (#1834) | "box" | "checked" | "holes:<field = value>" (declared here for #3432)
  // TASKS.csv #3432 (from #3348) — with a holes Area (the checked holes, a collar field's value) the site spacing, the cards' default Reach and the
  // grid's wording come from THOSE holes, not the whole project's (a 25 m infill block among 400 m regional holes took the regional spacing)
  const areaHoleIds = useMemo(() => {
    if (gridArea === "checked") return checkedHoleIds && checkedHoleIds.size ? checkedHoleIds : null;
    if (gridArea.startsWith("holes:")) { const ids = new Set(collarsWithPick(collars, gridArea.slice(6)).map((c) => c.hole_id)); return ids.size ? ids : null; }
    return null;
  }, [gridArea, checkedHoleIds, collars]);
  const spacingCollars = useMemo(() => (areaHoleIds ? collars.filter((c) => areaHoleIds.has(c.hole_id)) : collars), [areaHoleIds, collars]);
  const siteSpacing = useMemo(() => drilledSiteSpacing(spacingCollars), [spacingCollars]); // #2949 — grid-hashed, kept per collars array; #3432 — of the holes Area when there is one
  // TASKS.csv #3820 — the reach follows the smaller of the collar sites' spacing and the holes' own where they are (fans from shared pads); a holes Area is measured against every hole
  const holeSpacing = useMemo(() => traceSpacing(traces, { ids: areaHoleIds ? [...areaHoleIds] : null })?.medianM ?? null, [traces, areaHoleIds]);
  const reachSpacing = effectiveSpacing(siteSpacing, holeSpacing);
  const drillReach = reachSpacing > 0 ? Math.round(Math.min(1000, Math.max(50, 2 * reachSpacing))) : DRILL_REACH_M; // drilledCollars: #2097 — a proposed collar is not drilled ground
  // TASKS.csv #1727 (review #1645, Copley) — the grid around the drilling grows with the largest reach a drillhole evidence was given
  // (a 1,000 m reach ran into the edge of a box that ended 250 m past the outer holes), and a drill-only overlay says what it ranks
  const drillPad = useMemo(() => Math.max(drillReach /* #2644 */, ...layers.filter((l) => l.kind === "grade" || l.kind === "pxrf").map((l) => Number(l.reach) || 0)), [layers, drillReach]);
  // TASKS.csv #1458 — the elevation range the drillhole evidence is projected from (the desurveyed traces)
  const drillZ = useMemo(() => { let a = Infinity, b = -Infinity; for (const t of traces.values()) for (const p of t) { if (p.z < a) a = p.z; if (p.z > b) b = p.z; } return a <= b ? [a, b] : null; }, [traces]);
  const drillOnly = layers.length > 0 && layers.every((l) => l.kind === "grade" || l.kind === "pxrf" || l.kind === "pick" || l.kind === "numeric" || l.kind === "zone");
  // TASKS.csv #1728 — numeric downhole layers and numeric custom-layer fields along the holes; logged interval zones as distances
  const numericLayerSources = useMemo(() => {
    if (!traces.size) return [];
    const out = [];
    for (const [key, meta] of Object.entries(LAYER_META)) {
      if (!meta.numeric || key === "geophys_pts" || !projectLayers?.[key]?.length) continue;
      if (numericLayerFields(projectLayers[key]).includes("value")) out.push({ key: `num:${key}:value`, label: tr("Drillholes: {name} along the holes", { name: tr(meta.label) }), kind: "numeric", ref: `${key}:value`, name: tr(meta.label) /* #2781 */ });
    }
    for (const cl of customLayers) for (const s of siblingCodedFields(cl.rows)) for (const code of s.codes) out.push({ key: `num${siblingRef(cl.id, s.field, s.by, code)}`, label: tr("Drillholes: {layer} {field} where {by} = {code} along the holes", { layer: cl.name, field: s.field, by: s.by, code }), kind: "numeric", ref: siblingRef(cl.id, s.field, s.by, code) }); // #2655
    for (const cl of customLayers) for (const f of numericLayerFields(cl.rows).filter((x) => !UNCERTAINTY_FIELD.test(x) /* #2260 — TSA_Error is no evidence */)) out.push({ key: `num:custom:${cl.id}:${f}`, name: `${cl.name} ${f}` /* #2781 */, label: tr("Drillholes: {layer} {field} along the holes", { layer: cl.name, field: f }), kind: "numeric", ref: `custom:${cl.id}:${f}` });
    return out;
  }, [traces, projectLayers, customLayers]);
  // TASKS.csv #1455 (review #1352, Silvertip) — every coded log as "distance to" evidence (codes logged at least 3 times), and a
  // mineralization code's percent along the holes
  // TASKS.csv #2453 / #2583 (reviews #2325 WA uranium, #2486 WA lithium) — every coded FIELD of a log (a lithology row's strat and oxidation)
  // and of a custom layer (Rock2, a stratigraphic unit, a TSA mineral), codes folded by case ('p' with 'P'); and per hole, the metres logged
  // with a code, the depth to its top and the elevation of its base, the evidence a flat stratabound target is explored with
  // TASKS.csv #3345 — the drilled holes' assayed parts, for the distance-to-drilling card's choice; worked out on first use
  const assayedMemo = useMemo(() => ({ v: null }), [traces, cleanAssays]); // a fresh slot whenever the holes or the assays change
  const assayedHoles = () => assayedMemo.v || (assayedMemo.v = assayedTraceParts(traces, assayedSpans(cleanAssays)));
  const codeCards = (out, l, name, rows, builtIn) => {
    const interval = rows.some((r) => Number.isFinite(Number(r.from)) && Number.isFinite(Number(r.to)));
    for (const field of codedFields(rows)) {
      const what = field === "value" ? name : `${name} ${field}`;
      for (const c of foldedCodes(rows, traces, { min: CODE_MIN_ROWS, field })) { // min: #3346 (it was 3)
        if (notEvidenceCode(c.label, roleForLithology) || c.variants.some((v) => notEvidenceCode(v, roleForLithology))) continue; // #3346 — not recorded, not a code
        const fold = c.variants.length > 1;
        if (builtIn && field === "value" && !fold) out.push({ key: `zone:${l}:${c.label}`, label: tr("Distance to logged {layer}: {code}", { layer: name, code: c.label }), kind: "zone", ref: `${l}:${c.label}` }); // the old card, as saved
        else { const ref = codedRef({ l, f: field, c: fold ? c.key : c.label, fold }); out.push({ key: `zone${ref}`, label: tr("Distance to logged {layer}: {code}", { layer: what, code: c.label }), kind: "zone", ref }); }
        if (!interval) continue;
        const v = { layer: what, code: c.label };
        for (const [how, label] of [["thick", tr("Drillholes: metres of logged {layer}: {code} in each hole", v)], ["top", tr("Drillholes: depth to the top of logged {layer}: {code}", v)], ["baseZ", tr("Drillholes: elevation of the base of logged {layer}: {code}", v)]]) {
          const ref = codedRef({ l, f: field, c: fold ? c.key : c.label, fold, how });
          out.push({ key: `num${ref}`, label, kind: "numeric", ref });
        }
      }
    }
  };
  const codedSources = useMemo(() => {
    if (!traces.size) return [];
    const out = [];
    for (const key of CODED_LAYERS) {
      const rows = projectLayers?.[key]; if (!rows?.length) continue;
      const name = tr(LAYER_META[key]?.label || key);
      codeCards(out, key, name, rows, true); // #2453 / #2583
      if (key === "mnlgy") {
        const pct = new Map();
        for (const r of rows) { const code = String(r.value ?? "").trim(); if (code && codesOf(r).length === 1 && codesOf(r)[0] === code && typeof r.extra === "number" && Number.isFinite(r.extra)) pct.set(code, (pct.get(code) || 0) + 1); } // #2102 — one mineral per row, no 'Unknown'
        [...pct].filter(([, n]) => n >= 5).map(([c]) => c).sort().forEach((code) => out.push({ key: `num:coded:mnlgy:${code}:extra`, label: tr("Drillholes: {code} % along the holes", { code }), kind: "numeric", ref: `coded:mnlgy:${code}:extra` }));
      }
    }
    for (const cl of customLayers || []) if (cl.rows?.length) codeCards(out, `custom:${cl.id}`, cl.name, cl.rows, false); // #2453 — a custom coded layer
    return out;
  }, [traces, projectLayers, customLayers]);
  // #2453 — a per-hole measure of a code (its ref parsed), else the rows' numeric field
  const numericPointsOf = (ref, lv) => {
    if (ref === "depth:assays") return depthTestedPoints(cleanAssays, traces); // #2643 — every hole's deepest sample, whatever the level
    const gl = parseGtlRef(ref); // #2781 — a numeric log's per-hole GT / metres
    if (gl) { const { rows, field } = numericRowsOf(gl.ref); return holeIntervalPoints(logIntervals(rows, field), "v", "ppm", { v: "ppm" }, traces, { how: gl.how, cutoff: gl.cutoff, computeBestIntercepts, holeTotals }); }
    const gtz = parseGtRef(ref); // #2653 — per hole: GT or metres at or above the card's cut-off
    if (gtz) return holeIntervalPoints(cleanAssays, gtz.symbol, assayUnits[gtz.symbol] || "ppm", assayUnits, traces, { how: gtz.how, cutoff: gtz.cutoff, computeBestIntercepts, holeTotals });
    const z = parseCodedRef(ref);
    if (z) return zoneHolePoints(codedRowsOf(z.l, projectLayers, customLayers), z.c, traces, z.how, { field: z.f, fold: !!z.fold, level: lv });
    const { rows, field } = numericRowsOf(ref); return layerFieldPoints(rows, field, traces, undefined, lv);
  };
  const numericRowsOf = (ref) => {
    const sw = parseSiblingRef(ref); if (sw) { const cl = customLayers.find((c) => String(c.id) === sw.id); return { rows: siblingRows(cl?.rows, sw), field: sw.f }; } // #2655
    const m = /^custom:(.+):([^:]+)$/.exec(ref); if (m) { const cl = customLayers.find((c) => String(c.id) === m[1]); return { rows: cl?.rows || [], field: m[2] }; }
    const c = /^coded:([^:]+):(.+):([^:]+)$/.exec(ref); if (c) return { rows: (projectLayers?.[c[1]] || []).filter((r) => String(r.value ?? "").trim() === c[2]), field: c[3] }; // #1455 — one code's rows
    const [key, field] = ref.split(":"); return { rows: projectLayers?.[key] || [], field };
  };
  // TASKS.csv #1450 — surface samples far from the rest (Silvertip's 5 rocks 45 km south) do not size the grid or a reach
  const sampleCore = useMemo(() => { const { keep, dropped } = mainClusters(surfaceSamples); return { samples: surfaceSamples.filter((_, i) => keep[i]), dropped }; }, [surfaceSamples]);
  const media = useMemo(() => { const m = new Map(); sampleCore.samples.forEach((s) => m.set(s.medium || "", (m.get(s.medium || "") || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k); }, [sampleCore]);
  // TASKS.csv #1450 (review #1352, Silvertip) — the area and cell size are the geologist's: "all" sources (as before), the surface samples,
  // the drilling, or a typed box; the cell is typed or automatic (the longest side / 500). With a terrain and "all", the terrain's grid.
  // (gridArea is declared with siteSpacing above: TASKS.csv #3432)
  const [gridCell, setGridCell] = useState(""); // "" = automatic
  const [gridBox, setGridBox] = useState(["", "", "", ""]);
  // TASKS.csv #2978 (1) — Area 'a box (typed)' with its fields empty (or West not below East) asks for the box, not for terrain
  const boxNotTyped = gridArea === "box" && !(gridBox.every((v) => v !== "" && Number.isFinite(Number(v))) && Number(gridBox[0]) < Number(gridBox[2]) && Number(gridBox[1]) < Number(gridBox[3]));
  const noGridText = () => (boxNotTyped ? tr("Type the box's West, South, East and North (West below East, South below North) to make the grid.") : tr("No grid yet: load terrain, a raster, a map layer or samples first."));
  const extents = useMemo(() => {
    const mk = () => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; return { grow: (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); }, box: () => (x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null) }; };
    const all = mk(), smp = mk(), drl = mk(), mdl = mk(); // mdl: #1834 — the block models' footprint (Kodiak: the 2 x 2 km IP block inside a 19 x 31 km soil program)
    valueRasters.forEach((r) => { const g = r.grid; all.grow(g.x0 - g.dx / 2, g.yTop - g.ny * g.dy + g.dy / 2, g.x0 + g.nx * g.dx - g.dx / 2, g.yTop + g.dy / 2); });
    mapLayers.forEach((l) => { if (l.bbox) all.grow(...l.bbox); });
    sampleCore.samples.forEach((s) => { if (Number.isFinite(s.x) && Number.isFinite(s.y)) { all.grow(s.x - 200, s.y - 200, s.x + 200, s.y + 200); smp.grow(s.x - 200, s.y - 200, s.x + 200, s.y + 200); } });
    // TASKS.csv #1154 — a project of holes, surveys or block models has an extent too
    for (const t of traces.values()) for (const p of t) { all.grow(p.x - drillPad, p.y - drillPad, p.x + drillPad, p.y + drillPad); drl.grow(p.x - drillPad, p.y - drillPad, p.x + drillPad, p.y + drillPad); } // drillPad: #1727
    (geophysPts || []).forEach((r) => { if (Number.isFinite(r.x) && Number.isFinite(r.y)) all.grow(r.x, r.y, r.x, r.y); });
    voxelModels.forEach((m) => (m.cells || []).forEach((c) => { if (Number.isFinite(c.x) && Number.isFinite(c.y)) { all.grow(c.x - c.dx / 2, c.y - c.dy / 2, c.x + c.dx / 2, c.y + c.dy / 2); mdl.grow(c.x - c.dx / 2, c.y - c.dy / 2, c.x + c.dx / 2, c.y + c.dy / 2); } }));
    return { all: all.box(), samples: smp.box(), drilling: drl.box(), model: mdl.box() };
  }, [valueRasters, mapLayers, sampleCore, traces, geophysPts, voxelModels, drillPad]);
  // TASKS.csv #3344 (review #3195, Galore Creek) — 'the drilling' is the box of every hole (29 x 15 km on Galore Creek): the central zone could
  // only be scored by typing four coordinates. An Area can also be the holes the geologist is working on: the ones checked in the Holes list,
  // or the holes where a collar field has a value (the cards' own Holes pick, #2960). The box of their traces, padded as 'the drilling' is.
  const nChecked = checkedHoleIds && collars.length ? collars.filter((c) => checkedHoleIds.has(c.hole_id)).length : 0;
  const holeArea = useMemo(() => {
    let ids = null;
    if (gridArea === "checked") ids = checkedHoleIds;
    else if (gridArea.startsWith("holes:")) ids = new Set(collarsWithPick(collars, gridArea.slice(6)).map((c) => c.hole_id));
    if (!ids) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [h, t] of traces) { if (!ids.has(h)) continue; for (const p of t) { x0 = Math.min(x0, p.x - drillPad); y0 = Math.min(y0, p.y - drillPad); x1 = Math.max(x1, p.x + drillPad); y1 = Math.max(y1, p.y + drillPad); } }
    return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
  }, [gridArea, checkedHoleIds, collars, traces, drillPad]);
  const cellTyped = Number(gridCell) > 0 ? Number(gridCell) : null;
  // TASKS.csv #2326 (review #2174, WA gold) — a Level (RL from / to) for every hole-based card and the block columns without their own band
  const [levelText, setLevelText] = useState(["", "", "", ""]); // [RL from, RL to, depth from, depth to]; the depth band: TASKS.csv #3438
  // TASKS.csv #2575 (review #2486, WA lithium) — every keystroke in the Level re-read every hole-based card (18.8 s of frozen window for one
  // Level with seven cards on 2,248 holes): the typed text is a draft, applied on Enter, on leaving the field, or after 600 ms without typing
  const [levelApplied, setLevelApplied] = useState(["", "", "", ""]);
  const sameLevel = (a, b) => [0, 1, 2, 3].every((i) => a[i] === b[i]);
  useEffect(() => { const t = setTimeout(() => setLevelApplied((a) => (sameLevel(a, levelText) ? a : levelText)), 600); return () => clearTimeout(t); }, [levelText]);
  const setLevelAt = (i, v) => { const next = levelText.map((x, j) => (j === i ? (v == null ? "" : String(v)) : x)); setLevelText(next); setLevelApplied((a) => (sameLevel(a, next) ? a : next)); }; // TASKS.csv #3926 — NumberInput commits on blur / Enter: the typed box is applied with it
  const levelPending = !sameLevel(levelText, levelApplied);
  const [levelBusy, setLevelBusy] = useState(false);
  const level = useMemo(() => {
    const v = levelApplied.map((t) => (t === "" ? null : Number(t))).map((x) => (Number.isFinite(x) ? x : null));
    if (v[0] == null && v[1] == null && v[2] == null && v[3] == null) return null;
    const both = (a, b) => (a != null && b != null ? [Math.min(a, b), Math.max(a, b)] : [a, b]);
    const [zMin, zMax] = both(v[0], v[1]), [dMin, dMax] = both(v[2], v[3]); // dMin / dMax: metres below the collar (#3438)
    return { zMin, zMax, dMin, dMax };
  }, [levelApplied]);
  const grid = useMemo(() => {
    if (terrain && gridArea === "all" && !cellTyped) return evidenceGrid({ terrain });
    const ext = holeArea ? evidenceExtent("holes", { holes: holeArea }) : evidenceExtent(gridArea, extents, gridBox.map((v) => (v === "" ? NaN : Number(v)))); // holeArea: #3344
    return ext ? evidenceGrid({ extent: ext, cellSize: cellTyped }) : null;
  }, [terrain, gridArea, cellTyped, extents, gridBox, holeArea]);

  // evidence sources the project offers
  const baseSources = useMemo(() => {
    const out = [];
    valueRasters.forEach((r) => out.push({ key: `raster:${r.id}`, label: tr("Raster: {name}", { name: r.name }), kind: "raster", ref: r.id }));
    mapLayers.forEach((l) => out.push({ key: `dist:${l.id}`, label: tr("Distance to: {name}", { name: l.name }), kind: "distance", ref: l.id }));
    surfaceElements.forEach((e) => out.push({ key: `el:${e.symbol}`, label: tr("Samples: {sym} (robust z)", { sym: e.symbol }), kind: "element", ref: e.symbol }));
    // TASKS.csv #3819 — an index needs two of its elements: one with none in the project is not offered, and each says how many of its recipe the project has
    PATHFINDER_PRESETS.forEach((p) => { const r = indexRecipe(p.id, units); if (r.present.length >= 2) out.push({ key: `ix:${p.id}`, label: tr("Samples: {name} index ({k} of {n} elements)", { name: tr(p.label), k: r.present.length, n: r.all.length }), kind: "index", ref: p.id }); });
    // TASKS.csv #1154 — what a drilling project holds: surveys, block models, grades along the holes, logged structures
    surveyNames(geophysPts).forEach((k) => geophysSurveys[k]?.positionsOnly /* TASKS.csv #3511 — no measured value to weigh */ || out.push({ key: `geo:${k}`, label: tr("Geophysics: {name}", { name: SURVEY_METHODS[geophysSurveys[k]?.method] ? `${tr(SURVEY_METHODS[geophysSurveys[k].method].label)} — ${k}` : k }), kind: "survey", ref: k } /* #1209 */));
    const categorical = new Set(categoricalModels(voxelModels));
    voxelModels.filter((m) => m.cells?.length && !categorical.has(m)).forEach((m) => {
      out.push({ key: `vox:max:${m.id ?? m.name}`, label: tr("Block model: {name} (highest in each column)", { name: modelListName(m, voxelModels) /* #1839 */ }), kind: "voxel", ref: m.id ?? m.name, how: "max" });
      out.push({ key: `vox:min:${m.id ?? m.name}`, label: tr("Block model: {name} (lowest in each column)", { name: modelListName(m, voxelModels) /* #1839 */ }), kind: "voxel", ref: m.id ?? m.name, how: "min" });
      out.push({ key: `vox:mean:${m.id ?? m.name}`, label: tr("Block model: {name} (mean in each column)", { name: modelListName(m, voxelModels) /* #1839 */ }), kind: "voxel", ref: m.id ?? m.name, how: "mean" }); // #1831
    });
    // TASKS.csv #4297 (10) — the lead commodity's entries first: 37 elements of a 214-entry list are not found by scrolling (the search is the other way in)
    const gradeEls = lead ? [...labElements].sort((a, b) => (b.symbol === lead) - (a.symbol === lead)) : labElements;
    if (traces.size) gradeEls.forEach((e) => out.push({ key: `grade:${e.symbol}`, label: tr("Drillholes: {sym} grade along the holes", { sym: e.symbol }), kind: "grade", ref: e.symbol })); // #1723: lab assays only
    if (traces.size) gradeEls.forEach((e) => out.push({ key: `gtpick:${e.symbol}`, label: tr("Drillholes: {sym} grade × thickness or metres above a cut-off, per hole…", { sym: e.symbol }), kind: "gtpick", ref: e.symbol })); // #2653 — asks its cut-off first
    if (traces.size) pxrfElements.forEach((e) => out.push({ key: `pxrf:${e.symbol}`, label: tr("Drillholes: {sym} pXRF along the holes (screening readings, not assays)", { sym: e.symbol }), kind: "pxrf", ref: e.symbol })); // #1723
    structureCodes(structurePicks, traces).forEach((code) => out.push({ key: `pick:${code}`, label: tr("Distance to logged structure: {code}", { code }), kind: "pick", ref: code }));
    if (traces.size) out.push({ key: "drilled", label: tr("Distance to drilling (hole traces, in plan)"), kind: "drilled", ref: "traces" }); // #1456 — far from every hole = untested
    // #1567 — a modelled body (grade shell, envelope, imported isosurface): the distance in plan to its footprint
    if (solidMesh) (solids || []).filter((s) => SOLID_SURFACE_TYPES.has(s.type)).forEach((s) => out.push({ key: `solid:${s.id}`, label: tr("Distance in plan to the body: {name}", { name: s.name }), kind: "solid", ref: s.id }));
    if (traces.size && cleanAssays.length) out.push({ key: "num:depth:assays", label: tr("Drillholes: elevation of the deepest sample in each hole"), kind: "numeric", ref: "depth:assays" }); // #2643
    out.push(...numericLayerSources); // #1728
    numericLayerSources.filter((s) => s.name).forEach((s) => out.push({ key: `gtlpick:${s.ref}`, label: tr("Drillholes: {name} × thickness or metres above a cut-off, per hole…", { name: s.name }), kind: "gtpick", ref: s.ref, name: s.name })); // #2781
    out.push(...codedSources); // #1455 / #1728 — distance to a logged code, a mineral's percent
    return out;
  }, [valueRasters, mapLayers, surfaceElements, units, geophysPts, voxelModels, traces, labElements, lead, pxrfElements, structurePicks, numericLayerSources, codedSources, solids, solidMesh, cleanAssays]);
  // #1567 — rasters that are pictures (RGB, no values) cannot be evidence: said, so three geophysics maps on screen and none in the list is explained
  const pictureRasters = useMemo(() => rasters.filter((r) => !r.grid && !isOverlayOutput(r)), [rasters]);

  // #1457 — through the cache: a reopened pane, or the same layer added again, reuses values computed from the same grid and data
  // #2577 — a grade card's holes: every hole, or those whose collar field matches ('field = holes', value 'Drill_Code=RC')
  const holeAttrChoices = useMemo(() => collarAttrChoices(collars), [collars]);
  const gradeAssaysOf = (assays, opts) => (opts?.field === "holes" && opts.value ? assaysOfHoles(assays, new Set(collarsWithPick(collars, opts.value).map((c) => c.hole_id))) /* #2960 — the pick whole, spaces and all */ : assays);
  // TASKS.csv #3333 — a survey stacked in elevation (surveyCloud) is read at the Level, as the hole cards are; worked out once per survey
  const clouds = useMemo(() => new Map(), [geophysPts]); // a fresh cache whenever the surveys change
  const cloudInfo = (key) => { if (!clouds.has(key)) clouds.set(key, surveyCloud(surveyPoints(geophysPts, key))); return clouds.get(key); };
  const levelKind = (l) => LEVEL_KINDS.has(l.kind) || (l.kind === "survey" && !!cloudInfo(l.ref)?.cloud);
  const computeValues = (src, opts = {}, lv = level) => (grid ? cachedEvidence(
    `${gridSignature(grid)}|${src.kind}|${src.ref}|${src.how || ""}|${opts.field || ""}|${opts.value ?? ""}|${opts.hpick || ""}|${opts.reach || ""}|${opts.zMin ?? ""}|${opts.zMax ?? ""}|${opts.lowest ? "lo" : ""}|L${levelKind(src) ? `${lv?.zMin ?? ""}:${lv?.zMax ?? ""}:${lv?.dMin ?? ""}:${lv?.dMax ?? ""}` : ""}`, // L: #2326; levelKind: #3333; the depth band: #3438
    evidenceDeps(src, opts, { rasters, mapLayers, surfaceSamples, surfaceElements, collars, survey, desurveyMethod: project?.desurveyMethod, assays, assayElements, voxelModels, geophysPts, structurePicks, projectLayers, customLayers, solids }), // #1560: only what this source reads
    () => computeValuesNow(src, opts, lv),
  ) : null);
  const computeValuesNow = (src, opts = {}, lv = null) => {
    if (!grid) return null;
    if (src.kind === "raster") { const r = valueRasters.find((x) => x.id === src.ref); return r ? rasterEvidence(grid, r.grid) : null; }
    if (src.kind === "distance") {
      const l = mapLayers.find((x) => String(x.id) === String(src.ref)); if (!l) return null;
      const feats = opts.field ? l.features.filter((f) => String(f.attributes?.[opts.field] ?? "") === String(opts.value)) : l.features;
      return distanceEvidence(grid, feats.flatMap((f) => f.parts));
    }
    if (src.kind === "voxel") { const m = voxelModels.find((x) => (x.id ?? x.name) === src.ref); const own = opts.zMin != null || opts.zMax != null; return m ? voxelColumnEvidence(grid, m, src.how, own ? { zMin: opts.zMin, zMax: opts.zMax } : { zMin: lv?.zMin ?? null, zMax: lv?.zMax ?? null }) : null; } // #1831 — an elevation band; else the Level (#2326)
    if (src.kind === "pick") return distanceEvidence(grid, structureParts(structurePicks, src.ref, traces, lv)); // lv: #2326
    if (src.kind === "kde") return kdeEvidence(grid, trainingPoints, opts.reach || reachFromNeighbours(trainingPoints, 2)); // #2001 — bandwidth: the card's reach
    if (src.kind === "drilled") { // #1456; assayed: #3345; hpick: TASKS.csv #3439 — the card's own Holes pick (a collar field = value), as the grade cards have
      const hs = opts.hpick ? new Set(collarsWithPick(collars, opts.hpick).map((c) => c.hole_id)) : null;
      const only = (m) => (hs && m ? new Map([...m].filter(([h]) => hs.has(h))) : m);
      return distanceEvidence(grid, drilledParts(only(traces), opts.field === "assayed" && opts.value ? only(assayedHoles().traces) : null, opts.value || "all"));
    }
    if (src.kind === "solid") { const m = solidMesh?.(src.ref); return m?.vertices?.length ? solidFootprintEvidence(grid, m.vertices, m.indices) : null; } // #1567
    if (src.kind === "numeric") return pointEvidence(grid, numericPointsOf(src.ref, lv), { maxDistance: opts.reach || drillReach }); // #1728; lv: #2326; a code's per-hole measure: #2453
    if (src.kind === "zone" && parseCodedRef(src.ref)) { const z = parseCodedRef(src.ref); return distanceEvidence(grid, zoneParts(codedRowsOf(z.l, projectLayers, customLayers), z.c, traces, undefined, lv, { field: z.f, fold: !!z.fold })); } // #2453 / #2583
    if (src.kind === "zone") { const i = src.ref.indexOf(":"); return distanceEvidence(grid, zoneParts(projectLayers?.[src.ref.slice(0, i)], src.ref.slice(i + 1), traces, undefined, lv)); } // #1728 / #1455 — ref = layer:code
    if (src.kind === "survey") {
      const all = surveyPoints(geophysPts, src.ref), cloud = !!cloudInfo(src.ref)?.cloud;
      let pts = cloud && lv ? surveyPoints(geophysPts, src.ref, lv) : all; // #3333 — a 3D survey at the Level
      if (cloud && !lv && (opts.field === "column") && (opts.value === "max" || opts.value === "mean")) pts = surveyColumns(all, Math.max(grid.dx, grid.dy), opts.value); // #3421 — stated: one value per map cell
      return pointEvidence(grid, pts, { maxDistance: opts.reach || reachFromSpacing(all, 4) });
    }
    if (src.kind === "grade") return pointEvidence(grid, holeGradePoints(gradeAssaysOf(cleanAssays, opts), src.ref, assayUnits[src.ref] || "ppm", assayUnits, traces, undefined, lv, !!opts.lowest), { maxDistance: opts.reach || drillReach });
    if (src.kind === "pxrf") return pointEvidence(grid, holeGradePoints(gradeAssaysOf(pxrfAssays, opts), src.ref, assayUnits[src.ref] || "ppm", assayUnits, traces, undefined, lv, !!opts.lowest), { maxDistance: opts.reach || drillReach }); // #1723
    const all = sampleValues(surfaceSamples, src.kind === "element" ? { kind: "element", symbol: src.ref } : { kind: "index", preset: src.ref }, units);
    // #1449 — one medium at a time when the layer names one (value = medium): soils and streams are not one surface
    const pts = opts.field === "medium" ? all.filter((_, i) => (surfaceSamples[i].medium || "") === opts.value) : all;
    return pointEvidence(grid, pts, { maxDistance: opts.reach || reachOfMedium(opts.field === "medium" ? opts.value : null) });
  };
  // samples reach about two spacings of their own medium: a regional stream program gets kilometres, a soil grid tens
  // of metres (#1449 — one reach for all media gave Silvertip's soils 2.5 km); far outliers do not count (#1450); the spacing is
  // the median nearest-neighbour distance (#1829 / #1561: the bounding box of seven soil grids gave Kodiak's 48 m soils 700 m)
  const reachOfMedium = (medium) => reachFromNeighbours(medium == null ? sampleCore.samples : sampleCore.samples.filter((s) => (s.medium || "") === medium));
  const reachOf = (src, medium = null) => (src.kind === "kde" ? reachFromNeighbours(trainingPoints, 2) /* #2001 */ : src.kind === "grade" || src.kind === "pxrf" || src.kind === "numeric" ? drillReach /* #2644 */ : src.kind === "survey" ? reachFromSpacing(surveyPoints(geophysPts, src.ref), 4) : reachOfMedium(medium));
  // TASKS.csv #2099 — a drill-grade card's ends from the lab assays of its element (QC and pXRF excluded), length-weighted P50 / P95
  // lowest: #2578 — a card favourable when LOW takes its ends from the low tail (P5 = 1, P50 = 0), the bins' lowest values
  const gradeEnds = (sym, lowest = false) => gradeEndsFromSamples(cleanAssays, (a) => valueIn(a, sym, assayUnits[sym] || "ppm", assayUnits), lowest ? { qLow: 0.05, qHigh: 0.5 } : { mapped: holeGradePoints(cleanAssays, sym, assayUnits[sym] || "ppm", assayUnits, traces, undefined, level, lowest).map((p) => p.value) }); // mapped: #2448
  const [gtPick, setGtPick] = useState(null); // #2653 — { symbol, how, cut } while its cut-off is typed
  const [evQuery, setEvQuery] = useState(""); // #2654 — the add list's search
  // TASKS.csv #2961 (review #2876, WA iron) — a per-hole measure card (#2653; a numeric log's, #2781), from its element or log, its measure
  // and its cut-off. The add form and the restore build it here: the add list only has the 'gtpick:' entry that opens the cut-off form, so
  // the restore never found a saved 'numgt:' card ('Restored the saved overlay without ... not in this project any more') and dropped it.
  // pick: { symbol } or { layer: { ref, name } }
  const perHoleSource = (pick, how, cut) => {
    const lg = pick.layer;
    if (lg) return { key: `num${gtlRef(lg.ref, how, cut)}`, label: how === "m" ? tr("Drillholes: metres of {name} at or above {c} in each hole", { name: lg.name, c: cut }) : tr("Drillholes: {name} × thickness at or above {c} in each hole", { name: lg.name, c: cut }), kind: "numeric", ref: gtlRef(lg.ref, how, cut) };
    const u = assayUnits[pick.symbol] || "ppm";
    return { key: `num${gtRef(pick.symbol, how, cut)}`, label: how === "m" ? tr("Drillholes: metres at or above {c} {u} {sym} in each hole", { c: cut, u, sym: pick.symbol }) : tr("Drillholes: {sym} grade × thickness at or above {c} {u} in each hole", { c: cut, u, sym: pick.symbol }), kind: "numeric", ref: gtRef(pick.symbol, how, cut) };
  };
  // a saved per-hole card's source, while its element still has assays (or its log is still there) and the holes have traces; else null
  const perHoleFromKey = (key) => {
    const k = String(key || "");
    if (!traces.size) return null;
    const g = k.startsWith("numgt:") ? parseGtRef(k.slice(3)) : null;
    if (g) return labElements.some((e) => e.symbol === g.symbol) ? perHoleSource({ symbol: g.symbol }, g.how, g.cutoff) : null;
    const l = k.startsWith("numgtl:") ? parseGtlRef(k.slice(3)) : null;
    const ls = l && numericLayerSources.find((x) => x.ref === l.ref && x.name);
    return ls ? perHoleSource({ layer: { ref: ls.ref, name: ls.name } }, l.how, l.cutoff) : null;
  };
  const addLayer = (key, given = null) => {
    const src = given || sources.find((s) => s.key === key); if (!src) return; // given: #2653
    // #1449 — sample evidence starts on the medium with the most samples when there are several (changeable on the card)
    const medium = (src.kind === "element" || src.kind === "index") && media.length > 1 ? media[0] : null;
    let pick = medium != null ? { field: "medium", value: medium, reach: reachOf(src, medium) } : src.kind === "grade" || src.kind === "pxrf" || src.kind === "numeric" ? { reach: drillReach } /* #2644 — the first values at the card's own reach */ : {};
    let values = computeValues(src, pick);
    if (!values) { setMsg(noGridText()); return; }
    // TASKS.csv #4323 — Edinburgh Park's soil Au, Ag, Mo, Sb … sit at a detection limit (more than half one number, no robust z), so a card
    // that starts on the soils had no values though the rocks and streams have them: it starts on the next medium (then all of them) that has some
    if (medium != null && !values.some(Number.isFinite)) {
      for (const p of [...media.slice(1).map((m) => ({ field: "medium", value: m, reach: reachOf(src, m) })), { reach: reachOf(src) }]) {
        const v = computeValues(src, p); if (v?.some(Number.isFinite)) { pick = p; values = v; break; }
      }
    }
    const finite = values.filter(Number.isFinite);
    if (!finite.length) { // #3819 — an index names why: elements missing, or with no spread; #4323 — an element too, when no sample has a robust z
      const why = src.kind === "index" ? indexNote(indexReport(surfaceSamples, src.ref, units), tr)
        : src.kind === "element" && !sampleValues(surfaceSamples, { kind: "element", symbol: src.ref }, units).some((q) => Number.isFinite(q.value)) ? tr("Most {sym} values are one number (a detection limit): pick another element.", { sym: src.ref }) : "";
      setMsg(tr("\"{name}\" has no values over the grid.", { name: src.label }) + (why ? ` ${why}` : "")); return;
    }
    finite.sort(); // TASKS.csv #1281 — one numeric sort of the typed copy, not a comparator sort per quantile (a third of the stall)
    const dec = src.kind === "distance" || src.kind === "solid" /* #1567 */ || src.kind === "pick" || src.kind === "zone", low0 = dec ? 0 : quantileSorted(finite, 0.1), high0 = src.kind === "pick" || src.kind === "zone" ? Math.max(3 * Math.max(grid.dx, grid.dy), pickDefaultReachM(quantileSorted(finite, 0.5), (siteSpacing || 0) / 3)) /* #2949: the pane's one measure, not a fresh one per card */ /* #1451: one site spacing, at least 3 cells */ : dec ? quantileSorted(finite, 0.5) : quantileSorted(finite, 0.9); // #1179
    let low = low0, high = high0; // let: #2099 (a drill grade takes its assays' ends)
    let log = (src.kind === "grade" || src.kind === "pxrf") && rampIsLog(low, high); // rampIsLog: #2975; #1555: a drill grade ramps on its logarithm (10th -> 90th percentile of a lognormal grade is otherwise flat over most of the holes)
    // #2099 — where the ends came from, said on the card; a drill grade's from its assays
    let endsFrom = dec ? null : { kind: "grid", q: [10, 90] };
    const ge = src.kind === "grade" ? gradeEnds(src.ref) : null;
    if (ge) { low = ge.low; high = ge.high; log = ge.log /* #2975: only over a factor of 5 */; endsFrom = { kind: "assays", q: ge.q, n: ge.n, highFrom: ge.highFrom, m: ge.m }; }
    // TASKS.csv #1456 — distance to drilling rises with distance: 0 on a trace, full membership from half the spacing between drill sites
    // (the median, #1451; else the median distance over the grid), at least 3 cells — "untested" is the geologist's to set on the card
    if (src.kind === "drilled") { const site = siteSpacing; /* #2949 */ const hi = Math.max(3 * Math.max(grid.dx, grid.dy), site ? site / 2 : quantileSorted(finite, 0.5)); setLayers((L) => [...L, { id: nextId++, ...src, shape: "increasing", low: 0, high: hi, log: false, lowText: "0", highText: numText(hi), field: "", value: "", reach: null, values }]); setResult(null); setMsg(null); return; }
    const topDepth = src.kind === "numeric" && parseCodedRef(src.ref)?.how === "top"; // #2975 — 'depth to the top of': favourable when low (less cover)
    setLayers((L) => [...L, { id: nextId++, ...src, shape: dec || topDepth ? "decreasing" : "increasing", low, high, log, endsFrom, lowText: numText(low), highText: numText(high), field: pick.field || "", value: pick.value ?? "", reach: pick.reach || reachOf(src), values }]);
    setResult(null); setMsg(null);
  };
  // the grid changed under the layers (terrain loaded, a source removed): re-sample every evidence on the new grid
  const n = grid ? grid.nx * grid.ny : 0;
  useEffect(() => {
    setLayers((L) => (L.some((l) => l.values.length !== n) ? L.map((l) => { const v = computeValues(l, l); return v ? { ...l, values: v } : l; }) : L));
    setResult((r) => (r && r.n !== n ? null : r));
  }, [n]); // the cell count is the signal; computeValues is rebuilt each render
  // #2326 — the Level changed: the hole-based cards and the block columns without their own band are read again
  const levelKey = level ? `${level.zMin ?? ""}:${level.zMax ?? ""}:${level.dMin ?? ""}:${level.dMax ?? ""}` : "";
  const levelSeen = useRef(levelKey);
  useEffect(() => {
    if (levelSeen.current === levelKey) return;
    levelSeen.current = levelKey;
    // #2575 — said first (the work is synchronous), then done once for the whole Level
    if (!layers.some((l) => levelKind(l))) { setResult(null); return undefined; } // levelKind: #3333
    setLevelBusy(true);
    const t = setTimeout(() => {
      setLayers((L) => L.map((l) => { if (!levelKind(l)) return l; const v = computeValues(l, l); return v ? { ...l, values: v } : l; }));
      setResult(null); setLevelBusy(false);
    }, 40);
    return () => clearTimeout(t);
  }, [levelKey]);
  // TASKS.csv #1003 — the recipe is saved with the project (evidenceOverlay, format v18): which sources, their memberships
  // and filters, the operator and the training points; not the values, which are recomputed from the sources. Restored
  // once when the pane opens on a project that has one (a source no longer in the project is left out, and said).
  // The pane writes to the project only what the person changes, never on opening; a saved source that cannot be read stays in the saved setup.
  const restored = useRef(false), [ready, setReady] = useState(false);
  const [depths, setDepths] = useState([]); // #6006 — the depths chosen where the cards disagree: [{ x, y, card, z }]
  const [writer] = useState(createRecipeWriter), kept = useRef([]); // kept: the saved layers that could not be read
  useEffect(() => {
    if (restored.current || !grid) return;
    restored.current = true;
    setReady(true); // in the same render as the restored cards
    const R = evidenceOverlay;
    if (!R) return;
    if (R.operator) setOperator(R.operator);
    if (Number.isFinite(R.gamma)) setGamma(R.gamma);
    if (R.grid) { setGridArea(R.grid.area || "all"); setGridCell(R.grid.cell > 0 ? String(R.grid.cell) : ""); if (Array.isArray(R.grid.box)) setGridBox(R.grid.box.map((v) => (Number.isFinite(v) ? String(v) : ""))); } // #1450
    setFloor(Number.isFinite(R.floor) ? R.floor : 0); // #1555: a recipe saved before the floor existed keeps its 0-1 ramps
    const fin = (v) => (Number.isFinite(v) ? v : null);
    const lvSaved = R.level && [R.level.zMin, R.level.zMax, R.level.dMin, R.level.dMax].some(Number.isFinite) ? { zMin: fin(R.level.zMin), zMax: fin(R.level.zMax), dMin: fin(R.level.dMin), dMax: fin(R.level.dMax) } : null; // #2326; dMin / dMax: #3438
    if (lvSaved) { const lt = [lvSaved.zMin, lvSaved.zMax, lvSaved.dMin, lvSaved.dMax].map((v) => (v != null ? String(v) : "")); setLevelText(lt); setLevelApplied(lt); levelSeen.current = `${lvSaved.zMin ?? ""}:${lvSaved.zMax ?? ""}:${lvSaved.dMin ?? ""}:${lvSaved.dMax ?? ""}`; } // applied: #2575
    if (R.training) setTraining((t) => ({ ...t, ...R.training }));
    const missing = [];
    const back = (R.layers || []).flatMap((l) => {
      const src = sources.find((x) => x.key === l.key) || perHoleFromKey(l.key); // perHoleFromKey: #2961
      const gone = () => { missing.push(l.label || l.key); kept.current.push(l); return []; };
      if (!src) return gone();
      const band = { zMin: Number.isFinite(l.zMin) ? l.zMin : null, zMax: Number.isFinite(l.zMax) ? l.zMax : null }; // #1831
      const values = computeValues(src, { field: l.field, value: l.value, reach: l.reach, lowest: !!l.lowest /* #2578 */, hpick: l.hpick, ...band }, lvSaved);
      return values ? [{ id: nextId++, ...src, shape: l.shape, low: l.low, high: l.high, log: !!l.log, lowText: numText(l.low), highText: numText(l.high), endsEdited: true /* #1565 — a saved card's ends were chosen */, field: l.field || "", value: l.value || "", reach: l.reach || reachOf(src), ...(l.lowest ? { lowest: true } : {}) /* #2578 */, ...(l.hpick ? { hpick: l.hpick } : {}) /* #5972 */, ...band, values }] : gone();
    });
    setLayers(back); setDepths(savedChoices(R.depths)); // #6006
    if (missing.length) setMsg(tr("Restored the saved overlay without {list}: not in this project any more.", { list: missing.join(", ") }));
  }, [grid, evidenceOverlay]); // once, when there is a grid; sources / computeValues are read at that moment
  const resultBack = useRef(false);
  const dataDeps = [rasters, mapLayers, surfaceSamples, assays, collars, survey, voxelModels, projectLayers, customLayers, geophysSurveys, solids];
  useEffect(() => { // #2706 — save the result with what it came from
    if (!result || !grid) return;
    keptResult = { result, recipe: JSON.stringify({ ...recipe, depths: undefined }) /* a chosen depth is not part of the score: #6006 */, sig: gridSignature(grid), deps: dataDeps };
  }, [result]); // the recipe / grid / data at that moment
  useEffect(() => { // #2706 — and give it back once, when the restored cards, the grid and the data are the ones it was computed from
    if (resultBack.current || result || !keptResult || !grid || !layers.length) return;
    const k = keptResult;
    if (k.sig === gridSignature(grid) && k.recipe === JSON.stringify({ ...recipe, depths: undefined }) && k.deps.length === dataDeps.length && k.deps.every((d, i) => d === dataDeps[i])) { resultBack.current = true; setResult(k.result); }
  }, [layers, grid]); // once the restored cards are in
  const recipe = useMemo(() => ({
    layers: layers.map((l) => ({ key: l.key, kind: l.kind, ref: l.ref, label: nameOf(l), shape: l.shape, low: l.low, high: l.high, ...(l.log ? { log: true } : {}), ...(l.lowest ? { lowest: true } : {}) /* #2578 */, ...(l.hpick ? { hpick: l.hpick } : {}) /* #5972: the holes a drilling card measures from */, field: l.field || "", value: l.value || "", reach: l.reach, ...(l.kind === "voxel" ? { zMin: l.zMin ?? null, zMax: l.zMax ?? null } : {}) })),
    operator, gamma, floor, training,
    ...(gridArea !== "all" || cellTyped ? { grid: { area: gridArea, cell: cellTyped, ...(gridArea === "box" ? { box: gridBox.map((v) => (v === "" ? null : Number(v))) } : {}) } } : {}), // #1450
    ...(level ? { level } : {}), // #2326
    ...(depths.length ? { depths } : {}), // #6006
  }), [layers, operator, gamma, floor, training, gridArea, cellTyped, gridBox, level, depths]);
  useEffect(() => {
    if (!ready) return;
    const next = writer(recipe, kept.current, evidenceOverlay);
    if (next !== undefined) setEvidenceOverlay(next);
  }, [recipe, ready]); // evidenceOverlay is compared, not a trigger
  const updateLayer = (id, patch, recompute = false) => setLayers((L) => L.map((l) => {
    if (l.id !== id) return l;
    const next = { ...l, ...patch };
    if (recompute) {
      const v = computeValues(next, { field: next.field, value: next.value, reach: next.reach, zMin: next.zMin, zMax: next.zMax, lowest: next.lowest, hpick: next.hpick });
      if (v) {
        next.values = v;
        // #1565 — new values, new default ends, unless the user typed one (endsEdited); the log ramp follows as on Add
        const ge = !next.endsEdited && next.kind === "grade" ? gradeEnds(next.ref, next.lowest) : null; // #2099 — the assays' ends do not move with the grid
        const ends = next.endsEdited ? null : ge || defaultEvidenceEnds(next.kind, v);
        if (ends) Object.assign(next, { low: ends.low, high: ends.high, lowText: numText(ends.low), highText: numText(ends.high), ...(next.kind === "grade" || next.kind === "pxrf" ? { log: ends.log } : {}), ...(ge ? { endsFrom: { kind: "assays", q: ge.q, n: ge.n, highFrom: ge.highFrom, m: ge.m } } : {}) /* #2578 — the line says which percentiles */ });
      }
    }
    return next;
  }));

  // training points
  // TASKS.csv #2618 (re-test of #2446) — drillhole occurrences and the drilled cells are binned finer than a grid cell (a quarter of it), so
  // each cell that holds a sample counts: the 25 m grade bins made '2,137 drilled cells' where 4,558 ten-metre cells hold a sample
  const cellBin = Math.max(0.5, (grid?.dx || 25) / 4);
  // TASKS.csv #2964 (review #2876, WA iron) — on a drilled-out bulk deposit one 2 m sample at the cut-off made a hole an occurrence (4,800 of
  // 6,031 holes at 55 % Fe), so 87 % of the drilled cells were occurrences and the posterior ranked nothing. Optional 'over at least {m} m':
  // only the holes with that many metres of samples at or above the cut-off (summed down the hole) are occurrences; blank: any sample, as before.
  const occurrenceRows = (t, min) => {
    const u = assayUnits[t.symbol] || "ppm", ok = occurrenceHoles(cleanAssays, (a) => valueIn(a, t.symbol, u, assayUnits), min, t.minM);
    return ok ? cleanAssays.filter((a) => ok.has(a.hole_id)) : cleanAssays;
  };
  const trainingPoints = useMemo(() => {
    const t = training, min = t.min === "" ? NaN : Number(t.min);
    if (t.source === "layer") { const l = pointLayers.find((x) => String(x.id) === String(t.layerId)); return l ? l.features.map((f) => ({ x: f.parts[0][0][0], y: f.parts[0][0][1] })) : []; }
    if (t.source === "collars" && t.symbol && Number.isFinite(min)) {
      // TASKS.csv #933 — standards, blanks and duplicates filed under a real hole id are not grades of that hole: a CRM in
      // a barren hole's sample stream would make it a "known occurrence" (every other grade consumer filters them too)
      // TASKS.csv #1452 (review #1352) — where the grade is along the hole, not its collar: Silvertip's mineralised fans collapsed to
      // two pad cells (and every threshold gave the same three), though the grades lie 300-1,300 m down holes spread hundreds of metres
      return holeGradePoints(occurrenceRows(t, min), t.symbol, assayUnits[t.symbol] || "ppm", assayUnits, traces, cellBin).filter((p) => p.value >= min).map((p) => ({ x: p.x, y: p.y })); // cellBin: #2618; occurrenceRows: #2964
    }
    if (t.source === "samples" && t.symbol && Number.isFinite(min)) return surfaceSamples.filter((s) => { if (t.medium && (s.medium || "") !== t.medium) return false; /* #1836 — soils apart from rock chips */ const v = valueIn(s, t.symbol, units[t.symbol] || "ppm", units); return v != null && v >= min; }).map((s) => ({ x: s.x, y: s.y }));
    return [];
  }, [training, pointLayers, cleanAssays, traces, surfaceSamples, assayUnits, units, cellBin]);
  // TASKS.csv #2001 — the density of the known occurrences as an evidence, offered while there are some; its ref carries the training so the
  // cache follows a change of it (defined here, after the occurrences)
  const sources = useMemo(() => (trainingPoints.length >= 2 ? [...baseSources, { key: "kde", label: tr("Density of the known occurrences (quartic kernel)"), kind: "kde", ref: JSON.stringify(training) }] : baseSources), [baseSources, trainingPoints, training]);
  // TASKS.csv #2446 — every sample of the training element along the holes (any value): the drilled cells the weights are trained on
  const sampledPoints = useMemo(() => (training.source === "collars" && training.symbol ? holeGradePoints(cleanAssays, training.symbol, assayUnits[training.symbol] || "ppm", assayUnits, traces, cellBin).map((p) => ({ x: p.x, y: p.y })) : []), [training.source, training.symbol, cleanAssays, traces, assayUnits, cellBin]);
  // #2618 — the holes behind those cells: with a sample of the element, and with one at or over the cut-off. #2964: each sample with its hole
  // and place, so the counts are those of the cells the weights use (in compute), not the whole project's
  const trainingSamples = useMemo(() => {
    if (training.source !== "collars" || !training.symbol) return null;
    const min = training.min === "" ? NaN : Number(training.min), u = assayUnits[training.symbol] || "ppm", out = [];
    const occ = Number.isFinite(min) ? new Set(occurrenceRows(training, min).map((a) => a.hole_id)) : null; // the holes the rule lets be occurrences
    for (const a of cleanAssays) {
      const t = traces.get(a.hole_id); if (!t) continue;
      const v = valueIn(a, training.symbol, u, assayUnits), f = Number(a.from), to = Number(a.to);
      if (v == null || !Number.isFinite(f) || !Number.isFinite(to)) continue;
      const p = pointOnTrace(t, (f + to) / 2);
      out.push({ hole: a.hole_id, x: p.x, y: p.y, v, occ: !occ || occ.has(a.hole_id) });
    }
    return out;
  }, [training, cleanAssays, traces, assayUnits]);
  const circular = (training.source === "samples" && layers.some((l) => (l.kind === "element" && l.ref === training.symbol) || l.kind === "index"))
    || (training.source === "collars" && layers.some((l) => (l.kind === "grade" && l.ref === training.symbol) || (l.kind === "numeric" && parseGtRef(l.ref)?.symbol === training.symbol) /* #2964: a per-hole card of the same element */))
    || (training.source !== "none" && layers.some((l) => l.kind === "kde")); // #2001 — the density IS the occurrences

  const compute = () => {
    if (!grid || !layers.length) return;
    if (layers.some((l) => !Number.isFinite(l.low) || !Number.isFinite(l.high) || l.values.length !== n)) { setMsg(tr("Set both membership points (0 = and 1 =) on every evidence.")); return; }
    const members = layers.map((l) => membership(l.values, { ...l, floor }));
    const fuzzy = fuzzyCombine(members, operator, gamma);
    const valid = new Uint8Array(n);
    let minScore = Infinity;
    for (let k = 0; k < n; k++) { valid[k] = Number.isFinite(fuzzy[k]) ? 1 : 0; if (valid[k] && fuzzy[k] < minScore) minScore = fuzzy[k]; }
    const nValid = valid.reduce((a, v) => a + v, 0);
    let atMin = 0; // #1555 — how many scored cells sit at the lowest score (one evidence's membership vetoed them)
    for (let k = 0; k < n; k++) if (valid[k] && fuzzy[k] <= minScore + 1e-6) atMin++;
    const out = { fuzzy, nValid, n, atMin, minScore: nValid ? minScore : NaN, wofe: null, pa: null, paPost: null, blockers: scoreBlockers(layers.map((l) => ({ ...l, label: nameOf(l) })) /* #6019 */, nValid, n, operator) }; // blockers: #2252
    // #2446 — drillhole occurrences are trained on the drilled cells only (hits against misses); the undrilled ground is neither
    const drilled = training.source === "collars" && sampledPoints.length ? drilledTrainingMask(grid, sampledPoints, valid) : null;
    const trainMask = drilled ? drilled.mask : valid;
    const D = trainingCells(grid, trainingPoints, trainMask);
    out.cover = trainingPoints.length ? trainingCoverage(grid, trainingPoints, valid) : null; // #1558
    out.circular = circular; // #1836 — said again beside the weights and the posterior
    if (D.size >= 3 && (!drilled || drilled.n - D.size >= 3)) {
      const rowsW = [], chosen = [];
      const N = drilled ? drilled.n : nValid, ND = D.size; // #1556: the prior over the study area (every valid cell), not one layer's cells; #2446: the drilled cells
      // TASKS.csv #2098 (review #2013, Woodjam) — every card gets a row: one with no usable cutoff (no occurrence where it has a value: soils
      // 10 km from the drilling) was left out without a word, and the 'no usable cutoff' text below could never show
      layers.forEach((l) => { const bc = bestCutoff(l.values, D, trainMask, { direction: l.shape }); rowsW.push(bc.best ? { id: l.id /* #1566 */, label: nameOf(l), nMissing: bc.nMissing, nCells: bc.N, ...bc.best, values: l.values, direction: l.shape } : { id: l.id, label: nameOf(l), none: true, nCells: bc.N, ndHere: bc.ND, nMissing: bc.nMissing }); });
      // TASKS.csv #1559 — a layer whose best cutoff is thin (fewer than MIN_SIDE occurrence cells on a side) stays out of the posterior
      // when sound layers exist: its W- of -2.35 +/- 1.00 came from one cell. With no sound layer at all, every layer is used.
      const anySound = rowsW.some((r) => !r.none && !r.thin);
      rowsW.forEach((r) => { r.used = !r.none && (!r.thin || !anySound); if (r.used) chosen.push({ values: r.values, cutoff: r.cutoff, direction: r.direction, wPlus: r.wPlus, wMinus: r.wMinus, sPlus: r.sPlus, sMinus: r.sMinus /* #2001 */ }); });
      // #2964 — the holes of the cells used (in the grid, in the drilled mask), and the occurrence holes among them
      const minT = training.min === "" ? NaN : Number(training.min);
      const holes = drilled && trainingSamples ? { any: holesInCells(grid, trainingSamples, trainMask).size, hit: holesInCells(grid, trainingSamples.filter((x) => x.occ), D, Number.isFinite(minT) ? minT : null).size } : null;
      if (chosen.length) { const post = posterior(chosen, valid, N, ND, { countMask: drilled ? trainMask : null }); out.wofe = { rows: rowsW, N, ND, post, nD: D.size, anyMissing: rowsW.some((r) => r.nMissing > 0), drilled: !!drilled, symbol: training.symbol, holes, mostAreHits: !!drilled && ND / N > 0.5 /* #2964 */ }; out.paPost = predictionArea(post.prob, D, valid); }
      else if (rowsW.length) out.wofeNone = { rows: rowsW, ND }; // #2098 — no card gave a weight: said, not silent
      out.pa = predictionArea(fuzzy, D, valid);
      out.auc = { fuzzy: rocAuc(fuzzy, D, valid), post: out.wofe ? rocAuc(out.wofe.post.prob, D, valid) : null }; // TASKS.csv #2001
    } else if (drilled && D.size >= 3) out.fewMisses = { hits: D.size, drilled: drilled.n }; // #2446 — almost every drilled cell is a hit: nothing to weigh against
    else if (trainingPoints.length) out.fewPoints = D.size;
    // #2326 — the hole-based point cards' points (with their elevation, inside the level), for the target handed to Planned holes
    out.level = level;
    // TASKS.csv #3333 — 'Read at RL …' only when a card read the Level: rasters, maps, surface surveys and samples are plan data, and a block
    // column with its own elevation band reads that band
    out.levelUsed = levelSet(level) && layers.some((l) => levelKind(l) && !(l.kind === "voxel" && (l.zMin != null || l.zMax != null)));
    out.flat = flatScore(fuzzy) != null; // #6008 — said once, where the places would be
    out.topShare = topScoreShare(fuzzy); // #2448 — said when over a third of the scored cells are at the top
    // TASKS.csv #6006 — every card with its settings and what gives it a depth: its points (grades, pXRF, a numeric log), or the block of its column
    out.depthCards = layers.map((l) => {
      const card = { id: cardId(l), values: l.values, reach: l.reach || drillReach, shape: l.shape, low: l.low, high: l.high, log: l.log, floor }; // #6007 — the point it favours most, not its highest
      if (l.kind === "numeric") return { ...card, pts: numericPointsOf(l.ref, level) }; // #2453
      if (l.kind === "grade" || l.kind === "pxrf") return { ...card, pts: holeGradePoints(gradeAssaysOf(l.kind === "pxrf" ? pxrfAssays : cleanAssays, l), l.ref, assayUnits[l.ref] || "ppm", assayUnits, traces, undefined, level, !!l.lowest) }; // the card's holes (#2577) and lowest (#2578), as its values: #2579
      // TASKS.csv #3822 — the elevation a block-model card read per column (its own band, else the Level), for the target handed to Planned holes
      const m = l.kind === "voxel" && voxelModels.find((x) => (x.id ?? x.name) === l.ref); if (!m) return card;
      const own = l.zMin != null || l.zMax != null;
      return { ...card, col: { ...voxelColumnRL(grid, m, l.how, own ? { zMin: l.zMin, zMax: l.zMax } : { zMin: level?.zMin ?? null, zMax: level?.zMax ?? null }), how: l.how, name: modelListName(m, voxelModels) } };
    });
    setResult(out); setMsg(null);
  };
  const toMap = (which) => {
    const score = which === "posteriorSd" ? result.wofe.post.sd : which === "posterior" ? result.wofe.post.prob : result.fuzzy; // posteriorSd: #2001
    const top = which === "posterior" || which === "posteriorSd" ? scoreTop(score) : 1; // #1731 — a posterior on its own range
    const img = scoreImage(score, grid.nx, grid.ny, top), c = document.createElement("canvas");
    c.width = img.width; c.height = img.height; c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    const name = which === "posteriorSd" ? tr("Plan-view standard deviation of the weights-of-evidence posterior ({n} occurrence cells)", { n: result.wofe.nD }) /* #2001 */ : which === "posterior" ? tr("Plan-view weights-of-evidence posterior ({n} occurrence cells)", { n: result.wofe.nD }) /* #1558: cells, not points; plan view: #1458 */ : tr(layers.length === 1 ? "Plan-view fuzzy overlay ({op}) of {n} evidence layer" : "Plan-view fuzzy overlay ({op}) of {n} evidence layers", { op: operator === "gamma" ? `gamma ${gamma}` : operator, n: layers.length }) /* singular: #1731 */;
    const nameGrid = freeRasterName(`${name}, ${grid.nx} × ${grid.ny} × ${across(Math.round(grid.dx))}`); /* #5974 */ // #2585 (2) — two score maps over different areas told apart
    const valid = score.reduce((a, v) => a + (Number.isFinite(v) ? 1 : 0), 0);
    const counts = [...new Set(layers.filter((l) => l.kind === "voxel").map((l) => voxelModels.find((x) => (x.id ?? x.name) === l.ref)).filter((m) => m?.unmeasured))].map((m) => `${m.name}: ${blocksCounted(m)}`); // #5863
    // TASKS.csv #1204 — a sheet at the origin elevation cut through the holes; #2447 — under the drilling it sat 43-137 m off its holes in Top view
    const place = scoreRasterPlacement(terrain, drilledCollars(collars).collars, survey, traces, voxelModels) /* voxelModels: #1837 */, floorZ = place.kind === "floor" ? place.elevation : null;
    addRaster({ name: nameGrid, bbox: [grid.x0 - grid.dx / 2, grid.yTop + grid.dy / 2 - grid.ny * grid.dy, grid.x0 - grid.dx / 2 + grid.nx * grid.dx, grid.yTop + grid.dy / 2], dataUrl: c.toDataURL("image/png"), drapeMode: place.drapeMode, opacity: 0.75, ...(place.elevation != null ? { elevation: place.elevation } : {}),
      grid: { nx: grid.nx, ny: grid.ny, x0: grid.x0, yTop: grid.yTop, dx: grid.dx, dy: grid.dy, values: f32ToB64(score), valid, averagedBy: 1, sourceSize: [grid.nx, grid.ny] },
      params: { tool: which === "posteriorSd" ? "weights of evidence (posterior standard deviation)" : which === "posterior" ? "weights of evidence (posterior probability)" : "fuzzy overlay", recipe, ...(counts.length ? { blocksCounted: counts.join("; ") } : {}), trainingPoints: trainingPoints.length, displayRange: [0, +top.toPrecision(3)] /* #1731 */, builtAt: new Date().toISOString() } }); // TASKS.csv #1003 — how it was made
    // TASKS.csv #1731 — the earlier score maps lay at the same place and mixed with the new one: hidden (their eyes bring them back)
    const earlier = rasters.filter((r) => isOverlayOutput(r) && r.visible !== false);
    earlier.forEach((r) => updateRaster(r.id, { visible: false }));
    // #1563 — the drapes and block models over it in plan (the new raster is not in `rasters` yet)
    const box = [grid.x0 - grid.dx / 2, grid.yTop + grid.dy / 2 - grid.ny * grid.dy, grid.x0 - grid.dx / 2 + grid.nx * grid.dx, grid.yTop + grid.dy / 2];
    const cv = coveringLayers(box, rasters.filter((r) => !earlier.includes(r)), voxelModels); // the hidden scores do not cover it (#1731)
    const text = place.kind === "collars" ? tr("Added \"{name}\" to the map on the ground interpolated between the collars (the project has no terrain).", { name: nameGrid }) /* #2447 */ : place.kind === "above" ? tr("Added \"{name}\" to the map, flat at elevation {z} m above the block models (no terrain or holes). Change it under Maps.", { name: nameGrid, z: place.elevation }) /* #1837 */ : floorZ != null ? tr("Added \"{name}\" to the map, flat at elevation {z} m below the deepest hole (no terrain). Change it under Maps.", { name: nameGrid, z: floorZ }) : tr("Added \"{name}\" to the map (its values export as GeoTIFF from the Raster module).", { name: nameGrid });
    const full = text + (which === "posterior" && result.circular ? " " + circularText() : "") /* #1836 */ + (which === "posterior" || which === "posteriorSd" ? " " + tr("Its colours run from 0 (pale) to {top}, the highest value (dark red).", { top: +top.toPrecision(3) }) : " " + tr("Its colours run from 0 (pale) to 1 (dark red).")) + (earlier.length ? " " + tr(earlier.length === 1 ? "The earlier score map is hidden." : "The {n} earlier score maps are hidden.", { n: earlier.length }) : ""); // #1731
    setMsg(full); setCover(cv.rasters.length + cv.models.length ? { ...cv, forMsg: full } : null);
  };
  const toTif = async (which) => { const tx = await import("../lib/tiedExport.js"); const ex = await tx.exportCrs(project); if (!ex) return; /* #1021; #2322 — a tied local grid: resampled through its tie */ const score = which === "posterior" ? result.wofe.post.prob : result.fuzzy; saveGeoTIFF(`${which === "posterior" ? "wofe_posterior" : "fuzzy_overlay"}.tif`, gridToGeoTIFF({ ...tx.gridBandsToWorld({ ...grid, bands: [{ values: score }] }, ex.tie), epsg: ex.epsg })); };

  const resKey = useMemo(() => (result ? ++evSeq : null), [result]); // TASKS.csv #4070 part 3 — a new result is brought into view
  const which = result?.wofe && shown === "posterior" ? "posterior" : "fuzzy", auc = result?.auc?.[which === "posterior" ? "post" : "fuzzy"], ratio = result?.wofe?.post.ratio;
  const nums = result && [
    [tr("Cells scored"), <>{result.nValid.toLocaleString()} <small style={{ display: "inline", fontWeight: 400 }}>/ {result.n.toLocaleString()}</small></>, null, null, tr("Fuzzy score on {v} of {n} cells (the rest lack evidence).", /* #1734 */ { v: result.nValid.toLocaleString(), n: result.n.toLocaleString() })],
    auc != null && [tr("ROC-AUC"), auc.toFixed(2), null, null, result.auc.post != null ? tr("ROC-AUC on the occurrence cells: fuzzy {a}, posterior {b} (0.5 is chance; on the points the map was made from, so optimistic).", { a: result.auc.fuzzy.toFixed(2), b: result.auc.post.toFixed(2) }) : tr("ROC-AUC on the occurrence cells: fuzzy {a} (0.5 is chance; on the points the map was made from, so optimistic).", { a: result.auc.fuzzy.toFixed(2) })], /* TASKS.csv #2001 */
    result.wofe && [tr("Occurrence cells"), result.wofe.ND.toLocaleString(), null, result.wofe.ND < 10 ? "some" : null],
    result.wofe && [tr("Posterior / known"), ratio.toFixed(2), null, ratio < 0.85 ? "some" : null, tr("Conditional independence check: the posterior predicts {e} occurrences for {d} known (ratio {r}).", { e: result.wofe.post.expected.toFixed(1), d: result.wofe.ND, r: ratio.toFixed(2) })],
  ];
  const gridText = grid ? acrossFilled(tr("Grid: {nx} × {ny} cells of {dx} × {dy} m{src}."), { nx: grid.nx, ny: grid.ny, dx: Math.round(grid.dx), dy: Math.round(grid.dy), src: grid.from === "terrain" ? tr(" (the terrain)") : gridArea === "samples" ? tr(" (the surface samples)") : gridArea === "drilling" ? tr(" (the drilling)") : gridArea === "model" ? tr(" (the block models)") : gridArea === "box" ? tr(" (the typed box)") : gridArea === "checked" && holeArea ? tr(" (the checked holes)") : gridArea.startsWith("holes:") && holeArea ? tr(" (the holes where {pick})", { pick: gridArea.slice(6) }) /* TASKS.csv #3824 (6) — 'zone = Contact' was labelled the data's extent */ : tr(" (the data's extent)") /* area: #1450 */ }) : null;
  const areaName = cap(gridArea === "samples" ? tr("the surface samples") : gridArea === "drilling" ? tr("the drilling") : gridArea === "checked" ? tr("the checked holes ({n} of {total})", { n: nChecked, total: collars.length }) : gridArea === "model" ? tr("the block models' footprint") : gridArea === "box" ? tr("a box (typed)") : gridArea.startsWith("holes:") ? gridArea.slice(6) : terrain ? tr("the terrain / every source") : tr("every source"));
  // TASKS.csv #5779 (group 10, as drawn): a row per evidence, one open at a time. What its row needs to know, once
  const about = (l) => {
    const cover = l.values?.length > 0 ? evidenceCoverage(l.values) : null, low = cover != null && cover < LOW_COVERAGE; // #2252
    const rd = l.kind === "grade" || l.kind === "pxrf" ? gradeCardReads(gradeAssaysOf(l.kind === "pxrf" ? pxrfAssays : cleanAssays, l), l.ref, assayUnits[l.ref] || "ppm", assayUnits) : null; // #2577 — which holes the card reads, and what it read
    const cloud = l.kind === "survey" && cloudInfo(l.ref)?.cloud ? cloudInfo(l.ref) : null; // #3333
    const custom = l.kind === "numeric" && /^custom:/.test(l.ref || ""), code = custom ? (() => { const { rows, field } = numericRowsOf(l.ref); return codeLikeField(rows, field); })() : null; // TASKS.csv #2260 — a custom layer's field is not known to be a grade
    const model = l.kind === "voxel" ? voxelModels.find((x) => (x.id ?? x.name) === l.ref) : null, zr = model ? voxelZRange(model) : null, ground = groundCounted(model) /* #5863 */, noBand = l.kind === "voxel" && l.zMin == null && l.zMax == null, whole = noBand && !(level?.zMin != null || level?.zMax != null);
    return { cover, low, rd, cloud, custom, code, zr, ground, groundIn: model?.unmeasured === "colour", noBand, whole, warning: low || !!code || whole || model?.unmeasured === "colour" || (!!cloud && !levelSet(level)) || rd?.holes === 0 };
  };
  const seen = new Map(layers.map((l) => [l.id, about(l)])), auto = layers.find((l) => evidenceNeedsLook(l, seen.get(l.id).warning))?.id ?? null;
  // TASKS.csv #5899 — the row that opened by itself stays open while it is filled in ('Elevation from' closed it before 'to'), until it is folded, removed, or an evidence added after it needs a look
  const mine = selfOpen.current.id, stay = openEv === undefined && seen.has(mine) && !(auto != null && layers.length > selfOpen.current.n), openId = openEv !== undefined ? openEv : stay ? mine : auto;
  selfOpen.current = { id: openEv === undefined ? openId : null, n: layers.length };
  const unitOf = (l) => (l.kind === "grade" || l.kind === "pxrf" ? gradeUnitLabel(l.ref, assayUnits[l.ref] || "ppm") : l.kind === "distance" || l.kind === "solid" || l.kind === "pick" || l.kind === "zone" || l.kind === "drilled" ? mapUnit() : "");
  const shortName = (l) => (l.kind === "grade" ? tr("{el} grade", { el: l.ref }) : l.kind === "pxrf" ? `${l.ref} pXRF` : l.kind === "pick" ? tr("Distance to {name}", { name: l.ref }) : l.kind === "distance" ? tr("Distance to {name}", { name: mapLayers.find((x) => String(x.id) === String(l.ref))?.name || l.ref }) : l.kind === "raster" ? rasters.find((x) => x.id === l.ref)?.name || l.label : nameOf(l)); // the whole name is the row's tooltip
  const aboutCard = (id) => { const l = layers.find((x) => cardId(x) === id); const one = l?.kind === "voxel" && layers.filter((x) => x.kind === "voxel" && x.ref === l.ref).length === 1 && voxelModels.find((x) => (x.id ?? x.name) === l.ref); return l ? { short: one ? modelListName(one, voxelModels) : l.kind === "raster" || shortName(l) !== nameOf(l) ? shortName(l) : nameOf(l).replace(/^[^:]+:\s*/, "") /* without 'Samples:' */, full: nameOf(l), unit: unitOf(l) } : { short: "", full: "", unit: "" }; }; // #6006
  // #6001 — the evidence as the planned hole keeps it: a model's id, or the evidence's own key (grade:Au); names in English, as everything saved
  const logName = (l) => { const c = /^custom:(.+):([^:]+)$/.exec(l.ref), cl = c && customLayers.find((x) => String(x.id) === c[1]); return cl ? `${cl.name} ${c[2]}` : LAYER_META[String(l.ref).split(":")[0]]?.label || l.label; };
  const originCard = (id) => { const l = layers.find((x) => cardId(x) === id), m = l?.kind === "voxel" && voxelModels.find((x) => (x.id ?? x.name) === l.ref); return m ? { modelId: l.ref, name: modelListName(m, voxelModels), element: m.params?.element, unit: valueUnit(m), modelDate: m.params?.generatedAt } : l && { modelId: l.key, name: l.kind === "numeric" ? logName(l) : inEnglish(() => shortName(l)), element: l.kind === "grade" || l.kind === "pxrf" ? l.ref : null, unit: unitOf(l) }; };
  const setEnd = (l, k) => (v) => updateLayer(l.id, { [`${k}Text`]: v == null ? "" : String(v), [k]: v == null ? NaN : v, endsEdited: true /* #1565 */ });
  const endBox = (l, k, one) => { const u = unitOf(l), name = one ? tr("1 at") : tr("0 at"); return <UnitBox label={u ? `${name} (${u})` : name} title={l.endsFrom && !l.endsEdited ? l.endsFrom.kind === "assays" && l.lowest ? acrossFilled(tr("{a}th / {b}th percentile of {n} {sym} assays, length-weighted, no QC. Each 25 m bin keeps its lowest value."), { a: l.endsFrom.q[0], b: l.endsFrom.q[1], n: l.endsFrom.n.toLocaleString(), sym: l.ref }) /* #2578 */ : l.endsFrom.kind === "assays" && l.endsFrom.highFrom === "mapped" ? tr("{a}th percentile of {n} {sym} assays, length-weighted, no QC; 90th of the {m} mapped values (each bin's highest), above the assays' {b}th", { a: l.endsFrom.q[0], b: l.endsFrom.q[1], n: l.endsFrom.n.toLocaleString(), m: (l.endsFrom.m || 0).toLocaleString(), sym: l.ref }) /* #2448 */ : l.endsFrom.kind === "assays" ? tr("{a}th / {b}th percentile of {n} {sym} assays, length-weighted, no QC", { a: l.endsFrom.q[0], b: l.endsFrom.q[1], n: l.endsFrom.n.toLocaleString(), sym: l.ref }) : tr("{a}th / {b}th percentile over the grid, not of your deposit", { a: l.endsFrom.q[0], b: l.endsFrom.q[1] }) : undefined /* #2099 — where its ends come from */} value={l[`${k}Text`]} onChange={setEnd(l, k)} aria-label={one ? tr("Membership 1 at") : tr("Membership 0 at")} />; };
  const removeEvidence = (id) => { const gone = layers.find((x) => x.id === id); if (gone) setDepths((D) => (D.some((c) => c.card === cardId(gone)) ? D.filter((c) => c.card !== cardId(gone)) : D)); /* #6006 */ setLayers((L) => L.filter((x) => x.id !== id)); setOpenEv(undefined); setResult(null); };
  const evidenceCard = (l) => {
    const a = seen.get(l.id), open = openId === l.id, down = l.shape === "decreasing", share = a.cover == null ? null : (a.cover * 100).toFixed(a.cover < 0.01 ? 2 : a.low ? 1 : 0), toggle = () => setOpenEv(open ? null : l.id);
    const reach = l.kind === "element" || l.kind === "index" || l.kind === "survey" || l.kind === "grade" || l.kind === "pxrf" || l.kind === "numeric" || l.kind === "kde";
    const u = l.kind === "zone" ? (() => { const z = parseCodedRef(l.ref), rows = z ? codedRowsOf(z.l, projectLayers, customLayers) : projectLayers?.[String(l.ref).slice(0, String(l.ref).indexOf(":"))];
              const u = unloggedHoles(rows, traces); return u; })() : { none: 0 };
    const holes = l.kind === "drilled" && holeAttrChoices.length > 0 ? <select value={l.hpick || "\u0000all"} onChange={(e) => updateLayer(l.id, { hpick: e.target.value === "\u0000all" ? "" : e.target.value }, true)} aria-label={tr("Holes this card measures from")}>
                  <option value={"\u0000all"}>{tr("all holes")}</option>{holeAttrChoices.flatMap((ch) => ch.values.map((v) => <option key={`${ch.key}=${v}`} value={`${ch.key}=${v}`}>{`${ch.key} = ${v}`}</option>))}</select> /* TASKS.csv #3439 — which holes the card measures from, by a collar field */
      : (l.kind === "grade" || l.kind === "pxrf") && holeAttrChoices.length > 0 ? <select value={l.field === "holes" ? l.value : "\u0000all"} onChange={(e) => { const v = e.target.value === "\u0000all" ? null : e.target.value; updateLayer(l.id, v == null ? { field: "", value: "" } : { field: "holes", value: v }, true); }} aria-label={tr("Holes this card reads")}>
                  <option value={"\u0000all"}>{tr("all holes")}</option>{holeAttrChoices.flatMap((ch) => ch.values.map((v) => <option key={`${ch.key}=${v}`} value={`${ch.key}=${v}`}>{`${ch.key} = ${v}`}</option>))}</select> : null;
    return (
      <div key={l.id} data-evidence-card={open ? "open" : ""}>
        <div className={`sp-row${open ? " sp-row--open" : ""}`}>
          <button type="button" data-btn-own="" className="sp-row-name" aria-expanded={open} title={[nameOf(l), a.rd ? a.rd.holes && levelSet(level) && levelKind(l) /* TASKS.csv #3436 — with a Level typed the card reads that elevation band, not a depth range down the hole */ ? tr("{n} hole(s) at {band}; one that does not reach it reads as untested", { n: a.rd.holes.toLocaleString(), band: levelBandText(level) }) : a.rd.holes ? tr("{n} hole(s), {a} to {b} m down hole; one that stopped above the target reads low, not untested", { n: a.rd.holes.toLocaleString(), a: Math.round(a.rd.from ?? 0), b: Math.round(a.rd.to ?? 0) }) : null : null, l.kind === "index" ? indexNotes[l.ref] : null /* TASKS.csv #3819 */,
    u.none > 0 ? tr(u.none === 1 ? "From logged holes only: 1 of {m} has no log of this layer" : "From logged holes only: {n} of {m} have no log of this layer", { n: u.none, m: u.total }) /* TASKS.csv #2656 — the holes that never logged the layer are not read */ : null,
    l.kind === "numeric" && l.ref === "depth:assays" ? tr("Elevation of each hole's deepest sample: high where drilling stopped shallow. No value beyond the holes' reach.") : null, /* #2643 */
    a.custom && !a.code ? tr("Custom field: check that higher is more favourable, or choose Low") : null].filter(Boolean).join("\n") /* what the card measured */} onClick={toggle}>
            <span className="sp-two" style={{ flex: 1 }}><span dir="auto">{shortName(l)}</span>{share != null && <small style={a.warning ? amber : undefined}>{a.rd?.holes ? tr("{p} % of the grid · {n} holes", { p: share, n: a.rd.holes.toLocaleString() }) : tr("{p} % of the grid", { p: share })}</small>}</span><Ramp down={down} /></button>
          <span className="sp-row-more" aria-hidden="true" onClick={toggle}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} className="sp-flip" />}</span>
        </div>
        {open && (<div className="sp-card sp-stack">
          {a.low && <div style={warnNote}>{tr("Values on {p}% of the grid only: with fuzzy AND, the algebraic product or gamma every other cell scores nothing.", { p: (a.cover * 100).toFixed(a.cover < 0.01 ? 2 : 1) })}</div>}{/* #2252 */}
          {l.kind === "drilled" && (() => { const ah = assayedHoles(); return pick(tr("Which drilling counts"), <select value={l.field === "assayed" && l.value ? l.value : "all"} onChange={(e) => updateLayer(l.id, { field: "assayed", value: e.target.value === "all" ? "" : e.target.value }, true)} aria-label={tr("Which drilling counts")}>
                <option value="all">{tr("every hole ({n})", { n: traces.size })}</option>
                <option value="holes">{tr("holes with assays ({n})", { n: ah.holes })}</option>
                <option value="intervals">{tr("the assayed intervals only")}</option>
              </select>, ah.none > 0 && <span>{tr("{k} of the {n} holes have no assay.", { k: ah.none, n: traces.size })}</span>); })()}{/* #3345 */}
          {a.cloud && !levelSet(level) && pick(tr("Readings"), <select value={l.field === "column" && l.value ? l.value : "mixed"} onChange={(e) => updateLayer(l.id, { field: "column", value: e.target.value === "mixed" ? "" : e.target.value }, true)} aria-label={tr("How the readings of a map cell are reduced")}>
              <option value="mixed">{tr("every reading, every depth (mixed)")}</option>
              <option value="max">{tr("the highest in each map cell")}</option>
              <option value="mean">{tr("the mean in each map cell")}</option>
            </select>)}{/* #3421 */}
          {a.cloud && (() => { const ci = a.cloud, rl = { a: Math.round(ci.zMin).toLocaleString(), b: Math.round(ci.zMax).toLocaleString() }; return <div style={levelSet(level) ? note : warnNote}>{levelSet(level) ? tr("A 3D survey (readings at RL {a} to {b} m): read inside the Level, {n} of its {total} readings.", { ...rl, n: surveyPoints(geophysPts, l.ref, level).length.toLocaleString(), total: ci.n.toLocaleString() }) : tr("A 3D survey (readings at RL {a} to {b} m): each cell mixes the nearest readings at every depth. Set a Level to read one depth band.", rl)}</div>; })()}{/* #3333 */}
          {l.kind === "distance" && (() => { const ml = mapLayers.find((x) => String(x.id) === String(l.ref)); const vals = l.field ? [...new Set((ml?.features || []).map((f) => String(f.attributes?.[l.field] ?? "")))].slice(0, 60) : []; return <div className={l.field ? "tl-pair" : undefined}>
            {pick(tr("Only features where"), <select value={l.field} onChange={(e) => updateLayer(l.id, { field: e.target.value, value: "" }, false)} aria-label={tr("Only features where")}><option value="">{tr("every feature")}</option>{(ml?.fields || []).map((f) => <option key={f} value={f}>{f}</option>)}</select>)}
            {l.field && pick(tr("equals"), <select value={l.value} onChange={(e) => updateLayer(l.id, { value: e.target.value }, true)} aria-label={tr("equals")}><option value="">{tr("— value —")}</option>{vals.map((v) => <option key={v} value={v}>{v || tr("(blank)")}</option>)}</select>)}</div>; })()}
          {(l.kind === "element" || l.kind === "index") && media.length > 1 && pick(tr("Samples"), <select value={l.field === "medium" ? l.value : "\u0000all"} onChange={(e) => { const m = e.target.value === "\u0000all" ? null : e.target.value; updateLayer(l.id, m == null ? { field: "", value: "", reach: reachOf(l) } : { field: "medium", value: m, reach: reachOf(l, m) }, true); }} aria-label={tr("Samples of one medium")}>{media.map((m) => <option key={m} value={m}>{m || tr("(no medium)")}</option>)}<option value={"\u0000all"}>{tr("all media together")}</option></select>)}
          {l.kind === "voxel" && (() => { // TASKS.csv #1831 — the elevation band the column is read over (blank = the whole column)
            const zr = a.zr; const setZ = (k, txt) => { const v = txt === "" ? null : Number(txt); updateLayer(l.id, { [k]: Number.isFinite(v) ? v : null }, true); };
            return (<><div style={pair}>
              <UnitBox label={tr("Elevation from (m)")} value={l.zMin ?? ""} placeholder={zr ? String(Math.round(zr[0])) : ""} onChange={(v) => setZ("zMin", v == null ? "" : String(v))} />
              <UnitBox label={tr("to (m)")} value={l.zMax ?? ""} placeholder={zr ? String(Math.round(zr[1])) : ""} onChange={(v) => setZ("zMax", v == null ? "" : String(v))} /></div>
              {a.noBand && !a.whole /* TASKS.csv #3824 (5) — the card reads the Level, not the whole column */ && <div style={note}>{tr("Reads the Level ({band}), not the whole column.", { band: levelBandText({ zMin: level.zMin, zMax: level.zMax }) })}</div>}
              {a.whole && <div style={warnNote}>{zr ? tr("Whole column: every depth of the model ({z0}–{z1} m RL) counts, projected to the map. Set an elevation band to read one level.", { z0: Math.round(zr[0]).toLocaleString(), z1: Math.round(zr[1]).toLocaleString() }) /* #1458 */ : tr("Whole column: every depth of the model counts. Set an elevation band to read one level.")}</div>}
              {a.ground && <div style={a.groundIn ? warnNote : note}>{a.ground}</div>}</>);
          })()}
          <PictureChoice label={tr("Favourable")} value={down ? "decreasing" : "increasing"} onChange={(shape) => { const hole = l.kind === "grade" || l.kind === "pxrf"; updateLayer(l.id, { shape, ...(hole ? { lowest: shape === "decreasing" } : {}) }, hole); /* #2578 — a drillhole card maps each bin's lowest when favourable when low */ }}
            options={[["increasing", tr("High"), tr("favourable when high"), <Ramp key="h" />], ["decreasing", tr("Low"), tr("favourable when low"), <Ramp key="l" down />]]} />
          <div style={pair}>{endBox(l, "low", down)}{endBox(l, "high", !down)}</div>
          {(reach || holes) && <div className={reach && holes ? "tl-pair" : undefined}>
            {reach && <StepBox label={acrossLabel(tr("Reach (m)"))} title={(l.kind === "grade" || l.kind === "pxrf" || l.kind === "numeric") && siteSpacing > 0 ? (holeSpacing > 0 && holeSpacing < 0.9 * siteSpacing ? acrossFilled(tr("Starts at twice the smaller typical spacing: sites {s} m, holes {h} m (nearest other hole, in 3D)"), { s: Math.round(siteSpacing), h: Math.round(holeSpacing) }) /* #3820 */ : acrossLabel(tr("Starts at twice the typical drill-site spacing ({s} m).", { s: Math.round(siteSpacing) }))) : undefined /* #2644 */} min={10} value={l.reach} onChange={(v) => updateLayer(l.id, { reach: Math.max(10, v ?? reachOf(l, l.field === "medium" ? l.value : null)) }, true)} />}
            {holes && pick(tr("Holes"), holes)}</div>}
          {a.rd?.holes === 0 && <div style={warnNote}>{tr("No hole of this set has a value of {el}.", { el: l.ref })}</div>}
          {a.code && <div role="note" style={warnNote}>{tr("Its values are {n} whole numbers ({list}), perhaps a class code, not a measure; a ramp treats their order as meaningful. Check that, and the direction above.", { n: a.code.values.length, list: a.code.values.join(", ") })}</div>}
          <div className="tl-line">
            <div className="tl-chips">{l.kind !== "distance" && l.kind !== "pick" && l.low > 0 && l.high > 0 && <button type="button" data-btn-own="" aria-pressed={!!l.log} onClick={() => updateLayer(l.id, { log: !l.log })} title={tr("For skewed values: without it the ramp is flat over most of them")}>{tr("Log ramp")}</button>}{/* #1555 */}</div>
            <button type="button" data-btn-own="" className="sp-row-icon" onClick={() => removeEvidence(l.id)} aria-label={tr("Remove this evidence")} title={tr("Remove this evidence")}><Trash2 size={15} /></button>
          </div>
        </div>)}
      </div>
    );
  };
  // the occurrences: the source and its element in one list, "samples:Au". The first is the element the cards or the project point to (#2656 — the first grade card's; #4297 (9): else the lead commodity)
  const trainKey = training.source === "layer" ? `layer:${training.layerId}` : training.source === "none" ? "none" : `${training.source}:${training.symbol}`;
  const trainEls = (source, list) => { const first = list.length ? occurrenceSymbol(source === "collars" ? layers : [], list, training.symbol, lead) : ""; return [...list].sort((x, y) => (y.symbol === first) - (x.symbol === first)); };
  const setTrain = (k) => { const i = k.indexOf(":"), source = i < 0 ? k : k.slice(0, i), rest = k.slice(i + 1); setTraining((t) => ({ ...t, source, ...(source === "layer" ? { layerId: pointLayers.find((l) => String(l.id) === rest)?.id ?? "" } : source === "none" ? {} : { symbol: rest }) })); };
  const trainEl = (training.source === "collars" ? labElements : training.source === "samples" ? surfaceElements : []).find((e) => e.symbol === training.symbol), trainUnit = trainEl ? gradeUnitLabel(trainEl.symbol, trainEl.unit) : "";
  const bars = result?.wofe ? weightBars(result.wofe.rows) : [];
  // TASKS.csv #5920 — the arrow keys read the list (each step used to add an evidence); Enter or a click adds the one it stands on
  const pickSource = (k) => { if (!k) return; if (k.startsWith("gtpick:")) setGtPick({ symbol: k.slice(7), how: "gt", cut: "" }); else if (k.startsWith("gtlpick:")) { const s0 = sources.find((x) => x.key === k); setGtPick({ layer: { ref: s0.ref, name: s0.name }, how: "gt", cut: "" }); } /* #2781 */ else { addLayer(k); setAddOpen(false); } };
  const adding = addOpen || (!layers.length && sources.length > 0);
  return (
    <>
      <TaskPaneHeader title={tr("Evidence overlay")} helpId="evidence-overlay" icon={Layers} tone="model" onClose={onClose} sub={<small title={tr("Weights rest on few points (± shown), assume independent layers, and are circular when occurrences are the drilled targets.")}>{tr("A ranking, not a probability")}</small>} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "var(--font-size-sm)" }}>
        {/* TASKS.csv #5779 (group 10, as drawn): one column: the area, a row per evidence, the known occurrences, Compute as the one gold primary; the run folds them to one line above its figures */}
        <StepPane id="evidence" label={tr("Evidence overlay")} column fold={<><b>{tr("{n} evidence", { n: layers.length })}</b> <span><bdi>{areaName}</bdi>{grid && <> · <bdi>{across(Math.round(grid.dx))}</bdi></>}</span></>}
          steps={[
            { key: "area", label: tr("Area"), body: (<>
        <div className="tl-pair" title={gridText || undefined}>
          {pick(tr("Area"), <select value={gridArea} onChange={(e) => { setGridArea(e.target.value); setResult(null); }} aria-label={tr("Grid area")}>
            <option value="all">{cap(terrain ? tr("the terrain / every source") : tr("every source"))}</option>
            {extents.samples && <option value="samples">{cap(tr("the surface samples"))}</option>}
            {extents.drilling && <option value="drilling">{cap(tr("the drilling"))}</option>}
            {extents.drilling && nChecked > 0 && nChecked < collars.length && <option value="checked">{cap(tr("the checked holes ({n} of {total})", { n: nChecked, total: collars.length }))}</option>}{/* #3344 */}
            {extents.drilling && holeAttrChoices.length > 0 && <optgroup label={tr("Holes where…")}>{holeAttrChoices.flatMap((ch) => ch.values.map((v) => <option key={`holes:${ch.key}=${v}`} value={`holes:${ch.key}=${v}`}>{`${ch.key} = ${v}`}</option>))}</optgroup>}{/* #3344 */}
            {extents.model && <option value="model">{cap(tr("the block models' footprint"))}</option>}{/* #1834 */}
            <option value="box">{cap(tr("a box (typed)"))}</option>
          </select>)}
          <UnitBox label={acrossLabel(tr("Cell (m)"))} title={tr("Blank: the longest side / 500, coarser at the cell limit")} min="1" value={gridCell} placeholder={grid ? String(Math.round(grid.dx)) : tr("auto")} onChange={(v) => { setGridCell(v == null ? "" : String(v)); setResult(null); }} aria-label={acrossLabel(tr("Grid cell size (m)"))} />
        </div>
        {!grid && <div style={note}>{noGridText()}</div>}
        {grid && grid.from !== "terrain" && sampleCore.dropped > 0 && <div style={note}>{tr(" {n} surface sample(s) far from the rest are outside it.", { n: sampleCore.dropped }).trim()}</div>}
        {gridArea === "box" && (
          <div style={pair}>
            {[tr("West (E)"), tr("South (N)"), tr("East (E)"), tr("North (N)")].map((lab, i) => (
              <label key={i} className="tl-field"><span>{lab}</span><div className="tl-box" dir="ltr"><NumberInput allowEmpty value={gridBox[i]} aria-label={lab} onChange={(v) => { setGridBox((b) => b.map((x, j) => (j === i ? (v == null ? "" : String(v)) : x))); setResult(null); }} /></div></label>
            ))}
          </div>
        )}
        {grid && cellTyped && Math.round(grid.dx) > Math.round(cellTyped) && <div style={warnNote}>{acrossFilled(tr("The {c} m cell exceeds the grid's cell limit here: coarsened to {d} m. A smaller area keeps it."), { c: cellTyped, d: Math.round(grid.dx) })}</div>}
            </>) },
            { key: "evidence", label: tr("Evidence"), named: true, body: (<>
        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Evidence")}</div>
        {layers.map(evidenceCard)}
        {/* TASKS.csv #5961 — said before the run, which goes ahead all the same: a repeat may be wanted. Remove takes the last copy */}
        {repeatedEvidence(layers).map((g) => <div key={g[0].id} role="alert" data-evidence-repeat={g.length} className="tl-line"><span style={{ ...warnNote, flex: 1, minWidth: 0 }}>{tr("Added {n} times with the same settings: {name}.", { name: shortName(g[0]), n: g.length })}{repeatCounts(operator, training.source !== "none") && <> {tr("Each one counts.")}</>}</span>
          <button type="button" className="gs-btn gs-btn--sm" onClick={() => removeEvidence(g.at(-1).id)}>{tr("Remove")}</button></div>)}
        {!adding && <button type="button" data-btn-own="" className="tl-add" aria-expanded={false} onClick={() => setAddOpen(true)}><Plus size={14} />{tr("Add evidence")}</button>}
        {adding && <div className="tl-add-list" onKeyDown={(e) => { if (e.key === "Escape" && layers.length) { e.stopPropagation(); setAddOpen(false); setGtPick(null); } }}>
        {sources.length > 15 && <input type="search" value={evQuery} autoFocus={addOpen} onChange={(e) => setEvQuery(e.target.value)} placeholder={tr("Search the {n} evidence sources…", { n: sources.length })} aria-label={tr("Search the evidence sources")} style={{ ...sel, width: "100%" }} />}{/* #2654 */}
        <select size={Math.min(9, sources.length + 1)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pickSource(e.currentTarget.value); } }} onClick={(e) => { if (e.target.tagName === "OPTION") pickSource(e.target.value); }} style={{ ...sel, width: "100%" }} aria-label={tr("Add evidence")} disabled={!grid || !sources.length}>
          {groupSources(filterSources(sources, evQuery)).map(([g, list]) => <optgroup key={g} label={`${tr(g)} (${list.length})` /* #4297 (10) — how long each part is */}>{list.map((s) => <option key={s.key} value={s.key} title={s.label}>{s.label}</option>)}</optgroup>)}{/* #2654 — grouped, searched */}
        </select>
        {gtPick && (() => { // TASKS.csv #2653 — the cut-off first (none is chosen for you), then the card
          const u = assayUnits[gtPick.symbol] || "ppm", cut = gtPick.cut === "" ? NaN : Number(gtPick.cut), ok = Number.isFinite(cut) && cut >= 0;
          const lg = gtPick.layer; // #2781 — a numeric log, in its own units
          const add = () => { addLayer(null, perHoleSource(gtPick, gtPick.how, cut)); setGtPick(null); setAddOpen(false); }; // #2961: the same builder as the restore
          return (<div style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>
            <select value={gtPick.how} onChange={(e) => setGtPick((p) => ({ ...p, how: e.target.value }))} style={sel} aria-label={tr("Per-hole measure")}><option value="gt">{tr("grade × thickness")}</option><option value="m">{tr("metres")}</option></select>
            <label style={row}>{lg ? tr("at or above ({name})", { name: lg.name }) : tr("at or above ({u} {sym})", { u, sym: gtPick.symbol })}<NumberInput allowEmpty min={0} value={gtPick.cut} onChange={(v) => setGtPick((p) => ({ ...p, cut: v == null ? "" : String(v) }))} style={{ ...sel, width: 70 }} aria-label={tr("Intercept cut-off")} /></label>
            <button type="button" disabled={!ok} onClick={add} className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }}>{tr("Add")}</button>
            <button type="button" onClick={() => setGtPick(null)} className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }}>{tr("Cancel")}</button>
            <span style={note}>{tr("Intervals at or above the cut-off, by Best intercepts' rules (2 m dilution, no minimum), summed per hole; an assayed hole with none is 0.")}</span>
          </div>);
        })()}
        </div>}
        {/* TASKS.csv #2010 — a multiband satellite picture becomes evidence through a band ratio, made in Maps */}
        {pictureRasters.length > 0 && <div style={note}>{tr("A multiband satellite scene needs a band ratio first: make one under Maps > Spectral index and it is listed here.")}</div>}
        {pictureRasters.length > 0 && <div style={note}>{tr("{n} raster(s) are pictures without values ({names}) and cannot be scored. Import the data grid (a single-band GeoTIFF, .grd or .gxf) instead.", { n: pictureRasters.length, names: pictureRasters.slice(0, 3).map((r) => r.name).join(", ") + (pictureRasters.length > 3 ? ", …" : "") })}</div>}{/* #1567 */}
        {grid && !sources.length && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("No evidence yet: add a raster, map layer, surface samples, geophysics survey, block model, assays or structures.")}</div>}
            </>) },
            { key: "occurrences", label: tr("Occurrences"), named: true /* Find goes to it (#5217) */, body: (<>
          <div className={training.source === "collars" || training.source === "samples" ? "tl-pair" : undefined}>
          {pick(tr("Known occurrences"), <select value={trainKey} onChange={(e) => setTrain(e.target.value)} aria-label={tr("Known occurrences")}>{/* symbol: #1836 — a surface element for samples, a lab element for holes */}
            <option value="none">{cap(tr("none"))}</option>
            {collars.length > 0 && labElements.length > 0 && <optgroup label={tr("drillholes with a grade")}>{trainEls("collars", labElements).map((e) => <option key={e.symbol} value={`collars:${e.symbol}`}>{tr("Holes, {el}", { el: e.symbol })}</option>)}</optgroup>}{/* #1723: lab grades */}
            {surfaceSamples.length > 0 && surfaceElements.length > 0 && <optgroup label={tr("surface samples above a value")}>{trainEls("samples", surfaceElements).map((e) => <option key={e.symbol} value={`samples:${e.symbol}`}>{tr("Samples, {el}", { el: e.symbol })}</option>)}</optgroup>}
            {pointLayers.length > 0 && <optgroup label={tr("a point map layer")}>{pointLayers.map((l) => <option key={l.id} value={`layer:${l.id}`}>{l.name}</option>)}</optgroup>}
          </select>)}
          {(training.source === "collars" || training.source === "samples") && <UnitBox label={trainUnit ? `${tr("At or above")} (${trainUnit})` : tr("At or above")} value={training.min} onChange={(v) => setTraining((t) => ({ ...t, min: v == null ? "" : String(v) }))} aria-label={tr("At least")} />}
          </div>
          {training.source === "collars" && <UnitBox label={tr("Over at least (m)")} title={tr("Metres at or above the cut-off, summed down the hole. Blank: one sample is enough.")} min={0} value={training.minM ?? ""} placeholder={tr("any")} onChange={(v) => setTraining((t) => ({ ...t, minM: v == null ? "" : String(v) }))} aria-label={tr("Metres at or above the cut-off in a hole")} />}{/* #2964 */}
          {training.source === "samples" && media.length > 1 && pick(tr("Medium"), <select value={training.medium || ""} onChange={(e) => setTraining((t) => ({ ...t, medium: e.target.value }))} aria-label={tr("Sample medium of the occurrences")}>{/* #1836 */}
            <option value="">{tr("every medium")}</option>{media.map((m) => <option key={m} value={m}>{m || tr("(no medium)")}</option>)}
          </select>)}
          {training.source !== "none" && <div style={circular ? warnNote : note} title={[circular && circularText(), training.source === "collars" && pxrfAssays.length > 0 && tr("Lab assays only: the {n} pXRF readings are not occurrences.", { n: pxrfAssays.length.toLocaleString() })].filter(Boolean).join("\n") || undefined}>{circular ? tr("{n} points. The same samples are evidence: circular.", { n: trainingPoints.length }) : tr(trainingPoints.length === 1 ? "{n} occurrence point." : "{n} occurrence points.", { n: trainingPoints.length }) /* #1734 */}</div>}{/* pXRF: #1723 */}
            </>) },
          ]}
          action={{ label: tr("Compute"), onClick: compute, disabled: !grid || !layers.length, icon: <Calculator size={15} /> }}
          result={{ key: resKey, body: result && (<>
            <PanelFigures tiles={nums} />
            {result.blockers?.length > 0 && <div role="alert" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", lineHeight: 1.45 }}>{layers.length === 1 ? tr("Only {v} cells have a value of {label} ({p}%): only those are scored. A wider reach on the card scores more of the grid.", { v: result.nValid.toLocaleString(), label: result.blockers[0].label, p: (result.blockers[0].coverage * 100).toFixed(result.blockers[0].coverage < 0.01 ? 2 : 1) }) /* #2978 (2) — one evidence: nothing to combine */ : tr("Only the {v} cells with every evidence are scored (fewest values: {list}). Use fuzzy OR or the algebraic sum, which skip a missing evidence, or remove those.", { /* #3348 (9) — it said 'empty or nearly so' of a score filling those cells */ v: result.nValid.toLocaleString(), list: result.blockers.map((b) => `${b.label} (${(b.coverage * 100).toFixed(b.coverage < 0.01 ? 2 : 1)}%)`).join(", ") })}</div>}{/* #2252 */}
            {!result.flat && result.nValid > 0 && result.atMin / result.nValid > 0.5 && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr(floor > 0 ? "{p}% of the scored cells sit at the lowest score ({v}): the top cells are only those no evidence vetoed. Widen the 0 = points, or combine with OR / algebraic sum." : "{p}% of the scored cells sit at the lowest score ({v}): the top cells are only those no evidence vetoed. Turn on the 0.01–0.99 floor, widen the 0 = points, or combine with OR / algebraic sum.", { p: Math.round((100 * result.atMin) / result.nValid), v: fmt(result.minScore) }) /* #2457 (2) / #2585 (1) — no "turn on the floor" when it is on */}</div>}{/* #1555 */}
            {!result.flat && result.topShare && result.topShare.share > 1 / 3 && <div style={{ ...note, color: "var(--color-warn-text)" }}>{tr("{pct} % of the scored cells are at the top score ({top}) and cannot be told apart. Raise a card's 1 = point.", { pct: Math.round(result.topShare.share * 100), top: fmt(result.topShare.top, 3) })}</div>}{/* #2448 */}
            {ratio < 0.85 && <div style={warnNote}>{tr("Under 0.85: the layers double-count each other; the posterior is too high.")}</div>}
            {result.circular && <div style={warnNote} title={circularText()}>{tr("Circular: the same samples are evidence and occurrences.")}</div>}{/* #1836 */}
            {result.wofe && (<>
                {result.wofe.mostAreHits && <div style={{ color: "var(--color-warn-text)", marginTop: 2 }}>{tr("Use a stricter rule (a higher cut-off or more metres): {p} % of the drilled cells are occurrences, so the posterior cannot rank them.", { p: Math.round((100 * result.wofe.ND) / result.wofe.N) })}</div>}{/* #2964 */}
                {result.wofe.ND < 10 && <div style={{ color: "var(--color-warn-text)", marginTop: 2 }}>{tr("Fewer than 10 occurrence cells: read the weights, the posterior and the prediction-area figures as a sketch.")}</div>}{/* #1452 */}
            </>)}
            {drillOnly && <div style={warnNote} title={tr("Untested ground has no score: add a surface evidence")}>{acrossFilled(tr("Only within {m} m of the holes: it ranks drilled ground."), { m: Math.round(drillPad) })}{/* #3348 (10) — it said all {n} holes when the grade cards read fewer */}</div>}{/* #1727 */}
          </>), after: result && (<>
            {result.nValid > 0 && <div className="tl-card">
              {result.wofe && <div className="tl-seg" role="group" aria-label={tr("Score")}>{[["fuzzy", tr("Fuzzy score")], ["posterior", tr("Posterior")]].map(([k, name]) => <button key={k} type="button" data-btn-own="" aria-pressed={which === k} onClick={() => setShown(k)}>{name}</button>)}</div>}
              <TopPlaces score={which === "posterior" ? result.wofe.post.prob : result.fuzzy} posterior={which === "posterior"} grid={grid} onPlanTo={onPlanTo} cards={result.depthCards} about={aboutCard} originCard={originCard} depths={depths} setDepths={setDepths} level={result.level} levelUsed={result.levelUsed} scored={{ scoredShare: +(result.nValid / result.n).toPrecision(3), ...(drillOnly ? { drilledM: Math.round(drillPad) } : {}) } /* #6079 */} /* #1456; level: #2326; levelUsed: #3333; cards, depths: #6006 */ />
            </div>}
            <Squares items={[
              { id: "map", Icon: MapIcon, label: tr("On map"), title: which === "posterior" ? tr("Posterior → map") : tr("Fuzzy score → map"), onClick: () => toMap(which), disabled: !result.nValid },
              { id: "tif", Icon: Download, label: "GeoTIFF", onClick: () => toTif(which), disabled: !result.nValid }, /* #2252 — never an empty score */
              which === "posterior" && { id: "sd", Icon: SpreadIcon, label: tr("Std. dev."), title: tr("The posterior's standard deviation from the weights' own uncertainty (missing evidence not included): where it is large beside the posterior, the score is not sure."), onClick: () => toMap("posteriorSd") }, /* #2001 */
              { id: "details", Icon: DetailsIcon, label: tr("Details"), onClick: () => setDetails(!details), on: details },
            ]} />
            {details && <details open><summary style={{ display: "none" }} /><div data-evidence-details="" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {(result.pa || result.paPost) && <div className="tl-card"><PAPlot fuzzy={result.pa} post={result.paPost} /></div>}
              {result.wofe && <div className="tl-card"><b style={{ fontWeight: 600 }}>{tr("Weight of each evidence")}</b>
                {result.wofe.rows.map((r, i) => {
                  // TASKS.csv #1566 (review #1497, Lawyers) — a negative contrast: the occurrences sit on the other side of the cutoff, so the
                  // card's 'favourable when high' (or low) is the wrong way round for the fuzzy score. It was printed bold like strong
                  // evidence. Its weights stay in the posterior (a negative W+ lowers the probability inside the pattern, as weights of
                  // evidence intends); the card's direction is what to fix, one click.
                  const against = !r.none && r.studC < 0, strongAgainst = against && r.studC <= -2;
                  return (
                  <div key={i} className="tl-figures" style={{ gap: 3 }}>
                    <div data-level={against ? "some" : undefined}><div className="tl-line" title={r.label}><span style={{ overflowWrap: "anywhere" }}>{shortName(layers.find((l) => l.id === r.id) || r)}</span>{!r.none && <b style={{ fontWeight: r.studC >= 2 ? 600 : 400 }}>C/s {fmt(r.studC, 1)}</b>}</div>
                    {bars[i].bar != null && <div className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.round(100 * bars[i].bar)}%` }} /></div>}</div>
                    <div style={note} title={r.none ? undefined : [r.corrected ? tr("every occurrence inside the pattern: 0.5 added to the zero count · ").replace(/ · $/, "") : "", tr("{a} of {d} occurrence cells inside the pattern ({b} cells)", { a: r.nBD, d: r.nD, b: r.nB.toLocaleString() }), r.nMissing > 0 ? tr("on {n} cells with a value; {m} without count 0", { n: r.nCells.toLocaleString(), m: r.nMissing.toLocaleString() }) : ""].filter(Boolean).join("\n")}>{r.none ? (r.ndHere === 0 ? tr("no weight: no occurrence lies where this evidence has a value (0 of {nd} occurrence cells in its {n} cells)", { nd: result.wofe?.ND ?? "", n: (r.nCells ?? 0).toLocaleString() }) : tr("no usable cut-off ({k} of the occurrence cells lie where this evidence has a value)", { k: r.ndHere })) /* #2098 */ : tr("cut-off {c} · W+ {wp} ± {sp} · W− {wm} ± {sm} · {a} of {d}", { c: fmt(r.cutoff), wp: fmt(r.wPlus).replace("-", "−"), sp: fmt(r.sPlus), wm: fmt(r.wMinus).replace("-", "−"), sm: fmt(r.sMinus), a: r.nBD, d: r.nD })}{r.thin ? " · " + tr("thin: fewer than {m} occurrence cells on one side, a weak basis for this weight", { m: MIN_SIDE }) + (r.used === false ? " · " + tr("left out of the posterior") : "") : ""}{/* #1559 */}</div>
                    {against && (
                      <div style={{ color: "var(--color-warn-text)" }}>
                        {tr(r.direction === "decreasing" ? "Points the other way: occurrences sit where this evidence is HIGH (C/s {s}), but the card favours low, so the fuzzy score counts it against them." : "Points the other way: occurrences sit where this evidence is LOW (C/s {s}), but the card favours high, so the fuzzy score counts it against them.", { s: fmt(r.studC, 1) })}
                        {strongAgainst ? "" : " " + tr("Weak either way (|C/s| under 2).")}{" "}
                        <button data-btn-own="" type="button" style={linkBtn} onClick={() => { updateLayer(r.id, { shape: r.direction === "decreasing" ? "increasing" : "decreasing" }); setResult(null); }}>{tr(r.direction === "decreasing" ? "Make it favourable when high" : "Make it favourable when low")}</button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>}
              <div className="tl-card">
                <div style={note}>{tr("Plan view: each evidence is one value per map cell. Depth comes from the holes and models.")}{drillZ && layers.some((l) => DRILL_KINDS.has(l.kind)) ? " " + tr("The drillhole evidence here comes from holes between {top} and {bottom} m RL.", { top: Math.round(drillZ[1]).toLocaleString(), bottom: Math.round(drillZ[0]).toLocaleString() }) : ""}</div>
                {(result.fewMisses || result.fewPoints != null) && <div style={note}>{result.fewMisses ? " " + tr("{h} of the {n} drilled cells hold a hole over the cut-off: weights of evidence need at least 3 without one to weigh against.", { h: result.fewMisses.hits, n: result.fewMisses.drilled }) : ""}{result.fewPoints != null ? " " + tr(result.fewPoints === 1 ? "Only {k} occurrence cell: weights of evidence need at least 3." : "Only {k} occurrence cells: weights of evidence need at least 3.", { k: result.fewPoints }) /* #1734 */ + (result.cover && result.cover.inGrid < result.cover.points ? " " + tr(result.cover.inGrid === 0 ? "All {n} occurrence point(s) lie outside this grid: choose an Area that holds them (every source, or the surface samples)." : "{m} of the {n} occurrence point(s) lie outside this grid.", { n: result.cover.points.toLocaleString(), m: (result.cover.points - result.cover.inGrid).toLocaleString() }) : result.cover && result.cover.droppedCells > 0 ? " " + tr("{d} occurrence cell(s) lie where an evidence has no value and are not used.", { d: result.cover.droppedCells.toLocaleString() }) : "") /* #2103 */ : ""}</div>}
            {!result.wofe && result.wofeNone && ( /* TASKS.csv #2098 */
              <div style={{ ...note, color: "var(--color-warn-text)", marginTop: 4 }}>{tr("Weights of evidence: no card gives a weight with these {d} occurrence cells: {list}.", { d: result.wofeNone.ND, list: result.wofeNone.rows.map((r) => tr("{label} ({n} of them where it has a value)", { label: r.label, n: r.ndHere ?? 0 })).join("; ") })}</div>
            )}
                {result.wofe && (<>
                  <div style={note} title={result.wofe.drilled /* #2446 */
                  ? tr("Weights of evidence over the {n} drilled cells (with a {sym} sample, in {h} holes): {d} with a sample at or over the cut-off (in {hh} holes), {m} without. Undrilled ground is not counted as barren; the posterior is the chance a hole drilled in a cell would meet the cut-off.", { n: result.wofe.N.toLocaleString(), sym: result.wofe.symbol, d: result.wofe.ND.toLocaleString(), m: (result.wofe.N - result.wofe.ND).toLocaleString(), h: (result.wofe.holes?.any ?? 0).toLocaleString(), hh: (result.wofe.holes?.hit ?? 0).toLocaleString() }) /* #2618 */
                  : tr("Weights of evidence: {d} occurrence cells in {n} cells", { d: result.wofe.ND, n: result.wofe.N.toLocaleString() })}>{result.wofe.drilled /* #2446 */ ? tr("{n} drilled cells in {h} holes: {d} at or over the cut-off, {m} without.", { n: result.wofe.N.toLocaleString(), h: (result.wofe.holes?.any ?? 0).toLocaleString(), d: result.wofe.ND.toLocaleString(), m: (result.wofe.N - result.wofe.ND).toLocaleString() }) /* #2618 */ : tr("Weights of evidence: {d} occurrence cells in {n} cells", { d: result.wofe.ND, n: result.wofe.N.toLocaleString() })}</div>
                  {result.cover && (result.cover.droppedCells > 0 || result.cover.inGrid < result.cover.points) && <div style={{ ...note, color: result.cover.droppedShare > 0.25 ? "var(--color-warn-text)" : undefined }} title={tr("{p} occurrence points in {c} cells; {d} cell(s) lie outside the area where every evidence has a value and are not used ({pct} %).{v}", { p: result.cover.points.toLocaleString(), c: result.cover.cells.toLocaleString(), d: result.cover.droppedCells.toLocaleString(), pct: Math.round(result.cover.droppedShare * 100), v: result.cover.inGrid < result.cover.points ? " " + tr("{m} point(s) are outside the grid.", { m: (result.cover.points - result.cover.inGrid).toLocaleString() }) : "" })}>{result.cover.droppedCells > 0 ? tr("{d} occurrence cells lie where an evidence has no value: not used ({pct} %).", { d: result.cover.droppedCells.toLocaleString(), pct: Math.round(result.cover.droppedShare * 100) }) : ""}{result.cover.inGrid < result.cover.points ? " " + tr("{m} point(s) are outside the grid.", { m: (result.cover.points - result.cover.inGrid).toLocaleString() }) : ""}</div>}{/* #1558 */}
                  {result.wofe.anyMissing && <div style={note}>{tr("An evidence adds nothing (weight 0) where it has no value, so drill evidence alone cannot score past the drilled ground.")}</div>}{/* #1556 */}
                  <div style={note}>{tr("The posterior predicts {e} occurrences for {d} known.", { e: result.wofe.post.expected.toFixed(1), d: result.wofe.ND })}</div>
                </>)}
              </div>
            </div></details>}
          </>) }}
          fineTune={<AdvancedFold summary={tr("Fine-tune…")} style={{ marginBottom: 0 }} data-fine-tune="evidence" note={<bdi>{operator === "gamma" ? `${tr("gamma")} ${gamma}` : tr(OPERATOR_NAMES[operator])}{levelSet(level) && <> · {levelBandText(level)}</>}</bdi>}><div className="sp-stack">
          <label style={row} title={tr("Blank = every depth. On a deposit drilled from underground, the hole-based cards otherwise project every depth onto one plan.")}>{tr("Level RL (m)")}<NumberInput allowEmpty step="10" value={levelText[0]} placeholder={tr("from")} onChange={(v) => setLevelAt(0, v)} style={{ ...sel, width: 64 }} aria-label={tr("Level from (m RL)")} />–<NumberInput allowEmpty step="10" value={levelText[1]} placeholder={tr("to")} onChange={(v) => setLevelAt(1, v)} style={{ ...sel, width: 64 }} aria-label={tr("Level to (m RL)")} /></label>
          <label style={row} title={tr("Blank = every depth. Metres vertically below each hole's collar, for collars at different elevations: the same depth band of every hole.")}>{/* TASKS.csv #3438 */}{tr("Depth below collar (m)")}<NumberInput allowEmpty step="10" min="0" value={levelText[2]} placeholder={tr("from")} onChange={(v) => setLevelAt(2, v)} style={{ ...sel, width: 64 }} aria-label={tr("Depth from (m below the collar)")} />–<NumberInput allowEmpty step="10" min="0" value={levelText[3]} placeholder={tr("to")} onChange={(v) => setLevelAt(3, v)} style={{ ...sel, width: 64 }} aria-label={tr("Depth to (m below the collar)")} /></label>
          {(levelPending || levelBusy) && <div role="status" style={{ ...note, marginTop: 2 }}>{levelBusy ? tr("Reading the hole-based cards at the new Level…") : tr("The Level is applied when you press Enter or leave the field.")}</div>}{/* #2575 */}{/* #2326 */}
        {layers.length > 0 && (<>
          <div className={operator === "gamma" ? "tl-pair" : undefined}>
            {pick(tr("Combine"), <select value={operator} onChange={(e) => setOperator(e.target.value)}>{FUZZY_OPERATORS.map((o) => <option key={o} value={o}>{tr(OPERATOR_NAMES[o])}</option>)}</select>)}
            {operator === "gamma" && <StepBox label={tr("gamma")} min={0} max={1} value={gamma} onChange={(v) => setGamma(Math.max(0, Math.min(1, v ?? 0)))} />}
          </div>
            {/* TASKS.csv #1555 — one membership of exactly 0 zeroes the product, and so AND, product and gamma, whatever the other evidence says */}
          <div className="tl-chips"><button type="button" data-btn-own="" aria-pressed={floor > 0} title={tr("Memberships run 0.01 to 0.99, so one evidence at its lowest cannot veto a cell under AND, product or gamma. Off, a 0 membership scores the cell 0.")} onClick={() => { setFloor(floor > 0 ? 0 : 0.01); setResult(null); }}>{tr("no single evidence vetoes a cell (0.01–0.99)")}</button></div>
        </>)}
        {traces.size > 0 && labElements.length > 0 && <EndInOreList assays={cleanAssays} elements={labElements} units={assayUnits} traces={traces} collars={collars} survey={survey} onPlanTo={onPlanTo} sel={sel} pBtn={pBtn} note={note} />}{/* #2965 */}
          </div></AdvancedFold>} />
        {msg && <div style={note}>{msg}</div>}
        {msg && cover && cover.forMsg === msg && ( // #1563 — the score cannot be seen under these from here; one click hides them (the 3D View's eyes bring them back)
          <div style={{ ...note, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span>{tr("It lies under {list} in plan.", { list: [...cover.rasters, ...cover.models].map((x) => `\"${x.name}\"`).join(", ") })}</span>
            <button type="button" className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }} onClick={() => { cover.rasters.forEach((r) => updateRaster(r.id, { visible: false })); cover.models.forEach((m) => updateVoxelModel(m.id, { visible: false })); setCover(null); setMsg(tr("Hid {n} layer(s) over the score; show them again with their eyes in StrixViewer.", { n: cover.rasters.length + cover.models.length })); }}>
              {tr("Hide those {n}", { n: cover.rasters.length + cover.models.length })}</button>
          </div>
        )}
      </div>
    </>
  );
}

// TASKS.csv #1456 (review #1352, Silvertip) — the overlay's best places as a short list, each one a click from a planned hole: the
// target's easting / northing go to Planned holes; a plan-view score has no depth, so the target elevation is left for the geologist
function TopPlaces({ score, grid, onPlanTo, posterior = false, cards, about, originCard, depths, setDepths /* #6006 */, level = null /* #2326 */, levelUsed = false /* #3333 */, scored = {} /* #6079 */ }) {
  const flat = useMemo(() => flatScore(score), [score]); // #6008 — no places, so no button either
  const top = useMemo(() => (flat != null ? [] : topCells(score, grid, { n: 5 })), [score, grid, flat]);
  const read = useMemo(() => top.map((c) => placeDepth(c, cards, grid, level, depths)), [top, cards, grid, level, depths]); // #6006 — where each place's depth comes from
  const [open, setOpen] = useState(null); // the place whose list of depths is open
  if (!top.length && flat == null) return null;
  const most = top.reduce((m, c) => Math.max(m, c.score), 0), apart = { d: Math.round(5 * Math.max(grid.dx, grid.dy)) }, inLevel = levelSet(level), show = (c) => setOpen((o) => (o === c ? null : c));
  const choose = (k) => (card, all) => setDepths((D) => chooseDepth(D, top.flatMap((c, i) => { const r = (all || i === k) && read[i].cards.find((x) => x.id === card && x.at); return r ? [{ x: c.x, y: c.y, z: r.at.z }] : []; }), card, grid));
  const from = (k) => { const d = read[k]; return originOf(d.by ? originCard(d.by.id) : d.state === "level" ? { name: "Level" } : null, { number: k + 1, count: top.length, score: top[k].score, backs: d.backs, of: d.order.length, ...scored, tied: top.flatMap((c, i) => (i !== k && Math.abs(c.score - top[k].score) <= 1e-6 ? [i + 1] : [])) /* #6079, as topCells' own mark */ }); }; // #6001
  return (<>
      {flat != null ? <div style={warnNote}>{tr("Every scored cell is at {v}: this map cannot rank places.", { v: fmt(flat, 3) })}</div> : <PlaceRows wide action={onPlanTo && ((r, k) => <PlanButton n={r.n} onClick={() => onPlanTo({ ...r.to, origin: from(k) })} wait={read[k].state === "ask" ? () => setOpen(top[k]) : null} title={read[k].state === "ask" ? tr("Choose a depth first") : depthText(read[k])} />)} label={posterior ? acrossFilled(tr("Highest posterior (at least {d} m apart):"), apart) : acrossFilled(tr("Highest fuzzy scores (at least {d} m apart):"), apart)}
        rows={top.map((c, k) => ({ n: k + 1, figure: fmt(c.score, 3), bar: c.score / (posterior ? most || 1 : 1), place: tr("E {x} N {y}", { x: Math.round(c.x).toLocaleString(), y: Math.round(c.y).toLocaleString() }), to: { x: c.x, y: c.y, z: read[k].z }, open: open === c,
          below: <DepthLine d={read[k]} about={about} inLevel={inLevel} fmt={fmt} open={open === c} onOpen={() => show(c)} onChoose={choose(k)} /> }))} />}
      {tiedPlaces(top).map(([a, b]) => <div key={a} style={warnNote}>{b > a ? tr("{a} to {b} are tied, ranked by the mean score around them.", { a, b }) : tr("{a} is tied with a place that is not listed.", { a })}</div>)}{/* #2255 */}
      {levelSet(level) && <div style={note}>{levelUsed ? tr("Read at {band} (the Level).", { band: levelBandText(level) }) : tr("The Level ({band}) was not used: none of these cards reads elevations.", { band: levelBandText(level) })}</div>}{/* #3333 */}{/* #2326 */}
  </>);
}

// prediction rate and occupied area against the score threshold rank; the P-A point where they cross
function PAPlot({ fuzzy, post }) {
  const w = 280, h = 150, pl = 28, pr = 8, pt = 8, pb = 20;
  const X = (i, n) => pl + (i / (n - 1)) * (w - pl - pr), Y = (v) => h - pb - v * (h - pb - pt);
  const line = (c, key, colour, dash) => c && <polyline points={c.curve.map((p, i) => `${X(i, c.curve.length)},${Y(p[key])}`).join(" ")} style={{ fill: "none", stroke: colour, strokeWidth: 1.5, strokeDasharray: dash }} />;
  const pt1 = fuzzy?.point, pt2 = post?.point, st1 = fuzzy?.step, st2 = post?.step; // #1555: a step where no threshold reaches the crossing
  const stepText = (s) => tr("no threshold reaches the crossing: the score jumps from {r1}% in {a1}% of the area to {r2}% in {a2}% (Nd {nd} at the nearer one)", { r1: (100 * s.below.rate).toFixed(0), a1: (100 * s.below.area).toFixed(0), r2: (100 * s.above.rate).toFixed(0), a2: (100 * s.above.area).toFixed(0), nd: Number.isFinite(s.nd) ? s.nd.toFixed(1) : "—" });
  const stepShort = (key, s) => tr(key, { r: (100 * s.below.rate).toFixed(0), a: (100 * s.below.area).toFixed(0) }); // the nearer side of the jump; the tooltip says both
  const nd = (p) => p && Number.isFinite(p.nd) && `Nd ${p.nd.toFixed(1)}`;
  return (
    <div>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>{tr("Share of occurrences found")}</div>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={tr("Prediction-area plot")} style={{ display: "block" }}>
        <line x1={pl} x2={w - pr} y1={h - pb} y2={h - pb} style={{ stroke: "var(--color-border)" }} /><line x1={pl} x2={pl} y1={pt} y2={h - pb} style={{ stroke: "var(--color-border)" }} />
        {[0, 0.5, 1].map((v) => <text key={v} x={pl - 3} y={Y(v) + 3} textAnchor="end" fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>{v * 100}%</text>)}
        {line(fuzzy, "rate", "#D55E00")}{line(fuzzy, "area", "#D55E00", "3 3")}{line(post, "rate", "#0072B2")}{line(post, "area", "#0072B2", "3 3")}
        <text x={w - pr} y={h - 5} textAnchor="end" fontSize={fontSizes.xs} style={{ fill: "var(--color-text-muted)" }}>{tr("score threshold, low → high")}</text>
      </svg>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 8px", fontSize: "var(--font-size-xs)", marginTop: 4 }} title={`${tr("Where they cross:")} ${[nd(pt1) || (st1 && stepText(st1)), nd(pt2) || (st2 && stepText(st2))].filter(Boolean).join(", ")} ${tr("(Yousefi & Carranza 2015; Nd = 1 is no better than chance)")}`}>
        {/* TASKS.csv #1730 — under 10 occurrence cells: counts on the step, no Nd */}
        {(pt1 || st1) && <span style={{ color: "#D55E00" }}>● {pt1 ? (fuzzy.nTrain < 10 ? tr("fuzzy {k} of {n} occurrence cells in {a}% of the area", { k: pt1.hits, n: fuzzy.nTrain, a: (100 * pt1.area).toFixed(0) }) : tr("Fuzzy {r} % in {a} %", { r: (100 * pt1.rate).toFixed(0), a: (100 * pt1.area).toFixed(0) })) : stepShort("Fuzzy {r} % in {a} %", st1)}</span>}
        {(pt2 || st2) && <span style={{ color: "#0072B2" }}>● {pt2 ? (post.nTrain < 10 ? tr("posterior {k} of {n} occurrence cells in {a}% of the area", { k: pt2.hits, n: post.nTrain, a: (100 * pt2.area).toFixed(0) }) : tr("Posterior {r} % in {a} %", { r: (100 * pt2.rate).toFixed(0), a: (100 * pt2.area).toFixed(0) })) : stepShort("Posterior {r} % in {a} %", st2)}</span>}
      </div>
      <div style={{ ...note, marginTop: 4 }}>{tr("Solid: occurrences. Dashed: area.")}</div>
    </div>
  );
}

// TASKS.csv #997 — the sidebar's shared controls (sidebarStyles.js, #704), not a seventh button and select shape; the
// buttons sit in rows here, so not full width
const sel = { ...smallSel, fontFamily: "inherit", maxWidth: "100%" };
const row = { display: "flex", alignItems: "center", gap: 4, color: "var(--color-text-secondary)" };
const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
const amber = { color: "var(--color-warn-text)" }, warnNote = { ...note, ...amber }, pair = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 6.2em), 1fr))", gap: 8, alignItems: "end" };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1); // a list's own words, at the start of a line
const OPERATOR_NAMES = { and: "fuzzy AND (min)", or: "fuzzy OR (max)", product: "algebraic product", sum: "algebraic sum", gamma: "gamma" };
// a list in a box, under its name
const pick = (name, list, below = null) => <label className="tl-field"><span>{name}</span><div className="tl-box">{list}</div>{below}</label>;
// how the favour rises (or falls) with the value
const Ramp = ({ down = false }) => { const d = down ? "M2 3H13L29 17H38" : "M2 17H11L27 3H38"; return <svg width="40" height="20" viewBox="0 0 40 20" aria-hidden="true" style={{ flexShrink: 0 }}><path d={`${d}V19H2Z`} fill="var(--color-tile-bg)" /><path d={d} fill="none" stroke="var(--color-tile-icon)" strokeWidth="2" strokeLinejoin="round" /></svg>; };
const linkBtn = { background: "none", border: "none", padding: "0 2px", color: "var(--color-text-secondary)", cursor: "pointer", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const pBtn = { ...sidebarBtn, width: "auto", marginBottom: 0, fontFamily: "inherit" };
