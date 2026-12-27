// TASKS.csv #5304 — a file with its own CRS ended a tied local mine grid: a point-survey CSV, terrain from points, a lidar file and a GeoTIFF each made
// their CRS the project's (seen in the running app, 2026-12-27), while the holes stayed at their grid numbers. They now go through the tie. Synthetic places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gridPlacer, rowsOntoGrid } from "../src/lib/gridImport.js";
import { onLocalGrid } from "../src/lib/projectTarget.js";
import { adoptImportCrs } from "../src/lib/adoptCrs.js";
import { lidarCrsPlan } from "../src/lib/lidarImport.js";
import { lidarResultToProject } from "../src/lib/lidar.js";
import { tieFromOrigin, localToWorld } from "../src/lib/localGridTie.js";
import { reprojectXY } from "../src/lib/reproject.js";

const tie = tieFromOrigin({ lx: 10000, ly: 20000, wx: 620000, wy: 5800000, rotationDeg: 15, scale: 0.9996, epsg: 26910 });
const tied = { epsg: 3156, crsSet: false, localGrid: { name: "Mine", tie } }, untied = { epsg: 3156, crsSet: false, localGrid: { name: "" } };
const at = (x, y, epsg) => { const w = localToWorld(tie, x, y); return epsg === 26910 ? w : reprojectXY(w.x, w.y, 26910, epsg); };
const near = (p, x, y, d = 0.01) => assert.ok(Math.hypot(p.x - x, p.y - y) < d, `${p.x} ${p.y}`);

test("which projects are on a local grid: tied or not, never one with a CRS or with none chosen", () => {
  assert.deepEqual([tied, untied, { epsg: 26910, crsSet: true, localGrid: { name: "old" } }, { epsg: 3156, crsSet: false }, { epsg: 26910 }, null].map(onLocalGrid), [true, true, false, false, false, false]);
});

test("rows in the tie's CRS, in another one and in degrees land on the grid; the other columns stay", async () => {
  for (const epsg of [26910, 32610, 4326]) {
    const r = await rowsOntoGrid(tied, [{ ...at(10250, 20400, epsg), z: 7, value: 5 }], epsg);
    near(r.rows[0], 10250, 20400, epsg === 32610 ? 3 : 0.01); // 32610: the datum shift only
    assert.deepEqual([r.rows[0].z, r.rows[0].value], [7, 5]);
    assert.match(r.note, /^ On import: 1 row\(s\) brought into the local grid through its tie to EPSG:26910\.$/);
  }
});

test("a row that cannot be placed is left out and counted; an unknown CRS and an untied grid keep the numbers and say so", async () => {
  const r = await rowsOntoGrid(tied, [at(10000, 20000, 26910), { x: NaN, y: 1 }], 26910);
  assert.equal(r.rows.length, 1); assert.match(r.note, /Left out 1 reading\(s\) that could not be placed/);
  const total = { n: 0, out: 0 }; // two files of one batch: the message counts both
  await rowsOntoGrid(tied, [at(1, 2, 26910), at(3, 4, 26910)], 26910, total);
  assert.match((await rowsOntoGrid(tied, [at(5, 6, 26910)], 26910, total)).note, /3 row\(s\) brought/);
  assert.equal((await rowsOntoGrid(tied, [at(10000, 20000, 4326), { x: NaN, y: 1 }], 4326)).rows.length, 1, "a blank coordinate does not stop a file in another CRS");
  const rows = [{ x: 5, y: 6 }];
  const no = await rowsOntoGrid(tied, rows, 999999); assert.equal(no.rows, rows); assert.match(no.note, /Check where it lies: it kept its own numbers/);
  const un = await rowsOntoGrid(untied, rows, 26910); assert.equal(un.rows, rows); assert.match(un.note, /Tie the mine grid to a CRS .* its 1 row\(s\) kept their numbers/);
});

test("not on a local grid, or no CRS stated: the importers go their own way, as before", async () => {
  for (const [p, e] of [[{ epsg: 26910, crsSet: true }, 32610], [{ epsg: 3156, crsSet: false }, 32610], [tied, null], [tied, ""]]) assert.equal(await gridPlacer(p, e), null);
});

test("a lidar file's ground and cloud go onto the grid", async () => {
  const info = { crs: { epsg: 26910, hUnit: 1, zUnit: 1 } }, w = at(10100, 20200, 26910);
  const plan = await lidarCrsPlan(info, null, (await gridPlacer(tied, 26910)).place);
  assert.equal(plan.problem, null);
  const out = lidarResultToProject({ cloud: { n: 1, x: [w.x], y: [w.y], z: [50], intensity: [0], cls: [2] } }, { reproject: plan.reproject, wantTerrain: false });
  near(out.rows[0], 10100, 20200); assert.equal(out.rows[0].z, 50);
  assert.equal((await lidarCrsPlan(info, null)).reproject, null, "no grid: as before");
});

test("the first file into an empty project on a local grid is not offered as its CRS", async () => {
  const never = () => { throw new Error("asked"); };
  for (const project of [tied, untied]) assert.deepEqual(await adoptImportCrs({ project, projectIsEmpty: true, declaredEpsg: 26910, fileName: "f.tem" }, never), { adopted: null, target: null });
});

test("every importer that can set the project's CRS leaves a local grid alone", () => {
  const rd = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  const g = rd("modules/GeophysicsModule.jsx");
  assert.equal((g.match(/rowsOntoGrid\(project, /g) || []).length, 3, "point-survey CSV, one .xyz, a batch of .xyz");
  assert.equal((g.match(/gridPlacer\(project, /g) || []).length, 2, "terrain from points, lidar");
  assert.match(g, /if \(info\.crs\.epsg && !onLocalGrid\(project\)/);
  for (const [f, n] of [["modules/GeophysicsModule.jsx", 2], ["modules/RasterModule.jsx", 1], ["components/StartDialogs.jsx", 1]]) {
    const s = rd(f), all = (s.match(/ projectEpsgChooser\(\{/g) || []).length, kept = (s.match(/onLocalGrid\(project\) \? null [^:]*: projectEpsgChooser\(\{/g) || []).length;
    assert.deepEqual([all, kept], [n, n], f);
  }
  assert.match(rd("components/SurfaceMappingPanel.jsx"), /isEmpty: empty && !onLocalGrid\(project\)/);
  assert.match(rd("modules/GeochemModule.jsx"), /isEmpty: projectIsEmpty && !onLocalGrid\(project\), currentEpsg: toEpsg/);
});
