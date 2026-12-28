// TASKS.csv #5947 — the Point survey pane's grid run ("Generate raster") and its level set, out of GeophysicsModule.jsx as they were: the pane hands over its choices and says what comes back.
// g: the pane's state and setters (SurveyPane's own prop). What is said carries at: "grid", so it stands under the button that made it.
import { t as tr } from "../../lib/i18n.js";
import { SURVEY_METHODS } from "../../lib/geophysSurveys.js";
import { b64ToF32 } from "../../lib/inversion.js"; // #2846
import { landed } from "../../lib/projectJobs.js"; // TASKS.csv #3953 — a long job delivers only into the project it started in
import { runPfieldsJob } from "../../lib/desktopJobs.js"; // #2846 (the spline)
import { idwGridToRasterInput, gridValuesToRasterInput, snappedGridExtent, uniqueName } from "../../lib/idw.js"; // uniqueName: #2562; gridValuesToRasterInput, snappedGridExtent: #2846, #2872
import { surveySplineRequest, splineFinish, gridMethodTag } from "../../lib/surveyGrid.js"; // TASKS.csv #2846
import { MINCURV_MAX_CELLS, SPLINE_MAX_CELLS } from "../../lib/sampleGrid.js"; // #2846
import { gridSurveyAsync } from "../../lib/surveyGridClient.js"; // #2846 — minimum curvature in a worker
import { lineLevelNote } from "../../lib/geophysLineLevels.js"; // TASKS.csv #5606
import { idwGridAsync } from "../../lib/idwGridClient.js"; // TASKS.csv #3444 — IDW in a worker, with progress and Cancel
import { arrMin, arrMax, median } from "../../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread); median: #2239
import { levelSlices, inLevel } from "../../lib/surveyGridDefaults.js"; // #3420
import { pointsAlongOneLine, surveyLabel } from "../../lib/rasterMethod.js"; // TASKS.csv #2557; surveyLabel: #2559
import { acrossLabel, across, acrossFilled } from "../../lib/metreUnits.js"; // TASKS.csv #5334

const saidBy = (g) => (e) => g.setError(typeof e === "string" ? { text: e, at: "grid" } : { ...e, at: "grid" });

export async function runSurveyGrid(g) {
  const { idwSlice, idwCellSize, idwShape, idwZLo, idwZHi, idwBlank, idwAutoBlank, idwKey, idwMethod, idwTension, idwPower, idwStretch, idwSuggest, idwCancel, setIdwBusy, rasters, addRaster, geophysSurveys, terrain, defaultElevation, drapeAt, beginJob, failNote } = g, setError = saidBy(g);
  const pts = idwSlice; // #1783 — a 3D cloud: the chosen depth slice
  if (!pts.length) { setError(tr("No points in that elevation slice.")); return; }
  // TASKS.csv #2557 — a single traverse became an 80 x 1 'grid' that RTP then filtered as a map
  if (pointsAlongOneLine(pts, idwCellSize)) { setError(tr("Plot these {n} points as a profile: they lie on one line, and the map filters (RTP, derivatives…) would treat a one-row grid as a map.", { n: pts.length.toLocaleString() })); return; }
  const sliceTag = idwShape?.is3D ? ` z ${Number.isFinite(idwZLo) ? +idwZLo.toFixed(2) : Math.round(idwShape.zMin)}–${Number.isFinite(idwZHi) ? +idwZHi.toFixed(2) : Math.round(idwShape.zMax)} m` : ""; // #3322 — the proposed slice too
  const xs = pts.map((r) => r.x), ys = pts.map((r) => r.y);
  const { xmin, xmax, ymin, ymax } = snappedGridExtent({ xmin: arrMin(xs), xmax: arrMax(xs), ymin: arrMin(ys), ymax: arrMax(ys) }, idwCellSize); // #2872 — nodes on multiples of the cell, every station inside
  const gridW = Math.round((xmax - xmin) / idwCellSize), gridH = Math.round((ymax - ymin) / idwCellSize);
  if (gridW * gridH > 4_000_000) { setError(tr("That cell size would produce a {gridW}×{gridH} grid — too large. Use a bigger cell size.", { gridW, gridH })); return; }
  // (TASKS.csv #3363 measured IDW: its time follows the CELLS, about 10 microseconds each, 11.5 s at 1.2 million. #3444: it now runs in a worker, with progress and Cancel, so no gate)
  const blank = idwBlank === "" ? idwAutoBlank ?? Infinity : Number(idwBlank) > 0 ? Number(idwBlank) : Infinity; // #538; #3322 — at least 1.5 cells
  const label = surveyLabel(idwKey); // #2559 — 'file.csv · K_pct' kept its channel ('[^.]+$' took '.csv · K_pct' off)
  const tag = gridMethodTag(idwMethod, idwTension); // #2846
  const gName = uniqueName(`${label}${sliceTag} ${tag} ${across(idwCellSize)}${Number.isFinite(blank) ? `, blanked > ${across(Math.round(blank))}` : ""}`, rasters.map((x) => x.name)); // sliceTag: #1783; uniqueName: #2562
  const pj = beginJob(tr("Grid to raster"), () => idwCancel.current?.()); // TASKS.csv #3953 — closing its project stops the worker
  try {
  let raster, how = {};
  if (idwMethod === "idw") { // TASKS.csv #3444 — in a worker: the window keeps drawing, the rows done are shown, Cancel stops it
    setIdwBusy(tr("Gridding {n} points by inverse distance…", { n: pts.length.toLocaleString() }));
    let lastPct = -1;
    const job = idwGridAsync(pts, { xmin, ymin, xmax, ymax, cellSize: idwCellSize, power: idwPower, maxDistance: blank }, { onProgress: (f) => { const pct = Math.floor(f * 100); if (pct !== lastPct) { lastPct = pct; setIdwBusy(tr("Gridding {n} points by inverse distance: {pct} %", { n: pts.length.toLocaleString(), pct })); } } });
    idwCancel.current = job.cancel;
    let res;
    try { res = await job.promise; } catch (err) { setIdwBusy(null); idwCancel.current = null; setError(failNote("idw", err)); return; }
    setIdwBusy(null); idwCancel.current = null;
    if (res.cancelled) { if (!pj.gone) setError({ info: true, text: tr("Cancelled.") }); return; } // TASKS.csv #3963 — said once: the banner says it when the project's close stopped the job
    raster = gridValuesToRasterInput(res.values, res.gridW, res.gridH, { xmin, ymax, cellSize: idwCellSize, name: gName, stretch: idwStretch });
  }
  else { // TASKS.csv #2846 — minimum curvature (here, in JS) or the spline (the Python engine), through Geochem's gridder
    const gOpts = { cell: idwCellSize, blank, method: idwMethod, tension: idwTension };
    let res;
    if (idwMethod === "spline") {
      const sp = surveySplineRequest(pts, gOpts);
      if (sp.error) res = sp;
      else {
        setIdwBusy(tr("Starting the Python engine…"));
        const job = await runPfieldsJob(sp.request, { onProgress: (q) => setIdwBusy(q.message || tr("Working…")) });
        setIdwBusy(null);
        if (!job.ok) { setError(tr("The spline failed: {message}", { message: job.error })); return; }
        res = splineFinish(sp.plan, b64ToF32(job.data.values), job.data);
      }
    } else {
      setIdwBusy(tr("Gridding {n} stations by minimum curvature…", { n: pts.length.toLocaleString() }));
      const job = gridSurveyAsync(pts, gOpts); // a worker: tens of seconds on a large survey
      idwCancel.current = job.cancel;
      try { res = await job.promise; } catch (err) { setIdwBusy(null); idwCancel.current = null; setError(failNote("idw", err)); return; }
      setIdwBusy(null); idwCancel.current = null;
      if (res.cancelled) { if (!pj.gone) setError({ info: true, text: tr("Cancelled.") }); return; } // TASKS.csv #3963 — said once: the banner says it when the project's close stopped the job
    }
    if (res.error === "mincurvCells") { setError(tr("Minimum curvature takes grids up to {max} cells, and this one is {gridW}×{gridH}. Use a bigger cell size, or IDW.", { max: MINCURV_MAX_CELLS.toLocaleString(), gridW: res.nx, gridH: res.ny })); return; }
    if (res.error === "splineCells") { setError(tr("The spline takes grids up to {max} cells, and this one is {gridW}×{gridH}. Use a bigger cell size.", { max: SPLINE_MAX_CELLS.toLocaleString(), gridW: res.nx, gridH: res.ny })); return; }
    if (res.error === "cells") { setError(tr("That cell size would produce a {gridW}×{gridH} grid — too large. Use a bigger cell size.", { gridW: res.nx, gridH: res.ny })); return; }
    if (res.error) { setError(tr("Too few points to grid ({n}): at least 3 with a value are needed.", { n: res.n ?? 0 })); return; }
    raster = gridValuesToRasterInput(res.grid.values, res.grid.nx, res.grid.ny, { xmin: res.bbox[0], ymax: res.bbox[3], cellSize: res.cellM, name: gName, stretch: idwStretch });
    how = idwMethod === "mincurv" ? { tension: idwTension, iterations: res.iterations } : { damping: res.damping, cvR2: res.cvScore, splinePoints: res.splinePoints, blockM: res.blockM };
  }
  // TASKS.csv #2239 (review #2174) — stations with elevations are drawn at THEIR median elevation: a ground-mag grid at z 400 went to the
  // collars' median (192.55 m, an underground mine level), 207 m under the survey and through the holes. The collar median only when
  // the points have no z.
  if (!(await landed(pj))) return; // TASKS.csv #3953 — into the project it started in
  const ptsZs = pts.map((r) => r.z).filter(Number.isFinite), ptsZ = ptsZs.length ? median(ptsZs) : null;
  const gridElev = ptsZ != null ? ptsZ : defaultElevation;
  addRaster({ ...raster, elevation: gridElev, provenance: { tool: idwMethod === "mincurv" ? "Point survey gridding (minimum curvature with tension)" : idwMethod === "spline" ? "Point survey gridding (Verde biharmonic spline on block medians, damping by blocked cross-validation)" : "IDW gridding", survey: idwKey, points: pts.length, cellM: idwCellSize, ...(idwMethod === "idw" ? { power: idwPower } : how) /* #2846 */, blankingM: Number.isFinite(blank) ? Math.round(blank) : null, blankingBasis: idwBlank === "" && idwSuggest ? (idwAutoBlank > idwSuggest.distance + 1e-9 ? `1.5 cells (${idwCellSize} m)` : `1.5x / 2x the median ${idwSuggest.basis} (${idwSuggest.spacing.toFixed(1)} m)`) : "entered" }, surveyMethod: geophysSurveys?.[idwKey]?.method || undefined, units: geophysSurveys?.[idwKey]?.units || undefined /* #2557 */ });
  const cells = raster.grid.nx * raster.grid.ny;
  // TASKS.csv #2075 (review #2013, Geophysics) — where the raster is drawn: Woodjam's n = 1 grid went flat at 965 m (the collars' median,
  // 10 km away) while its ground is 1,062-1,116 m, and nothing said so
  const where = terrain ? tr(" Draped on the terrain.") : ptsZ != null ? tr(" Drawn flat at {z} m, the stations' median elevation (there is no terrain to drape it on).", { z: Math.round(ptsZ).toLocaleString() }) : tr(" Drawn flat at {z} m ({basis}), not on the ground: there is no terrain. Add one (Maps > Terrain), or set its elevation on its card.", { z: Math.round(defaultElevation).toLocaleString(), basis: drapeAt.source === "collars" ? tr("the collars' median elevation") : drapeAt.source === "model" ? tr("the top of {model}", { model: drapeAt.model }) : drapeAt.source === "samples" ? tr("the surface samples' median elevation") : tr("no elevation known") });
  const idwArgs = { idwKey, pts: pts.length.toLocaleString(), idwCellSize, valid: raster.grid.valid.toLocaleString(), cells: cells.toLocaleString(), v: Number.isFinite(blank) ? acrossLabel(tr("; cells more than {v} m from any point are left empty", { v: Math.round(blank) })) : "" };
  // TASKS.csv #2557 — the map filters are for magnetic and gravity grids; a radiometric / EM grid is not told they work on it
  const group = SURVEY_METHODS[geophysSurveys?.[idwKey]?.method]?.group;
  const potential = ["mag", "grav"].includes(group) || !geophysSurveys?.[idwKey]?.method;
  // TASKS.csv #2870 — a gravity grid is not offered RTP (filterBlockedBy): the line names the filters that do work on it
  const kept = !potential ? acrossFilled(tr("Gridded \"{idwKey}\" ({pts} points) at {idwCellSize} m: {valid} of {cells} cells have a value{v}. The map filters are for magnetic and gravity grids."), idwArgs)
    : group === "grav" ? acrossFilled(tr("Gridded \"{idwKey}\" ({pts} points) at {idwCellSize} m: {valid} of {cells} cells have a value{v}. The grid's values are kept, so the raster filters (derivatives, continuation…) work on it."), idwArgs)
    : acrossFilled(tr("Gridded \"{idwKey}\" ({pts} points) at {idwCellSize} m: {valid} of {cells} cells have a value{v}. The grid's values are kept, so the raster filters (RTP, derivatives…) work on it."), idwArgs);
  // TASKS.csv #2846 — what the method was, and (IDW) what its derivatives show
  const howText = idwMethod === "mincurv" ? tr(" Minimum curvature, tension {t} ({it} iterations).", { t: idwTension, it: (how.iterations ?? 0).toLocaleString() })
    : idwMethod === "spline" ? tr(" Spline: fitted to {pts} block median(s) {b} m across; damping {d} chosen by cross-validation, R² {r} on the held-out blocks.", { pts: (how.splinePoints ?? 0).toLocaleString(), b: Math.round(how.blockM ?? idwCellSize), d: how.damping == null ? tr("none") : String(how.damping), r: Number.isFinite(how.cvR2) ? how.cvR2.toFixed(2) : "–" })
    : potential ? tr(" Derivatives of an IDW grid show the station pattern (a bull's-eye at each station): grid with minimum curvature for derivatives.") : "";
  const lines = potential ? lineLevelNote(pts, geophysSurveys?.[idwKey]?.units) : "", unplaced = !terrain && ptsZ == null; // where: #2075; lines: #5606
  // body, warn (#5947): the same words in two parts, so that a caution is never behind More
  setError({ info: true, text: kept + howText + where + lines, body: kept + (idwMethod === "idw" ? "" : howText) + (unplaced ? "" : where), warn: ((idwMethod === "idw" ? howText : "") + (unplaced ? where : "") + lines).trim() });
  } finally { pj.end(); } // TASKS.csv #3953
}

// TASKS.csv #3420 (review #3195) — 'every N m between … and …': one IDW grid per level of a 3D cloud in one go, all at the pane's cell and blanking
// so the levels compare; named by their z range, each drawn at its points' median elevation. (IDW only: minimum curvature or a spline for a dozen levels is slow.)
export function runLevelGrids(g) {
  const { idwRows, idwShape, levelSet, levelStepAuto, rasters, idwKey, idwBlank, idwAutoBlank, idwCellSize, idwPower, idwStretch, addRaster, geophysSurveys } = g, setError = saidBy(g);
    const rows3 = idwRows.filter((r) => Number.isFinite(r.z));
    const lo = levelSet.lo === "" ? idwShape.zMin : Number(levelSet.lo), hi = levelSet.hi === "" ? idwShape.zMax : Number(levelSet.hi);
    const step = levelSet.step === "" ? levelStepAuto : Number(levelSet.step);
    const wins = levelSlices(lo, hi, step);
    if (!wins) { setError(tr("Give a step above zero and a range with the top above the bottom.")); return; }
    const taken = rasters.map((x) => x.name), label = surveyLabel(idwKey), blank = idwBlank === "" ? idwAutoBlank ?? Infinity : Number(idwBlank) > 0 ? Number(idwBlank) : Infinity;
    let made = 0, skipped = 0, tooBig = false;
    // TASKS.csv #3883 (#3810) — one colour stretch for every level, taken from the cloud's values over the whole range: each level used to be stretched over
    // its own values, so the same colour meant a different value from one level to the next and the levels could not be compared
    const shared = Float64Array.from(rows3.filter((r) => r.z >= wins[0].lo && r.z <= wins[wins.length - 1].hi && Number.isFinite(r.value)).map((r) => r.value));
    for (const w of wins) {
      const pts = rows3.filter((r) => inLevel(r.z, w));
      if (pts.length < 3 || pointsAlongOneLine(pts, idwCellSize)) { skipped++; continue; }
      const xs = pts.map((r) => r.x), ys = pts.map((r) => r.y);
      const box = snappedGridExtent({ xmin: arrMin(xs), xmax: arrMax(xs), ymin: arrMin(ys), ymax: arrMax(ys) }, idwCellSize);
      if (Math.round((box.xmax - box.xmin) / idwCellSize) * Math.round((box.ymax - box.ymin) / idwCellSize) > 4_000_000) { tooBig = true; break; }
      const name = uniqueName(`${label} z ${+w.lo.toFixed(2)}–${+w.hi.toFixed(2)} m IDW ${across(idwCellSize)}${Number.isFinite(blank) ? `, blanked > ${across(Math.round(blank))}` : ""}`, taken); taken.push(name);
      const raster = idwGridToRasterInput(pts, { ...box, cellSize: idwCellSize, power: idwPower, stretch: idwStretch, maxDistance: blank, name, stretchFrom: shared });
      const zs = pts.map((r) => r.z);
      addRaster({ ...raster, elevation: median(zs), provenance: { tool: "IDW gridding (level set)", survey: idwKey, points: pts.length, cellM: idwCellSize, power: idwPower, blankingM: Number.isFinite(blank) ? Math.round(blank) : null, levelM: [w.lo, w.hi] }, surveyMethod: geophysSurveys?.[idwKey]?.method || undefined, units: geophysSurveys?.[idwKey]?.units || undefined });
      made++;
    }
    if (tooBig) { setError(tr("That cell size would make a level grid over 4 million cells. Use a bigger cell size.")); return; }
    setError({ info: made > 0, text: made ? tr("Added {k} level grid(s) from {lo} to {hi} m, every {step} m (IDW {c}, blanked > {b}).{v}", { k: made, lo: +lo.toFixed(2), hi: +hi.toFixed(2), step: +step.toFixed(2), c: across(idwCellSize), b: across(Number.isFinite(blank) ? Math.round(blank) : 0), v: skipped ? " " + tr("{n} level(s) with fewer than 3 points were skipped.", { n: skipped }) : "" }) : tr("No level had enough points to grid.") });
}
