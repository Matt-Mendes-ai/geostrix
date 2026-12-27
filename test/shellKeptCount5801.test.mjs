// TASKS.csv #5801 — "Parameters used" of a range shell saved before its repeated blocks were counted once. The count of blocks in range is counted again on
// opening; with "Largest body only" the kept body's count stayed as recorded, repeats and all. Made-up blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { settleShells } from "../src/lib/shellVolume.js";
import { paramRows } from "../src/lib/paramRows.js";

// a body of 8 blocks, 4 of them half filled (6 blocks' worth: 6,000 m³), and one block apart from it
const block = (i, j, k, o = {}) => ({ x: 500005 + i * 10, y: 6200005 + j * 10, z: 105 + k * 10, dx: 10, dy: 10, dz: 10, value: 5, ...o });
const body = [];
for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) body.push(block(i, j, k, k ? { coverage: 0.5 } : {}));
const inRange = [...body, block(5, 5, 5)], once = { id: "m1", name: "Model A", property: "Zn", cells: inRange };
const twice = { ...once, cells: [...inRange, ...inRange.map((c) => ({ ...c }))] };
const record = { model: "Model A", modelId: "m1", property: "Zn", rangeLow: 3, rangeHigh: null, volumeM3: 7300 };
const rows = (s) => Object.fromEntries(paramRows(s.params).map((r) => [r.label, r.text]));

test("#5801 the blocks in range are counted again, once; a half-filled one counts for half in the volume", () => {
  const [s] = settleShells([{ params: { ...record, cellsInRange: 18, cellVolumeM3: 14000, largestBodyOnly: false } }], [twice]);
  assert.equal(rows(s)["Cells in range"], "9");
  assert.equal(rows(s)["Cell volume (m³)"], (7000).toLocaleString());
});

test("#5801 Largest body only: a kept count taken with the repeats is not shown beside the new count", () => {
  const old = { params: { ...record, cellsInRange: 18, cellVolumeM3: 14000, cellsKept: 16, largestBodyOnly: true } };
  const [s] = settleShells([old], [twice]);
  assert.equal(rows(s)["Cells in range"], "9");
  assert.equal("Cells Kept" in rows(s), false, JSON.stringify(rows(s)));
  assert.equal(s.params.volumeM3, 7300, "the drawn surface's, as it was");
});

test("#5801 with no repeated blocks the record is left as it was", () => {
  const old = { params: { ...record, cellsInRange: 9, cellVolumeM3: 7000, cellsKept: 8, largestBodyOnly: true } };
  assert.equal(settleShells([old], [once])[0], old);
});
