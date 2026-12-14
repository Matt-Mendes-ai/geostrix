// TASKS.csv #4706 (Codex audit 11, GS-79) — on-read composites kept no covered length: 2 m of assays in a 10 m bin looked fully sampled.
import test from "node:test";
import assert from "node:assert/strict";
import { makeCompositor } from "../src/lib/compositeOnRead.js";

const run = (rows) => { const c = makeCompositor({ hole: "H", from: "F", to: "T", lengthM: 10 }); rows.forEach(([F, T, v]) => c.add({ H: "A", F, T, ...v })); return c.finish().rows.map(({ H, ...r }) => r); };

test("#4706 a gap splits the bin: each composite is as long as what was sampled", () => {
  assert.deepEqual(run([[0, 1, { Au: 1 }], [9, 10, { Au: 9 }]]), [{ F: 0, T: 1, Au: 1 }, { F: 9, T: 10, Au: 9 }]);
});

test("#4706 a column missing over part of the bin splits it; missing stays apart from a measured zero", () => {
  assert.deepEqual(run([[0, 1, { Au: 1 }], [1, 10, { Au: null }]]), [{ F: 0, T: 1, Au: 1 }, { F: 1, T: 10, Au: null }]);
  assert.deepEqual(run([[0, 1, { Au: 1, Cu: 2 }], [1, 10, { Au: "", Cu: 4 }]]), [{ F: 0, T: 1, Au: 1, Cu: 2 }, { F: 1, T: 10, Au: null, Cu: 4 }]);
  assert.deepEqual(run([[0, 5, { Au: 0 }], [5, 10, { Au: 4 }]]), [{ F: 0, T: 10, Au: 2 }]);
});

test("#4706 complete bins are as before, in any row order, over repeats and depth rounding", () => {
  const full = [{ F: 0, T: 10, Au: 5 }];
  assert.deepEqual(run([[0, 5, { Au: 1 }], [5, 10, { Au: 9 }]]), full);
  assert.deepEqual(run([[5, 10, { Au: 9 }], [0, 5, { Au: 1 }]]), full);
  assert.deepEqual(run([[0, 5, { Au: 1 }], [7, 10, { Au: 9 }], [5, 7, { Au: 9 }]]), [{ F: 0, T: 10, Au: 5 }]);
  assert.deepEqual(run([[0, 5, { Au: 1 }], [5.01, 10, { Au: 9 }]]).map((r) => [r.F, r.T]), [[0, 10]]);
  assert.deepEqual(run([[0, 10, { Au: 1 }], [0, 10, { Au: 3 }]]), [{ F: 0, T: 10, Au: 2 }]);
});

test("#4706 overlapping intervals with different columns stay as they are in the file", () => {
  assert.deepEqual(run([[0, 10, { Cu: 2 }], [0, 1, { Au: 7 }]]), [{ F: 0, T: 1, Cu: null, Au: 7 }, { F: 0, T: 10, Cu: 2, Au: null }]);
});

test("#4706 text does not split a bin, and a stray number in a text column does not either", () => {
  assert.deepEqual(run([[0, 4, { Au: 1, L: "BAS" }], [4, 10, { Au: 1, L: null }]]), [{ F: 0, T: 10, Au: 1, L: "BAS" }]);
  assert.deepEqual(run([[0, 3, { Au: 1, L: "BAS" }], [3, 6, { Au: 1, L: 7 }], [6, 10, { Au: 1, L: "BAS" }]]), [{ F: 0, T: 10, Au: 1, L: "BAS" }]);
});
