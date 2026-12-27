// TASKS.csv #5852 (Matt: grade shells built far from any assay) — with no plane, the shell stays within one hole spacing of the composites at the
// cut-off (never under 1.5 cells), a body with none of them is removed, the default cell is no coarser than the hole spacing, and the live preview
// follows the same rules (lib/viewer/shellReach.js). Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shellReachM, sphereReach, defaultCellFor, reachMeasure, runReachM, usualRunM } from "../src/lib/viewer/shellReach.js";
import { reachCutField } from "../src/lib/viewer/shellPlane.js";
import { dropEmptyBodies, bodyHoles } from "../src/lib/viewer/shellBodies.js";
import { shellPost } from "../src/lib/viewer/shellPost.js";
import { previewFieldOpts, limitField, cutMesh } from "../src/lib/viewer/shellCutPreview.js";
import { estimateDenseGrid } from "../src/lib/estimation.js";
import { sampleSpacing } from "../src/lib/sampleSpacing.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// a fence of six vertical holes 30 m apart, 5 m composites to 60 m; the two middle holes carry grade at 20-35 m, everything else is barren;
// nothing is drilled beyond, so the estimate carries that grade out to the search radius
const CUT = 1, S = 200;
const points = [];
for (let h = 0; h < 6; h++) for (let k = 0; k < 12; k++) points.push({ hole_id: `H${h}`, x: 1000 + 30 * h, y: 2000, z: 500 - 5 * k - 2.5, from: 5 * k, to: 5 * k + 5, value: (h === 2 || h === 3) && k >= 4 && k <= 6 ? 20 : 0.05 });
const at = points.filter((p) => p.value >= CUT), spacing = sampleSpacing(points).medianM;
const bounds = { xmin: 850, xmax: 1300, ymin: 1800, ymax: 2200, zmin: 300, zmax: 650 }, cell = 10;
const grid = estimateDenseGrid(points, { bounds, cellSize: { dx: cell, dy: cell, dz: cell }, method: "idw2", searchRadius: S, minSamples: 1, maxSamples: 16, minHoles: 1, maxBlocks: 1e6 });
const node = (g, i) => { const x = i % g.nx, y = Math.floor(i / g.nx) % g.ny, z = Math.floor(i / (g.nx * g.ny)); return { x: g.origin.x + x * g.cellSize.dx, y: g.origin.y + y * g.cellSize.dy, z: g.origin.z + z * g.cellSize.dz }; };
const farthest = (idx, g) => { let m = 0; for (const i of idx) { const n = node(g, i); m = Math.max(m, Math.min(...at.map((p) => Math.hypot(p.x - n.x, p.y - n.y, p.z - n.z)))); } return m; };
const post = (extra) => shellPost(grid, { iso: CUT, closeOutside: false, keepCells: true, inShellPoints: at, bodies: { runPoints: points, atPoints: at, cutoff: CUT, farDist: spacing, ...extra.bodies }, reach: extra.reach || null });

test("the limit: one hole spacing, never under 1.5 cells; none when no spacing is known", () => {
  assert.equal(spacing, 30);
  assert.deepEqual([shellReachM(30, 10), shellReachM(30, 50), shellReachM(null, 50)], [30, 75, 0]);
  assert.equal(sphereReach(at, 0), null);
});

test("the default cell is no coarser than the hole spacing, on the steps people use; a finer one stays", () => {
  assert.deepEqual([defaultCellFor(50, 23.5), defaultCellFor(50, 80), defaultCellFor(50, undefined), defaultCellFor(50, 13.9)], [20, 50, 50, 13]);
});

test("the shell ran on to the search radius; with the limit it stays within it and keeps the composites it held", () => {
  const before = post({}), after = post({ reach: sphereReach(at, shellReachM(spacing, cell)), bodies: { dropEmpty: true } });
  assert.ok(farthest(before.inside.idx, grid) > 100, `before: ${farthest(before.inside.idx, grid)} m`); // the fault
  assert.ok(farthest(after.inside.idx, grid) <= spacing + 1e-6, `after: ${farthest(after.inside.idx, grid)} m`);
  assert.ok(after.inside.idx.length > 0 && after.inside.idx.length < before.inside.idx.length / 3);
  assert.equal(after.inShell.inside, before.inShell.inside);
});

test("a body with no composite at the cut-off is removed, the others untouched; what was removed is counted", () => {
  const g = { origin: { x: 0, y: 0, z: 0 }, cellSize: { dx: 1, dy: 1, dz: 1 }, nx: 20, ny: 5, nz: 5 }, values = new Float64Array(500);
  for (let k = 1; k < 4; k++) for (let j = 1; j < 4; j++) { for (let i = 2; i < 6; i++) values[i + 20 * (j + 5 * k)] = 2; for (let i = 12; i < 15; i++) values[i + 20 * (j + 5 * k)] = 3; }
  const own = [{ x: 3, y: 2, z: 2, hole_id: "A" }];
  const r = dropEmptyBodies(values, g, 1, own);
  assert.deepEqual([r.bodies, r.nodes], [1, 27]);
  assert.equal(bodyHoles(r.values, g, 1, own).bodies, 1);
  assert.equal(r.values[3 + 20 * (2 + 10)], 2);
  assert.equal(dropEmptyBodies(r.values, g, 1, own).values, r.values); // nothing to remove: the same field
  const p = shellPost({ ...g, values }, { iso: 1, closeOutside: false, bodies: { dropEmpty: true, runPoints: [], atPoints: own, cutoff: 1, farDist: 5 } });
  assert.deepEqual(p.bodies.removed, { bodies: 1, nodes: 27 });
  assert.equal(p.bodies.parts.bodies, 1);
});

// one hole, 25 m at the cut-off (30-55 m): nothing says how far the grade goes beside it
const lone = Array.from({ length: 24 }, (_, k) => ({ hole_id: "L", x: 1000, y: 2000, z: 500 - 5 * k - 2.5, from: 5 * k, to: 5 * k + 5, value: k >= 6 && k < 11 ? 5 : 0.05 }));
const second = (dx) => lone.map((p) => ({ ...p, hole_id: "M", x: p.x + dx }));

test("no other hole inside the search: the limit is the usual run at the cut-off; one inside it: the hole spacing", () => {
  assert.deepEqual(reachMeasure(lone, CUT, { spacingM: 0, searchM: S }), { runM: 25 });
  assert.deepEqual(reachMeasure([...lone, ...second(230)], CUT, { spacingM: 230, searchM: S }), { runM: 25 }); // farther than the search
  assert.deepEqual(reachMeasure([...lone, ...second(230)], CUT, { spacingM: 230, searchM: 0 }), { spacingM: 230 }); // no search limit
  assert.deepEqual(reachMeasure([...lone, ...second(60)], CUT, { spacingM: 210, searchM: S }), { spacingM: 210 }); // a wide median, yet a hole inside the search
  assert.deepEqual(reachMeasure(lone, 1000, {}), { runM: 0 }); // nothing at the cut-off
  assert.deepEqual([shellReachM(25, 10), shellReachM(25, 50)], [25, 75]); // never under 1.5 cells
});

test("the usual run: each run weighted by its length, so neither one thick run nor many thin ones set it alone", () => {
  const runs = (...lengths) => { let d = 0; const o = [], put = (value) => { o.push({ hole_id: "R", x: 0, y: 0, z: -d, from: d, to: d + 1, value }); d++; }; for (const L of lengths) { for (let k = 0; k < L; k++) put(5); put(0); } return o; };
  const thin = Array(20).fill(1), r = (...l) => +usualRunM(runs(...l), CUT).toFixed(1);
  assert.deepEqual([r(25), r(25, ...thin), r(...thin)], [25, 14.3, 1]);
  assert.equal(r(12, 12), 12); // one metre under the cut-off ends a run
  assert.equal(r(1), 1); // one composite alone: its own length, so 1.5 cells is the limit
  assert.equal(r(400), 250); // no farther than the widest spacing measured
});

test("no hole spacing: a fitted plane carries the shell no farther than the runs, nor past its own thinnest reach", () => {
  const plane = { reachM: [120, 70, 20] };
  assert.deepEqual([runReachM(15, plane, 10), runReachM(60, plane, 10), runReachM(60, plane, 25), runReachM(60, null, 10)], [15, 20, 37.5, 60]);
});

test("one hole: the shell filled the search, now it stays within the run, in the run and in the live preview", () => {
  const b = { xmin: 750, xmax: 1250, ymin: 1750, ymax: 2250, zmin: 150, zmax: 700 }, own = lone.filter((p) => p.value >= CUT);
  const g = estimateDenseGrid(lone, { bounds: b, cellSize: { dx: 10, dy: 10, dz: 10 }, method: "idw2", searchRadius: S, minSamples: 1, maxSamples: 16, minHoles: 1, maxBlocks: 1e6 });
  const far = (idx, q) => { let m = 0; for (const i of idx) { const n = node(q, i); m = Math.max(m, Math.min(...own.map((p) => Math.hypot(p.x - n.x, p.y - n.y, p.z - n.z)))); } return m; };
  const go = (reach) => shellPost(g, { iso: CUT, closeOutside: true, keepCells: true, inShellPoints: own, reach, bodies: { runPoints: lone, atPoints: own, cutoff: CUT, farDist: 0, dropEmpty: true } });
  const before = go(null), after = go(sphereReach(own, shellReachM(reachMeasure(lone, CUT, { searchM: S }).runM, 10)));
  assert.ok(far(before.inside.idx, g) > 150, `before: ${far(before.inside.idx, g)} m`); // the fault
  assert.ok(far(after.inside.idx, g) <= 25 + 1e-6 && after.inside.idx.length > 0, `after: ${far(after.inside.idx, g)} m`);
  assert.ok(before.inside.idx.length > 50 * after.inside.idx.length);
  assert.deepEqual([before.inShell.inside, after.inShell.inside], [5, 5]);
  const f = estimateDenseGrid(lone, previewFieldOpts(lone, { cellSize: 10, searchRadius: S, padding: 25, method: "idw2" })), v = limitField(f, CUT, lone, { searchM: S, padM: 25, plane: true });
  const held = [...v.keys()].filter((i) => v[i] >= CUT);
  assert.ok(held.length > 0 && far(held, f) <= shellReachM(25, f.cellSize.dx) + 1e-6, `preview: ${far(held, f)} m`);
});

test("a structural trend's warped grid: the same real metres in every direction", () => {
  // the warp keeps volume: 1 m along the long axis is 0.5 m of grid, 2 m across the short one
  const scales = { major: 0.5, semiMajor: 1, minor: 2 }, basis = { major: { x: 1, y: 0, z: 0 }, semiMajor: { x: 0, y: 1, z: 0 }, minor: { x: 0, y: 0, z: 1 } };
  const g = { origin: { x: -40, y: -40, z: -40 }, cellSize: { dx: 1, dy: 1, dz: 1 }, nx: 81, ny: 81, nz: 81 }, values = new Float64Array(81 ** 3).fill(5);
  const v = reachCutField(values, g, 1, sphereReach([{ x: 0, y: 0, z: 0 }], 15, { basis, scales })).values;
  const real = [0, 0, 0];
  for (let i = 0; i < v.length; i++) if (v[i] >= 1) { const n = node(g, i); real[0] = Math.max(real[0], Math.abs(n.x) / 0.5); real[1] = Math.max(real[1], Math.abs(n.y)); real[2] = Math.max(real[2], Math.abs(n.z) / 2); }
  assert.deepEqual(real, [14, 15, 15]); // 14: whole nodes, 2 m apart along the long axis
});

test("the live preview follows the same rules: no further than the limit, Min holes, the default cell", () => {
  const o = { cellSize: 10, searchRadius: S, padding: 25, method: "idw2" };
  assert.equal(previewFieldOpts(points, { ...o, minHoles: 2 }).minHoles, 2);
  assert.ok(previewFieldOpts(points, { ...o, cellSize: 50, spacingM: spacing }).cellSize.dx <= 30);
  const f = estimateDenseGrid(points, previewFieldOpts(points, { ...o, spacingM: spacing }));
  const reach = (vals) => farthest([...vals.keys()].filter((i) => vals[i] >= CUT), f);
  const lim = shellReachM(spacing, f.cellSize.dx);
  assert.ok(reach(f.values) > lim + 10, "the plain field runs past the limit");
  const v = limitField(f, CUT, points, { spacingM: spacing, searchM: S, padM: 25, plane: true });
  assert.ok(reach(v) <= lim + 1e-6, `${reach(v)} m`);
  assert.ok(cutMesh({ ...f, values: v }, CUT).faces > 0);
  assert.equal(limitField(f, 1000, points, { spacingM: spacing }), f.values); // nothing reaches the cut-off: nothing to do
});

test("wiring: the run, its window path and the preview take the limit; it is said and recorded", () => {
  const runs = src("modules/viewer/modellingRuns.js");
  assert.match(runs, /cellBySpacing = numericCellSize === NUMERIC_CELL_DEFAULT && reachLib\.defaultCellFor\(cs, gsSampleSpacing\) < cs/);
  assert.match(runs, /reachLib\.sphereReach\(pts, gsReach, anisotropy\.enabled \? \{ basis: gsBasis, scales: gsScl \} : null\)/);
  assert.match(runs, /reach: reachOf\(bi\),/);
  assert.match(runs, /dropEmpty: true, oneHoleReachM: oneHoleReach \}/);
  assert.match(runs, /reachCutField\(g\.values, g, numericCutoff, lim\)\.values/); // the window's path
  assert.match(runs, /reachLimit: \{ fromCompositesAtCutoffM/);
  assert.match(runs, /is kept within \{r\} m of its composites at the cut-off\./);
  assert.match(runs, /reachMeasure\(points, numericCutoff, \{ spacingM: gsSampleSpacing, searchM: numericSearchRadius \}\)/);
  assert.match(runs, /no other hole inside the search, so it is kept within/);
  assert.match(runs, /if \(pl && !gsBy\.spacingM\) return reachLib\.sphereReach\(pts, reachLib\.runReachM\(gsReach, pl, /);
  assert.match(src("modules/viewer/panes/GradeShellPane.jsx"), /data-run-reach="">\{r > t \? tr\("No hole spacing: kept within/); // in the pane, by the volume
  assert.match(runs, /if \(envBox\[bi\]\) return null;/); // Smooth is as it was
  assert.match(src("modules/viewer/useShellCutPreview.js"), /from: p\.from, to: p\.to \}/); // the preview's runs
  assert.match(src("lib/viewer/shellCut.worker.js"), /limitField\(field, d\.iso, field\.points/);
  assert.match(src("modules/viewer/panes/GradeShellPane.jsx"), /minHoles: numericMinHoles, closeShell: numericCloseShell, planeSearch: shellPlaneSearch,/);
});

test("the pane says the cell an untouched box runs at, and its folded line the cell the last run had", () => {
  const p = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.match(p, /cellRuns = cellUntouched \? defaultCellFor\(numericCellSize, shellSampleSpacing\?\.medianM\) : numericCellSize;/);
  assert.match(p, /\{cellRuns < numericCellSize && !numericBudgetHint\?\.ranAt && <div [^>]*data-cell-runs="">\{tr\("Cells \{c\} m: the holes are \{s\} m apart\."/);
  assert.match(p, /cellUntouched && lastShell\?\.params\.cellSizeM \|\| numericCellSize\} m`\)\}<\/span><\/>\}/);
});
