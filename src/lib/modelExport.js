// TASKS.csv #328 — a block model (SimPEG inversion result, or any regular grid) out to other software as
// one zip: UBC-GIF tensor mesh + model files (Oasis montaj / VOXI, UBC MeshTools3D, SimPEG / discretize,
// Leapfrog, Paraview via discretize), observed and predicted data as UBC .obs (SimPEG inversions only),
// one GeoTIFF per model level ("depth slices", for QGIS / ArcGIS) and a provenance.txt that says how the
// model was made. Loaded on demand (it pulls in the GeoTIFF writer).
//
// UBC conventions, checked against discretize's own write_UBC / SimPEG's write_mag3d_ubc and
// write_grav3d_ubc (not assumed): mesh line 2 is the TOP south-west corner; cell widths x west->east,
// y south->north, z top->bottom; model values z fastest from the TOP down, then x, then y; one value per
// line. Cells outside the model (air above the terrain, cells hidden by nothing) are written as -99999.
// Gravity .obs is positive over dense rock (UBC's sign; SimPEG flips it on read), as GeoStrix stores it.
import { inEnglish, t as tr } from "./i18n.js"; // TASKS.csv #5891
import { isTurned, turnedText } from "./turnedBlocks.js"; // TASKS.csv #5304
import { mapUnit } from "./metreUnits.js";
import { axesText, oneUnit } from "./axesUnits.js"; // TASKS.csv #5742
import { writeGeoTiff } from "./geotiffWrite.js"; // TASKS.csv #1038 — geotiff.js header, one loop for the pixels
import { buildZip } from "./shapefile.js";
import { budgetPause, nextTask, pacedSteps, runSteps } from "./compactTable.js"; // TASKS.csv #5450
import { b64ToF32 } from "./inversion.js";
import { arrMin, arrMax } from "./arrayStats.js";
import { ubcOctreeFromCells } from "./ubcOctree.js"; // TASKS.csv #324 follow-up
import { NOT_A_RESOURCE, crsText } from "./provenance.js"; // TASKS.csv #529
import { measuredModel } from "./viewer/geomath.js"; // TASKS.csv #5906
import { NOT_A_RESOURCE_SOURCE, coarsenedText, blockNumber, hasUnmeasured, insideFlag, INSIDE_TEXT } from "./blockModelExport.js"; // TASKS.csv #1026; coarsenedText: #1095
import { figuresOff } from "./metreUnits.js"; import { withoutFigures } from "./withoutFigures.js"; import { rangeNamed } from "./paramRows.js"; // TASKS.csv #5334
import { outerCellsText } from "./outerCells.js"; // TASKS.csv #6084
import { wholeCells, wholeCellsNote } from "./cutCells.js"; // TASKS.csv #6083
import { localStamp } from "./localDate.js"; // TASKS.csv #5871

export const UBC_NODATA = -99999;
const key = (v) => Math.round(v * 1000); // mm keys: cell centres from float32 storage are not bit-identical

// The tensor grid the cells sit on, or { error } when they are not one (an OcTree, a rotated or ragged model).
// TASKS.csv #500 — a gap between occupied columns / rows / levels that is a whole number of cells of the same
// size is filled with empty (no-data) positions: an estimated block model keeps only the blocks it estimated,
// so it nearly always has empty rows between drill clusters, and it used to be refused here ("not on one
// regular grid") — no OMF, no UBC package for the normal estimation hand-off (#411). A gap that is not a
// whole number of cells, or between cells of different sizes, still means "not one grid".
export function tensorFromCells(cells) {
  const axis = (c, w) => {
    const m = new Map();
    for (const cell of cells) { const k = key(cell[c]); if (!m.has(k)) m.set(k, { c: cell[c], w: cell[w] }); }
    const occupied = [...m.values()].sort((a, b) => a.c - b.c);
    const list = [occupied[0]];
    for (let i = 1; i < occupied.length; i++) {
      const prev = list[list.length - 1], cur = occupied[i];
      const gap = (cur.c - cur.w / 2) - (prev.c + prev.w / 2);
      const tol = 0.01 * Math.min(cur.w, prev.w);
      if (Math.abs(gap) > tol) {
        const n = Math.round(gap / prev.w);
        if (Math.abs(cur.w - prev.w) > tol || n < 1 || Math.abs(gap - n * prev.w) > tol) return null;
        for (let k = 1; k <= n; k++) list.push({ c: prev.c + k * prev.w, w: prev.w, empty: true });
      }
      list.push(cur);
    }
    const index = new Map(list.map((e, i) => [key(e.c), i]));
    return { centers: list.map((e) => e.c), widths: list.map((e) => e.w), index, min: list[0].c - list[0].w / 2, max: list[list.length - 1].c + list[list.length - 1].w / 2 };
  };
  if (!cells?.length) return { error: tr("The model has no cells.") };
  const x = axis("x", "dx"), y = axis("y", "dy"), z = axis("z", "dz");
  if (!x || !y || !z) return { error: tr("Not on one regular grid: export it as CSV.") };
  return { x, y, z, nx: x.centers.length, ny: y.centers.length, nz: z.centers.length };
}

const fmt = (v) => (Number.isFinite(v) ? String(+v.toPrecision(7)) : String(UBC_NODATA));
const widthLine = (ws) => ws.map((w) => +w.toFixed(4)).join(" ");

// Values on the grid, grid[ix][iy][iz] flattened as ix + nx*(iy + ny*iz) (iz from the bottom).
function* gridValues(cells, t, field) { // in steps, as the writers below: TASKS.csv #5450
  const g = new Float64Array(t.nx * t.ny * t.nz).fill(NaN);
  let done = 0;
  for (const c of cells) {
    if ((++done & 8191) === 0) yield;
    const ix = t.x.index.get(key(c.x)), iy = t.y.index.get(key(c.y)), iz = t.z.index.get(key(c.z));
    if (ix == null || iy == null || iz == null) continue;
    g[ix + t.nx * (iy + t.ny * iz)] = blockNumber(c[field]); // #5683
  }
  return g;
}

export function ubcMeshText(t) {
  return [`${t.nx} ${t.ny} ${t.nz}`, `${+t.x.min.toFixed(4)} ${+t.y.min.toFixed(4)} ${+t.z.max.toFixed(4)}`,
    widthLine(t.x.widths), widthLine(t.y.widths), widthLine([...t.z.widths].reverse())].join("\n") + "\n";
}
export const ubcModelText = (...a) => runSteps(ubcModelSteps(...a));
function* ubcModelSteps(cells, t, field = "value") {
  const g = yield* gridValues(cells, t, field);
  const out = [];
  for (let iy = 0; iy < t.ny; iy++) for (let ix = 0; ix < t.nx; ix++) for (let iz = t.nz - 1; iz >= 0; iz--) { out.push(fmt(g[ix + t.nx * (iy + t.ny * iz)])); if (out.length % 4096 === 0) yield; }
  return out.join("\n") + "\n";
}

// stationData: compact { base:[x0,y0], x, y, z, observed, predicted, std } (base64 float32, x/y as offsets).
export function decodeStationData(sd) {
  if (!sd) return null;
  const col = (k) => (sd[k] ? Array.from(b64ToF32(sd[k])) : null);
  const x = col("x").map((v) => v + sd.base[0]), y = col("y").map((v) => v + sd.base[1]);
  return { x, y, z: col("z"), observed: col("observed"), predicted: col("predicted"), std: col("std"), outer: col("outer") };
}
export function obsText(method, d, values, field) {
  const head = method === "mag"
    ? [`${field.inclination.toFixed(2)} ${field.declinationGrid.toFixed(2)} ${field.strengthNT.toFixed(2)}`, `${field.inclination.toFixed(2)} ${field.declinationGrid.toFixed(2)} 1`]
    : [];
  const rows = values.map((v, i) => `${d.x[i].toFixed(2)} ${d.y[i].toFixed(2)} ${d.z[i].toFixed(2)} ${fmt(v)} ${fmt(d.std[i])}`);
  return [...head, String(values.length), ...rows].join("\n") + "\n";
}

// One float32 GeoTIFF per model level; row 0 = north. Pixel = cell (PixelIsArea), so the grid needs
// equal widths in x and in y (true for SimPEG's core cells; refused otherwise, not resampled).
export const depthSliceTiffs = (...a) => runSteps(depthSliceSteps(...a));
function* depthSliceSteps(cells, t, epsg, field = "value") {
  // TASKS.csv #1095 — a block-averaged model (#159) ends in a narrower last column / row (Woodjam's ZTEM: 375 m after
  // 525 m ones), and the slices were refused. Equal widths except a narrower LAST one are accepted: the pixel is the
  // regular width, so the last pixel overhangs the model edge by the difference (east / north), stated in `overhang`.
  const uniform = (ws) => ws.slice(0, -1).every((w) => Math.abs(w - ws[0]) < 1e-6 * ws[0]) && ws[ws.length - 1] <= ws[0] * (1 + 1e-6);
  if (!uniform(t.x.widths) || !uniform(t.y.widths)) return { error: tr("Depth slices need equal cell widths.") };
  const g = yield* gridValues(cells, t, field);
  const px = t.x.widths[0], py = t.y.widths[0];
  const overhang = [+(px * t.nx - (t.x.max - t.x.min)).toFixed(3), +(py * t.ny - (t.y.max - t.y.min)).toFixed(3)];
  // #5743 — a GeoTIFF names its own no-data value, so a model that holds -99999 gets one it does not (as #5687 for GOCAD)
  let noData = UBC_NODATA;
  while (g.includes(noData)) noData = noData * 10 - 9;
  const files = [];
  for (let iz = t.nz - 1; iz >= 0; iz--) {
    const band = new Float32Array(t.nx * t.ny);
    let any = false;
    for (let iy = 0; iy < t.ny; iy++) for (let ix = 0; ix < t.nx; ix++) {
      const v = g[ix + t.nx * (iy + t.ny * iz)];
      band[(t.ny - 1 - iy) * t.nx + ix] = Number.isFinite(v) ? v : noData;
      if (Number.isFinite(v)) any = true;
    }
    yield;
    if (!any) continue;
    const zc = t.z.centers[iz];
    const buf = writeGeoTiff(band, {
      width: t.nx, height: t.ny, ModelPixelScale: [px, py, 0], ModelTiepoint: [0, 0, 0, t.x.min, t.y.min + py * t.ny, 0], // #1095 — the top edge of the regular pixel grid
      GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: Number(epsg) || 32767 /* a grid of its own: #5304 */, GDAL_NODATA: String(noData),
    });
    files.push({ name: `z${zc < 0 ? "m" : ""}${String(Math.abs(Math.round(zc))).padStart(5, "0")}.tif`, data: new Uint8Array(buf), elevation: zc });
  }
  return { files, pixel: [px, py], overhang, noData };
}

export function provenanceText(model, t, files, epsg, notes) {
  const p = rangeNamed(figuresOff() ? withoutFigures(model.params || {}) : model.params || {}); // TASKS.csv #5334, #5346
  return [
    `GeoStrix model export — ${localStamp()}`,
    `Model: ${model.name}`,
    `Source: ${model.source || "import"}${model.property ? ` | property: ${model.property}` : ""}`,
    ...(p.unit ? [`Values: ${p.element || "value"} in ${p.unit}${p.capValue != null ? `; capped at ${p.capValue} ${p.capUnit || p.unit}` : ""}`] : []), // #529
    `CRS: ${crsText(epsg)} (all coordinates, all files)`,
    ...(oneUnit() ? [] : [`Units: ${axesText()}; block widths and extents across the map are in the easting / northing unit, heights in metres.`]), // #5742
    ...(p.coarsenedFrom ? [coarsenedText(p.coarsenedFrom)] : []), // #1095
    t.adaptive // TASKS.csv #324 — an octree model has no single grid
      ? `Mesh: adaptive (octree), ${t.n} cells of ${t.sizes.join(" / ")} ${mapUnit()}, x ${t.x.min.toFixed(2)}-${t.x.max.toFixed(2)}, y ${t.y.min.toFixed(2)}-${t.y.max.toFixed(2)}${oneUnit() ? "" : ` ${mapUnit()}`}, z ${t.z.min.toFixed(2)}-${t.z.max.toFixed(2)} m`
      : `Grid: ${t.nx} x ${t.ny} x ${t.nz} cells, x ${t.x.min.toFixed(2)}-${t.x.max.toFixed(2)}, y ${t.y.min.toFixed(2)}-${t.y.max.toFixed(2)}${oneUnit() ? "" : ` ${mapUnit()}`}, z ${t.z.min.toFixed(2)}-${t.z.max.toFixed(2)} m`,
    `Cells with no value (air above the terrain, outside the model) = ${UBC_NODATA} in every file.`,
    "",
    "Files:",
    ...files.map((f) => `  ${f}`),
    "",
    ...(notes || []),
    "",
    "How the model was made (as recorded when it was created):",
    Object.keys(p).length ? JSON.stringify(p, (_k, v) => (typeof v === "string" ? localStamp(v) : v), 2) : "Nothing recorded: the model was imported from a file (see Source above).", // #1095 — was "{}"
    "",
    model.source === "simpeg" && model.style === "vector" ? "A vector (MVI) inversion is ONE model that fits the data to the stated uncertainty, not the only one: the value is the magnetization amplitude (SI-equivalent); the direction per cell (inclination positive down, declination from grid north) is in _inc.mod / _dec.mod, or the inc_deg / dec_grid_deg columns of _cells.csv for an octree mesh; depth is weakly resolved and amplitudes are approximate. Not a geological boundary, not a volume, not a resource." : "", // #770
    model.source === "simpeg" && model.style === "compact" ? "A compact (sparse-norm) inversion is ONE model that fits the data to the stated uncertainty, not the only one: it assumes a few compact bodies with sharp edges, so it draws them tighter than the smooth model, and peak values can overshoot. Not a geological boundary, not a volume, not a resource." : "", // #769
    model.source === "simpeg" && model.style !== "compact" && model.style !== "vector" ? "A smooth inversion is ONE model that fits the data to the stated uncertainty, not the only one: amplitudes are underestimated and bodies smeared with depth. Not a geological boundary, not a volume, not a resource." : "",
    NOT_A_RESOURCE_SOURCE.test(String(model.source || "")) ? NOT_A_RESOURCE : "" /* geoml: #677; kriging-variance: #1026 */, // #529 — an estimate package said nothing
  ].join("\n").replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "\n"); // #1095 — the empty source-specific lines left runs of blank lines
}

// The whole package. Returns { zip: Uint8Array, files: [names], warnings } or { error }.
// TASKS.csv #411 — async since it now also writes the model as OMF v1 (CompressionStream).
export async function buildModelExportZip(model, epsg, pause = budgetPause(12, nextTask)) { // pause: TASKS.csv #5450
  const ubcText = (field) => pacedSteps(ubcModelSteps(cells, t, field), pause);
  const own = model.cells || [], cells = wholeCells(model) || [], p0 = model.params || {}; // own: with the cells cut at the ground as cut (#6083); one grid holds them whole
  if (isTurned(model)) return { error: turnedText(model) }; // TASKS.csv #5304
  let t = tensorFromCells(cells);
  // TASKS.csv #324 — an adaptive (octree) inversion has cells of several sizes, so no single grid: UBC tensor,
  // OMF v1 volume and depth slices can't hold it. It still exports — as a cell list plus the data and the
  // provenance — instead of refusing the whole package.
  const adaptive = !!t.error && cells.length > 0 && new Set(cells.map((c) => c.dx)).size > 1;
  if (t.error && !adaptive) return { error: t.error };
  const base = String(model.name || "model").replace(/[^\w\-]+/g, "_").replace(/_+/g, "_").slice(0, 60) || "model";
  const files = [];
  const enc = (s) => new TextEncoder().encode(s);
  const warnings = [], noStations = () => tr("No .obs files: stations not kept. Run again.");
  const notes = [];
  if (adaptive) {
    const ext = (k, w) => ({ min: arrMin(cells.map((c) => c[k] - c[w] / 2)), max: arrMax(cells.map((c) => c[k] + c[w] / 2)) }); // #371: no spread over 10^5 cells
    t = { adaptive: true, n: cells.length, sizes: [...new Set(cells.map((c) => c.dx))].sort((a, b) => a - b), x: ext("x", "dx"), y: ext("y", "dy"), z: ext("z", "dz") };
    const hasSupport = cells.some((c) => Number.isFinite(c.support)), hasDir = cells.some((c) => Number.isFinite(c.inc)), hasShare = cells.some((c) => Number.isFinite(c.coverage)), volumes = hasShare && !figuresOff(); // hasDir: #1044; hasShare: #5643
    const rows = own.map((c) => [c.x, c.y, c.z, c.dx, c.dy, c.dz, Number.isFinite(c.value) ? c.value : "", ...(hasSupport ? [Number.isFinite(c.support) ? c.support : ""] : []), ...(hasDir ? [Number.isFinite(c.inc) ? c.inc : "", Number.isFinite(c.dec) ? c.dec : ""] : []), ...(hasShare ? [Number.isFinite(c.coverage) ? +c.coverage.toFixed(4) : ""] : []), ...(volumes ? [Number.isFinite(c.coverage) ? +(c.coverage * c.dx * c.dy * c.dz).toFixed(3) : ""] : [])].join(","));
    files.push({ name: `${base}_cells.csv`, data: enc([`x,y,z,dx,dy,dz,value${hasSupport ? ",support" : ""}${hasDir ? ",inc_deg,dec_grid_deg" : ""}${hasShare ? ",COVERAGE" : ""}${volumes ? ",VOLUME_M3" : ""}`, ...rows].join("\n") + "\n") });
    notes.push(`Cells (.csv): one row per cell — centre x, y, z (elevation) and size dx, dy, dz in metres, value${hasSupport ? " and data support" : ""}.`);
    // #324 follow-up — the same model as UBC-GIF OcTree files (GIFtools, Geoscience ANALYST, the UBC-GIF codes)
    const oct = ubcOctreeFromCells(cells, UBC_NODATA);
    if (oct.error) warnings.push(`No UBC OcTree files: ${oct.error}`);
    else {
      files.push({ name: `${base}_octree.msh`, data: enc(oct.meshText) });
      files.push({ name: `${base}_octree.mod`, data: enc(oct.modelText) });
      if (oct.supportText) files.push({ name: `${base}_octree_support.mod`, data: enc(oct.supportText) });
      notes.push(`UBC OcTree (_octree.msh / .mod): a ${oct.base}^3 base mesh of ${oct.smallest} m cells, top south-west corner ${oct.origin.map((v) => v.toFixed(2)).join(", ")}; ${oct.nModel.toLocaleString()} model cells plus ${oct.nFiller.toLocaleString()} no-data (${UBC_NODATA}) cells that complete the octree around them, 2:1 balanced as the UBC-GIF codes expect${oct.modelCellsSplit ? ` (${oct.modelCellsSplit} model cells were split to keep the balance; their parts carry the same value)` : ""}.`);
    }
    notes.push(`The mesh is adaptive (octree: cells of ${t.sizes.join(" / ")} m), so there are no UBC tensor .msh/.mod, OMF or depth-slice files: those formats need one regular grid. Re-run the inversion with the uniform mesh if you need them.`);
  } else {
    files.push({ name: `${base}.msh`, data: enc(ubcMeshText(t)) });
    files.push({ name: `${base}.mod`, data: enc(await ubcText("value")) });
    if (cells.some((c) => Number.isFinite(c.support))) files.push({ name: `${base}_support.mod`, data: enc(await ubcText("support")) });
    if (model.cutCells > 0) files.push({ name: `${base}_ground_share.mod`, data: enc(await pacedSteps(ubcModelSteps(cells.map((c, i) => ({ ...c, share: own[i].dz / c.dz })), t, "share"), pause)) });
    // TASKS.csv #5906 — which blocks are inside the sensitivity limit, beside the values
    if (hasUnmeasured(cells)) { files.push({ name: `${base}_inside_limit.mod`, data: enc(await pacedSteps(ubcModelSteps(cells.map((c) => ({ ...c, inside: insideFlag(c) })), t, "inside"), pause)) }); notes.push(`Sensitivity limit (_inside_limit.mod, "inside_limit" in the OMF): ${INSIDE_TEXT}.`); }
    // TASKS.csv #1044 — a vector inversion's direction, as companion models on the same mesh (the way _support.mod is)
    if (cells.some((c) => Number.isFinite(c.inc))) {
      files.push({ name: `${base}_inc.mod`, data: enc(await ubcText("inc")) }, { name: `${base}_dec.mod`, data: enc(await ubcText("dec")) });
      notes.push("Direction (_inc.mod / _dec.mod): each cell's magnetization inclination (degrees, positive down) and declination (degrees clockwise from grid north), on the same mesh as the amplitude.");
    }
  }
  if (model.cutCells > 0) notes.push(`Cells cut at the ground: ${wholeCellsNote(model)} ${adaptive ? "The cell list (.csv) has them as cut; the UBC OcTree files have them whole." : "How much of each is under it: _ground_share.mod, and ground_share in the OMF (1 = all of it)."}`); // #6083
  if (cells.some((c) => Number.isFinite(c.coverage))) notes.push("Partial blocks: the UBC files hold whole blocks, with no place for the share of each that is filled. Take volume and tonnage from the coverage in the OMF, or from COVERAGE in the cell list or the block-model CSV."); // TASKS.csv #5643
  const d = decodeStationData(model.stationData);
  const f = model.params?.inducingField;
  if (d && model.method) {
    const okField = model.method === "grav" || (f && [f.inclination, f.declinationGrid, f.strengthNT].every(Number.isFinite));
    if (okField) {
      files.push({ name: `${base}_observed.obs`, data: enc(obsText(model.method, d, d.observed, f)) });
      files.push({ name: `${base}_predicted.obs`, data: enc(obsText(model.method, d, d.predicted, f)) });
      notes.push(`Data (.obs): the ${d.observed.length} stations the inversion used, with the uncertainty it used (column 5); observed = after the base-level removal recorded below.${model.method === "mag" ? " Header: field inclination, GRID declination, strength; then the anomaly projection (same, 1 = total-field anomaly)." : " Gravity sign: positive over dense rock (UBC's convention)."}`);
      if (d.outer) {
        files.push({ name: `${base}_outer_cells.obs`, data: enc(obsText(model.method, d, d.outer, f)) });
        notes.push(outerCellsText(d, { cells: model.params?.mesh?.outerCells, unit: model.method === "mag" ? "nT" : "mGal", file: `${base}_outer_cells.obs` }));
      }
    } else warnings.push("No .obs files: the inducing field was not recorded with this model.");
  } else if (/^(dc|ip)\b/.test(model.method || "")) notes.push("Data: .obs files are written for gravity and magnetic models only.");
  else if (model.source === "simpeg") warnings.push(noStations()); // #6004: older than #328, or damaged and left out on opening (storedCounts.js)
  // #411 — the same model as OMF v1 (one file Leapfrog / Datamine / Vulcan / Micromine open directly)
  const { writeOMF, volumeElementSteps } = await import("./omfWriter.js");
  const ve = adaptive ? { error: "adaptive mesh" } : await pacedSteps(volumeElementSteps(model), pause);
  if (!ve.error) {
    files.push({ name: `${base}.omf`, data: await writeOMF({ name: model.name, description: `GeoStrix block model, ${crsText(epsg)}${p0.coarsenedFrom ? `. ${coarsenedText(p0.coarsenedFrom)}` : ""}`, /* #1095 */ elements: [ve.element] }) });
    notes.push("OMF (.omf): the same grid as one OMF v1 VolumeElement (value" + (ve.element.data.length > 1 ? " and support" : "") + " per cell; empty cells NaN) — opens in Leapfrog, Datamine, Vulcan, Micromine and Geosoft.");
    if (model.exportExtraNote) notes.push(`OMF data of the set's other elements: ${model.exportExtraNote}. The UBC model and the depth slices carry this model's own value only.`); // TASKS.csv #3014 part c
  }
  const counted = measuredModel({ ...model, cells }).cells || [], left = cells.length - counted.length; // #5906 — a GeoTIFF has no place for a flag: a grey block has no value there
  const slices = adaptive ? null : await pacedSteps(depthSliceSteps(counted, t, epsg), pause);
  if (!slices) { /* #324: explained in the cells note */ } else if (slices.error) warnings.push(`No depth slices: ${slices.error}`);
  else {
    slices.files.forEach((s) => files.push({ name: `depth_slices/${base}_${s.name}`, data: s.data }));
    notes.push(`Depth slices: one float32 GeoTIFF per model level (${slices.files.length}), named by the level's centre elevation (m; "m" prefix = below 0); pixel ${slices.pixel[0]} x ${slices.pixel[1]} ${mapUnit()}, same values as the .mod file${left ? ", but the extrapolated blocks are no-data" : ""}.${slices.noData === UBC_NODATA ? "" : ` The model holds ${UBC_NODATA}, so no value in the slices is ${slices.noData}.`}${slices.overhang[0] > 0 || slices.overhang[1] > 0 ? ` The model's last column / row is narrower than the others, so the slices' last pixels reach ${slices.overhang[0]} m past its east edge and ${slices.overhang[1]} m past its north edge.` : ""}`);
  }
  const names = files.map((x) => x.name);
  files.push({ name: "provenance.txt", data: enc(provenanceText(model, t, [...names, "provenance.txt"], epsg, [...notes, ...warnings.map((w) => `Note: ${w === noStations() ? inEnglish(noStations) : w}`)])) });
  return { zip: buildZip(files), files: files.map((x) => x.name), warnings, base };
}
