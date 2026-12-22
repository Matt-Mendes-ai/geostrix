// TASKS.csv #5312 (the data loss review #5309, findings 1, 2, 4, 10) — letting go of a replaced item must never touch what the live copy still uses. A raster whose opacity
// changes is {...old, opacity}: the two share `grid`, and emptying the old one's nested grid.values emptied the live raster's (the picture stayed, so nothing looked wrong,
// and the next save wrote the empty grid). SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noteRemovedItems, releaseUnheldItems } from "../src/lib/mapLayerRelease.js";
import { projectPartsSliced, partsBuilding, emptyFields } from "../src/lib/projectFields.js";

const swap = (key, a, b, lists = [[b]]) => { noteRemovedItems(key, [a], [b]); return releaseUnheldItems(key, lists); };

test("#5312 a raster changed (opacity, hide, rename): the live copy keeps its grid values, encoded or not", () => {
  for (const values of ["Q".repeat(8e5), Array.from({ length: 40000 }, (_, i) => i / 7), new Float32Array(40000).fill(3)]) {
    const R = { id: "r1", name: "Mag", dataUrl: "A".repeat(1.2e6), grid: { nx: 200, ny: 200, values } }, n = values.length;
    const R2 = { ...R, opacity: 0.5 };
    assert.equal(swap("rasters", R, R2).released, 1);
    assert.equal(R2.grid.values.length, n, "the live grid is whole");
    assert.equal(R2.grid.values[1], values[1]);
    assert.equal(R2.dataUrl.length, 1.2e6);
    const R3 = { ...R2, visible: false }, R4 = { ...R3, name: "Mag 2" }; // and again: each change releases the one before
    swap("rasters", R2, R3); swap("rasters", R3, R4);
    assert.equal(R4.grid.values.length, n);
  }
});

test("#5312 a duplicate that shares the grid keeps it when the first is deleted", () => {
  const R = { id: "r1", dataUrl: "A".repeat(1.2e6), grid: { values: "Q".repeat(8e5) } }, D = { ...R, id: "r2" };
  noteRemovedItems("rasters", [R, D], [D]); releaseUnheldItems("rasters", [[D]]);
  assert.equal(D.grid.values.length, 8e5);
});

test("#5312 an OMF object's attributes and an inversion's station data, nested in arrays and objects, stay with the live copy", () => {
  const O = { id: "o1", vertices: new Float32Array(180000), attributes: [{ name: "Vp", values: Array(60000).fill(2) }] }, O2 = { ...O, visible: false };
  swap("omfObjects", O, O2);
  assert.equal(O2.attributes[0].values.length, 60000);
  const O3 = { ...O2, attributes: O2.attributes.slice() }; // a new list holding the same attribute objects
  swap("omfObjects", O2, O3);
  assert.equal(O3.attributes[0].values.length, 60000);
  const V = { id: "v1", cells: new Float32Array(2e5), params: { stations: { obs: Array(30000).fill(1) } } }, V2 = { ...V, opacity: 0.3 };
  swap("voxelModels", V, V2);
  assert.equal(V2.params.stations.obs.length, 30000);
});

test("#5312 what nothing live shares is still let go: a deleted raster, and a grid that was replaced", () => {
  const R = { id: "r1", dataUrl: "A".repeat(1.2e6), grid: { values: "Q".repeat(8e5) } };
  noteRemovedItems("rasters", [R], []); releaseUnheldItems("rasters", [[]]);
  assert.equal(R.grid.values, ""); assert.equal(R.dataUrl, "");
  const S = { id: "s1", dataUrl: "A".repeat(1.2e6), grid: { values: "Q".repeat(8e5) } }, S2 = { ...S, grid: { values: "Z".repeat(8e5) } };
  swap("rasters", S, S2);
  assert.equal(S.grid.values, ""); assert.equal(S2.grid.values.length, 8e5);
});

test("#5312 a save or autosave being built is seen from its first moment to its end, also when it fails; the store releases nothing meanwhile", async () => {
  assert.equal(partsBuilding(), false);
  const seen = [], p = projectPartsSliced({ ...emptyFields(), rasters: [{ id: "r" }] }, {}, async () => { seen.push(partsBuilding()); });
  assert.equal(partsBuilding(), true);
  await p;
  assert.ok(seen.length && seen.every(Boolean)); assert.equal(partsBuilding(), false);
  await assert.rejects(projectPartsSliced({ ...emptyFields(), rasters: [{ id: "r2" }] }, {}, async () => { throw new Error("stop"); }));
  assert.equal(partsBuilding(), false);
  const s = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(s, /const releaseRemovedLayers = useLatestCallback\(\(\) => \{\s*(\/\/[^\n]*\n\s*)?if \(partsBuilding\(\)\) \{ setTimeout\(\(\) => releaseRemovedLayers\(\), 500\); return/);
});
