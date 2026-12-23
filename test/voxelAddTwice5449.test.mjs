// TASKS.csv #5449 — a 2D DC / IP run adds its block models itself; "Add observed voxel" then added the same ones again under
// the same names. What is already there is shown instead; a different one under a taken name gets a number
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeBlockModels } from "../src/lib/dcip.js";

const cells = (values) => values.map((value, i) => ({ x: 500000 + i * 12.3456789, y: 6000000, z: 100 - i * 0.123456, dx: 25, dy: 25, dz: 12.5, value }));
const model = (name, values, id) => ({ name, cells: cells(values), ...(id ? { id } : {}) });
const run = [model("Resistivity — DC line A", [101.234567, 250.5, 9.87654321], "v1"), model("Chargeability — IP line A", [1.5, 0, 22.25], "v2")];

test("#5449 the same models again: none is added, the ones there are returned to be shown", () => {
  const made = run.map(({ id, ...m }) => m);
  const r = placeBlockModels(run, made);
  assert.deepEqual(r.add, []);
  assert.deepEqual(r.there.map((m) => m.id), ["v1", "v2"]);
});

test("#5449 a result read back from the project file (5 figures, mm) still matches the models the run added", () => {
  const made = run.map(({ id, ...m }) => ({ ...m, cells: m.cells.map((c) => ({ ...c, x: Math.round(c.x * 1000) / 1000, z: Math.round(c.z * 1000) / 1000, value: Number(c.value.toPrecision(5)) })) }));
  assert.deepEqual(placeBlockModels(run, made).add, []);
});

test("#5449 one of the two was removed: only that one is added back", () => {
  const r = placeBlockModels([run[0]], run.map(({ id, ...m }) => m));
  assert.deepEqual(r.add.map((m) => m.name), ["Chargeability — IP line A"]);
  assert.deepEqual(r.there.map((m) => m.id), ["v1"]);
});

test("#5449 other cells under a taken name (another cut-off, a later run) get a number, once", () => {
  const other = model("Resistivity — DC line A", [101.234567, 250.5]);
  const first = placeBlockModels(run, [other]);
  assert.deepEqual(first.add.map((m) => m.name), ["Resistivity — DC line A (2)"]);
  const again = placeBlockModels([...run, { ...first.add[0], id: "v3" }], [other]);
  assert.deepEqual(again.add, []);
  assert.deepEqual(again.there.map((m) => m.id), ["v3"]);
  const third = placeBlockModels([...run, { ...first.add[0], id: "v3" }], [model("Resistivity — DC line A", [1, 2, 3])]);
  assert.deepEqual(third.add.map((m) => m.name), ["Resistivity — DC line A (3)"]);
  // the extrapolated model's longer name is not a numbered copy of the observed one
  assert.deepEqual(placeBlockModels(run, [model("Resistivity — DC line A, extrapolated to the model depth", [101.234567, 250.5, 9.87654321])]).add.map((m) => m.name), ["Resistivity — DC line A, extrapolated to the model depth"]);
});

test("#5449 after a second run two models share a name: the newer one's cells are found under it", () => {
  const newer = model("Resistivity — DC line A", [5, 6, 7], "v9");
  const r = placeBlockModels([...run, newer], [model("Resistivity — DC line A", [5, 6, 7])]);
  assert.deepEqual(r.add, []);
  assert.deepEqual(r.there.map((m) => m.id), ["v9"]);
});

test("#5449 the buttons of the 2D result go through it", () => {
  const s = readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8");
  assert.match(s, /placeBlockModels\(voxelModels, ms\)/);
  assert.doesNotMatch(s, /ms\.forEach\(\(m\) => addVoxelModel\(m\)\)/);
});
