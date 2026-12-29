// TASKS.csv #5290 — the Grade shell pane's cut-off preview: a plain IDW field of the composites, computed once per element and search on a coarse
// lattice (at most PREVIEW_FIELD_NODES nodes), then cut at each cut-off typed (one marching-cubes pass, about 20 ms on the WA lode gold sample).
// Approximate by design: the run's grade boxes, envelope choice and ground cut are left out. TASKS.csv #5852 — its limits are the run's: the reach
// round the composites at the cut-off (one hole spacing, their usual run with no other hole near, or along their plane), one-hole bodies kept close, bodies with none removed, the Min holes
// and the default cell; it used to run on to the search radius. Pure (the worker, shellCut.worker.js, runs it).
import { marchingCubes } from "../marchingCubes.js";
import { reachCutField, shellPlaneSearch } from "./shellPlane.js";
import { alongReach } from "./alongReach.js";
import { trimOneHoleBodies, dropEmptyBodies } from "./shellBodies.js";
import { defaultCellFor, planeReach, planeReachM, reachMeasure, shellReachM, sphereReach } from "./shellReach.js";
import { drilledBoxes } from "./shellBoxes.js";
import { chooseShell } from "./shellEnvelope.js";
import { NUMERIC_CELL_DEFAULT } from "../estimationConsts.js";

export const PREVIEW_FIELD_NODES = 50000; // about 0.36 s of IDW on the WA lode gold sample at a 20 m cell (Review data\Live previews 5290)

// points: the placed composites ({ x, y, z, value, length }); cellSize: the pane's cell; searchRadius: the pane's (0 = none: twice the cell's
// reach is not enough to see anything, so 100 m); padding: the pane's padding around the data. -> the options of estimateDenseGrid | null
export function previewFieldOpts(points, { cellSize = 10, searchRadius = 0, padding = 0, method = "idw2", minHoles = 1, spacingM = 0, surface = null /* #5990 */, maxNodes = PREVIEW_FIELD_NODES } = {}) {
  if (!points?.length) return null;
  let xmin = Infinity, ymin = Infinity, zmin = Infinity, xmax = -Infinity, ymax = -Infinity, zmax = -Infinity;
  for (const p of points) {
    if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x; if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y; if (p.z < zmin) zmin = p.z; if (p.z > zmax) zmax = p.z;
  }
  if (!Number.isFinite(xmin)) return null;
  const radius = searchRadius > 0 ? searchRadius : 100;
  const pad = Math.max(Number(padding) || 0, Math.min(radius, 50));
  const b = { xmin: xmin - pad, xmax: xmax + pad, ymin: ymin - pad, ymax: ymax + pad, zmin: zmin - pad, zmax: zmax + pad };
  const vol = (b.xmax - b.xmin) * (b.ymax - b.ymin) * (b.zmax - b.zmin);
  const c = Math.max(Number(cellSize) > 0 ? Number(cellSize) : defaultCellFor(NUMERIC_CELL_DEFAULT, spacingM) /* none typed (#5932) */, Math.cbrt(vol / maxNodes));
  const idw = /^idw\d?$/.test(method) ? method : "idw2"; // kriging's fit and weights are the run's: the preview interpolates with IDW
  return { bounds: b, cellSize: { dx: c, dy: c, dz: c }, method: idw, searchRadius: radius, minSamples: 1, maxSamples: 16, minHoles: Math.max(1, Number(minHoles) || 1), maxBlocks: Math.max(maxNodes * 1.5, 1), ...(surface ? { surface } : {}) };
}

// The field within the run's limits at a cut-off (#5852). points: the placed composites with their holes; searchM, padM: the pane's; spacingM: the
// samples' spacing (0: none known); plane: the pane's plane search; mode: its shape setting ("envelope": Smooth, a sphere with no plane, its one-hole bodies not trimmed;
// "auto": each area the shape the run would choose). The areas are the run's drilled clusters; a node stays where any area's reach
// holds it. -> the values to cut
export function limitField(field, iso, points, { spacingM = 0, searchM = 0, padM = 0, plane = false, mode = "tight", surface = null } = {}) {
  const at = points.filter((p) => p.value >= iso), cell = field.cellSize.dx;
  if (!at.length) return field.values;
  const held = (v) => dropEmptyBodies(v, field, iso, at).values, trimmed = (v) => held(trimOneHoleBodies(v, field, iso, at, Math.max(spacingM / 2, 1.5 * cell)).values);
  if (surface && searchM > 0) { const r = alongReach(points, iso, surface, { searchM, cellM: cell }), v = held(r ? reachCutField(field.values, field, iso, r).values : field.values); return spacingM > 0 ? trimmed(v) : v; } // #5990
  const inf = { xmin: -Infinity, xmax: Infinity, ymin: -Infinity, ymax: Infinity, zmin: -Infinity, zmax: Infinity };
  const by = reachMeasure(points, iso, { spacingM, searchM }), lim = shellReachM(by.limM, cell), round = [], cuts = [];
  let allSmooth = true;
  for (const a of plane && searchM > 0 ? drilledBoxes(points, { bounds: inf, padM, linkM: 2 * Math.max(searchM, padM), maxShare: Infinity }) : [{ idx: null }]) {
    const all = a.idx ? a.idx.map((k) => points[k]) : points, own = a.idx ? all.filter((p) => p.value >= iso) : at;
    const smooth = mode === "envelope" || (mode === "auto" && chooseShell(all, iso, mode, { spacingM }).mode === "envelope");
    allSmooth &&= smooth;
    const pl = a.idx && !smooth ? shellPlaneSearch(own, searchM, { allPts: all }) : null;
    if (pl?.trend && by.share) cuts.push(planeReach(own, pl, planeReachM(pl, by, cell)));
    else if (pl?.trend) cuts.push({ points: own, basis: pl.basis, scales: pl.scales, limM: Math.max(pl.majorM * pl.reachShare, 1.5 * cell) }); else for (const p of own) round.push(p); // 1.5 of the preview's coarser cells: a thin reach would fall between its nodes
  }
  if (round.length) cuts.push(sphereReach(round, lim));
  let v = field.values;
  if (cuts.every(Boolean)) {
    const each = cuts.map((r) => reachCutField(field.values, field, iso, r).values);
    v = each[0];
    for (let q = 1; q < each.length; q++) v = Float64Array.from(v, (x, i) => (each[q][i] > x ? each[q][i] : x));
  }
  v = held(v);
  return spacingM > 0 && !allSmooth ? trimmed(v) : v;
}

// The field cut at a cut-off, in scene coordinates (x east of the origin, y up, z = -(north): the 3D view's frame, as modellingRuns.js draws a
// shell). -> { positions: Float32Array, index: Uint32Array, vertices, faces }
export function cutMesh(field, iso, origin = { x: 0, y: 0, z: 0 }, { closed = true } = {}) {
  const mc = marchingCubes(field.values, field.nx, field.ny, field.nz, iso, { origin: field.origin, spacing: field.cellSize, noData: closed ? "outside" : "skip" });
  const positions = new Float32Array(mc.vertices.length * 3);
  mc.vertices.forEach((v, i) => { positions[3 * i] = v[0] - origin.x; positions[3 * i + 1] = v[2] - origin.z; positions[3 * i + 2] = -(v[1] - origin.y); });
  const index = new Uint32Array(mc.faces.length * 3);
  mc.faces.forEach((f, i) => { index[3 * i] = f[0]; index[3 * i + 1] = f[1]; index[3 * i + 2] = f[2]; });
  return { positions, index, vertices: mc.vertices.length, faces: mc.faces.length };
}

// The cut-off being typed, before Enter or leaving the box (NumberInput onDraft), kept outside React state: a keystroke re-renders only the preview (ShellCutPreview, modules/viewer/useShellCutPreview.js),
// not the whole pane (at a 4x CPU slowdown a pane render per key was a 50 ms long task).
export function makeDraft() {
  let v = null; const subs = new Set();
  return { get: () => v, set: (x) => { if (x === v) return; v = x; subs.forEach((f) => f()); }, subscribe: (f) => { subs.add(f); return () => subs.delete(f); } };
}
