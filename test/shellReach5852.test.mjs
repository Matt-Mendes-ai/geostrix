// TASKS.csv #5852 (Matt: grade shells built far from any assay) — with no plane, the shell stays within one hole spacing of the composites at the
// cut-off (never under 1.5 cells), a body with none of them is removed, the default cell is no coarser than the hole spacing, and the live preview
// follows the same rules (lib/viewer/shellReach.js). Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shellReachM, sphereReach, defaultCellFor, planeReach, planeReachM, reachMeasure, usualRunM } from "../src/lib/viewer/shellReach.js";
import { reachCutField } from "../src/lib/viewer/shellPlane.js";
import { dropEmptyBodies, bodyHoles } from "../src/lib/viewer/shellBodies.js";
import { cleanField } from "../src/lib/viewer/shellEnvelope.js";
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

const apart = (d, search = S, more = {}) => reachMeasure([...lone, ...second(d)], CUT, { spacingM: d <= 250 ? d : 0, searchM: search, ...more });
test("the limit is the hole spacing up to half the search, then falls evenly to the usual run at the whole of it", () => {
  assert.deepEqual(apart(60), { spacingM: 60, share: 0, limM: 60 });
  assert.equal(apart(100).limM, 100);
  assert.deepEqual(apart(150), { spacingM: 150, runM: 25, endM: 25, share: 0.5, limM: 62.5 }); // half-way from 100 to 25 m
  assert.deepEqual(apart(230), { runM: 25, endM: 25, share: 1, limM: 25 }); // farther than the search
  assert.deepEqual(reachMeasure(lone, CUT, { spacingM: 0, searchM: S }), apart(230)); // one hole: the same
  assert.equal(apart(230, 0).limM, 230); // no search limit
  assert.deepEqual([apart(50, 100).limM, apart(75, 100).limM, apart(100, 100).limM], [50, 37.5, 25]); // another radius, the same rule
  assert.equal(reachMeasure(lone, 1000, {}).limM, 0); // nothing at the cut-off
  assert.deepEqual([shellReachM(25, 10), shellReachM(25, 50)], [25, 75]); // never under 1.5 cells
});

test("no step: 1 m more between the holes never moves the limit by more than about a metre, and past half the search it never grows", () => {
  const thick = Array.from({ length: 60 }, (_, k) => ({ ...lone[0], z: 500 - 5 * k - 2.5, from: 5 * k, to: 5 * k + 5, value: k >= 6 && k < 46 ? 5 : 0.05 })); // 200 m at the cut-off: longer than half the search
  for (const search of [100, 200, 300, 500]) for (const hole of [lone, thick]) {
    let last = null;
    for (let d = 20; d <= search + 60; d++) {
      const l = reachMeasure([...hole, ...hole.map((p) => ({ ...p, hole_id: "M", x: p.x + d }))], CUT, { spacingM: d <= 250 ? d : 0, searchM: search }).limM;
      if (last != null) assert.ok(Math.abs(l - last) <= 1.6 && (d <= search / 2 || l <= last + 1e-9), `search ${search}, ${d} m: ${last} -> ${l}`);
      last = l;
    }
    assert.equal(last, Math.min(hole === lone ? 25 : 200, search / 2));
  }
});

test("a trend or a flat search: half the search is the ellipsoid's own half in the holes' direction", () => {
  // a search of 200 m along north and up, 200 / 3 m across (east): the grid's frame stretches east by 3
  const warp = (d) => ({ points: [...lone, ...second(d)].map((p) => ({ ...p, x: p.x * 3 })), searchM: S, shortest: 1 / 3 });
  assert.equal(apart(30, S, { warped: warp(30) }).limM, 30); // 30 m across is 45 % of the search there
  const across = apart(50, S, { warped: warp(50) });
  assert.ok(across.share === 0.5 && across.limM > 25 && across.limM < 200 / 6, JSON.stringify(across)); // 75 % of it: half-way down
  assert.equal(apart(70, S, { warped: warp(70) }).limM, 25); // past it
  const along = (d) => ({ points: [...lone, ...second(d)].map((p) => ({ ...p, y: p.x - 1000, x: 3000 })), searchM: S, shortest: 1 / 3 }); // the holes along the long axis
  assert.equal(apart(150, S, { warped: along(150) }).limM, apart(150).limM);
});

// two made-up holes, 25 m at the cut-off in each: the app's own estimate and post-processing. Before: 26 Mm³ at 150 m apart, 60.7 at 200, 0.2 at 210
test("two holes farther and farther apart: the volume falls evenly from half the search on, with no jump at the search radius", () => {
  const vol = (d) => {
    const pts = [...lone, ...second(d)].filter((p) => p.value >= CUT), by = apart(d), cs = 12.5;
    const g = estimateDenseGrid(pts, { bounds: { xmin: 850, xmax: 1150 + d, ymin: 1850, ymax: 2150, zmin: 300, zmax: 620 }, cellSize: { dx: cs, dy: cs, dz: cs }, method: "idw2", searchRadius: S, minSamples: 1, maxSamples: 16, minHoles: 1, maxBlocks: 1e6 });
    return shellPost(g, { iso: CUT, closeOutside: true, keepCells: true, inShellPoints: pts, reach: sphereReach(pts, shellReachM(by.limM, cs)), bodies: { runPoints: pts, atPoints: pts, cutoff: CUT, farDist: 0, dropEmpty: true } }).inside.idx.length * cs ** 3 / 1e6;
  };
  const v = [100, 120, 140, 160, 180, 200, 210].map(vol);
  for (let i = 1; i < v.length; i++) assert.ok(v[i] <= v[i - 1] + 0.02 && v[i - 1] - v[i] < 0.4 * v[0], v.map((x) => x.toFixed(2)).join(" "));
  assert.ok(v[0] > 20 * v[5] && Math.abs(v[5] - v[6]) < 0.02, v.join(" "));
});

test("the usual run: each run weighted by its length, so neither one thick run nor many thin ones set it alone", () => {
  const runs = (...lengths) => { let d = 0; const o = [], put = (value) => { o.push({ hole_id: "R", x: 0, y: 0, z: -d, from: d, to: d + 1, value }); d++; }; for (const L of lengths) { for (let k = 0; k < L; k++) put(5); put(0); } return o; };
  const thin = Array(20).fill(1), r = (...l) => +usualRunM(runs(...l), CUT).toFixed(1);
  assert.deepEqual([r(25), r(25, ...thin), r(...thin)], [25, 14.3, 1]);
  assert.equal(r(12, 12), 12); // one metre under the cut-off ends a run
  assert.equal(r(1), 1); // one composite alone: its own length, so 1.5 cells is the limit
  assert.equal(r(400), 250); // no farther than the widest spacing measured
});

test("a fitted plane: its own reach up to half the search, then evenly down to a ball no wider than the run nor its own thinnest reach", () => {
  const plane = { reachM: [120, 70, 20], basis: {} }, at1 = (endM, cell, share = 1) => planeReachM(plane, { runM: endM, endM, share }, cell);
  assert.equal(at1(15, 10, 0), plane.reachM);
  assert.deepEqual([at1(15, 10), at1(60, 10), at1(60, 25)], [[15, 15, 15], [20, 20, 20], [37.5, 37.5, 37.5]]);
  assert.deepEqual(at1(15, 10, 0.5), [67.5, 42.5, 17.5]);
  assert.deepEqual(planeReach([], plane, [60, 30, 20]), { points: [], basis: {}, limM: 60, scales: { major: 1, semiMajor: 2, minor: 3 } });
});

test("one hole: the shell filled the search, now it stays within the run, in the run and in the live preview", () => {
  const b = { xmin: 750, xmax: 1250, ymin: 1750, ymax: 2250, zmin: 150, zmax: 700 }, own = lone.filter((p) => p.value >= CUT);
  const g = estimateDenseGrid(lone, { bounds: b, cellSize: { dx: 10, dy: 10, dz: 10 }, method: "idw2", searchRadius: S, minSamples: 1, maxSamples: 16, minHoles: 1, maxBlocks: 1e6 });
  const far = (idx, q) => { let m = 0; for (const i of idx) { const n = node(q, i); m = Math.max(m, Math.min(...own.map((p) => Math.hypot(p.x - n.x, p.y - n.y, p.z - n.z)))); } return m; };
  const go = (reach) => shellPost(g, { iso: CUT, closeOutside: true, keepCells: true, inShellPoints: own, reach, bodies: { runPoints: lone, atPoints: own, cutoff: CUT, farDist: 0, dropEmpty: true } });
  const before = go(null), after = go(sphereReach(own, shellReachM(reachMeasure(lone, CUT, { searchM: S }).limM, 10)));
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
  assert.ok(previewFieldOpts(points, { ...o, cellSize: "", spacingM: spacing }).cellSize.dx <= 30); // none typed
  assert.ok(previewFieldOpts(points, { ...o, cellSize: 50, spacingM: spacing }).cellSize.dx >= 50); // #5932: a typed 50 m is kept
  const f = estimateDenseGrid(points, previewFieldOpts(points, { ...o, spacingM: spacing }));
  const reach = (vals) => farthest([...vals.keys()].filter((i) => vals[i] >= CUT), f);
  const lim = shellReachM(spacing, f.cellSize.dx);
  assert.ok(reach(f.values) > lim + 10, "the plain field runs past the limit");
  const v = limitField(f, CUT, points, { spacingM: spacing, searchM: S, padM: 25, plane: true });
  assert.ok(reach(v) <= lim + 1e-6, `${reach(v)} m`);
  assert.ok(cutMesh({ ...f, values: v }, CUT).faces > 0);
  assert.equal(limitField(f, 1000, points, { spacingM: spacing }), f.values); // nothing reaches the cut-off: nothing to do
});

// Smooth: two holes 120 m apart agree on a zone, and a third, 60 m past the second, has one good interval of its own; the envelope joins all three
const smoothCase = () => {
  const n = 40, g = { origin: { x: 0, y: 0, z: 0 }, cellSize: { dx: 10, dy: 10, dz: 10 }, nx: n, ny: 9, nz: 9 }, values = new Float64Array(n * 81);
  for (let k = 1; k < 8; k++) for (let j = 1; j < 8; j++) for (let i = 1; i < 39; i++) values[i + n * (j + 9 * k)] = 1;
  const own = [["A", 50], ["B", 170], ["C", 330]].flatMap(([hole_id, x]) => (hole_id === "C" ? [40] : [30, 40, 50]).map((z) => ({ hole_id, x, y: 40, z })));
  return { g: { ...g, values }, own };
};
test("Smooth stays within the same distance of its composites, and loses none of them: small parts are judged before the limit", () => {
  const { g, own } = smoothCase(), env = { clean: { keepPoints: own } };
  const run = (reach, clean = env.clean) => shellPost(g, { iso: 0.5, closeOutside: true, keepCells: true, inShellPoints: own.map((p) => ({ ...p, value: 1 })), reach, envelope: { clean }, bodies: { runPoints: [], atPoints: own, cutoff: 0.5, farDist: 30, dropEmpty: true } });
  const far = (idx) => { let m = 0; for (const i of idx) { const q = node(g, i); m = Math.max(m, Math.min(...own.map((p) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)))); } return m; };
  const before = run(null), after = run(sphereReach(own, 30));
  assert.ok(far(before.inside.idx) > 80, "the fault: the envelope runs on between and past the holes");
  assert.ok(far(after.inside.idx) <= 30 + 1e-6 && after.reachCut > 0);
  assert.deepEqual([after.inShell.inside, after.inShell.above], [7, 7]);
  assert.equal(after.bodies.parts.bodies, 3); // one round each hole: C's is one hole's, and stays
  // judged after the limit, a share of 30 % would have dropped C's part: the composite would be lost
  const cut = reachCutField(g.values, g, 0.5, sphereReach(own, 30)).values, late = cleanField(cut, g, 0.5, { keepPoints: own, minShare: 0.3 }).values;
  const early = run(sphereReach(own, 30), { keepPoints: own, minShare: 0.3 });
  assert.ok(!(late[33 + 40 * (4 + 9 * 4)] >= 0.5));
  assert.equal(early.inShell.inside, 7);
  assert.deepEqual([...run(null).inside.idx], [...shellPost(g, { iso: 0.5, closeOutside: true, keepCells: true, envelope: env }).inside.idx]); // no limit given: as before
});

test("the preview's shape: Smooth takes no plane and trims no one-hole body; Automatic asks each area", () => {
  const { g, own } = smoothCase(), pts = own.map((p, k) => ({ ...p, value: 1, from: k * 15, to: k * 15 + 10, length: 10 }));
  const broken = pts.flatMap((p) => [p, { ...p, value: 0, from: p.to, to: p.to + 5 }]); // 5 m of waste after every good composite
  const held = (mode, of = pts) => limitField(g, 0.5, of, { spacingM: 60, searchM: 200, padM: 25, plane: true, mode }).filter((v) => v >= 0.5).length;
  assert.ok(held("envelope") > held("tight"), "the one-hole trim is Tight's");
  assert.equal(held("auto", broken), held("envelope", broken)); // the run's own choice for a broken zone
});

test("wiring: the run, its window path and the preview take the limit; it is said and recorded", () => {
  const runs = src("modules/viewer/modellingRuns.js");
  assert.match(src("lib/viewer/shellCell.js"), /defaultCellFor\(/); // #5932
  assert.match(runs, /reachLib\.sphereReach\(pts, gsReach, anisotropy\.enabled \? \{ basis: gsBasis, scales: gsScl \} : null\)/);
  assert.match(runs, /reach: gsAlong \|\| reachOf\(bi\),/);
  assert.match(runs, /dropEmpty: true, oneHoleReachM: oneHoleReach \}/);
  assert.match(runs, /reachCutField\(g\.values, g, numericCutoff, lim\)\.values/); // the window's path
  assert.match(runs, /reachLimit: \{ fromCompositesAtCutoffM/);
  assert.match(runs, /is kept within \{r\} m of its composites at the cut-off\./);
  assert.match(runs, /reachMeasure\(points, numericCutoff, \{ spacingM: gsSampleSpacing, searchM: numericSearchRadius, warped: anisotropy\.enabled \? \{ points: gridPoints, searchM: searchInGrid, /);
  assert.match(runs, /no hole spacing inside the search, so it is kept within/);
  assert.match(runs, /pl\.reachM = reachLib\.planeReachM\(pl, gsBy, /); // its notice and its record give the reach used
  assert.match(runs, /if \(pl && gsBy\.share\) return reachLib\.planeReach\(pts, pl, pl\.reachM\);/);
  assert.match(src("modules/viewer/panes/GradeShellPane.jsx"), /data-run-reach="">\{r !== t [^?]*\? tr\("No hole spacing: kept within/); // in the pane, by the volume
  assert.match(runs, /const reachOf = \(bi\) => \{ const pts = atOfBox\(bi\)/); // Smooth too: no shape is left out
  assert.match(runs, /\(envBox\[bi\] \|\| gsReach < effectiveRadius\)\)\.length/); // its own search is not the pane's
  assert.match(src("modules/viewer/useShellCutPreview.js"), /plane: !!planeSearch, mode: shellMode, surface: along\?\.surface \|\| null \}/);
  assert.match(src("modules/viewer/panes/GradeShellPane.jsx"), /data-reach="">\{tr\("Kept within \{r\} m of its grade\."/); // the distance used, by the volume
  assert.match(src("modules/viewer/useShellCutPreview.js"), /from: p\.from, to: p\.to \}/); // the preview's runs
  assert.match(src("lib/viewer/shellCut.worker.js"), /limitField\(field, d\.iso, field\.points/);
  assert.match(src("modules/viewer/panes/GradeShellPane.jsx"), /minHoles: numericMinHoles, closeShell: numericCloseShell, planeSearch: shellPlaneSearch, shellMode,/);
});

test("the pane says the cell an untouched box runs at, on its folded line too", () => {
  const p = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.match(p, /cellRuns = cellAuto \? plan\?\.cell \?\? defaultCellFor\(NUMERIC_CELL_DEFAULT, shellSampleSpacing\?\.medianM\)/); // #5932: the plan is the run's own choice (shellCell5932.test.mjs)
  assert.match(p, /plan\.by === "spacing" \? tr\("Cells \{c\} m: the holes are \{s\} m apart\."/);
  assert.match(p, /num\(`\$\{cellText\} m`\)\}<\/span><\/>\}/);
});
