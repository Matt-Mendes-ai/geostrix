// TASKS.csv #5304 — "Reload from database" in a project copied onto its mine grid: the tables are still in the CRS of the first import, so the holes and their azimuths
// come in through the grid's tie, and the project stays on its mine grid. The real import pipeline with a mocked database; SYNTHETIC tables.
import test from "node:test";
import assert from "node:assert/strict";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { mineGridFields } from "../src/lib/mineGridCopy.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { app, asked, tables, cleanUp } from "./helpers/dbReloadHarness.mjs";

test.after(cleanUp);
const tie = tieFromOrigin({ lx: 10000, ly: 20000, wx: 500000, wy: 6200000, rotationDeg: 24.3, scale: 1.0003, epsg: 26909 });
const project = { name: "Synthetic", epsg: 26909, crsSet: true, mineGrid: { name: "Mine", tie } };
const collarMap = { hole_id: "hole_id", x: "x", y: "y", z: "z", length: "length" };
const copyOf = async (s) => (await mineGridFields({ ...emptyFields(), project, collars: s.collars, survey: s.survey || [], layers: { ...emptyFields().layers, ...s.layers }, dbImports: s.dbImports })).fields;
const same = (a, b, keys, tol, why) => { assert.equal(a.length, b.length, why); a.forEach((r, i) => keys.forEach((k) => assert.ok(Math.abs(r[k] - b[i][k]) <= tol, `${r.hole_id} ${k}: ${r[k]}, ${b[i][k]} on the copy. ${why}`))); };
async function reloaded(first, keep = []) { // the copy, its rows removed (all but `keep`), then read again from the database
  const copy = await copyOf(first.state), start = { project: copy.project, dbImports: copy.dbImports };
  for (const k of keep) start[k] = copy[k];
  const again = await app(start); await again.reload();
  const said = again.state.notices.map((n) => n.text ?? n).join(" | ");
  assert.equal(again.state.project.crsSet, false, said); assert.equal(again.state.project.localGrid?.name, "Mine", said);
  return { copy, now: again.state, said };
}

tables.crs_tbl = [{ hole_id: "SYN-1", x: 500025, y: 6199923, z: 300, length: 100 }, { hole_id: "SYN-2", x: 500900, y: 6200450, z: 310, length: 50 }];
test("collars in the project's own CRS (a blank Source CRS), and in another one", async () => {
  for (const choices of [{}, { sourceEpsg: "26910" }]) {
    const first = await app({ project }); await first.dialogImport(asked("crs_tbl", "collars", collarMap, choices));
    assert.equal(first.state.collars.length, 2);
    const { copy, now, said } = await reloaded(first); same(copy.collars, now.collars, ["x", "y"], 0.002, said); assert.equal(now.collars[0].z, 300);
  }
});

tables.old_grid = [{ hole_id: "SYN-1", x: 1000, y: 2000, z: 300, length: 100 }, { hole_id: "SYN-2", x: 1100, y: 2050, z: 310, length: 50 }];
test("collars that came through control points: no question is asked, and the mine grid stays", async () => {
  const first = await app({ project }); await first.dialogImport(asked("old_grid", "collars", collarMap, { localGridOn: true, localGridText: "1000 2000 500000 6200000\n2000 2000 501000 6200000" }));
  assert.equal(first.state.collars[0].x, 500000);
  const { copy, now, said } = await reloaded(first); same(copy.collars, now.collars, ["x", "y"], 0.002, said);
});

tables.dev = [{ hole_id: "SYN-1", depth: 0, azimuth: 90, dip: -60 }, { hole_id: "SYN-1", depth: 30, azimuth: 355, dip: -61 }];
tables.str = [{ hole_id: "SYN-1", depth: 12, azimuth: 200, dip: 40, type: "Joint" }];
const at = { project, collars: [{ hole_id: "SYN-1", x: 500025, y: 6199923, z: 300, length: 100 }] };
for (const [what, choices] of [["this CRS's grid north", {}], ["another CRS's", { azimuthGridEpsg: "26910" }], ["true north", { azimuthRef: "true" }], ["magnetic north", { azimuthRef: "magnetic", azimuthDate: "2024-06-01" }]]) test(`survey and structure azimuths from ${what}`, async () => {
  const map = { hole_id: "hole_id", depth: "depth", azimuth: "azimuth", dip: "dip" };
  const one = await app(at); await one.dialogImport(asked("dev", "survey", map, { dipConvention: "neg_down", ...choices }));
  const a = await reloaded(one, ["collars"]); same(a.copy.survey, a.now.survey, ["azimuth"], 0.002, a.said);
  assert.ok(Math.abs(a.now.survey[0].azimuth - 114.3) < 40 && Math.abs(a.now.survey[0].azimuth - 90) > 1, `turned: ${a.now.survey[0].azimuth}`);
  const two = await app(at); await two.dialogImport(asked("str", "structure", { ...map, value: "type" }, choices));
  const b = await reloaded(two, ["collars"]); same(b.copy.layers.structure, b.now.layers.structure, ["azimuth"], 0.002, b.said);
});
