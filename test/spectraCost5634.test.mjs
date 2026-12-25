// TASKS.csv #5634 — a large spectra table (tens of megabytes) is not written out to tell whether the project changed, and deleting or renaming a
// hole leaves the sets it is not in as they were.
import test from "node:test";
import assert from "node:assert/strict";
import { extraDirtyValues } from "../src/lib/projectFields.js";
import { renameInSpectra, deleteInSpectra } from "../src/lib/holeEdit.js";
import { packSet, valuesOf } from "../src/lib/spectra/sets.js";

const grid = { from: 1300, step: 2, n: 5 };
const set = (id, holes) => packSet({ id, name: `${id}.csv`, grid, readings: holes.map((hole, i) => ({ hole, at: i + 1, to: null, v: new Float32Array(5).fill((i + 1) / 10) })) });
const project = (spectra) => ({ name: "p", epsg: 26917, crsSet: true, spectra });
const settings = (p) => extraDirtyValues({ project: p }).at(-1);

test("the settings compared for unsaved changes do not hold the spectra values, and still tell every change of them", () => {
  const a = set("a", ["A", "B"]), b = set("b", ["C"]);
  const spectra = { sets: [a, b] }, before = settings(project(spectra));
  assert.ok(!before.includes(a.data) && !before.includes(b.data), before);
  assert.equal(settings({ ...project(spectra), name: "renamed" }), before, "a rename alone is no change");
  for (const [what, next] of Object.entries({
    removed: { sets: [a] }, replaced: { sets: [a, set("b", ["C"])] }, added: { sets: [a, b, set("c", ["D"])] },
    renamed: renameInSpectra(spectra, "A", "A2"), deleted: deleteInSpectra(spectra, "B"), none: { sets: [] },
  })) assert.notEqual(settings(project(next)), before, what);
  assert.equal(settings(project({ sets: [a, b] })), before, "the same sets again (an undo)");
  assert.notEqual(settings(project({ sets: [] })), settings(project(undefined)));
});

test("deleting and renaming a hole leave the sets it is not in as they were", () => {
  const a = set("a", ["A", "B", "A", "D"]), b = set("b", ["C", "C"]);
  const spectra = { sets: [a, b] };
  const renamed = renameInSpectra(spectra, "A", "A2");
  assert.equal(renamed.sets[1], b);
  assert.deepEqual(renamed.sets[0].hole, ["A2", "B", "A2", "D"]);
  assert.equal(renamed.sets[0].data, a.data);
  const left = deleteInSpectra(spectra, "A");
  assert.equal(left.sets[1], b);
  assert.deepEqual(left.sets[0].hole, ["B", "D"]);
  assert.deepEqual(left.sets[0].at, [2, 4]);
  assert.deepEqual([0, 1].map((i) => Math.round(valuesOf(left.sets[0], i)[0] * 10)), [2, 4]);
  assert.deepEqual(deleteInSpectra(spectra, "C").sets, [a]);
  assert.equal(deleteInSpectra(spectra, "ZZ"), spectra);
  assert.equal(renameInSpectra(spectra, "ZZ", "Y"), spectra);
});
