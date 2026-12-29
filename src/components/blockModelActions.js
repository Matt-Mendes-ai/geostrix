// TASKS.csv #5944 — what the Block models and OMF panels do, on either tab: moved out of GeophysicsModule.jsx as it was, for the panel now belongs to 3D Modelling too.
import { useRef, useState } from "react";
import { askCrsIfUnset, cellCornersXY, importCornersXY } from "../modules/viewer/importPipelineCrs.js"; // TASKS.csv #6031
import { ensureExportCrs } from "../lib/projectCrsRequest.js";
import { gridFrameText, onLocalGrid } from "../lib/projectTarget.js";
import { requestModuleAction } from "../lib/menuRequests.js";
import { blockAt } from "../lib/repeatedBlocks.js";
import { guessBlockModelMapping, numericColumns, importBlockModelAttrs, isStamped } from "../lib/blockModelCsv.js";
import { parseTableFile } from "../lib/tabular.js";
import { modelGapKm } from "../lib/dataExtent.js";
import { withSetColumns } from "../lib/estimateSet.js";
import { sampleModelOnHoles } from "../lib/voxelSample.js";
import { logStops, SEQUENTIAL_ANCHORS } from "../lib/inversion.js";
import { useStore } from "../lib/store.jsx";
import { landed, noJob } from "../lib/projectJobs.js";
import { colorForVoxelValue } from "../lib/layers.js";
import { saveFile } from "../lib/desktop.js";
import { omfToProjectObjectsAsync } from "../lib/omfImport.js";
import { isDcip2dMeshText } from "../lib/ubc2d.js";
import { parseUBCMesh, isUBCMeshText, parseUBCModelStream, maskAirCells, ubcMeshToCells, cellValueRange, MAX_CELLS, planCoarsenFactors, coarsenUBCModel, coarsenRecord, wantsLogMean, MEAN_RULE } from "../lib/voxel.js";
import { failedNotice } from "../lib/failedNotice.js";
import { readFailure, withFailures } from "../lib/importErrors.js";
import { onHolesRoutes } from "../lib/downholeLogs.js";
import { t as tr } from "../lib/i18n.js";
import { groundCounted, groundLeftOut } from "../lib/unmeasuredText.js";
import { useProjectDraft } from "../lib/leaveGuard.js";
import { reciprocalModel } from "../lib/reciprocalModel.js";
import { guessVoxelProperty, isLogProperty, propertyRamp } from "../lib/voxelProperty.js";
import { isRes3dinvText, parseRes3dinvModel, res3dinvTensor, res3dinvIpProperty } from "../lib/res3dinv.js";
import { UBC_MESH_NAME, isGeosoftControlText } from "../lib/ubcFiles.js";
import { isRotated, terrainFromBlockModel } from "../lib/terrainFromModel.js";
import { refusesRotated } from "../lib/modelSource.js"; // TASKS.csv #5992
import { countedTag, writtenModel } from "../lib/viewer/geomath.js";
import { confirmReplaceTerrain, replacedTerrainNote } from "../lib/terrainReplace.js";
import { clampCellBudget } from "../lib/estimationMeta.js";
import { collarTerrainOffsets, collarTerrainSide } from "../lib/dataQC.js";
import { stopsAreLogSpaced } from "../lib/legendScale.js";
import { askConfirm } from "../lib/confirmDialog.js";
import { fig } from "../lib/metreUnits.js";
import { metresBlock } from "../lib/metresBlock.js";
import { mergedMessage } from "../lib/rockUnits.js"; // TASKS.csv #5516
import { unitLook, withLook } from "../lib/unitLook.js"; // TASKS.csv #5516
import { newCustomLayerId } from "../lib/customLayerId.js";
import { scopeOf, useKeptPane } from "../lib/keptState.js";

// #5289 — a tool's failure in the standard shape (lib/failedNotice.js): one sentence per kind, the raw message behind More
const FAILED = { omf: () => tr("Couldn't import the OMF."), sgrid: () => tr("Couldn't read the GOCAD SGrid."), model: () => tr("Couldn't import the model.") };
const failNote = (kind, err) => ({ info: false, ...failedNotice(FAILED[kind](), err) });
// TASKS.csv #1178 — a conductivity cutoff read "0" with 5,765 cells hidden: three significant figures, whatever the size
export const sigFigs = (v) => (Number.isFinite(v) ? (v === 0 ? "0" : Number(v.toPrecision(3)).toLocaleString(undefined, { maximumSignificantDigits: 3 })) : "—");

const PC = "this computer", evaluatingRef = { current: false }; // #5689 — several lists, and each card, use these actions at once: one evaluation at a time, and an export choice made in one counts in all
// TASKS.csv #5304 — the CRS a block model's files are in: its code, a local grid's own text, or null when the question was put off
export const modelFrame = async (project) => (onLocalGrid(project) ? gridFrameText(project) : ensureExportCrs(project));

export function useBlockModelActions() {
  const {
    goToModule, collars, project, terrain, addTerrain, voxelModels, addVoxelModel, voxelCellBudget, survey, desurveyMethod, customLayers, setCustomLayers, addOmfObject, assays, layers, startProjectJob, getProjectToken,
  } = useStore();
  const scope = scopeOf(getProjectToken()), projectNow = useRef(project); projectNow.current = project; // #6031
  const beginJob = (label, cancel) => (startProjectJob ? startProjectJob({ label, cancel }) : noJob(label)); // TASKS.csv #3953
  // #6031 — a mesh with no CRS of its own in a project with none: the question, before anything is stored; a job lands in its own project whatever the answer
  // not for numbers that could be degrees, as in the tables' imports, nor for a .inv in distances along its lines (up: 100 km)
  const isPlace = (points, x = 180, y = 90) => points.some((p) => Math.abs(p.x) > x || Math.abs(p.y) > y);
  const askCrs = async (job, file, points) => isPlace(points) && askCrsIfUnset(() => projectNow.current, { file, headers: [], rows: [], points, gone: () => !job.isLive() });
  // what an import says and how far it is belong to the project: a panel closed meanwhile, or opened on the other tab, shows them too
  const [voxelError, setVoxelError] = useKeptPane(scope, "blocks.message", null);
  const [voxelBusy, setVoxelBusy] = useKeptPane(scope, "blocks.busy", false);
  const [voxelProgress, setVoxelProgress] = useKeptPane(scope, "blocks.progress", null);
  const [bmPending, setBmPending] = useState(null); // TASKS.csv #410 — a parsed block-model CSV awaiting column confirmation
  useProjectDraft(null, () => setBmPending(null)); // TASKS.csv #5436 — a block model waiting for its columns (the dialog names itself once one was changed)
  const [omfError, setOmfError] = useKeptPane(scope, "omf.message", null);
  const [omfBusy, setOmfBusy] = useKeptPane(scope, "omf.busy", false);
  const [omfChoices, setOmfChoices] = useKeptPane(scope, "omf.choices", null); // TASKS.csv #1970 — { file, choices: [{ volume, shown, attributes }] }
  const [omfPick, setOmfPick] = useKeptPane(scope, "omf.pick", {});
  // TASKS.csv #323 — a block model's value along each hole, as a downhole layer ("On holes: <model>"). Numeric
  // models show as a bar track in the strip log beside the logs; discrete ones (a GemPy unit block) as units.
  // TASKS.csv #328 — the export package (module loaded on first use: it brings the GeoTIFF writer)
  const exportModelPackage = async (model) => {
    const epsg = await modelFrame(project); if (!epsg) return; // #1021
    const { buildModelExportZip } = await import("../lib/modelExport.js");
    const r = await buildModelExportZip(writtenModel(bmWithSet ? withSetColumns(model, voxelModels) : model), epsg); // #3014 part c — the OMF carries the set's arrays
    if (r.error) { setVoxelError({ text: tr("Could not export \"{name}\": {error}", { name: model.name, error: r.error }) }); return; }
    const res = await saveFile({ quiet: "success", suggestedName: `${r.base}_export.zip`, threeD: true, filters: [{ name: "Zip", extensions: ["zip"] }], content: r.zip /* #1040 bytes */ });
    if (res?.ok) setVoxelError({ info: true, text: tr("Exported \"{name}\": {files} files ({n} depth slices).{v}", { name: model.name, files: r.files.length, n: r.files.filter((f) => f.endsWith(".tif")).length, v: r.warnings.length ? " " + r.warnings.join(" ") : "" }) });
  };
  // TASKS.csv #2248 (review #2174) — 'Evaluate onto the drillholes' showed nothing while it ran (31 s under load on a 36,267-cell
  // estimate and 245 holes; 0.6 s for 36,000 cells and 245 surveyed holes here): a busy line first, the time it took after, and no second
  // run while one is going
  const evaluateOnHoles = async (model) => {
    if (evaluatingRef.current) return;
    if (metresBlock()) { setVoxelError({ text: metresBlock() }); return; } // TASKS.csv #5340: the value is looked up where the hole runs
    // TASKS.csv #1791 (review #1646, Kodiak) — with no collars no hole can be placed: 'No drillhole passes through' read as if holes had missed it
    if (!(collars || []).some((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && Number.isFinite(c?.z))) { setVoxelError({ text: tr("The project has no collar coordinates. Import the collars to evaluate \"{name}\".", { name: model.name }) }); return; }
    evaluatingRef.current = true;
    const nHoles = (collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && Number.isFinite(c?.z)).length;
    setVoxelError({ info: true, text: tr("Evaluating \"{name}\" ({cells} cells) along {holes} hole(s)…", { name: model.name, cells: (model.cells?.length || 0).toLocaleString(), holes: nHoles.toLocaleString() }) });
    await new Promise((r) => setTimeout(r, 30)); // let the line paint before the work holds the window
    const t0 = performance.now();
    let rows, holes, beyond; // beyond: blocks, not intervals (#5908)
    try { ({ rows, holes, unmeasured: beyond } = sampleModelOnHoles({ model, collars, survey, desurveyMethod })); } finally { evaluatingRef.current = false; }
    // TASKS.csv #5863 — a hole reads measured blocks only, unless the model shows the others in colour; either way the message says so
    let ground = model.unmeasured ? " " + groundCounted(model) : "";
    const onHoles = `On holes: ${model.name}${countedTag(model)}`;
    if (beyond && model.unmeasured !== "colour") { rows = rows.filter((r) => !r.unmeasured); holes = new Set(rows.map((r) => r.hole_id)).size; ground += " " + groundLeftOut(beyond); }
    const secs = (performance.now() - t0) / 1000;
    if (!rows.length) { setVoxelError({ text: beyond ? tr("\"{name}\": the holes cross only extrapolated ground.", { name: model.name }) /* #5877: they do pass */ : tr("No drillhole passes through \"{name}\".", { name: model.name }) + ground }); return; }
    const discrete = model.colorMode === "discrete";
    const labelOf = (v) => (model.valueLabels && model.valueLabels[v]) || v;
    const out = rows.map(({ unmeasured: _u, ...r }) => ({ ...r, value: discrete ? labelOf(r.value) : r.value, modelled: true, ...(discrete ? {} : { numeric: true }), modelColor: colorForVoxelValue(model, r.value) }));
    // TASKS.csv #3813 — a second evaluation of the same model replaces its layer (same id: its style and the axis lists keep it) instead of adding a second layer of the same name
    // and, by its name, the layer of a model removed and imported again (a new id)
    const prevLayer = (customLayers || []).find((l) => l.sourceModel === model.id && /^On holes: /.test(String(l.name))) || (customLayers || []).find((l) => l.sourceModel != null && String(l.name) === onHoles);
    // TASKS.csv #3813 (Matt's decision, 2026-11-21) — the layer starts on the model's own scale: log when its colours are log-spaced, else linear (switchable in the layer's Style)
    const scale = discrete ? undefined : stopsAreLogSpaced(model.stops) ? "log" : "linear";
    const id = prevLayer?.id || newCustomLayerId();
    setCustomLayers((p) => (p.some((l) => l.id === id) ? p.map((l) => (l.id === id ? { ...l, rev: (l.rev || 0) + 1 /* #5709 — the 3D view takes the new rows */, name: onHoles, rows: out, sourceModel: model.id, unit: model.property || model.unitLabel || null, defaultRampScale: scale } : l)) : [...p, { id, name: onHoles, rows: out, sourceModel: model.id, unit: model.property || model.unitLabel || null, defaultRampScale: scale }]));
    const said = { name: model.name + countedTag(model), routes: onHolesRoutes(assays, layers), rows: rows.length.toLocaleString(), holes };
    setVoxelError({ info: true, text: (prevLayer ? tr("Updated \"On holes: {name}\" (same layer, style kept): {rows} cell crossing(s) along {holes} hole(s).{routes}", said) : tr("Added \"On holes: {name}\": {rows} cell crossing(s) along {holes} hole(s). Compare it in a strip log.{routes}", said)) + ground + " " + tr("({s} s)", { s: secs < 10 ? secs.toFixed(1) : Math.round(secs) }) });
  };
  // User question after the MAX_CELLS coarsening budget was lowered (perf investigation done in this
  // sandbox, which has no real GPU — see voxel.js's MAX_CELLS comment): "do you think we can increase
  // the 100,000 3d budget? Is it gonna make GeoStrix crash?" Rather than hand-picking a new number for
  // everyone based on this sandbox's own software-rendered measurements (which may not reflect Matt's
  // actual hardware at all), this is now an adjustable per-session setting — see the "3D view cell
  // budget" control near the UBC/OMF import buttons below — defaulting to voxel.js's own MAX_CELLS.
  const effectiveMaxCells = clampCellBudget(voxelCellBudget) || MAX_CELLS; // clamped on use too: #1074
  // TASKS.csv #979 — the block-model CSV's column names, a per-computer preference like the one above
  const [bmNames, setBmNamesState] = useKeptPane(PC, "blocks.csvNames", (() => { try { return localStorage.getItem("geostrix.blockCsvNames") === "micromine" ? "micromine" : "datamine"; } catch { return "datamine"; } })());
  const setBmNames = (v) => { setBmNamesState(v); try { localStorage.setItem("geostrix.blockCsvNames", v); } catch { /* private window */ } };
  // TASKS.csv #1061 — where the provenance notes go: "auto" (beside for Micromine names), "inline" (# lines) or "beside" (.zip)
  const [bmStamp, setBmStampState] = useKeptPane(PC, "blocks.csvStamp", (() => { try { return localStorage.getItem("geostrix.blockCsvStamp") || "auto"; } catch { return "auto"; } })());
  const setBmStamp = (v) => { setBmStampState(v); try { localStorage.setItem("geostrix.blockCsvStamp", v); } catch { /* private window */ } };
  // TASKS.csv #3014 part c — exports of a set member carry the set's other elements as columns (CSV) / arrays (VTK, OMF); off by default, so a CSV keeps its shape
  const [bmWithSet, setBmWithSetState] = useKeptPane(PC, "blocks.withSet", (() => { try { return localStorage.getItem("geostrix.blockExportWithSet") === "1"; } catch { return false; } })());
  const setBmWithSet = (v) => { setBmWithSetState(v); try { localStorage.setItem("geostrix.blockExportWithSet", v ? "1" : "0"); } catch { /* private window */ } };
  const farNote = (cells) => { const km = modelGapKm(cells, collars, terrain?.bbox); return km != null && km > 20 ? ` ${tr("It lies {km} km from the drillholes: check its coordinate system (a neighbouring UTM zone?).", { km: Math.round(km).toLocaleString() })} ` : ""; };
  // TASKS.csv — Open Mining Format (OMF) import. User request: "let's build a tool to import OMF
  // files. I can export that from geosoft software" — see src/lib/omf.js's header comment for the
  // format details. A single .omf project can mix point/line/surface/volume elements together, so this
  // is one button that routes each parsed element to wherever it belongs: points/lines/triangulated
  // surfaces become generic omfObjects (rendered by ViewerModule, visibility/color list below, same
  // pattern as boundaries above); volume elements (tensor-grid block models) convert straight into the
  // existing voxel cell shape and go through addVoxelModel, reusing that renderer rather than a new one.
  // TASKS.csv #1596 — crop a block model to the drilled area (+ a buffer) before it is coarsened
  const [omfCrop, setOmfCrop] = useState({ on: false, buffer: "500" });
  const omfCropBox = () => {
    if (!omfCrop.on) return null;
    const b = Math.max(0, Number(omfCrop.buffer) || 0), pts = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
    if (!pts.length) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of pts) { if (c.x < x0) x0 = c.x; if (c.x > x1) x1 = c.x; if (c.y < y0) y0 = c.y; if (c.y > y1) y1 = c.y; }
    return { x0: x0 - b, x1: x1 + b, y0: y0 - b, y1: y1 + b };
  };
  const importOmf = async (file, opts = {}) => { // opts: { attribute, volume, volumesOnly } — another attribute of one volume (#1970)
    if (!file) return;
    { const crop = omfCropBox(); if (crop) opts = { ...opts, crop }; } // #1596
    setOmfError(null);
    setOmfBusy(true);
    const job = beginJob(file.name); // TASKS.csv #3953
    try {
      const buf = await file.arrayBuffer();
      // TASKS.csv #637 — the element conversion lives in lib/omfImport.js (shared with the Woodjam sample project)
      // TASKS.csv #1993 — a Geoscience ANALYST .geoh5 is read (h5wasm, on demand) into the same objects; drillholes are a later step
      const res = /\.geoh5$/i.test(file.name) ? await (await import("../lib/geoh5Import.js")).geoh5ToProjectObjects(buf, effectiveMaxCells, { ...opts, baseName: file.name.replace(/\.geoh5$/i, "") }) : await omfToProjectObjectsAsync(buf, effectiveMaxCells, opts);
      { const at = opts.volume ? null : importCornersXY(res); if (at) await askCrs(job, file.name, at); } // #6031 — drillholes alone: the collars' own import asks
      if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in (the finally clears the busy state)
      // TASKS.csv #1202 — pillar 3: a budget the geologist raised once should not fill a modest laptop unasked (about 0.4 GB per million blocks, as the budget's own tooltip says)
      const blocks = res.voxelModels.reduce((n, m) => n + (m.cells?.length || 0), 0);
      if (blocks > 500000 && !await askConfirm(tr("\"{name}\" holds {n} blocks, about {gb} GB of memory: this can slow a laptop. Import it? (A lower cell budget coarsens it.)", { name: file.name, n: blocks.toLocaleString(), gb: (blocks * 0.4e-6).toFixed(1) }))) { setOmfError({ info: true, text: tr("\"{name}\" was not imported.", { name: file.name }) }); return; }
      const pointsCount = res.omfObjects.filter((o) => o.kind === "points").length, linesCount = res.omfObjects.filter((o) => o.kind === "lines").length;
      const surfacesCount = res.omfObjects.filter((o) => o.kind === "surface").length, volumesCount = res.voxelModels.length;
      res.omfObjects.forEach((o) => addOmfObject(o));
      res.voxelModels.forEach((m) => addVoxelModel(withLook(m))); // #5516
      const skipped = res.skipped, coarsenNotes = res.notes;
      const parts = [];
      if (pointsCount) parts.push(tr("{pointsCount} point set(s)", { pointsCount }));
      if (linesCount) parts.push(tr("{linesCount} line set(s)", { linesCount }));
      if (surfacesCount) parts.push(tr("{surfacesCount} surface(s)", { surfacesCount }));
      if (volumesCount) parts.push(tr("{volumesCount} block model(s)", { volumesCount }));
      if (res.drillholes) parts.push(tr("{n} drillhole(s), handed to StrixViewer's import", { n: res.drillholes })); // #1993 step 1b
      let msg = parts.length ? tr("Imported \"{name}\" — {parts}.", { name: file.name, parts: parts.join(", ") }) : tr("\"{name}\" parsed but nothing usable was found.", { name: file.name });
      if (coarsenNotes.length) msg += ` ${coarsenNotes.join(" ")}`;
      if (!opts.volume) { // #1970 — a volume's other numeric attributes (two inversion iterations, conductivity and chargeability)
        setOmfChoices(res.choices?.length ? { file, choices: res.choices } : null); setOmfPick({});
        (res.choices || []).forEach((c) => { msg += tr(" \"{volume}\" shows {shown}; the file also holds {others}: pick another below.", { volume: c.volume, shown: c.shown, others: c.attributes.filter((a) => a !== c.shown).join(", ") }); });
      }
      if (skipped.length) msg += tr(" Skipped: {skipped}.", { skipped: skipped.join("; ") });
      msg += farNote(res.voxelModels.flatMap((m) => m.cells || [])); // #1427
      setOmfError({ info: parts.length > 0, text: msg });
      // TASKS.csv #1993 step 1b — the drillholes as plain tables (collars, surveys, intervals, points) through the 3D View's own import: its queue imports what it
      // is sure of and opens the mapping dialog for the rest (assays to Geochem, logs to their layer); the dip sign is its own check's (#2886)
      if (res.drillholeTables?.length) {
        goToModule?.("viewer");
        requestModuleAction("import-dropped-files", { files: (await import("../lib/geoh5Import.js")).tableFiles(res.drillholeTables), origin: "geophysics", notes: [tr("{name}: {n} drillhole(s) with {s} survey station(s), read as {tables}. Dips are negative down, as geoh5 writes them.", { name: file.name, n: res.drillholes, s: res.surveyStations ?? 0, tables: res.drillholeTables.map((d) => d.name).join(", ") })] }); // counts and the dip convention said: Main's ask, so a user can check them against ANALYST
      }
    } catch (err) {
      setOmfError(failNote("omf", err));
    } finally {
      setOmfBusy(false);
      job.end(); // TASKS.csv #3953
    }
  };

  // TASKS.csv #28 — UBC-GIF tensor mesh (.msh) + model (.mod/.con/.den) import. Both files are picked
  // in one multi-file dialog and matched by extension (.msh is the mesh, whichever other file was
  // picked is the model) rather than a two-step wizard — a UBC mesh/model pair is always distributed
  // as exactly two files together, so this is the same click either way with less UI.
  // TASKS.csv #1806 — the top of a block model's non-air cells as a terrain (lib/terrainFromModel.js)
  // TASKS.csv #3809 (Scottie Gold) — a conductivity model seen as resistivity (or back): a copy at 1 / x, with its own log colours; blocks at 0 or below are left out
  const reciprocalCopy = (model) => {
    const { prop, dropped, model: made, min, max } = reciprocalModel(model); // #5909
    if (!made) { setVoxelError({ info: false, text: tr("\"{name}\" has no value above 0 to turn into {prop}.", { name: model.name, prop }) }); return; }
    const name = tr("{name} as {prop} (1 / x)", { name: model.name, prop: /^Res/.test(prop) ? tr("resistivity") : tr("conductivity") });
    addVoxelModel({ ...made, name });
    setVoxelError({ info: true, text: tr("Added \"{name}\": every value of \"{from}\" at 1 / x, {min} to {max}.{v}", { name, from: model.name, min: sigFigs(min), max: sigFigs(max), v: dropped ? tr(" {n} block(s) at 0 or below left out.", { n: dropped.toLocaleString() }) : "" }) });
  };
  // TASKS.csv #3807 — the collars inside the new terrain's footprint, signed: every collar sat below the model's top by a steady offset, which the notice did not say
  const collarsUnderNote = (t) => {
    const sd = collarTerrainSide(collarTerrainOffsets(collars, { bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask }));
    return sd?.side ? " " + tr(sd.side === "below" ? "{k} of the {n} collars inside it are {lo} to {hi} m below this ground (median {m} m): the holes start inside the model." : "{k} of the {n} collars inside it are {lo} to {hi} m above this ground (median {m} m): the model's top and the collar elevations disagree.", { k: sd.side === "below" ? sd.below : sd.above, n: sd.n, lo: sd.lo.toFixed(1), hi: sd.hi.toFixed(1), m: sd.med.toFixed(1) }) : "";
  };
  const terrainFromModelTop = async (model) => {
    if (refusesRotated(model) && isRotated(model.cells)) { setVoxelError({ info: false, text: tr("\"{name}\" is rotated: its top gives no terrain.", { name: model.name }) }); return; } // #5992
    const t = terrainFromBlockModel(model.cells, { byShare: model.source === "gocad" });
    if (!t) { setVoxelError({ info: false, text: tr("\"{name}\" gives no terrain: fewer than 2 × 2 columns with a value.", { name: model.name }) }); return; }
    const name = tr("Top of {name} (block model)", { name: model.name });
    if (!(await confirmReplaceTerrain(terrain, name))) return; // #2554 — it replaced the loaded terrain, said only after the fact
    const replaced = replacedTerrainNote(terrain);
    addTerrain({ name, bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask, source: { kind: "top of a block model", model: model.name, columns: t.stats.columns, nodeM: t.stats.nodeM.map((v) => Math.round(v * 10) / 10) } });
    setVoxelError({ info: true, text: replaced + tr("Added the terrain \"{name}\": {w} × {h} nodes at {dx} × {dy} m from the mesh's top cells, {zmin} to {zmax} m{v}, only where the mesh is{v2}.", { name, w: t.gridW, h: t.gridH, dx: Math.round(t.stats.nodeM[0] * 10) / 10, dy: Math.round(t.stats.nodeM[1] * 10) / 10, cols: t.stats.columns.toLocaleString(), zmin: Math.round(t.stats.relief[0]), zmax: Math.round(t.stats.relief[1]), v: t.stats.empty ? tr(", {n} node(s) with no column marked as no ground", { n: t.stats.empty.toLocaleString() }) : "", v2: "" /* #2554: said by "Replaced the terrain" first */ }) + collarsUnderNote(t) });
  };
  // TASKS.csv #2726 — a GOCAD SGrid (.sg) chosen with its side files (points, properties): one block model per property it can read, its
  // cells, or the cells about its nodes, sampled onto an east / north / up lattice (lib/gocadSgrid.js, #5995), then the Voxet path (#2632: voxetToUbc, the
  // cell budget's block-averaging, ubcMeshToCells)
  const importSgrid = async (fileList) => {
    const files = Array.from(fileList || []);
    const sg = files.find((f) => /\.sg$/i.test(f.name));
    if (!sg) { setVoxelError({ info: false, text: tr("Choose the .sg file together with its points file and property files.") }); return; }
    setVoxelError(null); setVoxelBusy(true);
    const job = beginJob("GOCAD SGrid"); // TASKS.csv #3963 (a format name: not translated) — each model lands in the project the import started in
    try {
      const [sgl, vx, gu] = await Promise.all([import("../lib/gocadSgrid.js"), import("../lib/gocadVoxet.js"), import("../lib/gocadUnits.js")]);
      const h = sgl.parseSgridHeader(await sg.text());
      const pf = vx.findPropFile({ file: h.pointsFile }, files);
      if (!pf) throw new Error(tr("its points file ({file}) was not chosen with it.", { file: h.pointsFile }));
      const smp = sgl.sgridSamples(h, sgl.readSgridPoints(new Uint8Array(await pf.arrayBuffer()), h));
      const L = sgl.sgridLattice(smp), [su, sv] = smp.dims;
      await askCrs(job, sg.name, [0, su - 1, su * (sv - 1), su * sv - 1].map((i) => ({ x: smp.xyz[3 * i], y: smp.xyz[3 * i + 1] }))); // #6031
      const made = [], missing = [], failed = [];
      let coarse = null;
      for (const prop of h.props) {
        const f = vx.findPropFile(prop, files);
        if (!f) { missing.push(`${prop.name} (${prop.file || "?"})`); continue; }
        try {
          const vals = sgl.readSgridValues(new Uint8Array(await f.arrayBuffer()), prop, smp.count);
          const { cells, by } = sgl.sgridCells(L, vals, effectiveMaxCells, (v) => wantsLogMean(v, prop.name));
          if (by) coarse = { fx: by[0], fy: by[1], fz: by[2] };
          if (!cells.length) { failed.push({ file: { name: prop.name }, error: tr("No value other than no-data.") }); continue; }
          const { min, max } = cellValueRange(cells);
          if (!(await landed(job))) { setVoxelError(null); return; } // TASKS.csv #3963 — each model into the project it started in (a cut-off import is said by the banner)
          addVoxelModel({ name: `${h.name || sg.name.replace(/\.sg$/i, "")} — ${prop.name}${prop.unit ? ` (${prop.unit})` : ""}`, source: "gocad", cells, min, max, property: prop.name, ...(prop.unit ? { unit: prop.unit } : {}),
            params: { tool: "GOCAD SGrid import", file: sg.name, sgridNodes: h.n, alignment: h.align, lattice: L.header.n, blockM: L.step.map((s) => +s.toFixed(3)), fill: "cells" /* #5995: a model without it filled a cell's length around every sample */, ...(coarse ? { coarsened: [coarse.fx, coarse.fy, coarse.fz] } : {}) } });
          made.push(`${prop.name} (${cells.length.toLocaleString()} blocks)`);
        } catch (err) { failed.push({ file: sg, error: err }); }
      }
      const [nx, ny, nz] = L.header.n, [dx, dy, dz] = L.step.map((s) => +s.toFixed(1));
      const parts = [made.length ? tr("Imported the GOCAD SGrid \"{name}\" as {n} block model(s): {list}, {nx} × {ny} × {nz} blocks of {dx} × {dy} × {dz} m (from {nu} × {nv} × {nw} nodes, {on}).", { name: h.name || sg.name, n: made.length, list: made.join(", "), nu: h.n[0], nv: h.n[1], nw: h.n[2], on: h.align === "CELLS" ? tr("values on the cells") : tr("values on the nodes"), nx, ny, nz, dx, dy, dz }) : "",
        ...(made.length ? gu.gocadUnitNotes([h]) : []), // TASKS.csv #5684
        coarse ? tr("Averaged {fx} × {fy} × {fz} nodes into each block to fit the budget.", coarse) : "",
        missing.length ? tr("Not read: {list}. Choose the .sg together with the files its PROP_FILE lines name.", { list: missing.join(", ") }) : "",
      ].filter(Boolean).join(" ");
      setVoxelError(withFailures(made.length ? parts : tr("{name}: no block model made. {why}", { name: sg.name, why: parts || tr("The SGrid names no property.") }), failed, made.length > 0));
    } catch (err) {
      if (job.gone) { setVoxelError(null); return; } // #3963 — its project is gone and the banner said so
      setVoxelError(failNote("sgrid", err));
    } finally { setVoxelBusy(false); job.end(); } // job: #3963
  };
  // TASKS.csv #4078 (SARIG Hillside) — a Res3DInv .inv: the last iteration's resistivity and its IP model as two block models on the file's own blocks
  // (lib/res3dinv.js), averaged to the cell budget as a UBC model is; -> the note, or null when its project is gone
  const importRes3dinv = async (file, job, ask) => { // ask: #6031
    const parsed = parseRes3dinvModel(await file.text());
    const t = res3dinvTensor(parsed);
    if (!t) throw new Error(tr("its layers' blocks differ in plan: not read yet"));
    await ask(file.name, t.mesh, true);
    const base = file.name.replace(/\.inv$/i, ""), made = [];
    for (const [key, vals, property] of [["res", t.resistivity, "Resistivity (ohm·m)"], ["ip", t.ip, res3dinvIpProperty(parsed.ipQuantity, parsed.ipUnit)]]) {
      if (!vals) continue;
      let mesh = t.mesh, values = vals, coarsenedFrom = null, coarse = "";
      if (mesh.nx * mesh.ny * mesh.nz > effectiveMaxCells) {
        const { fx, fy, fz } = planCoarsenFactors(mesh.nx, mesh.ny, mesh.nz, effectiveMaxCells);
        const log = wantsLogMean(values, property), c = coarsenUBCModel(mesh, values, fx, fy, fz, { log });
        coarsenedFrom = coarsenRecord({ shape: [mesh.nx, mesh.ny, mesh.nz], factors: [fx, fy, fz], cellsTo: c.mesh.nx * c.mesh.ny * c.mesh.nz, values, rule: log ? MEAN_RULE.log : MEAN_RULE.arithmetic });
        coarse = tr(" {fx} × {fy} × {fz} blocks averaged into one (cell budget).", { fx, fy, fz });
        mesh = c.mesh; values = c.values;
      }
      const cells = ubcMeshToCells(mesh, values);
      if (!cells.length) continue;
      const { min, max } = cellValueRange(cells), logColours = isLogProperty(property, min, max), ramp = propertyRamp(property);
      const name = `${base} (${key})`;
      if (!(await landed(job))) return null;
      addVoxelModel({ name, source: "res3dinv", cells, min, max, ...(property ? { property } : {}), ...(coarsenedFrom ? { params: { coarsenedFrom } } : {}), ...(logColours ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}) });
      made.push(tr("\"{name}\" ({unit}, {cells} blocks){coarse}", { name, unit: key === "res" ? "ohm·m" : parsed.ipUnit || tr("unit not stated"), cells: cells.length.toLocaleString(), coarse }));
      if (made.length === 1) made.push(farNote(cells).trim());
    }
    return tr("Res3DInv, the last of {n} saved models: {list}; depths from a 0 m top, {m} m deep.{swap}", { n: parsed.iterations, list: made.filter(Boolean).join("; "), m: Math.round(t.depth).toLocaleString(), swap: t.swapped ? tr(" X and Y swapped (X held the northing).") : "" });
  };
  const importUBC = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setVoxelError(null);
    setVoxelBusy(true);
    setVoxelProgress(null);
    const job = beginJob(tr("Block model")); // TASKS.csv #3953
    try {
      // TASKS.csv #4078 — a Res3DInv .inv carries its own blocks and model: read first, the rest paired as UBC mesh + models below
      let asked = false; const sumOf = (a) => a.reduce((t, v) => t + v, 0); // #6031 — once for the files picked together, before a long read
      const ask = async (name, m, inv) => { const w = sumOf(m.dx), d = sumOf(m.dy), at = cellCornersXY([{ x: m.x0 + w / 2, y: m.y0 + d / 2, dx: w, dy: d }]); if (asked || (inv && !isPlace(at, 1e5, 1e5))) return; asked = true; await askCrs(job, name, at); };
      const invFiles = [], invNotes = [], invFailed = [];
      for (const f of files) { if (/\.inv$/i.test(f.name)) { try { if (isRes3dinvText(await f.slice(0, 4096).text())) invFiles.push(f); } catch { /* unreadable: left to the pairing */ } } }
      for (const f of invFiles) { try { const n = await importRes3dinv(f, job, ask); if (n === null) return; invNotes.push(n); } catch (e) { invFailed.push({ file: f, error: e }); } }
      if (invFiles.length && invFiles.length === files.length) {
        setVoxelError(withFailures(invNotes.join(" "), invFailed, true));
        return;
      }
      if (invFiles.length) files.splice(0, files.length, ...files.filter((f) => !invFiles.includes(f)));
      // TASKS.csv #1658 (review #1646, Kodiak) — the mesh by its content, not its name: SJ Geophysics delivered "3dmesh_utm.txt" (nx ny nz,
      // then the origin), which a .msh-only test refused. A .msh name still wins; every other file is a model on that mesh (#1669: each
      // imported, named after its own file, so the resistivity and chargeability of one mesh are no longer both "3dmesh_utm").
      const looksLikeMesh = async (f) => { try { return isUBCMeshText(await f.slice(0, 2048).text()); } catch { return false; } };
      // TASKS.csv #3806 (Scottie Gold) — the contractor's folder chosen whole (Fine_Chg.msh, Fine_Chg.chg, Fine_Con.msh, Fine_Con.con) imported one model: the
      // second .msh was read as a model on the first ('Model file has 335 value(s)...'), no file was named, and the .con never came in. Every file that reads as a
      // mesh is a mesh; a model takes the mesh of its own name, else the only mesh (or meshes that are the same file); one file's failure is named and the
      // others still import.
      const meshFiles = [];
      for (const f of files) { if (UBC_MESH_NAME.test(f.name) || (f.size < 5e6 && await looksLikeMesh(f))) meshFiles.push(f); } // .mesh: #4078 (GSV's "3dip.mesh")
      const modelFiles = files.filter((f) => !meshFiles.includes(f));
      if (!meshFiles.length || !modelFiles.length) {
        throw new Error(tr("Choose the mesh (.msh, .mesh, mesh.txt) with its model files."));
      }
      const meshTexts = new Map();
      for (const f of meshFiles) meshTexts.set(f, await f.text());
      const distinctMeshes = [...new Set(meshTexts.values())];
      const baseOf = (n) => String(n).replace(/\.[a-z0-9]+$/i, "").toLowerCase();
      const meshFor = (mf) => meshFiles.find((m) => baseOf(m.name) === baseOf(mf.name)) || (distinctMeshes.length === 1 ? meshFiles[0] : null);
      const infoNotes = [...invNotes], failed = [...invFailed]; // #4078 — the .inv models read above
      for (const modelFile of modelFiles) {
      try { // #3806 — one model's failure is named and the rest still import
      const meshFile = meshFor(modelFile);
      if (modelFile.size < 2e6 && isGeosoftControlText(await modelFile.slice(0, 4096).text())) throw new Error(tr("a Geosoft map-control file, not a model")); // #4078 (GEUS)
      if (!meshFile) throw new Error(tr("no mesh of the same name among {list}; choose it with its own mesh", { list: meshFiles.map((m) => m.name).join(", ") }));
      const meshText = meshTexts.get(meshFile);
      // TASKS.csv #1348 — a DCIP2D mesh (11 of ARIS 42641Z's lines) is not a 3D mesh: say where it goes
      if (isDcip2dMeshText(meshText)) throw new Error(tr("This is a UBC DCIP2D mesh: import it with DC / IP > Import a UBC DCIP2D inversion."));
      let mesh = parseUBCMesh(meshText);
      await ask(meshFile.name, mesh); // #6031
      const oneCellY = mesh.ny === 1; // TASKS.csv #4078 / #4065 — a 2D inversion filed as a 3D mesh one cell thick: DC / IP reads it as a section too
      const modelName = modelFile.name.replace(/\.([a-z0-9]+)$/i, " ($1)"); // "MPD-2023_dcinv3d_r2i10 (res)" 
      // Read the model file as a stream rather than meshFile.text()-style whole-file-into-one-string —
      // a real UBC-GIF inversion model can be 500MB+ of plain-text numbers, and streaming avoids ever
      // holding the full text AND a full tokenized array in memory at once. See voxel.js's
      // parseUBCModelStream header comment for the OneDrive-placeholder investigation this came out of.
      let values = await parseUBCModelStream(modelFile, mesh, (n) => setVoxelProgress(n));
      setVoxelProgress(null);
      // TASKS.csv #481 — SimPEG / UBC air cells (1e-8) are no-data, before any block-averaging
      const air = maskAirCells(values);
      // User report: a real UBC-GIF inversion mesh (41,841,072 cells) used to hard-fail the import
      // outright. Instead of rejecting it, block-average it down to GeoStrix's MAX_CELLS budget (see
      // voxel.js's coarsenUBCModel) — the mesh still imports and renders, just at reduced resolution,
      // with the reduction reported below rather than silently applied.
      const rawTotal = mesh.nx * mesh.ny * mesh.nz;
      let coarsenNote = "", coarsenedFrom = null, coarsenMeanNote = ""; // coarsenMeanNote: #1785
      if (rawTotal > effectiveMaxCells) {
        const { fx, fy, fz } = planCoarsenFactors(mesh.nx, mesh.ny, mesh.nz, effectiveMaxCells);
        const shape = [mesh.nx, mesh.ny, mesh.nz], fine = values; // #1095 — before averaging
        const log = wantsLogMean(values, guessVoxelProperty(modelFile.name)); // #1785 — resistivity / conductivity on their logs; .chg not (#1786)
        const coarsened = coarsenUBCModel(mesh, values, fx, fy, fz, { log });
        coarsenedFrom = coarsenRecord({ shape, factors: [fx, fy, fz], cellsTo: coarsened.mesh.nx * coarsened.mesh.ny * coarsened.mesh.nz, values: fine, valid: (v) => Number.isFinite(v) && v > -99999, rule: log ? MEAN_RULE.log : MEAN_RULE.arithmetic });
        if (log) coarsenMeanNote = tr(" Merged on the logs (geometric means).");
        mesh = coarsened.mesh; values = coarsened.values;
        const coarseTotal = mesh.nx * mesh.ny * mesh.nz;
        coarsenNote = tr(" Block-averaged from {rawTotal} to {coarseTotal} cells ({fx}×{fy}×{fz} into one) to fit the {effectiveMaxCells}-cell budget. For finer detail, raise it (Block models > Fine-tune) and re-import.", { rawTotal: rawTotal.toLocaleString(), effectiveMaxCells: effectiveMaxCells.toLocaleString(), fx, fy, fz, coarseTotal: coarseTotal.toLocaleString() });
        coarsenNote += coarsenMeanNote; // #1785
      }
      const cells = ubcMeshToCells(mesh, values);
      if (!cells.length) throw new Error(tr("Every cell is no-data."));
      const { min, max } = cellValueRange(cells);
      // #481 — a positive model spanning 2+ decades (conductivity, resistivity) gets log-spaced colours;
      // on a linear ramp almost every cell of a ZTEM conductivity model (1e-5 .. 0.1 S/m) was one colour.
      // TASKS.csv #3817 (#3815 (10)) — the name that chose the log colours (.con, .chg, .res, .den, .sus) also fills 'Values are', as the CSV route does (#1786): it stayed 'Not stated'
      const guessed = guessVoxelProperty(modelFile.name);
      const logColours = isLogProperty(guessed, min, max); // #1786 — a .chg is not log-normal
      const ramp = propertyRamp(guessed); // #1788 — resistivity low = red
      if (!(await landed(job))) return; // TASKS.csv #3953 — each model into the project it started in (the finally clears the busy state)
      addVoxelModel({ name: modelName, source: "ubc", cells, min, max, ...(guessed ? { property: guessed } : {}), ...(coarsenedFrom ? { params: { coarsenedFrom } } : {}) /* #1095 */, ...(logColours ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true /* #1780: log-stepped range sliders */, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}) });
      infoNotes.push(farNote(cells) + (guessed ? tr("Read as {p} from the file name.", { p: tr(guessed) }) + " " : "") + tr("Imported \"{name}\" — {nx}×{ny}×{nz} mesh, {cells} cell(s) with data.{v}{v2}{coarsenNote}", { name: modelName, nx: mesh.nx, ny: mesh.ny, nz: mesh.nz, cells: cells.length.toLocaleString(), v: air.count ? tr(" {count} cells at {v} (this model's air) left out.", { count: air.count.toLocaleString(), v: Number(air.value).toPrecision(3) }) : "", v2: logColours ? tr(" Log colours: {min} to {max}.", { min: min.toPrecision(2), max: max.toPrecision(2), v: Math.round(Math.log10(max / min)) }) : "", coarsenNote }) + (oneCellY ? " " + tr("One cell thick: DC / IP reads it as a section too.") : ""));
      } catch (e) { failed.push({ file: modelFile, error: e }); setVoxelProgress(null); }
      }
      // #3806 — the models that came in and, by name, the ones that did not
      setVoxelError(withFailures(infoNotes.join(" "), failed, true));
    } catch (err) {
      setVoxelError(failNote("model", err));
    } finally {
      setVoxelBusy(false);
      setVoxelProgress(null);
      job.end(); // TASKS.csv #3953
    }
  };

  // TASKS.csv #27 — block-model CSV import, the pragmatic substitute for a Geosoft voxel binary
  // reader (no public spec to implement against — see src/lib/voxel.js's header comment). Shares the
  // same voxel renderer/store slot as UBC mesh imports above.
  // TASKS.csv #190/#191 briefly also added shapefile/.gpkg import for block models here (a block
  // model is naturally a point cloud, so the same parseBlockModelCSV could run on flattened shapefile/
  // GeoPackage rows) — removed again per user feedback ("I don't think there's a voxel in shp or
  // gpkg so we can delete those 2 buttons"): real block-model exports in practice are CSV or a UBC
  // mesh, not a point shapefile/GeoPackage, so the two extra import paths were more confusing (an
  // unlikely-to-be-used option next to the two that are) than useful. (#410: the CSV path now goes through
  // BlockModelMappingModal + lib/blockModelCsv.js; finishBlockModelImport / parseBlockModelCSV are no longer used here.)
  // stays — the plain CSV path (importBlockModelCSV, below) still uses it, unchanged.
  const importBlockModelCSV = (file) => {
    if (!file) return;
    setVoxelError(null);
    // TASKS.csv #482 — this reader holds the whole file (and every row as an object) in memory; a 320 MB
    // inversion-mesh CSV would freeze the app the way #481's point import did. Large models have streamed routes.
    if (file.size > 150e6) {
      setVoxelError({ info: false, text: tr("\"{name}\" is {v} MB, too large for the CSV reader. Import it as UBC (.msh + .mod) or OMF.", { name: file.name, v: (file.size / 1e6).toFixed(0) }) });
      return;
    }
    Promise.all([parseTableFile(file), file.slice(0, 1000).text()]) // TASKS.csv #444 — comma decimals (Datamine/Micromine exports on a European locale) + encoding fallback; the head: #5643 (our own stamp)
      .then(([t, head]) => {
        // TASKS.csv #410 — confirm the columns first (BlockModelMappingModal) instead of fixed synonyms.
        if (!t.rows.length) { setVoxelError({ info: false, text: tr("{name}: no rows.", { name: file.name }) }); return; }
        setBmPending({ file, fileName: file.name, rows: t.rows, headers: t.headers, numeric: numericColumns(t.headers, t.rows), guess: guessBlockModelMapping(t.headers, t.rows, { stamped: isStamped(head) }), note: t.note });
      })
      .catch((err) => setVoxelError({ info: false, ...readFailure([{ file: file, error: err }]) }));
  };
  // TASKS.csv #410 — one block model per chosen attribute; over the cell budget, volume-weighted merge.
  // TASKS.csv #1671 (review #1646, Kodiak) — the cells are built and merged in a worker (lib/blockModelCsv.worker.js reads the file again):
  // Kodiak's 380,250-row model froze the window 2.05 s on Import. The same function runs here if no worker starts.
  const blockModelAttrsAsync = async (p, base, mapping, attrs) => {
    const here = () => importBlockModelAttrs(p.rows, base, mapping, attrs, effectiveMaxCells);
    if (typeof Worker === "undefined" || !p.file) return here();
    const buf = await p.file.arrayBuffer();
    const out = await new Promise((resolve) => {
      let w;
      try { w = new Worker(new URL("../lib/blockModelCsv.worker.js", import.meta.url), { type: "module" }); } catch { resolve(null); return; }
      w.onmessage = (e) => { w.terminate(); resolve(e.data.failed ? null : e.data.out); };
      w.onerror = (e) => { e.preventDefault?.(); w.terminate(); resolve(null); };
      w.postMessage({ buf, base, mapping, attrs, maxCells: effectiveMaxCells }, [buf]);
    });
    return out || here();
  };
  const twiceSaid = (column, n, at) => tr("{attr} not loaded: {n} block(s) listed twice with different values (first at {p}).", { attr: column, n: n.toLocaleString(), p: blockAt(at) }); // TASKS.csv #5549
  const importMappedBlockModel = async (mapping, attrs) => {
    const p = bmPending; setBmPending(null);
    if (!p) return;
    if (await askCrsIfUnset(() => projectNow.current, { file: p.fileName, headers: p.headers, rows: p.rows, x: mapping.x, y: mapping.y }) === undefined) return; // #6031
    const base = p.fileName.replace(/\.csv$/i, "");
    const msgs = [];
    setVoxelError({ info: true, text: tr("Importing \"{fileName}\"…", { fileName: p.fileName }) });
    const job = beginJob(p.fileName); // TASKS.csv #3953
    const results = await blockModelAttrsAsync(p, base, mapping, attrs).catch((e) => { job.end(); throw e; });
    if (!(await landed(job))) { setVoxelError(null); return; } // TASKS.csv #3953 — into the project it started in
    job.end();
    let refused = false, clash = false; // #5549; #5643
    results.forEach(({ attr, empty, repeats, raw: rawCount, badRows, part, inferred, air, guessed, logMean, cells, factors, sourceM3, mergedM3, rockUnits, unitsTwice, units }) => {
      if (empty) { msgs.push(tr("{attr}: no usable rows (x/y/z and {attr} all need numbers).", { attr })); return; }
      if (repeats?.differ) { refused = true; msgs.push(twiceSaid(attr, repeats.differ, repeats.at)); return; }
      const { min, max } = cellValueRange(cells);
      // TASKS.csv #1662 — the UBC rule (#481): a positive property spanning two decades or more gets log-spaced colours and log-stepped sliders
      const logColours = isLogProperty(guessed, min, max); // #1786
      const ramp = propertyRamp(guessed); // #1788 — resistivity low = red
      addVoxelModel({ name: `${base} (${attr})`, source: "csv", cells, min, max, ...(guessed ? { property: guessed } : {}), ...(logColours ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}), ...(rockUnits ? { rockUnits } : {}), ...(units ? unitLook(units) : {}) /* #5516 */ });
      let m = farNote(cells) + tr("{attr}: {n} block(s)", { attr, n: cells.length.toLocaleString() }); // far: #1427
      // TASKS.csv #5643 — the partial blocks read, those that could not be, and two columns that disagree
      if (part?.partial) m += tr(", {n} partial", { n: part.partial.toLocaleString() });
      if (part?.bad) m += tr(", {n} counted whole (no usable {column})", { n: part.bad.toLocaleString(), column: part.column });
      if (part?.clash) { clash = true; m += tr(", COVERAGE and VOLUME_M3 differ in {n} ({column} used)", { n: part.clash.toLocaleString(), column: part.column }); }
      if (air) m += tr(", {n} block(s) at {v} (this model's air) left out", { n: air.count.toLocaleString(), v: Number(air.value).toExponential(2) }); // #1662
      if (logColours) m += tr(", log-spaced colours (the values span {d} decades)", { d: Math.log10(max / min).toFixed(1) });
      if (guessed) m += tr(", values read as {p} from the name (change it under Values are)", { p: tr(guessed) }); // #1786
      if (units && factors) msgs.push(mergedMessage(effectiveMaxCells)); // #5516
      else if (factors) m += tr(" ({raw} merged {fx}×{fy}×{fz} to fit the {budget}-cell budget: values averaged, so figures above a cut-off change)", { raw: rawCount.toLocaleString(), fx: factors.fx, fy: factors.fy, fz: factors.fz, budget: effectiveMaxCells.toLocaleString() });
      if (factors && logMean) m += tr(", merged on the logs (geometric means: a log-normal property)"); // #1785
      // TASKS.csv #943 — merged blocks are full cells: where the model did not fill them, they are larger than it
      if (factors && mergedM3 > sourceM3 * 1.005) m += tr(". Blocks {pct}% larger than the model ({src} m³): each keeps its share (COVERAGE)", { pct: (((mergedM3 - sourceM3) / sourceM3) * 100).toFixed(0), src: fig(Math.round(sourceM3).toLocaleString()) });
      if (badRows) m += tr(", {n} row(s) without numbers skipped", { n: badRows.toLocaleString() });
      if (repeats) m += tr(", {n} repeated row(s) counted once", { n: repeats.same.toLocaleString() }); // #5549
      msgs.push(m + ".");
      if (msgs.length === 1) (unitsTwice || []).forEach((u) => { refused = true; msgs.push(twiceSaid(u.name, u.n, u.at)); }); // #5516
      if (inferred && msgs.length === 1) msgs.push(tr("Block size from the centroid spacing: {v}. Check it.", { v: ["dx", "dy", "dz"].map((k) => (inferred[k] != null ? (inferred[k].variable ? `${k} ${+inferred[k].min.toFixed(3)}–${+inferred[k].max.toFixed(3)} (${tr("variable")})` : `${k} ${+inferred[k].min.toFixed(3)}`) : null)).filter(Boolean).join(", ") })); // variable widths: #1662
    });
    setVoxelError({ info: !refused && !clash, text: tr("Imported \"{fileName}\": {msgs}{v}", { fileName: p.fileName, msgs: msgs.join(" "), v: p.note ? ` ${p.note.trim()}` : "" }) });
  };
  return {
    effectiveMaxCells, voxelError, voxelBusy, voxelProgress, bmPending, setBmPending, importUBC, importBlockModelCSV, importMappedBlockModel, importSgrid, evaluateOnHoles, exportModelPackage, terrainFromModelTop, reciprocalCopy,
    bmNames, setBmNames, bmStamp, setBmStamp, bmWithSet, setBmWithSet, omfError, omfBusy, omfChoices, omfPick, setOmfPick, omfCrop, setOmfCrop, importOmf,
  };
}
