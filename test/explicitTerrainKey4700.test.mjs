// TASKS.csv #4700 — a surface cut at, or following, the terrain is rebuilt when the terrain is replaced, even by one of the same size;
// the same terrain (also reopened from a saved project) reuses the mesh. Made-up grids only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inputKey, terrainPrint, sameBuild } from "../src/lib/explicitBuild.js";
import { compactTerrain, expandTerrain } from "../src/lib/projectFields.js";

const ground = (z, extra = {}) => ({ bbox: [0, 0, 100, 100], gridW: 3, gridH: 3, elevations: Array(9).fill(z), ...extra });
const ep = { points: [{ x: 0, y: 0, z: 50 }, { x: 100, y: 0, z: 50 }, { x: 0, y: 100, z: 50 }, { x: 100, y: 100, z: 50 }] };

test("a same-size terrain replacement changes the key of a cut and of a following surface, an identical terrain does not", () => {
  for (const def of [{ cutAtTerrain: true }, { shape: "ground" }]) {
    const k = inputKey(def, ep, ground(100));
    assert.notEqual(inputKey(def, ep, ground(40)), k, JSON.stringify(def));
    assert.equal(inputKey(def, ep, ground(100)), k, "a new object with the same ground");
    assert.notEqual(inputKey(def, ep, ground(100, { bbox: [0, 0, 100, 101] })), k, "moved");
    assert.notEqual(inputKey(def, ep, ground(100, { noDataMask: "AQ==" })), k, "other fill");
  }
});

test("a surface that does not read the terrain keeps the key it had", () => {
  assert.equal(inputKey({}, ep, ground(100)), inputKey({}, ep, false));
  assert.equal(inputKey({}, ep, ground(40)), inputKey({}, ep, false));
  assert.doesNotMatch(inputKey({ cutAtTerrain: true }, ep, false), /\|t/);
});

test("a terrain saved and reopened prints the same, gaps included", () => {
  const n = 201, elevations = Array.from({ length: n * n }, (_, i) => (i === 7 ? NaN : 1000 + (i % 97) / 3));
  const t = { bbox: [500000.25, 6000000.5, 502000.25, 6002000.5], gridW: n, gridH: n, elevations };
  const back = expandTerrain(JSON.parse(JSON.stringify(compactTerrain(t))));
  assert.equal(terrainPrint(back), terrainPrint(t));
  const small = ground(100.1); small.elevations[4] = NaN;
  assert.equal(terrainPrint(JSON.parse(JSON.stringify(small))), terrainPrint(small), "a small grid is saved as a plain list");
  assert.equal(terrainPrint(null), "");
});

test("a surface built before the terrain was in the key is kept only if it was sculpted by hand", () => {
  const key = inputKey({ cutAtTerrain: true }, ep, ground(100)) + "|impl_top";
  const old = key.replace(/\|t[0-9a-z]+/, "");
  assert.equal(sameBuild(key, key, false), true);
  assert.equal(sameBuild(key, old, false), false, "unsculpted: built again, from the terrain loaded now");
  assert.equal(sameBuild(key, old, true), true, "sculpted: the hand edits are not thrown away on opening");
  assert.equal(sameBuild(key, inputKey({ cutAtTerrain: true }, ep, ground(40)) + "|impl_top", true), false);
});

test("the panel rebuilds on a terrain change and marks the surfaces still on the old one", () => {
  const p = fs.readFileSync(new URL("../src/components/ExplicitSurfacePanel.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(p, /inputKey\(def, ep, hasTerrain && terrain,/);
  assert.match(p, /\[def, ep, hasTerrain, terrain, surfaces, trend, pileTop, seedUnit\]/);
  assert.match(p, /oldGround\(d\) \? ` · \$\{tr\("outdated"\)\}` : ""/);
});
