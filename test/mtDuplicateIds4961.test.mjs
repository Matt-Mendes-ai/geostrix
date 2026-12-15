// TASKS.csv #4961 — two soundings with one station name in the same import are two stations, not one. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { uniqueStationIds, mergeStations } from "../src/lib/edi.js";

const s = (id, x) => ({ id, x, y: 0, freqs: [1], rho: { det: [x] }, phs: { det: [45] } });

test("#4961 a repeated name with other data is numbered, and said", () => {
  const out = uniqueStationIds([s("A", 1), s("A", 2), s("B", 3), s("A", 4)]);
  assert.deepEqual(out.stations.map((q) => q.id), ["A", "A (2)", "B", "A (3)"]);
  assert.deepEqual(out.numbered, ["A (2)", "A (3)"]);
  assert.equal(new Set(mergeStations([s("A", 9)], out.stations).map((q) => q.id)).size, 4);
});
test("#4961 the same sounding twice is one", () => {
  const out = uniqueStationIds([s("A", 1), s("A", 1)]);
  assert.equal(out.stations.length, 1); assert.deepEqual(out.numbered, []);
});
test("#4961 a number already taken by a file's own name is passed over", () => {
  assert.deepEqual(uniqueStationIds([s("A", 1), s("A (2)", 2), s("A", 3)]).stations.map((q) => q.id), ["A", "A (2)", "A (3)"]);
  assert.match(readFileSync(new URL("../src/components/MtSoundingsPane.jsx", import.meta.url), "utf8"), /uniqueStationIds\(/);
});
