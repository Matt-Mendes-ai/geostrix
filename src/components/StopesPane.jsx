// TASKS.csv #1879 — the Mine Design tab's STOPE OUTLINES: a block model at a cut-off seen level by level, nothing thinner than the
// minimum mining width, a dilution skin, each patch a stope outline and a solid with its diluted tonnes and grade. The underground
// counterpart of the pit shell for a high-grade body. Maths in lib/stopeOutlines.js. Outlines, not a stope optimizer: no
// geotechnical, access or sequencing check. Every number is the user's (#264).
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx"; // TASKS.csv #5288
import React, { useMemo, useState } from "react";
import { Box, Download, Layers3 } from "./icons.js";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { useStore } from "../lib/store.jsx";
import { useProjectRun } from "../lib/useProjectRun.js"; // TASKS.csv #5486
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the outlines land only in the project they were run for
import { stopeRows, columnGrid, distinctLabels } from "../lib/stopeOutlines.js";
import { elementOfModel, gradeWithElement, gradeUnitText, cutoffUnits, pitMetalOf, priceUnitsFor, metalAmountText, metalCells, shortModelName } from "../lib/pitShell.js"; // TASKS.csv #2594; units: #2111; cutoffUnits: #2666; metal: #3795
import { blocksRefused } from "../lib/turnedBlocks.js"; // TASKS.csv #5766
import { runStopeOutlinesAsync } from "../lib/stopeOutlinesClient.js"; // TASKS.csv #2279 — off the UI thread
import { gradeCandidate } from "../lib/gradeCandidate.js"; // #1848
import { categoricalModels } from "../lib/geologyForward.js";
import { valueUnit } from "../lib/blockModelExport.js";
import { sgSummary } from "../lib/gradeTonnage.js";
import { densityRangeOf } from "../lib/densityRange.js"; // TASKS.csv #3587
import { toExportCsv, crsCell } from "../lib/tabular.js";
import { saveFile } from "../lib/desktop.js";
import { smallSel } from "../lib/sidebarStyles.js";
import { t as tr } from "../lib/i18n.js";
import FlatPanels from "./FlatPanels.jsx"; // TASKS.csv #2650
import CollarLevelsNote from "./CollarLevelsNote.jsx"; // TASKS.csv #2584 — the lowest collar used where collars stand on benches
import { stopeRuns, stopeIdsOnLevel, stopeStringIds, runModel } from "../lib/stopeRuns.js"; // TASKS.csv #1968
import NotOfferedGrades from "./NotOfferedGrades.jsx"; // TASKS.csv #2436
import { stopeGroundSource, groundGrid, flatBodyCheck, drillLevels } from "../lib/stopeGround.js"; // TASKS.csv #2438; drillLevels: #2284
import { stopeDipState } from "../lib/stopeDip.js"; // TASKS.csv #5114
import { pitCeiling } from "../lib/pitCeiling.js"; // TASKS.csv #1964 (the lookup is built in the worker, #2279)
import MiningWidthIntercepts from "./MiningWidthIntercepts.jsx"; // TASKS.csv #3796 — the narrow-vein route
import { modelSearchPlane } from "../lib/miningWidthIntercepts.js";
import TopCutNote from "./TopCutNote.jsx"; // TASKS.csv #3794
import { topCutCells, topCutRecord } from "../lib/topCutCells.js";
import { stopeEconomicsSetup, stopeValue, stopeValueCells, NOT_INCLUDED, priceFor } from "../lib/stopeEconomics.js"; // TASKS.csv #3797 — the optional economics
import { currencyOf, withCurrency, moneyText } from "../lib/currency.js"; // TASKS.csv #3797 (b)
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import MoreFold from "./MoreFold.jsx";
import { blockDensities, densityFileText, weighedModel } from "../lib/blockDensity.js"; // TASKS.csv #5762
import { blockDensityText } from "./BlockModelDensity.js";
import StepPane, { StepNumbers } from "./StepPane.jsx"; // TASKS.csv #4070 part 3
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { shownDay } from "../lib/localDate.js"; // TASKS.csv #5871
// TASKS.csv #3926 — NumberInput hands back a number (null when emptied); the handlers here read e.target.value, so it goes back to them as text
const asEvent = (fn) => (v) => fn({ target: { value: v == null ? "" : String(v) } });

const row = { display: "flex", alignItems: "center", gap: 6, justifyContent: "space-between", marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
const warn = { ...note, color: "var(--color-warn-text-strong)", marginTop: 4 };
const num = { ...smallSel, width: 84 };
const big = (v) => new Intl.NumberFormat(undefined, { notation: "compact", maximumSignificantDigits: 3 }).format(v);
const LEVEL_COLOURS = ["#e76f51", "#f4a261", "#e9c46a", "#2a9d8f", "#264653", "#8ab17d", "#bc6c25", "#6d597a"];
const EMPTY = { modelId: "", cutoff: "", levelH: "", zMin: "", zMax: "", minWidth: "", minLength: "", skin: "", density: "", dip: "", dipDir: "", pitId: "", pillar: "", crown: "", cutIn: "", price: "", priceUnit: "", recovery: "", miningCost: "", processingCost: "", otherCost: "" }; // price .. otherCost: #3797 — the optional economics // crown: #2438; cutIn: #2111 ("%" for a ppm model of a metal read in percent) // dip / dipDir: #1953; pitId / pillar: #1964
let stopeSeq = 0; // numbers each outline run, for the Result step (#4070)
// #1356 — the last result outlives the pane (this session); #5486: per project, with its run and message (useProjectRun)

// onAdd as the pit pane's (a solid into the generated surfaces); onRemove(id) takes one out again (#1887: a re-run replaces the
// stopes this pane put in the view)
// surfaces / meshOf (#1964): the generated surfaces (pit shells and designs to start below) and a surface's mesh in world E, N, Z
export default function StopesPane({ onAdd, onRemove, onClose, stopes = [], onShow = null, onRemoveMany = null, surfaces = [], meshOf = null }) { // stopes / onShow / onRemoveMany: TASKS.csv #1968
  const store = useStore();
  const { voxelModels = [], layers, project, terrain, collars = [] /* #2438 */, survey = [] /* #3634 */, setDesignStrings, designStrings = [], generatedSurfaces = [], setProjectCurrency, startProjectJob /* #3953 */ } = store; // generatedSurfaces: #1968 — the saved copy a Restore rebuilds from
  const [mine, keep, now] = useProjectRun(store, "stopes.pane"); // #5486
  const models = useMemo(() => { const cat = new Set(categoricalModels(voxelModels)); return voxelModels.filter((m) => gradeCandidate(m, (x) => cat.has(x))); }, [voxelModels]);
  const [f, setF] = useState(() => { const was = mine.job ? mine.form : mine.res?.inputs; return { ...EMPTY, ...(was || {}), modelId: was?.modelId && models.some((m) => (m.id ?? m.name) === was.modelId) ? was.modelId : models[0]?.id ?? models[0]?.name ?? "" }; });
  const res = mine.res ?? null;
  const msg = mine.msg ?? null, setMsg = (m) => keep({ msg: m });
  const [added, setAdded] = useState({ solids: false, strings: false });
  const busy = mine.job ? mine.busy ?? { level: 0, levels: 0 } : null; // #2279 — null, or { level, levels } while the worker runs
  const model = models.find((m) => (m.id ?? m.name) === f.modelId) || null;
  const ran = runModel(models, res); // #5035 — the model of the result shown, not one chosen since or of the same name
  const ranWeighed = useMemo(() => (ran && res ? weighedModel(ran, res.densityFrom.typed).model : ran), [ran, res]); // its blocks as the run weighed them (#5762)
  // TASKS.csv #3084 — other grades of the same blocks (SiO2, Al2O3, P beside Fe) over each stope's tonnes, as Pit shell's (#2995)
  const alsoCandidates = models.filter((m) => m !== model); // #3801 (2) — only what the tool accepts: not the geophysical models under 'Not offered'
  const [alsoIds, setAlsoIds] = useState([]);
  const alsoChosen = alsoCandidates.filter((m) => alsoIds.includes(m.id ?? m.name));
  const pits = useMemo(() => surfaces.filter((s) => s.type === "pit_shell" || s.type === "pit_design"), [surfaces]); // #1964
  const pit = pits.find((s) => s.id === f.pitId) || null;
  const unit = model ? valueUnit(model) || "" : "";
  const element = model ? elementOfModel(model) : null; // #2594 — 'Cut-off (% Li)', not 'Cut-off (%)'
  const stopeDensityRange = densityRangeOf(project), sg = useMemo(() => sgSummary(layers?.sg, stopeDensityRange), [layers?.sg, stopeDensityRange.min, stopeDensityRange.max]); // the range: #3587
  const ground = useMemo(() => stopeGroundSource(terrain, collars, survey), [terrain, collars, survey]); // #2438 — the ground the pit tools use
  const levels = useMemo(() => (ground.underground ? drillLevels(collars) : null), [ground.underground, collars]); // #2284 — the mine's drill levels
  const zRange = useMemo(() => { if (!model) return null; let lo = Infinity, hi = -Infinity; for (const c of model.cells) { if (c.z - c.dz / 2 < lo) lo = c.z - c.dz / 2; if (c.z + c.dz / 2 > hi) hi = c.z + c.dz / 2; } return [lo, hi]; }, [model]);
  const blockH = model?.cells?.[0]?.dz; // #1886 — the level interval's placeholder and the slicing warning
  const cols = useMemo(() => (model?.cells?.length ? columnGrid(model.cells) : null), [model]); // #4888 — the run's columns (the median block)
  const set = (k) => (e) => { setF((p) => ({ ...p, [k]: e.target.value })); setMsg(null); };
  const v = (k) => (f[k] === "" ? null : Number(f[k]));
  // TASKS.csv #2111 — a Cu model in ppm takes its cut-off in % too (0.3 % = 3000 ppm); the run, its record and the names stay in the model's unit
  // TASKS.csv #2666 — and in the reported oxide (% Li2O for a Li model, ppm U3O8 for U): every unit converts to the model's before the run
  const cutUnits = cutoffUnits(unit, element), cutUnit = cutUnits.find((u) => u.key === f.cutIn) || cutUnits[0], pctOk = cutUnits.length > 1, pctIn = cutUnit.key !== "";
  const cutV = v("cutoff") == null ? null : cutUnit.toModel(v("cutoff"));
  const rangeBad = v("zMin") != null && v("zMax") != null && !(v("zMax") > v("zMin")); // #1893
  const { typed: dipTyped, bad: dipBad } = stopeDipState(v("dip"), v("dipDir")); // #1953, #5114: 90 is a vertical body — both or neither
  // TASKS.csv #3797 (Matt's decision, 2026-11-16) — the optional Economics: price, recovery and a mining / processing / other cost per tonne; a proposed cut-off that names the costs in it
  const cur = currencyOf(project), eMetal = model ? pitMetalOf(unit, element) : null, ePrices = eMetal ? priceUnitsFor(eMetal, element) : null;
  const ePriceUnit = ePrices ? (ePrices.some(([k]) => k === f.priceUnit) ? f.priceUnit : ePrices[0][0]) : "";
  const price = priceFor(f, element); // #4898 — blank on a model of another element
  const econ = useMemo(() => (model && eMetal ? stopeEconomicsSetup({ unit, element, price, priceUnit: ePriceUnit, recovery: f.recovery, miningCost: f.miningCost, processingCost: f.processingCost, otherCost: f.otherCost }) : null), [model, eMetal, unit, element, price, ePriceUnit, f.recovery, f.miningCost, f.processingCost, f.otherCost]);
  const econTyped = [price, f.recovery, f.miningCost, f.processingCost, f.otherCost].some((x) => x !== "");
  const econBad = econTyped && !econ;
  const money = (x) => `${x < 0 ? "−" : ""}${moneyText(cur, big(Math.abs(x)))}`; // a negative margin reads −$1.2M
  const keptMean = useMemo(() => blockDensities(model?.cells)?.mean ?? null, [model]), noDensity = !(v("density") > 0) && !(keptMean && f.density === ""); // TASKS.csv #5762 — the blocks' own densities: none has to be typed
  const missing = !model || cutV == null || !(cutV >= 0) /* #4899 — null >= 0 is true */ || !(v("levelH") > 0) || noDensity || rangeBad || dipBad;
  const tooMany = (n) => setMsg(tr("The model has too many columns ({n}) for this tool.", { n }));
  const run = async () => {
    if (missing || busy) return;
    const twice = blocksRefused(model);
    if (twice) { setMsg(twice); return; }
    // #2279 — a level interval under the block height, said BEFORE the run (it came after a 3 s run)
    if (blockH > 0 && v("levelH") < blockH - 1e-9 && !await askConfirm(tr("Levels under {h} m are slices of the same block: the per-level figures repeat.", { h: blockH }) + " " + tr("Outline anyway?"))) return;
    const t0 = performance.now();
    // TASKS.csv #1964 — the pit as a ceiling sampled on the model's own columns over the pit's footprint
    let ceilingAt = null;
    if (pit) {
      const mesh = meshOf?.(pit.id);
      if (!mesh) { setMsg(tr("The pit's mesh is not in the view: show it and try again.")); return; }
      const P = mesh.positions, { dx, dy, x0: cx, y0: cy } = cols; // #4888
      let ax = Infinity, bx = -Infinity, ay = Infinity, by = -Infinity;
      for (let i = 0; i < P.length; i += 3) { if (P[i] < ax) ax = P[i]; if (P[i] > bx) bx = P[i]; if (P[i + 1] < ay) ay = P[i + 1]; if (P[i + 1] > by) by = P[i + 1]; }
      const x0 = cx + Math.floor((ax - cx) / dx) * dx, y0 = cy + Math.floor((ay - cy) / dy) * dy;
      const frame = { x0, y0, dx, dy, nx: Math.ceil((bx - x0) / dx) + 1, ny: Math.ceil((by - y0) / dy) + 1 };
      if (frame.nx * frame.ny > 4_000_000) { tooMany(frame.nx * frame.ny); return; }
      ceilingAt = { values: pitCeiling(P, mesh.indices, frame), frame }; // #2279 — the grid goes to the worker, which builds the lookup
    }
    // TASKS.csv #2438 — no stope above the ground (less the crown): the ground sampled on the model's columns, for the worker
    const groundIn = ground.at ? groundGrid(model.cells, ground.at, undefined, { skin: v("skin") || 0, dipDeg: dipTyped ? v("dip") : null }) : null; // #4891
    if (groundIn?.tooLarge) { tooMany(groundIn.tooLarge); return; }
    let r;
    let j = null;
    const weighed = weighedModel(model, f.density); // TASKS.csv #5762
    const pj = startProjectJob ? startProjectJob({ label: tr("Stopes"), cancel: () => j?.cancel() }) : noJob(tr("Stopes")); // TASKS.csv #3953 — closing its project stops the worker
    try {
      j = runStopeOutlinesAsync(weighed.model, { cutoff: cutV, levelH: v("levelH"), zMin: v("zMin"), zMax: v("zMax"), minWidth: v("minWidth") || 0, minLength: v("minLength") || 0, skin: v("skin") || 0, density: weighed.density, dipDeg: dipTyped ? v("dip") : null, dipDirDeg: dipTyped ? v("dipDir") : null /* #1953 */, pillar: pit ? v("pillar") || 0 : 0 /* #1964 */, crown: v("crown") || 0 /* #2438 */ }, ceilingAt, (level, levels) => { if (now().job === j) keep({ busy: { level, levels } }); }, groundIn, alsoChosen /* #3084 */);
      keep({ job: j, busy: null, msg: null, form: f });
      r = await j.promise;
      if (!(await landed(pj)) || now().job !== j) return; // TASKS.csv #3953 — into the project it started in; #5486: nothing to say once the pane was closed
    } catch (e) { if (!j || now().job === j) keep({ res: null, msg: failedNotice(tr("The outlines failed."), e) }); return; } // #1884 — never a silent stale result
    finally { if (now().job === j) keep({ job: null }); pj.end(); } // pj: TASKS.csv #3953
    if (r?.cancelled) { setMsg(tr("Cancelled: nothing was outlined.")); return; }
    if (!r) { setMsg(tr("Nothing to outline: the model has no blocks with sizes.")); return; }
    if (r.failed === "range") { setMsg(tr("From RL must be below To RL.")); return; }
    if (r.failed) { setMsg(tr("The model has too many columns ({n}) for this tool.", { n: r.columns })); return; }
    const before = now().res, addedIds = before?.addedIds || []; // #1887 — the stopes the earlier run put in the view go when a new run replaces them
    if (addedIds.length && onRemove) addedIds.forEach((id) => onRemove(id));
    const oldStrings = before?.addedStringIds || []; // #1922 — and its outline strings
    if (oldStrings.length) { const gone = new Set(oldStrings); setDesignStrings((L) => L.filter((s) => !gone.has(s.id))); }
    const replaced = addedIds.length || oldStrings.length ? tr("The earlier run's {n} stope solid(s) and {m} outline string(s) were replaced by this one.", { n: addedIds.length, m: oldStrings.length }) : null; // #3801 (5)
    const ot = r.totals?.oreTonnes || 0, sup = ot > 0 && r.evidence /* #4886 */ && (r.totals.thinT != null) ? { thin: r.totals.thinT / ot, extrap: r.totals.extrapT / ot, beyond: r.totals.beyondT / ot } : null; // #3794 — the shares of the ore above the cut-off
    const next = { ...r, econ: econ ? { setup: econ, value: stopeValue(r, econ), currency: cur, priceUnitLabel: withCurrency((ePrices.find(([k]) => k === ePriceUnit) || [])[1] || "", cur) } : null /* #3797 */, support: sup, topCut: topCutRecord(model.params), topCutCells: topCutCells(model.params), alsoLabels: distinctLabels(alsoChosen.map((m) => { const el = elementOfModel(m), u = valueUnit(m); return el && u ? `${el} (${gradeUnitText(u, el)})` : m.property || m.name; }), alsoChosen.map((m) => m.name)) /* #3084; the unit: #3801 (3); told apart: #4897 */, inputs: { ...f, ...(pctIn ? { cutoff: String(cutV), cutIn: "" } : {}) /* #2111 */ }, density: weighed.density, densityFrom: weighed.from /* #5762 */, model: model.name, pitName: pit ? String(pit.name) : null /* #1964 */, unit, element /* #2594 */, groundSource: groundIn ? ground.source : null /* #2438 */, seconds: Math.round((performance.now() - t0) / 100) / 10, addedIds: [], runId: `stoperun_${Date.now()}` }; // runId: #1968 — its solids and strings are managed together
    keep({ res: next, msg: replaced }); setAdded({ solids: false, strings: false });
  };
  // #1885 — what the typed width and skin became on this model's columns
  const bothWays = (a) => (a[0] === a[1] ? +a[0].toFixed(2) : `${+a[0].toFixed(2)} × ${+a[1].toFixed(2)}`); // #4895 — unlike column sides: east-west × north-south
  const effWidthM = res ? bothWays(res.widthM) : 0, effSkinM = res ? bothWays(res.skinM) : 0;
  const addSolids = () => {
    let n = 0;
    const ids = [];
    res.levels.forEach((l, li) => l.stopes.forEach((s, si) => {
      if (!s.positions) return;
      n++;
      // #1885 — the tip and the params carry the width and skin as applied (whole columns), beside what was typed
      const id = onAdd?.({ name: tr("Stope {rl} m #{n}: {model} ≥ {c} {u}", { rl: Math.round(l.rl), n: si + 1, model: shortModelName(res.model) /* #3801 (4) */, c: res.inputs.cutoff, u: gradeUnitText(res.unit, res.element) /* #3801 (1) — g/t, not ppm, for gold */ }), positions: s.positions, indices: s.indices, volumeM3: s.volume, type: "stope", closure: "closed", color: LEVEL_COLOURS[li % LEVEL_COLOURS.length], tag: "stope",
        tip: tr("Stope outline: blocks at or above the cut-off, no thinner than {w} m ({n} column(s)), with a {k} m skin ({m} column(s)); not a mine design", { w: res.inputs.minWidth || 0, n: res.widthCols, k: res.inputs.skin || 0, m: res.skinCols }),
        params: { tool: "stope outlines by level (opening by the minimum width, a dilution skin)", runId: res.runId /* #1968 */, blockModel: res.model, gradeUnit: res.unit, element: res.element || null /* #3795 */, topCut: res.topCut || null /* #3794 */, metalU: Math.round(s.metalU * 1e3) / 1e3, oreMetalU: Math.round((s.oreGrade == null ? 0 : s.oreGrade * s.oreTonnes) * 1e3) / 1e3, cutoff: Number(res.inputs.cutoff), levelRL: l.rl, levelTop: l.top, minWidthM: Number(res.inputs.minWidth) || 0, minWidthAppliedM: effWidthM, minLengthM: Number(res.inputs.minLength) || 0, skinM: Number(res.inputs.skin) || 0, skinAppliedM: effSkinM, columnM: res.cell, density: res.densityFrom.typed ?? null, densityFrom: res.densityFrom /* #5762 */,
          tonnes: Math.round(s.tonnes), grade: s.grade == null ? null : +s.grade.toPrecision(4), oreTonnes: Math.round(s.oreTonnes), oreGrade: s.oreGrade == null ? null : +s.oreGrade.toPrecision(4), columns: s.columns, dip: res.dip ? { dipDeg: res.dip.dipDeg, dipDirDeg: res.dip.dipDirDeg } : null /* #1953 */, holesFilled: s.holesFilled, belowPit: res.pit ? { pit: res.pitName, pillarM: res.pit.pillar } : null /* #1964 */,
          economics: res.econ ? { currency: res.econ.currency, price: res.econ.setup.inputs.price, priceUnit: res.econ.priceUnitLabel, recoveryPct: res.econ.setup.inputs.recovery, miningCostPerT: res.econ.setup.inputs.miningCost, processingCostPerT: res.econ.setup.inputs.processingCost, otherCostPerT: res.econ.setup.inputs.otherCost, chargedOn: "diluted tonnes", breakEvenCutoff: +res.econ.setup.breakEven.toPrecision(4), millCutoff: res.econ.setup.mill == null ? null : +res.econ.setup.mill.toPrecision(4), revenue: Math.round(res.econ.value.levels[li].stopes[si].revenue), cost: Math.round(res.econ.value.levels[li].stopes[si].cost), margin: Math.round(res.econ.value.levels[li].stopes[si].margin), levelMargin: Math.round(res.econ.value.levels[li].margin), totalMargin: Math.round(res.econ.value.totals.margin), notIncluded: NOT_INCLUDED } : null /* #3797 */,
          caution: "a stope outline from a block model: no geotechnical, access, sequencing or shape check; not a Mineral Reserve or Resource", generatedAt: new Date().toISOString() } });
      if (id) ids.push(id);
    }));
    if (now().res === res) keep({ res: { ...res, addedIds: ids } }); // #1887
    setAdded((a) => ({ ...a, solids: true })); setMsg(tr("{n} stope solid(s) added to the generated surfaces.", { n }));
  };
  const addStrings = () => {
    const strings = [];
    res.levels.forEach((l, li) => l.stopes.forEach((s, si) => [s.outline, ...(s.holes || [])].forEach((ring, ri) => strings.push({ id: `string_stope_${Date.now()}_${li}_${si}${ri ? `_${ri}` : ""}`, stopeRun: res.runId /* #1968 */, name: tr("Stope {rl} m #{n}", { rl: Math.round(l.rl), n: si + 1 }), color: LEVEL_COLOURS[li % LEVEL_COLOURS.length], visible: true, closed: true, vertices: ring.map((p) => p.map((x) => +x.toFixed(3))) })))); // a hole the pit keeps is its own string (#4887)
    setDesignStrings((L) => [...L, ...strings]);
    if (now().res === res) keep({ res: { ...res, addedStringIds: strings.map((s) => s.id) } }); // #1922
    setAdded((a) => ({ ...a, strings: true })); setMsg(tr("{n} outline(s) added as design strings (Strings tool).", { n: strings.length }));
  };
  const resMetal = res ? pitMetalOf(res.unit, res.element) : null; // #3795 — troy ounces and kilograms for gold and silver, tonnes and pounds for the rest
  const metalText = (mu) => (resMetal && mu >= 0 ? metalAmountText(mu * resMetal.factor, resMetal.unit, res.element, big) : "—");
  // TASKS.csv #3799 — a table of tonnes carries the density it used and the settings that shaped it
  const settingsCells = () => ({ density_t_m3: +res.density.toFixed(3), density_source: densityFileText(res.densityFrom) /* #5762 */, level_interval_m: Number(res.inputs.levelH), min_width_typed_m: Number(res.inputs.minWidth) || 0, min_width_applied_m: effWidthM, skin_typed_m: Number(res.inputs.skin) || 0, skin_applied_m: effSkinM, min_length_m: Number(res.inputs.minLength) || 0, dip_deg: res.dip ? res.dip.dipDeg : "", dip_dir_deg: res.dip ? res.dip.dipDirDeg : "", pillar_m: res.pit ? res.pit.pillar : "", below_pit: res.pitName || "", crown_m: res.ground ? res.ground.crown : "" });
  const econIndex = (ri) => { let n = ri; for (let li = 0; li < res.levels.length; li++) { if (n < res.levels[li].stopes.length) return [li, n]; n -= res.levels[li].stopes.length; } return [0, 0]; }; // the CSV row -> its level and stope
  const exportCsv = () => saveFile({ suggestedName: "stope_outlines.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(stopeRows(res, gradeUnitText(res.unit, res.element) === "g/t" ? "gpt" : res.unit /* #3801 (1) — grade_gpt, not grade_ppm, for gold */, res.alsoLabels || [], resMetal ? (mu, pre) => metalCells(mu, resMetal, pre) : null).map((r, ri) => ({ ...r, ...(res.econ ? stopeValueCells(res.econ.value, ...econIndex(ri), res.econ.currency) : {}) /* #3797 */, block_model: res.model, element: res.element || "" /* #2594 */, cutoff: res.inputs.cutoff, ...settingsCells() /* #3799 */, ...(res.topCutCells || {}) /* #3794 */, crs: crsCell(project) }))) });
  const line = (label, val) => <div style={row}><span>{label}</span><b>{val}</b></div>;
  const field = (k, label, extra = {}) => <label style={row}>{label}<NumberInput allowEmpty min={0} value={f[k]} onChange={asEvent(set(k))} style={num} {...extra} /></label>;
  const g = (x) => (x == null ? "—" : gradeWithElement(x, res.unit, res.element)); // #2594
  const flat = useMemo(() => (res ? flatBodyCheck(res.levels, Number(res.inputs?.levelH)) : null), [res]); // #2438

  const stopeKey = useMemo(() => (res ? ++stopeSeq : null), [res]); // TASKS.csv #4070 part 3 — a new outline opens the Result step
  const numbers = res && [
    (() => { const withStopes = res.levels.filter((l) => l.stopes.length).length; return { label: tr("Stopes"), value: withStopes === res.levels.length ? tr("{n} on {l} level(s)", { n: res.totals.stopes, l: withStopes }) : tr("{n} on {l} of {m} levels", { n: res.totals.stopes, l: withStopes, m: res.levels.length }) }; })(),
    { label: tr("Tonnes (diluted)"), value: `${big(res.totals.tonnes)} t` },
    { label: tr("Grade (diluted)"), value: g(res.totals.grade) },
    resMetal && { label: tr("Contained metal (diluted)"), value: metalText(res.totals.metalU) },
    { label: tr("Material above cut-off"), value: `${big(res.totals.oreTonnes)} t` },
    { label: tr("Grade above cut-off"), value: g(res.totals.oreGrade) },
    resMetal && { label: tr("Contained metal above cut-off"), value: metalText(res.totals.oreMetalU) },
  ];
  return (
    <div>
      <TaskPaneHeader title="Stope outlines" icon={Layers3} tone="model" onClose={onClose} />
      {!models.length && <div style={warn}>{tr("It needs a block model of grades. Estimate one (3D Modelling > Estimation) or import one.")}</div>}
      <NotOfferedGrades voxelModels={voxelModels} />{/* TASKS.csv #2436 */}
      {models.length > 0 && (<>
        {/* TASKS.csv #4070 part 3 (Matt's layout C): the model and cut-off, then the level interval, RL range, width, skin and density, Outline the stopes as the one gold primary, the outlines in Result, every other setting in Fine-tune */}
        <StepPane id="stopes" label={tr("Stope outlines")}
          steps={[
            { key: "cutoff", label: tr("Cut-off"), question: tr("Which model and cut-off?"), body: (<>
        <label style={row}>{tr("Block model")}<select value={f.modelId} onChange={set("modelId")} style={{ ...smallSel, width: 0, flex: 1, minWidth: 0 }} aria-label={tr("Block model of the stopes")}>{models.map((m) => <option key={m.id ?? m.name} value={m.id ?? m.name}>{m.name}</option>)}</select></label>
        {pctOk
          ? <label style={row}>{tr("Cut-off ({unit})", { unit: element })}<span style={{ display: "flex", gap: 4 }}><NumberInput allowEmpty min={0} value={f.cutoff} onChange={asEvent(set("cutoff"))} style={num} aria-label={tr("Cut-off")} /><select value={cutUnit.key} onChange={set("cutIn")} style={{ ...smallSel, width: 92 }} aria-label={tr("Unit of the cut-off")}>{cutUnits.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}</select>{/* #2666 */}</span></label>
          : field("cutoff", unit ? tr("Cut-off ({unit})", { unit: element ? `${gradeUnitText(unit, element)} ${element}` : unit }) : tr("Cut-off"))}{/* #2111 — % for a ppm Cu model; g/t for a ppm Au one */}
        {element && cutV > 0 && gradeWithElement(cutV, unit, element, (x) => String(Number(x.toPrecision(4)))).includes("(") && <div style={{ ...note, marginTop: 0 }}>{tr("Cut-off: {g}", { g: gradeWithElement(cutV, unit, element, (x) => String(Number(x.toPrecision(4)))) })}</div>}{/* #2594 — 0.4645 % Li (1 % Li2O) */}
            </>) },
            { key: "levels", label: tr("Levels"), question: tr("How are the levels and stopes cut?"), body: (<>
        {field("levelH", tr("Level interval (m)"), { title: tr("The height of each stope: the distance between sublevels. A column counts as ore on a level only where its blocks fill at least half of it."), placeholder: blockH ? String(blockH) : "" })}
        {field("zMin", tr("From RL (m)"), { min: null, /* #4899 — below sea level */ placeholder: zRange ? String(Math.round(zRange[0] * 10) / 10) : "" })}{/* the level a blank run starts at (the model's base): #1923, #1919 */}
        {levels && <div style={{ ...note, marginTop: 2 }}>{tr("The collars sit on {n} drill levels ({list} m), a median {s} m apart.", { n: levels.levels.length, list: levels.levels.slice(0, 6).map((v) => Math.round(v)).join(", ") + (levels.levels.length > 6 ? ", …" : ""), s: Math.round(levels.spacing) })} <button onClick={() => setF((p) => ({ ...p, zMin: String(Math.round(levels.from)), levelH: String(Math.round(levels.spacing)) }))} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "1px 6px" }}>{tr("Use the drill levels")}</button></div>}{/* TASKS.csv #2284 */}
        {field("zMax", tr("To RL (m)"), { min: null, placeholder: zRange ? String(Math.round(zRange[1])) : "" })}
        {field("minWidth", tr("Minimum mining width (m)"), { title: tr("Anything thinner is dropped (a morphological opening by this width, in whole columns of the model).") })}
        {field("minLength", tr("Minimum length (m)"), { title: tr("A patch shorter than this in both directions is dropped.") })}
        {field("skin", tr("Dilution skin (m)"), { title: tr("The outline grows by this all round; the added rock carries the model's grade there, or none.") })}
        {field("density", tr("Density (t/m³)"), keptMean ? { placeholder: String(+keptMean.toFixed(2)) } : undefined)}
        {sg && !f.density && <div style={{ ...note, marginTop: 2 }}><button onClick={() => setF((p) => ({ ...p, density: String(sg.mean) }))} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "1px 6px" }}>{tr("Use the logged mean, {v}", { v: sg.mean })}</button>{sg.left > 0 && <span style={{ marginLeft: 6 }}>{tr("{n} density value(s) outside {min}–{max} t/m³ left out (the range is set in Data QC).", { n: sg.left.toLocaleString(), min: sg.range.min, max: sg.range.max })}</span> /* #3587 */}</div>}
        {dipBad && <div style={warn}>{tr("A dip needs both the dip (0–90°) and the dip direction (0–360°).")}</div>}
        {cols && v("minWidth") > 0 && v("minWidth") < Math.min(cols.dx, cols.dy) - 1e-9 && <div style={warn}>{tr("A minimum mining width of {w} m is under this model's {c} m columns: a stope outline here is never narrower than one column, so the result is the grade shell's thickness mined, not a {w} m vein. For a body this narrow, estimate a model with a cell of {w} m or less, or read the intercepts diluted to the width below.", { w: v("minWidth"), c: Math.min(cols.dx, cols.dy) })}</div>}
        {rangeBad && <div style={warn}>{tr("From RL must be below To RL.")}</div>}
            </>) },
          ]}
          action={!busy ? { label: tr("Outline the stopes"), onClick: run, disabled: missing, icon: <Layers3 size={14} />, title: missing && !rangeBad ? tr("Enter the cut-off, the level interval and the density: none has a default.") : undefined } : { label: busy.levels ? tr("Outlining level {k} of {n}: cancel", { k: busy.level, n: busy.levels }) : tr("Outlining: cancel"), onClick: () => now().job?.cancel() }}
          result={{ key: stopeKey, body: res && (<>
            <StepNumbers rows={numbers} />
          {(!res.densityFrom.typed || res.densityFrom.over) && <div style={note} data-density-from="">{blockDensityText(res.densityFrom)}</div>}{/* #5762 */}
          <TopCutNote model={ran} />{/* #3794 */}
          {flat?.flat && <div style={warn}>{tr("A flat-lying body: the largest outline spans {a} × {b} m in plan on a {h} m level ({t} t). These are level outlines, not stopes; a flat body is a question for the pit tools or a method this tool does not design.", { a: Math.round(flat.a), b: Math.round(flat.b), h: +flat.h.toFixed(1), t: big(flat.tonnes) })}</div>}{/* #2438 */}
          {flat?.massive && <div style={warn}>{tr("A massive body: the largest outline spans {a} × {b} m in plan on a {h} m level ({t} t), and outlines are found on {n} levels over {H} m of height. These are level outlines, not stopes: a body wide on every level is a bulk-mining question (a pit, or a cave), which this tool does not design.", { a: Math.round(flat.a), b: Math.round(flat.b), h: +flat.h.toFixed(1), t: big(flat.tonnes), n: flat.levels, H: Math.round(flat.bodyH) })}</div>}{/* #3317 */}
          {flat?.flat && <FlatPanels model={ranWeighed} cutoff={Number(res.inputs?.cutoff)} density={res.density} unit={res.unit} element={res.element} inputStyle={num} />}{/* #2650 */}
          {Number(res.inputs.skin) > 0 && res.skinCols === 0 && <div style={warn}>{tr("No skin dilution: the skin is under half a column. The dilution above is internal only: the blocks under the cut-off inside the outlines.")}{/* #3003 (3) — one statement */}</div>}
          {res.blockH > 0 && Number(res.inputs.levelH) < res.blockH - 1e-9 && <div style={warn}>{tr("Levels under {h} m are slices of the same block: the per-level figures repeat.", { h: res.blockH })}</div>}
          {res.totals.stopes === 0 && res.pit && res.oreColumns > 0 && res.oreColumns === res.pit.shut ? <div style={warn}>{tr("Every column at the cut-off lies inside the pit or its pillar.")}</div> : res.totals.stopes === 0 && (res.oreColumns === 0
            ? <div style={warn}>{tr("No column reaches the cut-off on any level.")}</div>
            : <div style={warn}>{tr("Columns reach the cut-off, but no patch is {n} column(s) wide and {l} m long.", { n: res.widthCols, l: res.inputs.minLength || 0 })}</div>)}
          {res.unbuilt > 0 && <div style={warn}>{tr("{n} outline(s) could not be made into a solid (kept as outlines; the tonnes count).", { n: res.unbuilt })}</div>}
          <div style={{ marginTop: 6, maxHeight: 200, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 4 }}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: "var(--font-size-xs)" }}>
              <thead><tr style={{ position: "sticky", top: 0, background: "var(--color-bg)" }}>{[tr("Level"), tr("Stopes"), tr("t"), tr("Grade"), ...(resMetal ? [tr("Metal")] : []) /* #3795 */, ...(res.alsoLabels || []) /* #3084 */, tr("Above cut-off t") /* #3801 (7) */, ...(res.econ ? [tr("Revenue"), tr("Cost"), tr("Margin")] : []) /* #3797 */].map((h) => <th key={h} style={{ textAlign: "right", padding: "2px 4px", borderBottom: "1px solid var(--color-border)", fontWeight: 600 }}>{h}</th>)}</tr></thead>
              <tbody>{[...res.levels].reverse().map((l) => <tr key={l.rl}><td style={cellStyle}>{Math.round(l.rl)}</td><td style={cellStyle}>{l.stopes.length}</td><td style={cellStyle}>{l.tonnes ? big(l.tonnes) : "—"}</td><td style={cellStyle}>{l.grade == null ? "—" : Number(l.grade.toPrecision(3))}</td>{resMetal && <td style={cellStyle}>{l.metalU > 0 ? metalText(l.metalU) : "—"}</td>}{(res.alsoLabels || []).map((lab, k) => <td key={lab} style={cellStyle}>{l.alsoGrades?.[k] == null ? "—" : Number(l.alsoGrades[k].toPrecision(3))}</td>)}<td style={cellStyle}>{l.oreTonnes ? big(l.oreTonnes) : "—"}</td>{res.econ && (() => { const lv = res.econ.value.levels[res.levels.indexOf(l)]; return <><td style={cellStyle}>{money(lv.revenue)}</td><td style={cellStyle}>{money(lv.cost)}</td><td style={cellStyle}>{money(lv.margin)}</td></>; })()}</tr>)}</tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
            <button onClick={addSolids} disabled={!res.totals.stopes || added.solids} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, opacity: !res.totals.stopes || added.solids ? 0.5 : 1 }}><Box size={13} /> {added.solids ? tr("Solids added") : tr("Stopes to the view")}</button>
            <button onClick={addStrings} disabled={!res.totals.stopes || added.strings} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0, opacity: !res.totals.stopes || added.strings ? 0.5 : 1 }}>{added.strings ? tr("Strings added") : tr("Outlines as strings")}</button>
            <button onClick={exportCsv} disabled={!res.totals.stopes} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0 }}><Download size={13} /> CSV</button>
          </div>
          <div style={{ ...note, marginTop: 4 }}>{tr("Conceptual, from your cut-off, width and skin on this block model. It is not a mine design, a Mineral Reserve or a Resource.")}</div>
            <MoreFold summary={tr("Details")} data-fine-tune="stopes-details">
          {res.totals.unestimatedTonnes > 0.5 && <div style={note}>{tr("{t} t of it is rock the model has no block for (inside the outlines or their skin), counted at the density with no metal.", { t: big(res.totals.unestimatedTonnes) })}</div>}{/* TASKS.csv #2118 */}
          {res.econ && <>{/* TASKS.csv #3797 — revenue, cost and margin of the diluted outlines, in the project's currency */}
            {line(tr("Revenue"), money(res.econ.value.totals.revenue))}
            {line(tr("Cost"), money(res.econ.value.totals.cost))}
            {line(tr("Margin (revenue − cost)"), money(res.econ.value.totals.margin))}
            <div style={note}>{tr("At {price} {unit}, {rec} % recovery; {costs} on the diluted tonnes. Break-even cut-off {be} {u}. Not included: {list}.", { price: res.econ.setup.inputs.price, unit: res.econ.priceUnitLabel, rec: res.econ.setup.inputs.recovery, costs: `${res.econ.setup.perTonne.total} ${res.econ.currency}/t`, be: Number(res.econ.setup.breakEven.toPrecision(3)), u: gradeUnitText(res.unit, res.element), list: NOT_INCLUDED.map((x) => tr(x)).join(", ") })}</div></>}
          {res.densityFrom.typed && line(tr("Density"), tr("{d} t/m³ (typed)", { d: res.densityFrom.typed }))}{/* #3799 */}
          {res.totals.dilutionPct != null && line(!(Number(res.inputs.skin) > 0) || res.skinCols === 0 ? tr("Internal dilution") : tr("Dilution"), `${res.totals.dilutionPct.toFixed(0)} %`)}{/* #3003 (3) — with no skin it is the blocks under the cut-off inside the outlines */}
          {res.support && <div style={row}><span title={tr("Of the material above the cut-off: the part resting on one hole, the part the estimate classed as extrapolated, the part beyond every sample that informs it.")}>{tr("Above cut-off: one hole / extrapolated / beyond the samples")}</span><b>{`${Math.round(res.support.thin * 100)} % / ${Math.round(res.support.extrap * 100)} % / ${Math.round(res.support.beyond * 100)} %`}</b></div>}{/* #3794 */}
          {line(tr("Outlined in"), `${res.seconds} s`)}
          {res.pit && <div style={note}>{tr("Below {pit}: {n} column-level(s) at the cut-off lie inside the pit or its {p} m pillar and were left out.", { pit: res.pitName, n: res.pit.shut, p: res.pit.pillar })}</div>}{/* #1964 */}
          {res.ground && res.ground.shut > 0 && <div style={note}>{tr("{n} column-level(s) at the cut-off reach above the ground less the {c} m crown ({src}) and were left out.", { n: res.ground.shut, c: res.ground.crown, src: res.groundSource === "terrain" ? tr("the terrain") : tr("interpolated between the collars") })}</div>}{/* #2438 */}
          {res.dip && <div style={note}>{tr("Along a dip of {d}° towards {a}°: each stope leans with the vein; the {w} m width and {s} m skin across it are {wg} m and {sg} m on the ground.", { d: res.dip.dipDeg, a: res.dip.dipDirDeg, w: res.inputs.minWidth || 0, s: res.inputs.skin || 0, wg: +res.dip.widthOnGroundM.toFixed(1), sg: +res.dip.skinOnGroundM.toFixed(1) })}</div>}{/* #1953 */}
          {/* #1885 — the width and skin as applied; #1886 — a level interval below the block height slices the same block */}
          <div style={note}>{tr("Width {w} m → {n} column(s) ({m} m); skin {s} m → {k} column(s) ({t} m).", { w: res.inputs.minWidth || 0, n: res.widthCols, m: effWidthM, s: res.inputs.skin || 0, k: res.skinCols, t: effSkinM })}</div>
          {res.levels.some((l) => l.stopes.some((s) => s.holesFilled)) && <div style={note}>{tr("Holes inside a patch were filled into the stope.")}</div>}
            </MoreFold>
          </>) }}
          fineTune={<MoreFold summary={tr("Fine-tune…")} data-fine-tune="stopes">
      <div style={note}>{tr("A block model at a cut-off, level by level: columns at or above the cut-off, nothing thinner than the minimum mining width, a dilution skin, and each patch left is a stope outline and a solid over the level, with its tonnes and diluted grade. Outlines, not a stope optimizer: no geotechnical, access or sequencing check.")}</div>
        {model && alsoCandidates.length > 0 && <details style={{ marginTop: 4 }}><summary style={{ cursor: "pointer", color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)" }}>{alsoChosen.length ? tr("Report these grades too ({n})", { n: alsoChosen.length }) : tr("Report these grades too")}</summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 3, fontSize: "var(--font-size-sm)" }} title={tr("Each chosen model's grade over each stope's tonnes (joined by block centre: a model on the same grid as this one).")}>
            {alsoCandidates.map((m) => { const id = m.id ?? m.name; return <label key={id} style={{ display: "flex", gap: 5, alignItems: "center", cursor: "pointer" }}><input type="checkbox" checked={alsoIds.includes(id)} onChange={(e) => setAlsoIds((p) => (e.target.checked ? [...p, id] : p.filter((x) => x !== id)))} />{m.name}{m.property ? ` (${m.property})` : ""}</label>; })}
          </div></details>}{/* #3084 */}
        {/* TASKS.csv #1953 — a dipping vein: the stopes lean with it, the width and skin are measured across it */}
        {field("dip", tr("Dip of the body (°)"), { max: 90, placeholder: tr("vertical"), title: tr("Blank: vertical columns. With a dip, the blocks are taken along it, each stope leans with the body between its levels, and the width and skin are measured across the body.") })}{/* #2438 — not only a vein */}
        {field("dipDir", tr("Dip direction (°)"), { max: 360, placeholder: tr("—") })}
        {/* TASKS.csv #1964 — open pit then underground: stopes only under the pit's floor, column by column, with an optional crown pillar */}
        {pits.length > 0 && <label style={row}>{tr("Start below")}<select value={f.pitId} onChange={set("pitId")} style={{ ...smallSel, width: 0, flex: 1, minWidth: 0 }} aria-label={tr("Pit the stopes start below")} title={tr("A pit shell or pit design: on each level a column is used only where the whole level lies under the pit's floor above it, so no stope sits in the volume the pit mines.")}><option value="">{tr("No pit (the whole model)")}</option>{pits.map((s) => <option key={s.id} value={s.id}>{String(s.name)}</option>)}</select></label>}
        {pit && field("pillar", tr("Pillar under the pit (m)"), { placeholder: "0", title: tr("Rock left between the pit floor and the highest stope. Blank: none.") })}
        {/* TASKS.csv #2438 — the ground the levels stop under, and an optional crown */}
        {ground.at && field("crown", tr("Crown under the ground (m)"), { placeholder: "0", title: tr("Rock left between the ground and the top of the highest stope. Blank: none; no stope reaches above the ground.") })}
        {!ground.at && <div style={note}>{ground.underground ? tr("The collars look like underground drill positions, so no ground is known: the levels are not checked against the surface. Load a terrain (Maps > Terrain).") : tr("No terrain or collar elevations: the levels are not checked against the ground.")}</div>}
        {ground.source === "collars" && <CollarLevelsNote collars={collars} survey={survey} /* TASKS.csv #3634: #3551's upward / station check too */ />}
        {cols && <div style={note}>{tr("Columns of {dx} × {dy} m (the model's blocks); widths and skins round to whole columns.", { dx: cols.dx, dy: cols.dy })}</div>}
        {/* TASKS.csv #3796 — a minimum width under one column, said BEFORE the run: the outline is never narrower than the model's column */}
        {model && !dipTyped && modelSearchPlane(model.params) && (() => { const pl = modelSearchPlane(model.params); return <div style={{ ...note, marginTop: 2 }}>{tr("The model's estimate searched along a plane dipping {d}° towards {a}°.", { d: pl.dipDeg, a: pl.dipDirDeg })} <button onClick={() => setF((p) => ({ ...p, dip: String(pl.dipDeg), dipDir: String(pl.dipDirDeg) }))} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "1px 6px" }}>{tr("Use it as the dip")}</button></div>; })()}
        {model && !(v("zMin") > 0 || f.zMin !== "") && zRange && <div style={note}>{tr("Levels start at the model's base ({rl} m): type a round From RL to get round floors.", { rl: Math.round(zRange[0] * 10) / 10 })}</div>}{/* #3801 (6) */}
        {model && element && <MiningWidthIntercepts element={element} unit={unit} cutoff={cutV} minWidth={v("minWidth") || 0} dipDeg={dipTyped && !dipBad ? v("dip") : null} dipDirDeg={dipTyped && !dipBad ? v("dipDir") : null} />}
        {/* TASKS.csv #3797 (Matt's decision, 2026-11-16) — the optional Economics: revenue, cost and margin of the outlines, and a cut-off that carries the mining cost */}
        {model && eMetal && <details open={econTyped} style={{ marginTop: 6 }}><summary style={{ cursor: "pointer", color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)" }}>{tr("Economics (optional)")}</summary>
          <label style={row} title={tr("The currency the typed prices and costs are in, printed by Pit shell, Nested pits, Pit design and Stope outlines. A label only: nothing is converted. Blank: $.")}>{tr("Currency (blank: $)")}<input type="text" maxLength={8} value={project?.currency || ""} placeholder="$" onChange={(e) => setProjectCurrency?.(e.target.value)} style={{ ...num, width: 64 }} aria-label={tr("Currency")} /></label>
          <label style={row}>{tr("Price")}<span style={{ display: "flex", gap: 4 }}><NumberInput allowEmpty min={0} value={price} onChange={asEvent((e) => { setF((p) => ({ ...p, price: e.target.value, priceOf: element || "" })); setMsg(null); })} style={num} aria-label={tr("Price")} /><select value={ePriceUnit} onChange={set("priceUnit")} style={{ ...smallSel, width: (ePrices || []).some(([, l]) => l.length > 6) ? 96 : 62 }} aria-label={tr("Price unit")}>{(ePrices || []).map(([k, l]) => <option key={k} value={k}>{withCurrency(l, cur)}</option>)}</select></span></label>
          {field("recovery", tr("Recovery (%)"))}
          {field("miningCost", tr("Mining cost ({cur}/t)", { cur }), { title: tr("Per tonne of the diluted outline (the whole stope, not only the material above the cut-off).") })}
          {field("processingCost", tr("Processing cost ({cur}/t)", { cur }), { title: tr("Per tonne of the diluted outline, as the mining cost.") })}
          {field("otherCost", tr("Other cost ({cur}/t)", { cur }), { title: tr("Anything else you charge per tonne (haulage, G&A, royalties as a per-tonne figure): blank, none.") })}
          {econBad && <div style={warn}>{tr("The economics need a price, a recovery over 0 and up to 100 %, and at least one cost per tonne.")}</div>}
          {econ && <div style={{ ...note, marginTop: 4 }}>
            {tr("Break-even cut-off including {costs}: {be} {unit}.", { costs: [econ.perTonne.mining > 0 && tr("mining {v}", { v: econ.perTonne.mining }), econ.perTonne.processing > 0 && tr("processing {v}", { v: econ.perTonne.processing }), econ.perTonne.other > 0 && tr("other {v}", { v: econ.perTonne.other })].filter(Boolean).join(" + ") + ` ${cur}/t`, be: Number(econ.breakEven.toPrecision(3)), unit: gradeUnitText(unit, element) + (element ? ` ${element}` : "") })}
            {econ.mill != null && econ.includes.length > 1 && <> {tr("Mill cut-off (processing only): {mill} {unit}.", { mill: Number(econ.mill.toPrecision(3)), unit: gradeUnitText(unit, element) + (element ? ` ${element}` : "") })}</>}
            {" "}<button onClick={() => setF((p) => ({ ...p, cutoff: String(Number(econ.breakEven.toPrecision(4))), cutIn: "" }))} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "1px 6px" }}>{tr("Use it as the cut-off")}</button>
          </div>}
          <div style={{ ...note, marginTop: 4 }}>{tr("Revenue is the metal inside the outlines, every block of them, at the price and recovery; mining, processing and other costs are charged on every diluted tonne. Not included: {list}.", { list: NOT_INCLUDED.map((x) => tr(x)).join(", ") })}</div>
        </details>}
          </MoreFold>} />
      </>)}
      <PaneMsg msg={msg} style={warn} />
      <StopesInProject stopes={stopes} saved={generatedSurfaces} onAdd={onAdd} strings={designStrings} onShow={onShow} onRemoveMany={onRemoveMany} setDesignStrings={setDesignStrings} onRemoved={(ids) => { const at = now().res; if (at?.addedIds?.some((id) => ids.includes(id))) keep({ res: { ...at, addedIds: at.addedIds.filter((id) => !ids.includes(id)) } }); }} />
    </div>
  );
}

// TASKS.csv #1968 — every stope solid in the project, by the run that made them: show / hide, remove all, a run or one level, with the
// outline strings the run sent to Strings. Generated surfaces are not in the project's undo (their meshes are too large to
// snapshot), so the last removal is kept from the saved copy and Restore rebuilds it (same run id: it regroups).
function StopesInProject({ stopes, saved = [], onAdd = null, strings, onShow, onRemoveMany, setDesignStrings, onRemoved }) {
  const runs = useMemo(() => stopeRuns(stopes), [stopes]);
  const [level, setLevel] = useState({});
  const [said, setSaid] = useState(null);
  const [last, setLast] = useState(null); // { surfaces: [saved copies], strings: [string objects] }
  const restore = () => {
    if (!last || !onAdd) return;
    for (const g of last.surfaces) {
      if (!g.vertices?.length || !g.indices?.length) continue;
      onAdd({ name: g.name, positions: Float64Array.from(g.vertices), indices: Uint32Array.from(g.indices), type: "stope", closure: g.closure || "closed", ...(g.color ? { color: g.color } : {}), tag: "stope", params: g.params || {} });
    }
    if (last.strings.length) setDesignStrings((L) => [...L, ...last.strings.filter((s) => !L.some((x) => x.id === s.id))]);
    setSaid(tr("Restored {n} stope solid(s).", { n: last.surfaces.length })); setLast(null);
  };
  if ((!runs.length && !last) || !onRemoveMany) return null;
  const total = stopes.length, allStrings = stopeStringIds(strings);
  const drop = async (ids, stringIds, text) => {
    if (!await askConfirm(text)) return;
    const idSet = new Set(ids), gone = new Set(stringIds);
    setLast({ surfaces: saved.filter((g) => idSet.has(g.id)), strings: strings.filter((s) => gone.has(s.id)) });
    onRemoveMany(ids); onRemoved?.(ids);
    if (stringIds.length) setDesignStrings((L) => L.filter((s) => !gone.has(s.id)));
    setSaid(tr(stringIds.length ? "Removed {n} stope solid(s) and {m} outline string(s). Restore brings them back." : "Removed {n} stope solid(s). Restore brings them back.", { n: ids.length, m: stringIds.length }));
  };
  const andStrings = (m) => (m ? " " + tr("Its {m} outline string(s) in Strings go too.", { m }) : "");
  const shownAll = runs.every((r) => r.visible === r.count);
  return (
    <div style={{ marginTop: 10, padding: "7px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <div style={{ fontWeight: 600, fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>{tr("Stopes in the project ({n})", { n: total })}</div>
      <div style={{ display: "flex", gap: 4, marginTop: 5, flexWrap: "wrap" }}>
        {onShow && <button type="button" onClick={() => onShow(stopes.map((s) => s.id), !shownAll)} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0 }}>{shownAll ? tr("Hide all") : tr("Show all")}</button>}
        <button type="button" onClick={() => drop(stopes.map((s) => s.id), allStrings, tr("Remove all {n} stope solid(s) from the project?", { n: total }) + andStrings(allStrings.length))} className="gs-btn gs-btn--block" style={{ width: "auto", flex: 1, marginBottom: 0 }}>{tr("Remove all stopes ({n})", { n: total })}</button>
      </div>
      {runs.map((r) => {
        const strs = stopeStringIds(strings, r.key), lv = level[r.key] ?? "";
        const label = tr("{model} ≥ {c}", { model: r.model || tr("(unnamed model)"), c: `${r.cutoff ?? "?"} ${gradeUnitText(r.unit, r.element)}`.trim() }); // #3801 (1) — g/t for gold
        return (
          <div key={r.key} style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid var(--color-border)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {onShow && <input type="checkbox" checked={r.visible > 0} onChange={(e) => onShow(r.ids, e.target.checked)} aria-label={tr("Show the stopes of {run}", { run: label })} />}
              <span style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>{label}</span>
              <button type="button" onClick={() => drop(r.ids, strs, tr("Remove the {n} stope solid(s) of {run}?", { n: r.count, run: label }) + andStrings(strs.length))} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "1px 6px" }}>{tr("Remove")}</button>
            </div>
            <div style={{ ...note, marginTop: 2 }}>
              {tr("{n} stope(s) on {l} level(s), {t} t", { n: r.count, l: r.levels.length, t: big(r.tonnes) })}{r.hasMetal && r.tonnes > 0 && r.element ? ` · ${gradeWithElement(r.metalU / r.tonnes, r.unit, r.element)} · ${(() => { const mt = pitMetalOf(r.unit, r.element); return mt ? metalAmountText(r.metalU * mt.factor, mt.unit, r.element, big) : ""; })()}` : ""}{r.density ? ` · ${tr("at {d} t/m³ (typed)", { d: r.density })}` : r.densityFrom ? ` · ${blockDensityText(r.densityFrom)}` : ""}{/* #3795 / #3799 — grade, metal and density of a saved run */}{r.when ? ` · ${shownDay(r.when)}` : ""}{r.key.startsWith("earlier|") ? ` · ${tr("from an earlier session")}` : ""}
            </div>
            {r.levels.length > 1 && (
              <div style={{ display: "flex", gap: 4, alignItems: "center", marginTop: 3 }}>
                <select value={lv} onChange={(e) => setLevel((p) => ({ ...p, [r.key]: e.target.value }))} style={{ ...smallSel, flex: 1, minWidth: 0 }} aria-label={tr("Level to remove")}>
                  <option value="">{tr("A level…")}</option>
                  {[...r.levels].reverse().map((rl) => <option key={rl} value={rl}>{tr("{rl} m", { rl })}</option>)}
                </select>
                <button type="button" disabled={lv === ""} onClick={() => { const ids = stopeIdsOnLevel(stopes, r.key, Number(lv)); drop(ids, [], tr("Remove the {n} stope solid(s) of {run} on the {rl} m level?", { n: ids.length, run: label, rl: lv })); setLevel((p) => ({ ...p, [r.key]: "" })); }} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "1px 6px", opacity: lv === "" ? 0.5 : 1 }}>{tr("Remove level")}</button>
              </div>
            )}
          </div>
        );
      })}
      {allStrings.length > 0 && allStrings.length > runs.reduce((a, r) => a + stopeStringIds(strings, r.key).length, 0) && <div style={{ ...note, marginTop: 6 }}>{tr("Outline strings sent before runs were tagged are not removed with a run: Remove all stopes takes them, or remove them in Strings.")}</div>}
      {said && <div role="status" style={{ ...note, marginTop: 6 }}>{said}{last && onAdd && last.surfaces.length > 0 && <> <button type="button" onClick={restore} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "1px 6px" }}>{tr("Restore")}</button></>}</div>}
    </div>
  );
}
const cellStyle = { textAlign: "right", padding: "2px 4px", borderBottom: "1px solid var(--color-border)", whiteSpace: "nowrap" };
