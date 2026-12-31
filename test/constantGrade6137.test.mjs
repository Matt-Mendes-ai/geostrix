// TASKS.csv #6137 — samples of one grade give that grade exactly, whatever the method, so a cut-off at that grade counts the block
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel } from "../src/lib/estimation.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { logPoints, unlogGrid } from "../src/lib/numericSources.js";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";

const box = { xmin: -1, xmax: 1, ymin: -1, ymax: 1, zmin: -1, zmax: 1 };
const base = { searchRadius: 60, minSamples: 3, minHoles: 2, cellSize: { dx: 2, dy: 2, dz: 2 }, bounds: box };
const vg = { model: "spherical", range: 60, sill: 1, nugget: 0.2 };
const Z = [-6, -4, -2, 0, 2, 4, 6];
const pts = (val, len = () => 2) => [["A", -20], ["B", 20]].flatMap(([h, x]) => Z.map((z, i) => ({ x, y: 0.3 * i, z, value: val(z), hole_id: h, length: len(i), from: z + 6, to: z + 8 })));
const grades = [1, 2, 3, 5, 7, 10, 0.3, 1.1, 5.518, 0.07, 1234.5];

for (const method of ["idw1", "idw2", "idw3", "nn", "mls1", "ok"]) test(`${method}: one grade in, the same grade out`, () => {
  for (const c of grades) for (const maxSamples of [8, 12, 14, 16]) for (const len of [() => 2, (i) => 0.5 + 0.3 * i]) {
    const r = estimateBlockModel(pts(() => c, len), { ...base, method, maxSamples, ...(method === "ok" ? { variogram: vg } : {}) });
    assert.equal(r.cells[0].value, c, `${method} ${c} with ${maxSamples} samples`);
    assert.ok(!r.cells[0].okLow && !r.cells[0].okHigh, "a difference in the last digits is not a grade that was held");
    const t = gradeTonnageTable(r.cells, { cutoffs: [c], density: 3, unit: "%" }), row = (t.rows || t)[0];
    assert.equal(row.blocks, 1, `${method}: the ${c} cut-off counts the block`);
  }
});

test("a block truly below the cut-off stays out, and a mixture keeps its own figure", () => {
  const r = estimateBlockModel(pts((z) => (z === 0 ? 4.999999 : 5)), { ...base, method: "idw2", maxSamples: 12 });
  assert.ok(r.cells[0].value < 5 && r.cells[0].value > 4.999999);
  const t = gradeTonnageTable(r.cells, { cutoffs: [5], density: 3, unit: "%" });
  assert.equal((t.rows || t)[0].blocks, 0);
});

test("log values: one grade comes back as itself", () => {
  for (let i = 1; i <= 500; i++) {
    const c = i / 100, L = logPoints(pts(() => c)), r = estimateBlockModel(L.points, { ...base, method: "idw2", maxSamples: 12 });
    assert.equal(L.back(r.cells[0].value), c);
    assert.equal(unlogGrid({ values: Float64Array.from([r.cells[0].value]) }, L.back).values[0], c);
  }
  const L = logPoints([{ value: 0 }, { value: 4 }]); // below the floor: half the smallest positive
  assert.equal(L.back(L.points[0].value), 2);
  assert.equal(L.back(1.5), 10 ** 1.5);
});

// four holes at uneven distances: the weights do not add up to a round number (6 of 10 such blocks missed their grade, and kriging counted half as held)
test("uneven holes: every block has the one grade, and kriging counts none as held", () => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 40; n++) {
    const c = +(r() * 20 + 0.01).toFixed(1 + (n % 3)), P = [];
    for (let h = 0; h < 4; h++) { const x = r() * 80 - 40, y = r() * 80 - 40; for (let i = 0; i < 6; i++) P.push({ x, y, z: i * 2 + r(), value: c, hole_id: "H" + h, length: +(0.5 + r() * 2).toFixed(1), from: i * 2, to: i * 2 + 2 }); }
    const o = { searchRadius: 80, minSamples: 2, maxSamples: 12, cellSize: { dx: 10, dy: 10, dz: 5 }, bounds: { xmin: -20, xmax: 20, ymin: -20, ymax: 20, zmin: 0, zmax: 10 } };
    for (const method of ["idw2", "ok"]) {
      const e = estimateBlockModel(P, { ...o, method, ...(method === "ok" ? { variogram: vg } : {}) });
      assert.ok(e.cells.length && e.cells.every((q) => q.value === c), `${method} ${c}`);
      if (method === "ok") assert.equal(e.okCounts.clampedLow + e.okCounts.clampedHigh, 0);
    }
  }
});

test("stopes: columns of blocks of one grade are ore at that cut-off, also where a level cuts through blocks", () => {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) {
    const c = +(r() * 20 + 0.01).toFixed(1 + (n % 3)), dz = +(1 + r() * 4).toFixed(1), cells = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 8; k++) cells.push({ x: i * 5, y: j * 5, z: k * dz, dx: 5, dy: 5, dz, value: c });
    const t = stopeOutlines({ cells }, { cutoff: c, levelH: +(3 + r() * 7).toFixed(1), density: 2.71 }).totals.tonnes;
    assert.ok(t >= 9 * 25 * 2.71 * dz * 7, `${c} in ${dz} m blocks: ${t}`); // the top level may be under half full
  }
});
