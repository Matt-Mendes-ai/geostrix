// TASKS.csv #1052 (review #1016, resource geologist / QP) — the grade-tonnage table and curve of a block model, at cutoffs
import { shellComparison } from "../lib/shellCompare.js"; // TASKS.csv #3679
import { readCutoffs } from "../lib/cutoffTable.js"; // TASKS.csv #4225
// the user lists (or quantiles of the values) and a density the user enters (no default, as #264), with the
// exploration-target cautionary statement beside it and a stamped CSV. The sums are lib/gradeTonnage.js.
import { unsampledWord } from "../lib/holeType.js"; // TASKS.csv #3513
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download } from "./icons.js";
import { gradeCautions } from "../lib/gradeCautions.js"; // TASKS.csv #5779
import ShellNotLimiting from "./ShellNotLimiting.jsx"; // TASKS.csv #5618, #5614
import { volumeWithheld } from "../lib/paneSteps.js"; // TASKS.csv #5720
import { withheldText } from "../lib/shellWithheld.js";
import { withheldSolid } from "../lib/withoutFigures.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import MoreFold from "./MoreFold.jsx";
import AdvancedFold from "./AdvancedFold.jsx"; // TASKS.csv #5779
import { Field } from "./toolParts.jsx";
import { axisTicks } from "../lib/numberFormat.js";
import { t as tr, fmtNum } from "../lib/i18n.js";
import { threeFigures as sig, exactFigure } from "../lib/tonnageFigures.js"; // TASKS.csv #5387
import { saveFile } from "../lib/desktop.js";
import { openHelp } from "../lib/help.js"; // TASKS.csv #3597
import AssayStaleBadge from "./AssayStaleBadge.jsx"; // TASKS.csv #3686
import HeightsRecord from "./GradeEstimationHeightsRecord.jsx"; // TASKS.csv #5543
import AlongRecord from "./AlongRecord.jsx"; // TASKS.csv #5990
import CheckRecord from "./GradeEstimationCheckRecord.jsx"; // TASKS.csv #5987
import { holeOutLine } from "../lib/crossValRows.js";
import { useOneHole } from "./useOneHole.js"; // TASKS.csv #6055
import { oneHoleLine, ONE_HOLE_DROP } from "../lib/oneHole.js";
import { toExportCsv } from "../lib/tabular.js";
import { stampLines, withStamp, NOT_A_RESOURCE } from "../lib/provenance.js";
import { valueUnit, valueColumnName } from "../lib/blockModelExport.js";
import { metalColumns } from "../lib/gradeTonnage.js"; // TASKS.csv #1577
import { shareAtOrAbove } from "../lib/metalCarriers.js"; // TASKS.csv #3784
import { ONE_HOLE_SHARE } from "../lib/modelSupport.js"; // TASKS.csv #6136
import { gradeTonnageTable, gradeTonnageRows, autoCutoffs, cutoffPct /* #1747 */, metalOf, sgSummary, EXPLORATION_TARGET_CAUTION, blocksInsideSolid, gradeTonnageByBench, curveRuns, tonnesShown /* #4667 */ } from "../lib/gradeTonnage.js"; // blocksInsideSolid: #1949; gradeTonnageByBench: #1957; curveRuns: #4629
import { useStore } from "../lib/store.jsx"; // TASKS.csv #1216
import { surfaceClosure } from "../lib/solidChoices.js"; // TASKS.csv #2061, #5336
import { version as APP_VERSION } from "../../package.json";
import { gradeUnitLabel } from "../lib/geochem.js"; // TASKS.csv #2218
import { densityRangeOf } from "../lib/densityRange.js"; // TASKS.csv #3587
import { nearestCodeLookup, densityByCode, intervalCodePoints, codesByMetres, codeDensitiesOf, setCodeDensitiesOf } from "../lib/densityByCode.js"; // TASKS.csv #2550; codesByMetres: #3013; per layer: #4871
import { numericSourceChoices, sourceLabel } from "../lib/numericSources.js"; // TASKS.csv #3109
import { densityMeansByCode } from "../lib/densityFromLog.js"; // TASKS.csv #3109 / #3081
import { blockModelLattice } from "../lib/estimationMeta.js"; // TASKS.csv #3012
import { sgMethodsText } from "../lib/sgMethodsText.js"; // TASKS.csv #3595
import { poolBasis, poolBasisLine, decadesText, typesText } from "../lib/poolBasis.js"; // TASKS.csv #3598
import { topCutOf, topCutLine } from "../lib/topCutNote.js"; // TASKS.csv #3783 — the cap the estimate was made under
import { sameLattice, densityFromModel, isDensityModel } from "../lib/densityFromModel.js"; // TASKS.csv #3012; isDensityModel: #3172
import { keptDensities } from "../lib/densityFromModel.js"; // TASKS.csv #4865
import { repeatedBlocks, blockAt } from "../lib/repeatedBlocks.js"; // TASKS.csv #5549
import { blockDensities, densityFileText, densityRule, modelTypedDensity } from "../lib/blockDensity.js"; // TASKS.csv #5762
import { blockDensityText } from "./BlockModelDensity.js";
import { desurveyHole } from "../lib/desurvey.js"; // TASKS.csv #2550 — the code intervals placed in 3D
import { joinLattice, setMembersOf, ownRecord /* #6096 */ } from "../lib/estimateSet.js"; // TASKS.csv #3014 part b
import { isTurned, turnedText } from "../lib/turnedBlocks.js"; // TASKS.csv #5304
import { setJoin, applyLimits, memberMeans, memberMeansByBench, memberMeanColumns, memberMetal, memberMetalColumns /* #3274 */ } from "../lib/setLimits.js"; // TASKS.csv #3014 part b
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926

const fmt = (v, d = 0) => (v == null || !Number.isFinite(v) ? "—" : fmtNum(v, { maximumFractionDigits: d }));
// TASKS.csv #3284 (Galore Creek review) — conceptual tonnages were printed to the tonne and the ounce ('Tonnes 2,894,940,928', 'Cu (t) 9,931,925.8')
// from 14 holes, under a caution that asks for ranges: tonnes and metal to three significant figures, the exact sum on hover and in the CSV
const exactTitle = (v) => (v == null || !Number.isFinite(v) ? undefined : tr("Exact: {v}; whole in the CSV. Conceptual: three figures shown.", { v: exactFigure(v) }));
const sig4 = (v) => (v == null || !Number.isFinite(v) ? "—" : fmtNum(Number(v.toPrecision(4)), { maximumFractionDigits: 10 })); // TASKS.csv #2548 — a typed cut-off (0.2323) as typed, not 0.232
// TASKS.csv #5779 — an axis from 0 to the round value at or above the highest one, and the tonnes in Mt or kt
const axisOf = (max) => { const t = axisTicks(0, max), step = t[1] || max, last = t[t.length - 1]; return last >= max * (1 - 1e-9) ? t : [...t, +(last + step).toPrecision(12)]; };
const scaleOf = (max, tonnes) => (max >= 1e6 ? [1e6, tonnes ? "Mt" : "Mm³"] : tonnes && max >= 1e3 ? [1e3, "kt"] : [1, tonnes ? "t" : "m³"]);

// setModels (#3014 part b): the set's other members when the model is an Estimation result not yet added (else they are found in the project)
export default function GradeTonnageModal({ model, epsg, onClose, setModels = null, oneHole = null }) { // oneHole: #6055
  const unit = valueUnit(model), metal = metalOf(unit);
  const element = model.params?.element || null, mcols = metalColumns(metal, element); // #1577
  const unitL = element && unit ? gradeUnitLabel(element, unit) : unit; // TASKS.csv #2218 — the label (g/t for gold in ppm); unit stays for the sums and the CSV — kg and troy oz for a precious metal, t otherwise
  const [cutoffText, setCutoffText] = useState(() => autoCutoffs(model.cells, { element, unit }).join(", "));
  const [density, setDensity] = useState(() => String(modelTypedDensity(model) ?? "")); // #4214 — the density typed for this model last time; not one its kept densities already hold (#5762)
  const { layers, customLayers = [], generatedSurfaces = [], collars = [], survey = [], desurveyMethod, voxelModels = [], updateVoxelModel, project: tonnageProject } = useStore(); // project: #3587 — the density range // collars / survey: #2550; voxelModels: #3012; customLayers: #3109
  const chips = unsampledWord(collars) === "chips"; // TASKS.csv #3513 — 'unsampled chips' on RC / aircore holes, as the Estimation says it (#3507)
  // TASKS.csv #1949 (Vulcan review) — the table inside a chosen closed solid, by block centre or by the share of each block inside
  // TASKS.csv #2061 (review #2013, Woodjam) — any watertight solid, as the Estimation dialog's 'Restrict to a modelled volume' takes: only Mine
  // Design solids carry closure 'closed', so an artificially closed grade shell (1.97 Mm³, watertight) was 'no closed solid in the project'
  const solids = useMemo(() => generatedSurfaces.filter((s) => s.vertices?.length >= 12 && s.indices?.length >= 12 && surfaceClosure(s) !== "open"), [generatedSurfaces]);
  const closureNote = (s) => (s?.closure === "artificial" ? tr(" Closed at its search or reach limit: volume assumed.") : "");
  // TASKS.csv #5613 — as the Estimation: not inside the grade shell unless chosen (#3706 did by default). The note below says both volumes, with 'Report inside it' one click away.
  const [solidId, setSolidId] = useState("");
  const [insideMode, setInsideMode] = useState("centre");
  const shellCmp = useMemo(() => shellComparison(model, solids), [model, solids]); // TASKS.csv #3679 — the element's grade shell beside an unrestricted model
  const solid = solids.find((s) => s.id === solidId) || null;
  // TASKS.csv #5549 — a model imported before the check may list a block twice: once when the rows agree, no table when they do not
  const repeats = useMemo(() => repeatedBlocks(model.cells), [model.cells]);
  const cellsOnce = useMemo(() => (repeats?.differ ? [] : repeats ? repeats.cells : model.cells), [repeats, model.cells]);
  const inside = useMemo(() => (solid ? blocksInsideSolid(cellsOnce, solid.vertices, solid.indices, { mode: insideMode }) : null), [cellsOnce, solid, insideMode]);
  const cellsInside = inside ? inside.cells : cellsOnce;
  // TASKS.csv #1957 (Vulcan review) — the sums bench by bench at one cutoff
  const [byBench, setByBench] = useState(false);
  const [benchH, setBenchH] = useState("");
  const [benchDatum, setBenchDatum] = useState("");
  const [benchCutoff, setBenchCutoff] = useState("");
  // TASKS.csv #3595 — over the holes this model was estimated from (params.holeIds), not every hole of the project: a Tom West model offered the
  // mean of all 559 holes' densities (2.967) where Tom West's own is 3.03. A model made before #3595 has no list: the whole layer, said so.
  // TASKS.csv #3598 — what the model pools: its holes' years and types, and whether a domain bounds it (lib/poolBasis.js)
  const pooled = useMemo(() => (model?.params?.holeIds ? poolBasis(model.params.holeIds, collars, model.params) : null), [model, collars]);
  // TASKS.csv #3784 — the checks that qualify the tonnage, repeated where it is read: the cap and the metal it removed, the gap to the nearest-neighbour
  // model, and how few composites carry the metal (from the estimate's record); the share of composites against blocks per cut-off is a column
  const { params: ownP, notRecorded } = useMemo(() => ownRecord(model?.params), [model]); // TASKS.csv #6096
  const compQ = ownP.compositeGrades?.quantiles || null;
  const { qualify, qualifyWarn } = useMemo(() => {
    const P = ownP, out = [], u = gradeUnitLabel(P.element, P.unit);
    let warn = false;
    if (P.capValue != null && P.capAudit) out.push(tr("Capped at {cap} {unit}: {k} of {n} samples, {pct}% of the metal removed.", { cap: P.capValue, unit: u, k: fmtNum(P.capAudit.nCapped ?? 0), n: fmtNum(P.capAudit.nSamples ?? 0), pct: Number(P.capAudit.pctMetalRemoved ?? 0).toFixed(1) }));
    const ck = P.estimateCheck;
    if (ck?.departPct != null && Math.abs(ck.departPct) >= 10) { out.push(tr(ck.departPct > 0 ? "Mean {pct}% above the nearest-neighbour model's ({est} against {nn} {unit}, {n} blocks): high grades spread. See the swaths in Estimation." : "Mean {pct}% below the nearest-neighbour model's ({est} against {nn} {unit}, {n} blocks).", { pct: Math.round(Math.abs(ck.departPct)), est: ck.estimateMean, nn: ck.nearestNeighbourMean, unit: u, n: fmtNum(ck.blocks ?? 0) })); if (ck.departPct >= 20) warn = true; }
    const mc = P.metalCarriers;
    if (mc?.halfFrom > 0 && mc.composites > 0) { out.push(tr("Half the metal is in {k} of {n} composites; the top ten hold {p}%.", { k: fmtNum(mc.halfFrom), n: fmtNum(mc.composites), p: Math.round(100 * mc.tenHighestShare) })); if (mc.halfFrom <= Math.max(20, 0.05 * mc.composites)) warn = true; }
    return { qualify: out, qualifyWarn: warn };
  }, [ownP]);
  const modelHoles = useMemo(() => (Array.isArray(model?.params?.holeIds) && model.params.holeIds.length ? new Set(model.params.holeIds) : null), [model]);
  const densityRange = densityRangeOf(tonnageProject), densityRangeArr = [densityRange.min, densityRange.max], sgLayer = useMemo(() => { const s = modelHoles ? sgSummary((layers?.sg || []).filter((r) => modelHoles.has(r.hole_id)), densityRange) : sgSummary(layers?.sg, densityRange); return s ? { ...s, holes: modelHoles ? modelHoles.size : null } : null; }, [layers?.sg, modelHoles, densityRange.min, densityRange.max]); // #1216; the range: #3587; the model's holes: #3595
  const [fromSg, setFromSg] = useState(false); // the density is the SG layer's until it is typed over
  const [interpOnly, setInterpOnly] = useState(false); // #1409 — count only blocks the estimate classed interpolated
  const hasSupport = useMemo(() => model.cells.some((c) => typeof c.support === "string"), [model.cells]);
  // TASKS.csv #4225 (Kendal review) — '0,5' became the cut-offs 0 and 5: read as side 4's Geochem boxes read a list (#4186: a decimal comma, ';' or spaces between values)
  const cutRead = useMemo(() => readCutoffs(cutoffText), [cutoffText]), cutoffs = useMemo(() => [...new Set(cutRead.values)], [cutRead]);
  const rho = Number(density) > 0 ? Number(density) : null;
  // TASKS.csv #4214 (Kendal review) — a typed density was forgotten on reopening: kept with the block model (not the SG layer's mean, which is read again)
  useEffect(() => { if (rho && !fromSg && model?.id != null && Number(model.tonnageDensity) !== rho && voxelModels.some((m) => m.id === model.id)) updateVoxelModel?.(model.id, { tonnageDensity: rho, tonnageTyped: true }); }, [rho, fromSg]); // the model and the store's updater are fixed while the dialog is open
  const topCut = topCutOf(model.params); // #3783
  // TASKS.csv #3788 — the elements of this estimate that were mostly the detection floor and were kept as low grades: their contained metal is largely the limit, not a measurement
  const floorKept = (Array.isArray(model.params?.floorValues) ? model.params.floorValues : []).filter((f) => (f.mode || "keep") === "keep");
  // TASKS.csv #3825 (#3788) — a member over half on the floor: its 'contained metal' would be mostly the limit times the tonnes (the review's 7,730,000 oz of silver), so none is given
  const floorHeavy = new Set(floorKept.filter((f) => Number(f.sharePct) > 50).map((f) => f.symbol));
  const beyondKnown = !!model.params?.beyondFlagged; // #2417 — blocks above / below every sample informing them
  const logKnown = Number(model.params?.unsampledLogFilledM) > 0; // #2721 — unsampled metres filled from a picked log
  // TASKS.csv #2550 (review #2486) — a density per code of a logged layer (Weathering: fresh rock about 2.7, clay-weathered 1.8-2.0), each block
  // taking the nearest logged interval within reach; the Density above is the default (no code within reach, or no density typed)
  const codeLayers = useMemo(() => ["weath", "litho", "alt"].filter((k) => (layers?.[k] || []).some((r) => r.value != null && String(r.value).trim() !== "")), [layers]);
  const [densityLayer, setDensityLayer] = useState("");
  const [densityKept, setDensityKept] = useState(false); // TASKS.csv #3297
  // TASKS.csv #4871 — kept per layer: Lithology's code A no longer takes the density typed for Weathering's A
  const [codeDensityAll, setCodeDensityAll] = useState({});
  const codeDensity = codeDensitiesOf(codeDensityAll, densityLayer);
  const setCodeDensity = (upd) => setCodeDensityAll((all) => setCodeDensitiesOf(all, densityLayer, upd));
  // TASKS.csv #3013 (WA iron review) — the first 30 codes by NAME had boxes: SC, SNAM, SONAM and TNAM (the second ore strand) took the default
  // without a word. All the layer's codes now, those the blocks take first (most blocks first), then the rest by logged metres (#2993's order);
  // 30 shown until 'Show all'
  const [allCodes, setAllCodes] = useState(false);
  const layerCodesAll = useMemo(() => (densityLayer ? codesByMetres(layers?.[densityLayer] || []).map((c) => c.code) : []), [densityLayer, layers]);
  const cellMax = useMemo(() => model.cells.reduce((m, c) => Math.max(m, c.dx || 0, c.dy || 0, c.dz || 0), 0), [model.cells]);
  const reachM = Math.max(50, 3 * cellMax);
  const codeOf = useMemo(() => {
    if (!densityLayer || densityLayer.startsWith("model:")) return null; // a block model's density: #3012
    const byHole = new Map(collars.map((c) => [c.hole_id, c])), surveyBy = new Map();
    for (const s of survey || []) { if (!surveyBy.has(s.hole_id)) surveyBy.set(s.hole_id, []); surveyBy.get(s.hole_id).push(s); }
    const traces = new Map(), pts = [], step = Math.max(2, cellMax / 2 || 2);
    for (const r of layers?.[densityLayer] || []) {
      const code = String(r.value ?? "").trim(), f = Number(r.from), t = Number(r.to);
      if (!code || !(t > f) || !byHole.has(r.hole_id)) continue;
      if (!traces.has(r.hole_id)) traces.set(r.hole_id, desurveyHole(byHole.get(r.hole_id), surveyBy.get(r.hole_id) || [], desurveyMethod));
      const tr0 = traces.get(r.hole_id);
      if (!tr0?.length) continue;
      for (const q of intervalCodePoints(tr0, f, t, code, step)) pts.push(q);
    }
    return nearestCodeLookup(pts, reachM);
  }, [densityLayer, layers, collars, survey, desurveyMethod, cellMax, reachM]);
  const byCode = useMemo(() => (codeOf ? densityByCode(codeOf, codeDensity, rho) : null), [codeOf, codeDensity, rho]);
  // TASKS.csv #3109 / #3081 — the boxes filled from a downhole log's mean per code (Downhole logs' code table, #2951), the log's valid range and
  // the density range applied; what was taken and what was not is said under the boxes and in the CSV's header
  const logChoices = useMemo(() => (densityLayer && !densityLayer.startsWith("model:") ? numericSourceChoices({ layers, customLayers, models: false }) : []), [densityLayer, layers, customLayers]);
  const [logFill, setLogFill] = useState(null); // { label, layer, taken, outside, few, readings, notLogged, validRange, outOfRange, range }
  const fillFromLog = (key) => {
    const ch = logChoices.find((c) => c.key === key);
    if (!ch) return;
    const r = densityMeansByCode(ch, { layers, customLayers }, layers?.[densityLayer] || [], { range: densityRangeArr }); // #3587 — the project's range
    setCodeDensity((p) => ({ ...p, ...r.fill }));
    setLogFill({ ...r, label: ch.label, layer: densityLayer });
  };
  // TASKS.csv #3012 (WA iron review) — the density from a block model on the same blocks (Estimation's 'Match <model>' puts a density estimate
  // there): each block takes its value when it lies in DENSITY_RANGE (t/m³), else the Density field; the review's tonnage could only use one
  // typed density though the project had a density log estimated onto the same blocks
  const latticeOf = useMemo(() => blockModelLattice(model), [model]), joinOn = useMemo(() => joinLattice(model), [model]); // joinOn: #5304, a turned model's set
  const turnedDensity = isTurned(model) && voxelModels.some((m) => m.cells?.length && isDensityModel(m)); // #5304 — said where it would be picked
  // TASKS.csv #3014 part b — limits on the set's other elements (a block counts only when it meets each one) and their means beside the grade
  const members = useMemo(() => {
    if (!joinOn || !model.params?.set) return [];
    const list = setModels || setMembersOf(model, voxelModels);
    return list.filter((m) => m.cells?.length && m.params?.element && m.params.element !== element).map((m) => ({ element: m.params.element, unit: m.params.unit || valueUnit(m), name: m.name, col: valueColumnName(m), cells: m.cells }));
  }, [joinOn, model, setModels, voxelModels, element]);
  const join = useMemo(() => (members.length ? setJoin(joinOn, members) : null), [members, joinOn]);
  const [limits, setLimits] = useState({}); // { element: { op: "max" | "min", value } }
  const limitList = useMemo(() => members.map((m) => limits[m.element] || { op: "max", value: "" }), [members, limits]);
  const limited = useMemo(() => (join ? applyLimits(cellsInside, join, limitList) : null), [join, cellsInside, limitList]);
  const cellsUsed = limited ? limited.cells : cellsInside;
  const limitText = limited?.active.length ? limited.active.map((m) => `${members[m].element} ${limitList[m].op === "min" ? ">=" : "<="} ${Number(limitList[m].value)} ${members[m].unit || ""}`.trim()).join(" and ") : "";
  // #3014 part b — not the other elements of this model's set: they are grades on the same blocks (Al2O3 at 1.8-10 % would read as a density)
  const densityModels = useMemo(() => (latticeOf ? voxelModels.filter((m) => m !== model && m.id !== model.id && m.cells?.length && !(model.params?.set?.id && m.params?.set?.id === model.params.set.id) && isDensityModel(m) /* #3172 */ && sameLattice(blockModelLattice(m), latticeOf)) : []), [voxelModels, model, latticeOf]);
  const densityModel = densityLayer.startsWith("model:") ? densityModels.find((m) => `model:${m.id}` === densityLayer) || null : null;
  const byModel = useMemo(() => (densityModel ? densityFromModel(densityModel.cells, latticeOf, rho, densityRangeArr) : null), [densityModel, latticeOf, rho, densityRange.min, densityRange.max]); // #3587
  // TASKS.csv #5762 (Matt's decision, 2026-12-25) — the densities kept with the blocks count until one is typed here, or taken from codes or a density model: the shared rule, lib/blockDensity.js
  const keptMean = useMemo(() => blockDensities(cellsOnce)?.mean ?? null, [cellsOnce]);
  const own = useMemo(() => (byModel || byCode ? null : densityRule(cellsUsed, rho)), [byModel, byCode, cellsUsed, rho]), ownOf = own && !own.from.typed ? own.of : null, blockOf = byModel?.of || byCode?.of || ownOf;
  const modelUse = useMemo(() => { if (!byModel) return null; let k = 0, sum = 0, f = 0; for (const c of cellsUsed) { if (byModel.has(c)) { k++; sum += byModel.of(c); } else f++; } return { k, f, mean: k ? sum / k : null }; }, [byModel, cellsUsed]); // #3012
  const blockCodes = useMemo(() => { if (!codeOf) return new Map(); const m = new Map(); for (const c of cellsUsed) { const code = codeOf(c); if (code != null) m.set(code, (m.get(code) || 0) + 1); } return m; }, [codeOf, cellsUsed]); // #3013
  const layerCodesOrdered = useMemo(() => [...[...blockCodes].sort((a, b) => b[1] - a[1]).map(([c]) => c), ...layerCodesAll.filter((c) => !blockCodes.has(c))], [blockCodes, layerCodesAll]);
  const layerCodes = allCodes ? layerCodesOrdered : layerCodesOrdered.slice(0, 30);
  const untypedCodes = useMemo(() => [...blockCodes].filter(([c]) => !(Number(codeDensity[c]) > 0)).sort((a, b) => b[1] - a[1]), [blockCodes, codeDensity]); // #3013 — named under the table
  // the blocks per density, for the line under the table (counted here, not inside the table's sums, so a cutoff change does not add up)
  const densityUse = useMemo(() => {
    if (!codeOf) return null;
    const m = new Map();
    for (const c of cellsUsed) { const code = codeOf(c), k = code != null && Number(codeDensity[code]) > 0 ? code : null; m.set(k, (m.get(k) || 0) + 1); }
    return [...m.entries()].sort((x, y) => y[1] - x[1]).map(([code, n]) => ({ code, n, rho: code == null ? rho : Number(codeDensity[code]) }));
  }, [codeOf, cellsUsed, codeDensity, rho]);
  // #3012 — a density model gives tonnes with no single density typed; TASKS.csv #2637 — so do per-code densities that every block counted takes
  // (the WA iron strands, all filled from the density log: the table hid the tonnes until a default nobody used was typed)
  const tonnesOn = !!byModel || tonnesShown(cellsUsed, { density: rho, densityOf: blockOf }); // #4667
  const rows = useMemo(() => gradeTonnageTable(cellsUsed, { cutoffs, density: rho, unit, interpolatedOnly: interpOnly, beyondKnown, logKnown, densityOf: blockOf }), [cellsUsed, cutoffs, rho, unit, interpOnly, beyondKnown, logKnown, blockOf]);
  const means = useMemo(() => (join ? memberMeans(cellsUsed, join, { cutoffs, interpolatedOnly: interpOnly, densityOf: blockOf }) : null), [join, cellsUsed, cutoffs, interpOnly, blockOf]); // #3014 part b
  const benchCut = cutoffs.includes(Number(benchCutoff)) ? Number(benchCutoff) : cutoffs[0];
  const hasHeavy = rows.some((r) => r.mostlyOneHoleShare !== undefined); // #6136
  const benchRows = useMemo(() => (byBench && Number(benchH) > 0 && benchCut != null ? gradeTonnageByBench(cellsUsed, { cutoff: benchCut, benchH: Number(benchH), datum: Number(benchDatum) || 0, density: rho, unit, interpolatedOnly: interpOnly, densityOf: blockOf }) : []), [byBench, benchH, benchDatum, benchCut, cellsUsed, rho, unit, interpOnly, blockOf]); // #1957; densityOf: #2637 — the same density as the main table
  // TASKS.csv #3171 — the set's other elements bench by bench, over the blocks each bench row counts
  const benchMeans = useMemo(() => (join && benchRows.length ? memberMeansByBench(cellsUsed, join, { cutoff: benchCut, benchH: Number(benchH), datum: Number(benchDatum) || 0, interpolatedOnly: interpOnly, densityOf: blockOf }) : null), [join, benchRows, cellsUsed, benchCut, benchH, benchDatum, interpOnly, blockOf]);
  // TASKS.csv #3270 (Galore Creek review) — with a density per block, a row counts only the blocks that have one; the others are counted apart
  const perBlock = !!blockOf, noDensCol = perBlock && rows.some((r) => r.noDensityBlocks > 0 || r.volumeOnly), noDensBench = perBlock && benchRows.some((r) => r.noDensityBlocks > 0 || r.volumeOnly); // volumeOnly: #4629
  const anyVolumeOnly = perBlock && (rows.some((r) => r.volumeOnly) || benchRows.some((r) => r.volumeOnly));
  // TASKS.csv #3274 — the set's other elements' contained metal beside their means (with tonnes)
  const memberMcols = useMemo(() => members.map((m) => (floorHeavy.has(m.element) ? [] : metalColumns(metalOf(m.unit), m.element))), [members, model.params?.floorValues]); // floorHeavy follows model.params.floorValues
  const metalMembers = members.map((m) => (floorHeavy.has(m.element) ? { ...m, skipMetal: true } : m)); // #3825 — for the CSV's columns
  const memberMetalOn = tonnesOn && !!means && members.length > 0 && memberMcols.some((c) => c.length);
  const memberMetalLabel = (c, el) => (c.args ? tr(c.label, c.args) : c.key === "metal_kg" ? tr("{el} (kg)", { el }) : c.key === "metal_oz" ? tr("{el} (troy oz)", { el }) : tr(c.label));
  const shown = rows.find((r) => r.blocks > 0) || null, lowSupport = shown?.interpolatedShare != null && shown.interpolatedShare < 0.5;
  const merged = model.cells.some((c) => Number.isFinite(c.coverage));
  // TASKS.csv #6055 — the hole with most metal at each cut-off, and the metal without it, over what the table counts
  const oneRecord = model.params?.oneHoleCheck || null, oneCol = mcols[mcols.length - 1], mixed = ownOf && (own.from.none > 0 || own.from.min !== own.from.max);
  const oneName = tr("One-hole check"), oneLeft = (el) => (oneCol.args ? tr(oneCol.label, { el }) : /^metal_(kg|oz)$/.test(oneCol.key) ? memberMetalLabel(oneCol, el) : el); // "Without it (troy oz)"
  const one = useOneHole({ live: oneHole, record: oneRecord, cells: cellsOnce, element, unit: unitL, ready: tonnesOn && !!metal && (!!oneHole || !!oneRecord),
    basis: [solid ? `inside "${solid.name}" by ${insideMode}` : "the whole model", interpOnly ? "interpolated blocks only" : "every block", limitText && `limits ${limitText}`, byModel ? `density from "${densityModel.name}"${rho ? `, else ${rho}` : ""}` : byCode ? `density by ${densityLayer}: ${Object.entries(codeDensity).filter(([, v]) => Number(v) > 0).map(([c, v]) => `${c} ${Number(v)}`).join(", ")}${rho ? `, else ${rho}` : ""}` : mixed ? "the blocks' own densities" : "one density"].filter(Boolean).join("; "),
    view: { cells: cellsUsed, cutoffs, interpolatedOnly: interpOnly, densityOf: blockOf, whole: rows.map((r) => r.metal),
      metal: (cells) => { const a = solid ? blocksInsideSolid(cells, solid.vertices, solid.indices, { mode: insideMode }).cells : cells; return gradeTonnageTable(join ? applyLimits(a, join, limitList).cells : a, { cutoffs, density: rho, unit, interpolatedOnly: interpOnly, densityOf: blockOf }).map((r) => r.metal); } } }), oneShown = one.on && tonnesOn && !!oneCol;

  // the curve: tonnes (or volume without a density) and mean grade against the cutoff
  // TASKS.csv #5779 — drawn at the width it has, so its letters keep their size; the names are in the key over it, where no line goes (#5764)
  const plotRef = useRef(null), [W, setW] = useState(560), [mark, setMark] = useState(null); // mark: the cut-off of the row pointed at
  const drawn = rows.length > 1 && rows.some((r) => r.volumeM3 > 0); // #5917 — the plot is measured each time it appears
  useLayoutEffect(() => {
    const box = plotRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setW(Math.max(320, Math.floor(box.clientWidth))));
    ro.observe(box);
    return () => ro.disconnect();
  }, [drawn]);
  const H = 218, T = 12, B = 36;
  const xs = rows.map((r) => r.cutoff), qty = rows.map((r) => (tonnesOn ? r.tonnes : r.volumeM3) ?? null), gr = rows.map((r) => r.meanGrade); // #4629 — unknown is null: a gap
  const qm = Math.max(...qty.filter(Number.isFinite), 1), [qs, qu] = scaleOf(qm, tonnesOn), qt = axisOf(qm / qs), gt = axisOf(Math.max(...gr.filter(Number.isFinite), 1e-9));
  const room = (vs, text, least) => vs.reduce((w, v) => Math.max(w, 7 + 7 * text(v).length), least), L = room(qt, (v) => fmtNum(v), 46), R = room(gt, sig4, 44); // #5917 — '400,000' lost its first figure
  const x0 = Math.min(...xs, 0), xm = Math.max(...xs), x1 = xm > x0 ? xm : x0 + 1, q1 = qt[qt.length - 1] * qs, g1 = gt[gt.length - 1];
  const sx = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), sq = (v) => T + (1 - v / q1) * (H - T - B), sg = (v) => T + (1 - v / g1) * (H - T - B);
  // one line per unbroken run; a lone point between gaps as a dot
  const curve = (ys, sy, color, dash) => curveRuns(xs, ys).map((run) => (run.length > 1
    ? <polyline key={run[0][0]} fill="none" stroke={color} strokeWidth="2" strokeDasharray={dash} points={run.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} />
    : <circle key={run[0][0]} cx={sx(run[0][0])} cy={sy(run[0][1])} r="2.5" fill={color} />));
  const dots = (ys, sy, color) => xs.map((x, i) => (Number.isFinite(ys[i]) ? <circle key={x} cx={sx(x)} cy={sy(ys[i])} r="3" fill={color} /> : null));

  const exportCsv = () => {
    const vname = valueColumnName(model);
    const out0 = gradeTonnageRows(rows, { vname, density: tonnesOn ? (rho || (byModel ? "from the density model" : byCode ? "by code" : "kept with the blocks")) : null /* #3012: the tonnes column with a density model; #2637: or by code */, metal, columns: mcols, pctOf: cutoffPct(1, element, unit) != null ? (v) => cutoffPct(v, element, unit) : null }); // #1017 — rows in lib, tested; columns: #1577
    const extra = means ? memberMeanColumns(means, members.map((m) => ({ col: m.col, element: m.element }))) : null; // #3014 part b — the set's other elements beside the grade
    const extraM = memberMetalOn ? memberMetalColumns(means, metalMembers, { perBlock, rho }) : null; // #3274 — the members' contained metal
    const out1 = extra ? out0.map((r, i) => ({ ...r, ...extra[i], ...(extraM ? extraM[i] : {}) })) : out0;
    const out = one.record ? out1.map((r, i) => { const q = one.rowAt(rows[i].cutoff); return { ...r, most_metal_hole: q?.hole ?? "", most_metal_hole_pct: q?.sharePct ?? "", [`${oneCol.key}_without_it`]: q?.changePct == null ? "" : Number((rows[i].metal * oneCol.factor * (1 + q.changePct / 100)).toPrecision(6)), without_it_change_pct: q?.changePct ?? "" }; }) : out1; // #6055
    const stamp = stampLines({ tool: "Grade-tonnage table", version: APP_VERSION, epsg, params: [
      ...(pooled ? [poolBasisLine(pooled)] : []), // #3598
      ...(topCut ? [topCutLine(model.params, unitL)] : []), // #3783
      ...(floorKept.length ? [`Detection floor: ${floorKept.map((f) => (f.kind === "flagged" ? `${f.symbol} ${f.sharePct}% of results below detection, stored at about ${f.floor}` : `${f.symbol} ${f.sharePct}% of results at ${f.floor}`)).join("; ")} (the half-limit, kept as a low grade): the contained metal of these elements is largely the detection limit, not a measurement`] : []), // #3788
      `Block model: ${model.name} (${model.cells.length} blocks, source ${model.source || "import"}) | value ${vname}${unit ? ` in ${unit}` : " (no unit stated)"}`,
      ...(repeats ? [`Repeated blocks: ${repeats.same} row(s) with the same centre, size and value as another, counted once`] : []), // #5549
      ...(solid ? [`Inside the solid: ${solid.name}${solid.closure === "artificial" ? " (closed artificially at its search or reach limit: its volume is an assumption)" : ""} | ${insideMode === "share" ? `each block counted by the share of ${inside.exact ? "its volume inside" : "it inside (2 x 2 x 2 sample points)"}: ${inside.inside} wholly inside, ${inside.partial} partly, ${inside.outside} outside` : `blocks counted whole by their centre: ${inside.inside} inside, ${inside.outside} outside`}${withheldSolid(solid) ? ` | ${withheldSolid(solid)}` : ""}`] : []), // #1949; #5720
      ...(byBench && benchRows.length ? [`By bench: ${benchH} m benches from a datum of ${Number(benchDatum) || 0} m, at the ${benchCut} ${unit || ""} cutoff; a block spanning two benches is split by its vertical overlap`] : []), // #1957
      ...(members.length ? [`Set: ${model.params.set.elements.join(", ")} (one estimate, the same blocks) | ${limitText ? `limits: ${limitText}; a block counts only when it meets every limit (${limited.failed} block(s) failed${limited.active.map((m) => (limited.missing[m] ? `, ${limited.missing[m]} with no ${members[m].element} value left out` : "")).join("")})` : "no limits"} | mean_<element>: the member's ${tonnesOn ? "tonnage" : "volume"}-weighted mean over the blocks counted at each cutoff${memberMetalOn ? " | <element>_<t, mlb, kg or oz>: the member's contained metal, its mean x the tonnes of the counted blocks that have a value of it (no price, recovery or equivalent grade)" : ""}`] : []), // #3014 part b
      // TASKS.csv #3109 — the per-code densities in the header (they were not written anywhere in the file)
      ...(byCode ? [`Density by ${densityLayer === "weath" ? "Weathering" : densityLayer === "litho" ? "Lithology" : "Alteration"}: each block takes the nearest logged interval within ${Math.round(reachM)} m and its code's density: ${Object.entries(codeDensity).filter(([, v]) => Number(v) > 0).map(([c, v]) => `${c} ${Number(v)}`).join(", ") || "none typed"}; other blocks take the Density below${logFill && logFill.layer === densityLayer && logFill.taken.length ? ` | filled from the mean of the log "${logFill.label}" per code (${logFill.readings} readings${logFill.validRange ? `, its valid range ${logFill.validRange.map((v) => (Number.isFinite(v) ? v : "open")).join(" to ")}` : ""}; means outside ${logFill.range[0]}-${logFill.range[1]} t/m3 not taken${logFill.outside.length ? `: ${logFill.outside.map((t) => t.code).join(", ")}` : ""}), then as shown` : ""}`] : []),
      ...(byModel ? [`Density by block: the block model "${densityModel.name}" on the same blocks, its value where it is ${densityRange.min}-${densityRange.max} t/m3 (${byModel.stats().taken} of the model's blocks), else the Density below${byModel.stats().twice ? `; ${byModel.stats().twice} block(s) with two different densities count as none` : ""}`] : []), // #3012; twice: #5549
      `Density: ${rho ? (fromSg ? `${rho} t/m3, length-weighted mean of ${sgLayer.n} Specific gravity rows${sgLayer.holes ? ` of the ${sgLayer.holes} holes this model was estimated from` : " (the whole layer)"}, ${sgLayer.min}-${sgLayer.max}${sgLayer.left ? `, ${sgLayer.left} outside ${sgLayer.range.min}-${sgLayer.range.max} t/m3 left out` : ""}${sgLayer.methods ? ` (${sgLayer.methods.measured} measured, ${sgLayer.methods.calculated} calculated${sgLayer.methods.other ? `, ${sgLayer.methods.other} other` : ""} by the "${sgLayer.methods.field}" column)` : ""} (one value for every block)` : `${rho} t/m3, entered by the user (${byModel ? "the blocks the density model does not cover" : "one value for every block"}${own?.from.over ? ", not the blocks' own densities" : ""})`) : byModel ? "no default entered: a block the density model does not cover has no tonnes" /* #3012 */ : ownOf ? densityFileText(own.from) /* #5762 */ : tonnesOn ? "no default entered: every block counted takes its code's density (above)" /* #2637 */ : "not entered: volumes only"}${merged ? " | merged blocks counted at their COVERAGE share" : ""}`,
      perBlock && rows.some((r) => r.tonnes > 0) ? `Mean grade: tonnage-weighted (block volume x its density) over the blocks with a density at or above the cut-off; blocks, volume and tonnes count those blocks only${noDensCol ? "; blocks_no_density / volume_no_density_m3: the blocks at the cutoff left out for want of a density" : ""}` : "Mean grade: volume-weighted over the blocks at or above the cut-off", // #3270
      ...(tonnesOn && anyVolumeOnly ? ["volume_only_no_density = yes: no block of that row has a density, so it keeps them all by volume (its mean grade volume-weighted), with blank tonnes and metal; its blocks_no_density counts them all, and in another row the blocks left out"] : []), // #4629
      ...(hasSupport ? [interpOnly ? "Blocks: only those the estimate classed interpolated" : "Blocks: every estimated block; interpolated_pct / one_hole_pct give the volume share by support"] : []), // #1409
      ...(hasHeavy ? [`one_hole_pct: volume in blocks with samples from one hole only | mostly_one_hole_pct: volume in blocks with at least ${ONE_HOLE_SHARE * 100} % of the weight from one hole, those included; "not known" where a block has no record of it`] : []), // #6136
      ...(logKnown ? [`from_log_metal_pct: about the share of the metal from the readings of the log "${model.params.unsampledLog}" x ${model.params.unsampledLogFactor} that filled the unsampled metres (picked by the user)`] : []), // #2721
      ...(beyondKnown ? [`beyond_samples_metal_pct: share of the metal in blocks wholly above or below every sample informing them | unsampled metres: ${model.params?.unsampledMetres || "not known (left out)"}`] : []), // #2417
      ...(model.params?.closedAtSearch ? ["The grade shell these blocks come from is partly closed at its search or reach limit: the volume depends on it"] : []), // #5540
      ...(model.params?.holeOutCheck ? [holeOutLine(model.params.holeOutCheck)] : []), // #5987
      ...(one.record ? [oneHoleLine(one.record)] : []), // #6055
      EXPLORATION_TARGET_CAUTION,
    ] });
    const benchOut = byBench && benchRows.length ? gradeTonnageRows(benchRows.map((r) => ({ ...r, cutoff: benchCut })), { vname, density: tonnesOn ? (rho || "per block") : null, metal, columns: mcols }) : null; // #1957; the table's own rows and columns: #4629
    // TASKS.csv #3171 — the set's other elements per bench, in the main table's column names (rows in the same order: highest bench first)
    const benchExtra = benchOut && benchMeans ? memberMeanColumns(benchMeans, members.map((m) => ({ col: m.col, element: m.element }))) : null;
    const benchExtraM = benchExtra && memberMetalOn ? memberMetalColumns(benchMeans, metalMembers, { perBlock, rho }) : null;
    if (benchExtra) benchOut.forEach((r, i) => Object.assign(r, benchExtra[i], benchExtraM ? benchExtraM[i] : {}));
    saveFile({ suggestedName: `${String(model.name).replace(/[^a-z0-9_-]+/gi, "_")}_grade_tonnage${solid ? "_inside_solid" : ""}${benchOut ? "_by_bench" : ""}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(toExportCsv(benchOut || out), stamp) });
  };

  const th = { textAlign: "end", padding: "4px 8px", color: "var(--color-text-secondary)", fontWeight: 600, borderBottom: "1px solid var(--color-border)" };
  const td = { textAlign: "end", padding: "4px 8px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--color-border-light)" };
  const th0 = { ...th, textAlign: "start" }, td0 = { ...td, textAlign: "start" };
  const inp = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "4px 6px", color: "var(--color-text)", fontSize: "var(--font-size-base)", minHeight: 30, boxSizing: "border-box" };
  const tick = { display: "flex", alignItems: "center", gap: 6, minHeight: 30, fontSize: "var(--font-size-sm)" };
  const partMeans = !!means && means.some((r) => r.means.some((x) => x.covered != null && x.covered < 0.9995)), needDens = !rho && (noDensCol || noDensBench), benched = byBench && benchRows.length > 0;
  const line = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
  // TASKS.csv #5779 — one screen: the choices in a row, the table at once, the curve beside the short cautions ("In full": the whole sentences), Export CSV as the one gold button.
  // TASKS.csv #4615 — as wide as its tables when 1160 px is not enough (a set's metal columns), never wider than the window; the resize corner (#3594) still works
  const resultRef = useRef(null);
  const [resultW, setResultW] = useState(null);
  const cautions = gradeCautions({ params: ownP, unitL, shown, lowSupport: hasSupport && !interpOnly && lowSupport, beyondKnown, topCut, floorKept, noMetalFor: members.filter((m) => floorHeavy.has(m.element)).map((m) => m.element), pooled, modelUse: modelUse && !rho ? modelUse : null, untyped: tonnesOn ? untypedCodes : [], tr, fmtNum });
  const saved = updateVoxelModel && model.id != null && voxelModels.some((m) => m.id === model.id) && (rho || byModel || byCode), codeBoxes = densityLayer && layerCodes.length > 0;
  const ofSet = tr("limits from the set"), holds = [saved && tr("keep the density"), members.length > 0 && ofSet, codeBoxes && tr("density per code")].filter(Boolean); // what the fold has for this model
  const helpCard = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 }}>{tr(EXPLORATION_TARGET_CAUTION)}</div>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5, marginTop: 6 }}>{tonnesOn && <>{tr("Tonnes and metal are shown to three significant figures: they are conceptual. Hover for the exact sum.")}{" "}</>}{/* #3284 */}{perBlock && rows.some((r) => r.tonnes > 0) ? tr("Mean grade is tonnage-weighted; blocks with no density are left out.") : tr("Mean grade is volume-weighted over the blocks at or above each cut-off.")}</div>
      <button data-btn-own="" type="button" className="gs-btn gs-btn--sm" style={{ marginTop: 6 }} data-dialog-help-page="grade-tonnage" onClick={() => openHelp("grade-tonnage")} aria-label={tr("Help: {name}", { name: tr("Grade-tonnage") })} title={tr("Help for this tool (F1, works offline)")}>{tr("Help")}</button>{/* TASKS.csv #3452 — the help page of the tool */}
    </details>
  );
  const steps = [
    { key: "result", label: tr("Result"), primary: { label: <><Download size={14} /> {tr("Export CSV")}</>, onClick: exportCsv, disabled: !rows.length || !!repeats?.differ }, render: () => (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", minWidth: 0 }} ref={resultRef}>
        <div style={{ display: "flex", gap: "8px 12px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <Field label={tr("Cut-offs ({unit})", { unit: unitL || tr("no unit stated") })}>
            <input value={cutoffText} onChange={(e) => setCutoffText(e.target.value)} style={{ ...inp, width: 230 }} aria-label={tr("Cut-offs, separated by commas")} /></Field>
          <Field label={tr("Density (t/m³)")} title={!rho && !perBlock ? tr("Enter a density to get tonnes: no default is assumed.") : undefined}>
            <NumberInput suggested={fromSg} allowEmpty min={0} step={0.01} value={density} placeholder={keptMean && !densityLayer ? String(+keptMean.toFixed(2)) : tr("required for tonnes")} onChange={(v) => { setDensity(v == null ? "" : String(v)); setFromSg(false); if (v == null && model?.tonnageDensity) updateVoxelModel?.(model.id, { tonnageDensity: null, tonnageTyped: undefined }); /* #5762 — cleared: not back on reopening */ }} style={{ ...inp, width: 150, ...(tonnesOn ? {} : { borderColor: "var(--color-warn-border)", background: "var(--color-warn-bg)" }) }} /></Field>
          {(codeLayers.length > 0 || densityModels.length > 0 || turnedDensity) && <Field label={tr("Density by")} title={tr("A density per code of a logged layer: each block takes the nearest logged interval within {r} m; the rest take the Density field.", { r: Math.round(reachM) })}>{/* #2550 */}
            <select value={densityLayer} onChange={(e) => setDensityLayer(e.target.value)} style={{ ...inp, maxWidth: 200 }} aria-label={tr("Density by")}><option value="">{ownOf ? tr("the blocks' own") : tr("one value")}</option>{codeLayers.map((k) => <option key={k} value={k}>{k === "weath" ? tr("Weathering") : k === "litho" ? tr("Lithology") : tr("Alteration")}</option>)}{densityModels.map((m) => <option key={m.id} value={`model:${m.id}`}>{tr("the block model \"{name}\" (same blocks)", { name: m.name })}</option>)/* #3012 */}{turnedDensity && <option disabled>{turnedText(model)}</option>}</select></Field>}
          <Field label={tr("Inside the solid")}>
            <select value={solidId} onChange={(e) => setSolidId(e.target.value)} style={{ ...inp, maxWidth: 220 }} aria-label={tr("Solid to report inside")}><option value="">{solids.length ? tr("— the whole model —") : tr("— no closed solid —")}</option>{solids.map((s) => <option key={s.id} value={s.id}>{s.name}{s.closure === "artificial" ? ` · ${tr("closed artificially")}` : ""}</option>)}</select></Field>
          {solid && <Field label={tr("Count")}>
            <select value={insideMode} onChange={(e) => setInsideMode(e.target.value)} style={inp} aria-label={tr("Count blocks")}><option value="centre">{tr("by centre")}</option><option value="share">{tr("by share inside")}</option></select></Field>}
          <label style={tick}><input type="checkbox" checked={byBench} onChange={(e) => setByBench(e.target.checked)} />{tr("By bench")}</label>
          {byBench && <Field label={tr("Bench height (m)")}><NumberInput allowEmpty min={0} value={benchH} onChange={(v) => setBenchH(v == null ? "" : String(v))} style={{ ...inp, width: 90, ...(Number(benchH) > 0 ? {} : { borderColor: "var(--color-warn-border)", background: "var(--color-warn-bg)" }) }} aria-label={tr("Bench height")} title={tr("Enter the bench height: the floors sit at the datum plus whole benches.")} /></Field>}
          {byBench && <Field label={tr("Datum (m)")}><NumberInput allowEmpty value={benchDatum} onChange={(v) => setBenchDatum(v == null ? "" : String(v))} placeholder="0" style={{ ...inp, width: 80 }} aria-label={tr("Bench datum")} /></Field>}
          {byBench && cutoffs.length > 1 && <Field label={tr("at cut-off")}><select value={benchCut ?? ""} onChange={(e) => setBenchCutoff(e.target.value)} style={inp} aria-label={tr("Bench table cut-off")}>{cutoffs.map((c) => <option key={c} value={c}>{sig(c)}</option>)}</select></Field>}
          {hasSupport && <label style={tick}><input type="checkbox" checked={interpOnly} onChange={(e) => setInterpOnly(e.target.checked)} />{tr("Only interpolated blocks")}</label>}
          {metal && (oneHole || oneRecord || model.params?.tool === "Grade estimation") && <label style={tick} title={!oneHole && !oneRecord ? tr("Runs from an Estimation result.") : !tonnesOn ? tr("Enter a density to get tonnes: no default is assumed.") : undefined}><input data-one-hole="" type="checkbox" checked={one.on} disabled={!tonnesOn || (!oneHole && !oneRecord)} onChange={(e) => one.setOn(e.target.checked)} />{oneName}{one.progress != null && ` ${Math.round(100 * one.progress)} %`}</label>}{/* #6055 */}
        </div>
        {(cutRead.rejected.length > 0 || sgLayer) && <div style={{ display: "flex", gap: "4px 12px", flexWrap: "wrap", alignItems: "center", fontSize: "var(--font-size-sm)" }}>
          {cutRead.rejected.length > 0 && <span role="status" data-cutoffs-read="" style={{ color: "var(--color-warn-text)" }}>{tr("Ignored: {v}", { v: cutRead.rejected.join(", ") })}</span>}{/* #4225 */}
          {sgLayer && <button type="button" className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }} title={(sgLayer.holes ? tr("The length-weighted mean of the {n} Specific gravity rows of the {h} holes this model was estimated from, {min} to {max}. One value for every block.", { n: sgLayer.n, h: sgLayer.holes, min: sgLayer.min, max: sgLayer.max }) : tr("The length-weighted mean of the Specific gravity layer: {n} rows, {min} to {max}. One value for every block.", { n: sgLayer.n, min: sgLayer.min, max: sgLayer.max })) + (sgLayer.methods ? " " + sgMethodsText(sgLayer.methods) : "")} onClick={() => { setDensity(String(sgLayer.mean)); setFromSg(true); }}>{sgLayer.holes ? tr("Use the SG of this model's holes ({v})", { v: sgLayer.mean }) : tr("Use the SG layer's mean ({v})", { v: sgLayer.mean })}</button>}{/* #3595 */}
          {sgLayer?.left > 0 && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)" }}>{tr("{n} density value(s) outside {min}–{max} t/m³ left out of the mean (range: Data QC).", { n: fmtNum(sgLayer.left), min: sgLayer.range.min, max: sgLayer.range.max })}</span> /* TASKS.csv #3587 — the tonnage line says how many */}
        </div>}
        {holds.length > 0 && <AdvancedFold summary={tr("Fine-tune… ({list})", { list: holds.join(", ") })} changes={limitText ? [ofSet] : []} open={!!codeBoxes} style={{ marginBottom: 0 }}>
          {/* TASKS.csv #3297 (#2637's rest) — the density used here kept with the saved block model: a DENSITY column per block in its exports */}
          {updateVoxelModel && model.id != null && voxelModels.some((m) => m.id === model.id) && (rho || byModel || byCode) && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
              <button type="button" className="gs-btn gs-btn--sm" style={{ cursor: "pointer" }} title={tr("Writes each block's density into the block model: its CSV, OMF and VTK exports carry a DENSITY column.")}
                onClick={() => { const { cells, kept, none } = keptDensities(model.cells, { of: byModel?.of || byCode?.of || null, fallback: rho }); /* #4865 — replaces: a block the new source misses loses its old density */ updateVoxelModel(model.id, { cells, params: { ...(model.params || {}), densityKept: byModel ? "density model" : byCode ? `by ${densityLayer}` : "one value", densityDefault: rho, densityKeptBlocks: kept, densityKeptNone: none }, tonnageDensity: null, tonnageTyped: undefined /* #5762 — it is in the blocks now */ }); setDensityKept(true); }}>{tr("Keep this density with the block model")}</button>
              {densityKept && <span>{tr("Kept: the block model now carries a density per block (a DENSITY column in its exports).")}</span>}
            </div>
          )}
          {/* TASKS.csv #3014 part b — limits from the set: each other element's ceiling or floor */}
          {members.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "center", marginBottom: 8, fontSize: "var(--font-size-sm)" }}>
              <span title={tr("A block counts only if it meets every limit typed; a block missing a limited element is left out.")}>{tr("Limits from the set:")}</span>
              {members.map((m, i) => (
                <label key={m.element} style={{ display: "flex", alignItems: "center", gap: 4 }}>{m.element}
                  <select value={limitList[i].op} onChange={(e) => setLimits((p) => ({ ...p, [m.element]: { ...limitList[i], op: e.target.value } }))} style={inp} aria-label={tr("Limit on {el}", { el: m.element })}><option value="max">≤</option><option value="min">≥</option></select>
                  <NumberInput allowEmpty value={limitList[i].value} placeholder={tr("none")} onChange={(v) => setLimits((p) => ({ ...p, [m.element]: { ...limitList[i], value: v == null ? "" : String(v) } }))} style={{ ...inp, width: 70 }} aria-label={tr("Limit value of {el}", { el: m.element })} />{m.unit ? gradeUnitLabel(m.element, m.unit) : ""}
                </label>
              ))}
            </div>
          )}
          {limited?.active.length > 0 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 6, lineHeight: 1.5 }}>{tr("{n} of {all} block(s) meet the limits; {f} fail them.", { n: fmtNum(limited.cells.length), all: fmtNum(cellsInside.length), f: fmtNum(limited.failed) })}{limited.active.filter((m) => limited.missing[m]).map((m) => " " + tr("{k} block(s) with no {el} value are left out.", { k: fmtNum(limited.missing[m]), el: members[m].element })).join("")}</div>}
          {densityLayer && layerCodes.length > 0 && logChoices.length > 0 && ( /* TASKS.csv #3109 / #3081 */
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-sm)" }} title={tr("Each code's mean of a downhole log over its intervals (Downhole logs' table by code). Codes with a mean outside {lo}-{hi} t/m³ or under 3 readings are left as they are.", { lo: densityRange.min, hi: densityRange.max })}>{tr("Fill from a log's mean per code")}
              <select value="" onChange={(e) => fillFromLog(e.target.value)} style={{ ...inp, maxWidth: 260 }} aria-label={tr("Fill the densities from a log's mean per code")}><option value="">{tr("choose a log…")}</option>{logChoices.map((c) => <option key={c.key} value={c.key}>{c.unit && c.unit !== "as logged" ? `${sourceLabel(c)} (${c.unitLabel || c.unit})` : sourceLabel(c)}</option>)}</select></label>
          )}
          {logFill && logFill.layer === densityLayer && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: logFill.taken.length ? "var(--color-text-secondary)" : "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.5 }}>{/* #3109 / #3081 */}
            {logFill.taken.length ? tr("Filled {k} code(s) from the mean of \"{log}\" per code ({n} readings{vr}): {list}.", { k: logFill.taken.length, log: logFill.label, n: fmtNum(logFill.readings), vr: logFill.validRange ? tr(", its valid range {lo} to {hi}, {out} outside left out", { lo: Number.isFinite(logFill.validRange[0]) ? logFill.validRange[0] : "—", hi: Number.isFinite(logFill.validRange[1]) ? logFill.validRange[1] : "—", out: fmtNum(logFill.outOfRange) }) : "", list: logFill.taken.slice(0, 12).map((t) => `${t.code} ${t.mean.toFixed(2)}`).join(", ") + (logFill.taken.length > 12 ? "…" : "") }) : tr("No code took a density from \"{log}\".", { log: logFill.label })}
            {logFill.outside.length ? " " + tr("Not taken, the mean outside {lo}-{hi} t/m³ (not a density?): {list}.", { lo: logFill.range[0], hi: logFill.range[1], list: logFill.outside.slice(0, 8).map((t) => `${t.code} ${Number(t.mean.toPrecision(3))}`).join(", ") }) : ""}
            {logFill.few.length ? " " + tr("Fewer than 3 readings: {list}.", { list: logFill.few.slice(0, 8).map((t) => t.code).join(", ") }) : ""}
            {logFill.notLogged ? " " + tr("{n} readings lie in no interval of the layer.", { n: fmtNum(logFill.notLogged) }) : ""}
          </div>}
          {densityLayer && layerCodes.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginBottom: 8, fontSize: "var(--font-size-sm)" }}>{/* #2550 */}
              {layerCodes.map((code) => <label key={code} title={blockCodes.has(code) ? tr("{n} block(s) of this model take this code", { n: fmtNum(blockCodes.get(code)) }) : tr("No block of this model takes this code")} style={{ display: "flex", alignItems: "center", gap: 4 }}>{code}<NumberInput allowEmpty min={0} step={0.01} value={codeDensity[code] ?? ""} placeholder={density || tr("default")} onChange={(v) => setCodeDensity((p) => ({ ...p, [code]: v == null ? "" : String(v) }))} aria-label={tr("Density of {code} (t/m³)", { code })} style={{ ...inp, width: 70 }} /></label>)}
              {layerCodesOrdered.length > 30 && <button type="button" onClick={() => setAllCodes((v) => !v)} className="gs-btn gs-btn--sm" style={{ width: "auto", cursor: "pointer" }}>{allCodes ? tr("Show first 30") : tr("Show all {n}", { n: layerCodesOrdered.length })}</button>}{/* #3013 */}
            </div>
          )}
        </AdvancedFold>}
        {repeats && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.5 }}>{repeats.differ ? tr("{n} block(s) listed twice with different values (first at {p}): no tonnage.", { n: fmtNum(repeats.differ), p: blockAt(repeats.at) }) : tr("{n} repeated block(s) counted once.", { n: fmtNum(repeats.same) })}</div>}{/* TASKS.csv #5549 */}
        <div style={{ overflowX: "auto" }}>
          <table data-grade-tonnage="" style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-base)" }}>
            <thead><tr>
              <th style={th0}>{unitL ? tr("Cut-off ({unit})", { unit: unitL }) : tr("Cut-off")}</th>{tonnesOn && <th style={th}>{tr("Tonnes")}</th>}<th style={th}>{unitL ? tr("Mean grade ({unit})", { unit: unitL }) : tr("Mean grade")}</th>
              {tonnesOn && mcols.map((c) => <th key={c.key} style={th}>{element ? memberMetalLabel(c, element) : tr(c.label, c.args)}</th>)/* #3286 (4) */}<th style={th}>{tr("Blocks")}</th><th style={th}>{tr("Volume (m³)")}</th>
              {hasSupport && <th style={th} title={tr("Volume share in blocks between holes, surrounded by their samples")}>{tr("Interpolated")}</th>}
              {hasHeavy && <th style={th} title={tr("Volume with at least {p} % of the weight from one hole", { p: ONE_HOLE_SHARE * 100 })}>{tr("Mostly one hole")}</th>}{/* #6136 */}
              {beyondKnown && <th style={th} title={tr("Metal in blocks wholly above or below their samples")}>{tr("Beyond the samples")}</th>}
              {(compQ || notRecorded) && <th style={th} title={tr("Share of composites (by length) and of blocks at or above this cut-off. More blocks: the grade was spread.")}>{tr("Composites / blocks")}</th>}{/* #3784 */}
              {oneShown && [tr("Hole with most metal"), oneLeft(tr("Without it"))].map((h) => <th key={h} style={th} title={tr("Its samples give the most metal at this cut-off. Without it: estimated again, brown when {p} % lower or more. Only listed holes were tested.", { p: ONE_HOLE_DROP })}>{h}</th>)}{/* #6055 */}
              {logKnown && <th style={th} title={tr("Metal (about) from the log filling the unsampled metres")}>{tr("From the log")}</th>}{/* #2721 */}
              {members.map((m) => <th key={m.element} style={th} title={tr("{el}'s mean over the blocks counted at this cut-off, weighted as the mean grade is", { el: m.element })}>{m.unit ? tr("Mean {el} ({unit})", { el: m.element, unit: gradeUnitLabel(m.element, m.unit) }) : tr("Mean {el}", { el: m.element })}</th>)}{/* #3014 part b */}
              {memberMetalOn && members.map((m, i) => memberMcols[i].map((c) => <th key={`${m.element}_${c.key}`} style={th} title={tr("{el} contained in the counted blocks that have a value of it: its mean times their tonnes. No price, recovery or equivalent grade.", { el: m.element })}>{memberMetalLabel(c, m.element)}</th>))}{/* #3274 */}
            {noDensCol && <th style={th} title={tr("Blocks at this cut-off with no density: left out of the row (its blocks, volume, grade and tonnes)")}>{tr("No density")}</th>}{/* #3270 */}
            </tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={r.cutoff} onMouseEnter={() => setMark(r.cutoff)} onMouseLeave={() => setMark(null)} style={mark === r.cutoff ? { background: "var(--color-selected-bg)" } : undefined}>
                <td style={td0}>{sig4(r.cutoff)}{cutoffPct(r.cutoff, element, unit) != null ? ` (${sig4(cutoffPct(r.cutoff, element, unit))} %)` : ""}</td>{/* #1747 — a base metal in ppm: its cut-off in % too */}{tonnesOn && <td style={td} title={exactTitle(r.tonnes)}>{sig(r.tonnes)}</td>}<td style={td}>{sig(r.meanGrade)}</td>
                {tonnesOn && mcols.map((c) => <td key={c.key} style={td} title={r.metal == null ? undefined : exactTitle(r.metal * c.factor)}>{r.metal == null ? "—" : sig(r.metal * c.factor) /* #2404 — millions of pounds; #3284 — every tonnage and metal: 3 significant figures */}</td>)}<td style={td}>{fmt(r.blocks)}</td><td style={td} title={exactTitle(r.volumeM3)}>{sig(r.volumeM3)}</td>{/* #4214 — rounded as the tonnes */}
                {/* TASKS.csv #4614 — the support cells beside their headers (#4214 moved the headers here, the cells into the bench rows) */}{hasSupport && <td style={td}>{r.interpolatedShare == null ? "—" : `${Math.round(r.interpolatedShare * 100)} %`}</td>}
                {hasHeavy && <td data-mostly-one-hole="" style={td} title={r.singleHoleShare == null ? undefined : tr("One hole only: {p} %", { p: Math.round(r.singleHoleShare * 100) })}>{r.mostlyOneHoleShare != null ? `${Math.round(r.mostlyOneHoleShare * 100)} %` : r.volumeM3 > 0 ? tr("Not known") : "—"}</td>}{/* #6136 */}
                {beyondKnown && <td style={td}>{r.beyondShare == null ? "—" : `${Math.round(r.beyondShare * 100)} %`}</td>}
                {notRecorded && !compQ && i === 0 && <td data-not-recorded="" rowSpan={rows.length} style={{ ...td, color: "var(--color-text-secondary)" }}>{tr("Not recorded")}</td>}{/* TASKS.csv #6096 — the first metal's figures, in a set saved before */}
                {compQ && (() => { const c = shareAtOrAbove(compQ, r.cutoff), b = cellsUsed.length ? r.blocks / cellsUsed.length : null; return <td style={{ ...td, ...(c != null && b != null && b >= 1.5 * c && b - c >= 0.05 ? { color: "var(--color-warn-text)" } : {}) }}>{c == null ? "—" : `${Math.round(c * 100)} %`} / {b == null ? "—" : `${Math.round(b * 100)} %`}</td>; })()}{/* #3784 */}
                {oneShown && (() => { const q = one.rowAt(r.cutoff), d = q?.changePct == null ? null : Math.round(q.changePct), wraps = { ...td, whiteSpace: "normal" } /* the percentage goes under in a narrow window */, none = one.waiting ? "…" : "—"; return <><td style={wraps}>{q?.hole == null ? none : <><bdi>{q.hole}</bdi>, <span style={{ whiteSpace: "nowrap" }}>{Math.round(q.sharePct)} %</span></>}</td><td style={{ ...wraps, ...(q?.changePct <= -ONE_HOLE_DROP ? { color: "var(--color-warn-text)" } : {}) }}>{d == null ? none : <>{sig(r.metal * oneCol.factor * (1 + q.changePct / 100))} <bdi dir="ltr" style={{ whiteSpace: "nowrap" }}>({d < 0 ? "−" : d > 0 ? "+" : ""}{Math.abs(d)} %)</bdi></>}</td></>; })()}{/* #6055 */}
                {logKnown && <td style={td}>{r.logShare == null ? "—" : `${Math.round(r.logShare * 100)} %`}</td>}{/* #2721 */}
                {means && means.find((x) => x.cutoff === r.cutoff)?.means.map((x, m) => <td key={members[m].element} style={td} title={x.covered != null && x.covered < 0.9995 ? tr("{el} has a value in {p} % of this volume", { el: members[m].element, p: Math.round(x.covered * 100) }) : undefined}>{sig(x.mean)}{x.covered != null && x.covered < 0.9995 ? "*" : ""}</td>)}{/* #3014 part b */}
                {memberMetalOn && members.map((m, i) => { const x = means.find((q) => q.cutoff === r.cutoff)?.means[i]; const vals = memberMetal(x, { perBlock, rho, unit: m.unit, element: m.element }); return memberMcols[i].map((c, j) => <td key={`${m.element}_${c.key}`} style={td} title={exactTitle(vals[j]?.value)}>{vals[j]?.value == null ? "—" : sig(vals[j].value) /* #3284 */}</td>); })}{/* #3274 */}
                {noDensCol && <td style={td}>{r.volumeOnly ? tr("all") : fmt(r.noDensityBlocks || 0)}</td>}{/* #3270 */}
              </tr>))}</tbody>
          </table>
        </div>
        {one.error && <div role="alert" style={{ ...line, color: "var(--color-danger-icon-strong)" }}>{oneName}: {one.error.message}</div>}
        {oneShown && rows.some((r) => one.rowAt(r.cutoff)?.surface === "whole") && <div data-one-surface="" style={line}>{tr("The surface used every hole.")}</div>}{/* #5990: drawn through the ore of the hole left out too */}
        {(anyVolumeOnly || partMeans || merged || needDens) && <div style={line}>{[anyVolumeOnly && tr("No density: volume-weighted, no tonnes."), partMeans && tr("* mean of blocks with a value."), merged && tr("Partial blocks: filled share only."), needDens && tr("Blocks with none need a Density.")].filter(Boolean).join(" ")}</div>}{/* #3270; #4629; #5779: whole sentences in "In full" */}
        {solid && inside && <div style={line}>{insideMode === "share" ? tr("Inside \"{name}\": {a} wholly, {b} by their share, {c} outside.", { name: solid.name, a: inside.inside, b: inside.partial, c: inside.outside }) : tr("Inside \"{name}\": {a} by centre, {c} outside.", { name: solid.name, a: inside.inside, c: inside.outside })}{closureNote(solid)}</div>}
        <HeightsRecord params={model.params} />{/* #5543 */}
        <AlongRecord params={model.params} line />{/* #5990 */}
        <CheckRecord params={model.params} />{/* #5987 */}
        {tonnesOn && own && (fromSg || !own.from.typed || own.from.over) && <div data-density-used="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 6 }}>{fromSg ? tr("Density {d} t/m³: SG mean.", { d: rho }) : blockDensityText(own.from)}</div>}{/* TASKS.csv #4214 */}
        {byBench && benchRows.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 4 }}>{tr("Benches of {h} m from {d} m, cut-off {c} {unit}; split by overlap.", { h: benchH, d: Number(benchDatum) || 0, c: sig(benchCut), unit: unit || "" })}</div>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-base)" }}>
              <thead><tr>
                <th style={th0}>{tr("Bench floor (m)")}</th>{tonnesOn && <th style={th}>{tr("Tonnes")}</th>}<th style={th}>{unitL ? tr("Mean grade ({unit})", { unit: unitL }) : tr("Mean grade")}</th>
                {tonnesOn && mcols.map((c) => <th key={c.key} style={th}>{element ? memberMetalLabel(c, element) : tr(c.label, c.args)}</th>)/* #3286 (4) */}<th style={th}>{tr("Blocks")}</th><th style={th}>{tr("Volume (m³)")}</th>
                {hasSupport && <th style={th}>{tr("Interpolated")}</th>}
                {hasHeavy && <th style={th} title={tr("Volume with at least {p} % of the weight from one hole", { p: ONE_HOLE_SHARE * 100 })}>{tr("Mostly one hole")}</th>}{/* #6136 */}
                {benchMeans && members.map((m) => <th key={m.element} style={th} title={tr("{el}'s mean over the blocks counted at this cut-off, weighted as the mean grade is", { el: m.element })}>{m.unit ? tr("Mean {el} ({unit})", { el: m.element, unit: gradeUnitLabel(m.element, m.unit) }) : tr("Mean {el}", { el: m.element })}</th>)}{/* #3171 */}
                {benchMeans && memberMetalOn && members.map((m, i) => memberMcols[i].map((c) => <th key={`${m.element}_${c.key}`} style={th} title={tr("{el} contained in the counted blocks that have a value of it: its mean times their tonnes. No price, recovery or equivalent grade.", { el: m.element })}>{memberMetalLabel(c, m.element)}</th>))}{/* #3171 */}
                {noDensBench && <th style={th} title={tr("Blocks at this cut-off with no density: left out of the row (its blocks, volume, grade and tonnes)")}>{tr("No density")}</th>}{/* #3270 */}
              </tr></thead>
              <tbody>{benchRows.map((r) => (
                <tr key={r.floorRL}>
                  <td style={td0}>{fmt(r.floorRL, 1)}</td>{tonnesOn && <td style={td} title={exactTitle(r.tonnes)}>{sig(r.tonnes)}</td>}<td style={td}>{sig(r.meanGrade)}</td>
                  {tonnesOn && mcols.map((c) => <td key={c.key} style={td} title={r.metal == null ? undefined : exactTitle(r.metal * c.factor)}>{r.metal == null ? "—" : sig(r.metal * c.factor) /* #2404 — millions of pounds; #3284 — every tonnage and metal: 3 significant figures */}</td>)}<td style={td}>{fmt(r.blocks, 1)}</td><td style={td}>{fmt(r.volumeM3)}</td>
                  {hasSupport && <td style={td}>{r.interpolatedShare == null ? "—" : `${Math.round(r.interpolatedShare * 100)} %`}</td>}
                  {hasHeavy && <td data-mostly-one-hole="" style={td} title={r.singleHoleShare == null ? undefined : tr("One hole only: {p} %", { p: Math.round(r.singleHoleShare * 100) })}>{r.mostlyOneHoleShare != null ? `${Math.round(r.mostlyOneHoleShare * 100)} %` : r.volumeM3 > 0 ? tr("Not known") : "—"}</td>}{/* #6136 */}
                  {benchMeans && benchMeans.find((x) => x.floorRL === r.floorRL)?.means.map((x, m) => <td key={members[m].element} style={td} title={x.covered != null && x.covered < 0.9995 ? tr("{el} has a value in {p} % of this volume", { el: members[m].element, p: Math.round(x.covered * 100) }) : undefined}>{sig(x.mean)}{x.covered != null && x.covered < 0.9995 ? "*" : ""}</td>)}{/* #3171 */}
                  {benchMeans && memberMetalOn && members.map((mb, i) => { const x = benchMeans.find((q) => q.floorRL === r.floorRL)?.means[i]; const vals = memberMetal(x, { perBlock, rho, unit: mb.unit, element: mb.element }); return memberMcols[i].map((c, j) => <td key={`${mb.element}_${c.key}`} style={td} title={exactTitle(vals[j]?.value)}>{vals[j]?.value == null ? "—" : sig(vals[j].value)}</td>); })}{/* #3171 */}
                  {noDensBench && <td style={td}>{r.volumeOnly ? tr("all") : fmt(r.noDensityBlocks || 0, 1)}</td>}{/* #3270 */}
                </tr>))}</tbody>
            </table>
          </div>
        )}
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
        {drawn && (
          <div ref={plotRef} style={{ flex: "1.3 1 400px", minWidth: 0 }}>
            <div data-curve-key="" style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}><span style={{ color: "#2f6fe0" }}>— {tonnesOn ? tr("Tonnes ({unit})", { unit: qu }) : tr("Volume ({unit})", { unit: qu })}</span><span style={{ color: "#c0392b" }}>┄ {unitL ? tr("Mean grade ({unit})", { unit: unitL }) : tr("Mean grade")}</span></div>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={tr("Grade-tonnage curve")} style={{ display: "block" }} dir="ltr">
              {qt.map((v) => <g key={v}><line x1={L} x2={W - R} y1={sq(v * qs)} y2={sq(v * qs)} stroke="#e6e8eb" /><text x={L - 7} y={sq(v * qs) + 4} fontSize="12" textAnchor="end" fill="#2f6fe0">{fmtNum(v)}</text></g>)}
              {gt.map((v) => <text key={v} x={W - R + 7} y={sg(v) + 4} fontSize="12" fill="#c0392b">{sig4(v)}</text>)}
              {axisTicks(x0, x1).map((v) => <text key={v} x={sx(v)} y={H - B + 16} fontSize="12" textAnchor="middle" fill="#55606e">{sig4(v)}</text>)}
              {mark != null && xs.includes(mark) && <line data-curve-mark="" x1={sx(mark)} x2={sx(mark)} y1={T} y2={H - B} stroke="#a9c6e0" strokeWidth="2" />}
              {curve(qty, sq, "#2f6fe0")}
              {curve(gr, sg, "#c0392b", "5 3")}
              {dots(qty, sq, "#2f6fe0")}{dots(gr, sg, "#c0392b")}
              <text x={(L + W - R) / 2} y={H - 4} fontSize="12" textAnchor="middle" fill="#55606e">{tr("Cut-off ({unit})", { unit: unitL || "?" })}</text>
            </svg>
          </div>
        )}
          <div data-cautions-box="" style={{ flex: "1 1 340px", minWidth: 0, fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "7px 10px", lineHeight: 1.5 }}>
            <strong>{tr("Not a resource estimate.")}</strong>{" "}<MoreFold summary={tr("Why")} style={{ display: "inline-block", marginBottom: 0 }}>{tr(NOT_A_RESOURCE)}{" "}{tr(EXPLORATION_TARGET_CAUTION)}</MoreFold>
            {cautions.length > 0 && <ul style={{ margin: 0, paddingInlineStart: 16 }}>{cautions.map((c) => <li key={c}>{c}</li>)}</ul>}
            {shellCmp && !solid && ( /* TASKS.csv #3679; #5726 — seen with the figures */
              <div role="note" style={{ marginTop: 4 }}><ShellNotLimiting shell={shellCmp} />
              {!volumeWithheld(solids.find((s) => s.id === shellCmp.id)) /* #5720 */ && tr("At {cutoff} {unit}: model {m}, shell {s}.", { cutoff: shellCmp.cutoff, unit: unitL || unit /* #3792 (1) — g/t */, m: shellCmp.modelM3 < 1e4 ? `${Math.round(shellCmp.modelM3).toLocaleString()} m³` : `${(shellCmp.modelM3 / 1e6).toFixed(2)} Mm³`, s: shellCmp.shellM3 < 1e4 ? `${Math.round(shellCmp.shellM3).toLocaleString()} m³` : `${(shellCmp.shellM3 / 1e6).toFixed(2)} Mm³` })}{" "}
              <button type="button" onClick={() => setSolidId(shellCmp.id)} className="gs-btn gs-btn--sm">{tr("Report inside it")}</button>
              </div>
            )}
            {volumeWithheld(solid) && <div role="note" style={{ marginTop: 4 }}>{withheldText(solid)}</div>}{/* #5720 — its blocks are counted as asked; the solid itself has no volume */}
            {(cautions.length > 0 || notRecorded || modelUse || densityUse || anyVolumeOnly || partMeans || merged || needDens || (solid && inside) || benched) && <MoreFold summary={tr("In full")} style={{ margin: "4px 0 0" }}>
              {(anyVolumeOnly || partMeans || merged || needDens || (solid && inside) || benched) && <div style={{ ...line, marginBottom: 6 }}>{[anyVolumeOnly && tr("A row with no density at all is weighted by volume and has no tonnes."), partMeans && tr("* the element's estimate did not reach every block of that volume; the mean is over the blocks it has."), merged && tr("Partial blocks count only the share the model fills (COVERAGE)."), needDens && tr("Enter a Density to give the blocks with none a value: no default is assumed."), solid && inside && (insideMode === "share" ? tr("Inside \"{name}\": {a} block(s) wholly inside, {b} partly (counted by the share of each inside, from 2 × 2 × 2 sample points), {c} outside.", { name: solid.name, a: inside.inside, b: inside.partial, c: inside.outside }) : tr("Inside \"{name}\": {a} block(s) counted whole by their centre, {c} outside; a block the surface cuts is wholly in or wholly out here.", { name: solid.name, a: inside.inside, c: inside.outside })), benched && tr("Benches of {h} m from a datum of {d} m, at the {c} {unit} cut-off; a block spanning two is split by its overlap.", { h: benchH, d: Number(benchDatum) || 0, c: sig(benchCut), unit: unit || "" })].filter(Boolean).join(" ")}</div>}
              {model.params?.closedAtSearch && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 6 }}>{tr("Partly closed at its search or reach limit: volume depends on it.")}</div>}{/* #5540 */}
              {modelUse && <div style={{ fontSize: "var(--font-size-sm)", color: modelUse.f && !rho ? "var(--color-warn-text)" : "var(--color-text-secondary)", marginBottom: 6, lineHeight: 1.5 }}>{/* #3012 */}{tr("Density from the block model \"{name}\": {k} block(s) take its value (mean {m} t/m³), {f} take {d} (none there, or outside {lo}-{hi} t/m³).", { name: densityModel.name, k: fmtNum(modelUse.k), m: modelUse.mean == null ? "—" : modelUse.mean.toFixed(2), f: fmtNum(modelUse.f), d: rho ? tr("the Density field ({rho} t/m³)", { rho }) : tr("no density and are counted apart, in the No density column") /* #3270 */, lo: densityRange.min, hi: densityRange.max })}{byModel.stats().twice > 0 ? " " + tr("{n} with two densities count as none.", { n: fmtNum(byModel.stats().twice) }) : "" /* #5549 */}</div>}
              {untypedCodes.length > 0 && tonnesOn && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.5 }}>{/* #3013 */}{(() => { const list = untypedCodes.slice(0, 12).map(([c, n]) => tr("{code} ({n} blocks)", { code: c, n: fmtNum(n) })).join(", ") + (untypedCodes.length > 12 ? ", …" : ""); return rho ? tr("No density typed for {list}: their blocks take the default ({rho} t/m³).", { list, rho }) : tr("No density typed for {list}: left out, counted under No density.", { list }); })()}</div>}
              {densityUse && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 6, lineHeight: 1.5 }}>{/* #2550 */}{tr("Density by {layer}, the nearest logged interval within {r} m: {list}.", { layer: densityLayer === "weath" ? tr("Weathering") : densityLayer === "litho" ? tr("Lithology") : tr("Alteration"), r: Math.round(reachM), list: densityUse.map((d) => tr("{code} {rho} t/m³ ({n} blocks)", { code: d.code ?? tr("the default"), rho: d.rho ?? "—", n: d.n })).join("; ") })}{!tonnesOn ? " " + tr("Enter the default density to show the tonnes.") : ""}</div>}
              {beyondKnown && shown?.beyondShare > 0.1 && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.5 }}>{tr(chips ? "{p} % of the metal at the {c} cut-off is in blocks the estimate carried up or down the holes past every sample informing them. Unsampled chips count as not known unless the estimate filled them." : "{p} % of the metal at the {c} cut-off is in blocks the estimate carried up or down the holes past every sample informing them. Unsampled core counts as not known unless the estimate filled it.", { p: Math.round(shown.beyondShare * 100), c: sig(shown.cutoff) })}</div>}
              {notRecorded && <div role="note" style={{ ...line, marginBottom: 6 }}>{tr("Not recorded for {el}: its composites and checks. Run the estimate again to have them.", { el: ownP.element })}</div>}{/* #6096 */}
              {qualify.length > 0 && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: qualifyWarn ? "var(--color-warn-text)" : "var(--color-text-secondary)", marginBottom: 6, lineHeight: 1.5 }}>{qualify.join(" ")}</div>}{/* #3784 */}
              {topCut && (topCut.kind === "uncapped" || topCut.heavy) && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: topCut.heavy ? "var(--color-warn-text)" : "var(--color-text-secondary)", marginBottom: 6, lineHeight: 1.5 }}>{/* TASKS.csv #3783 — the cap and its metal are in #3784's line above; this says what it means for the ounces, or that there was none */}
                {topCut.kind === "uncapped" ? tr("Top cut: none. The highest samples entered the estimate at full grade; the contained metal rests on them.") : tr("A cap that removes this much changes the contained metal a lot: report the capped and the uncapped model side by side.")}
              </div>}
              {floorKept.length > 0 && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.5 }}>{/* TASKS.csv #3788 */}
                {tr("Mostly the detection floor: {list}. The half-limit was kept as a low grade, so their contained metal is largely the detection limit, not a measurement.", { list: floorKept.map((f) => (f.kind === "flagged" ? tr("{el} ({pct}% of results below detection, stored at about {floor})", { el: f.symbol, pct: f.sharePct, floor: +Number(f.floor).toPrecision(3) }) : tr("{el} ({pct}% of results at {floor})", { el: f.symbol, pct: f.sharePct, floor: f.floor }))).join("; ") })}
              {floorHeavy.size > 0 && members.some((m) => floorHeavy.has(m.element)) && <> {tr("{list}: more than half of the results are on the floor, so no contained metal is given for them.", { list: members.filter((m) => floorHeavy.has(m.element)).map((m) => m.element).join(", ") })}</>}{/* #3825 */}
              </div>}
              {pooled && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 6, lineHeight: 1.5 }}>{/* #3598 */}
                {pooled.years ? tr("This model pools {n} holes drilled {from}–{to} ({decades}).", { n: pooled.holes, from: pooled.years.min, to: pooled.years.max, decades: decadesText(pooled.years) }) : tr("This model pools {n} holes.", { n: pooled.holes })}
                {pooled.types ? " " + tr("Hole types: {types}.", { types: typesText(pooled.types) }) : ""}
                {" "}{pooled.domain ? tr("Domain: {d}.", { d: pooled.domain }) : pooled.volume ? tr("Inside {v} only.", { v: pooled.volume }) : tr("One domain: no geology model or domain bounds the estimate, so every hole's grade informs every block it reaches.")}
                {sgLayer?.methods && fromSg ? " " + sgMethodsText(sgLayer.methods) : ""}
              </div>}
              {hasSupport && !interpOnly && lowSupport && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.5 }}>{tr("Most of this volume is in extrapolated or unsupported blocks: the tonnage rests on grades the drilling does not surround.")}</div>}
            </MoreFold>}
          </div>
        </div>
      </div>) },
  ];
  useLayoutEffect(() => {
    const box = resultRef.current, panel = box?.closest("[data-step-dialog]");
    if (!box || !panel) return;
    const natural = (t) => { const w = t.style.width; t.style.width = "max-content"; const n = t.offsetWidth; t.style.width = w; return n; }; // its width with no cell wrapped
    const over = Math.max(0, ...[...box.querySelectorAll("table")].map((t) => natural(t) - box.clientWidth));
    if (over > 1) setResultW(Math.ceil(panel.offsetWidth + over + 2)); // the panel's width plus what the widest table overflows by
  }, [rows, benchRows, resultW]);
  return <StepDialog title={tr("Grade-tonnage: {name}", { name: model.name })} width={resultW ? `min(${resultW}px, 96vw)` : "min(1160px, 96vw)"} panelStyle={{ minWidth: "min(480px, 94vw)", maxWidth: "96vw", resize: "horizontal" /* #3594: drag its corner wider for a set's metal columns */ }} extra={<AssayStaleBadge params={model.params} />} onClose={onClose} steps={steps} at={0} onAt={() => {}} help={helpCard} cancelLabel={tr("Close")} inlineHint />;
}
