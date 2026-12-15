// TASKS.csv #5067 (audit 36, GS-413) — a grade shell that came out empty always said "no block reaches {cutoff}", even when blocks did and
// the only body was a speck dropped for its size (one block of 10 at a cut-off of 5), or the shell did not close. enclosedBodies now counts the
// blocks that qualify, and shellEmptyReason tells an empty threshold ("none") from filtered geometry ("specks") and a failed closure ("open").
// Synthetic grid.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { enclosedBodies, gradeShells, shellEmptyReason } from "../src/lib/geomlBodies.js";

const N = 7;
function grid(at) {
  const x = [], y = [], z = [], prediction = [];
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { x.push(i); y.push(j); z.push(k); prediction.push(at(i, j, k)); }
  return { cell: 1, x, y, z, prediction };
}

test("one block over the cut-off: it qualifies, its speck is dropped, the reason is the size", () => {
  const b = grid((i, j, k) => (i === 3 && j === 3 && k === 3 ? 10 : 0.2));
  const [s] = gradeShells(b, { cutoffs: [5] });
  assert.equal(s.body.qualified, 1);
  assert.equal(s.body.droppedSpecks, 1);
  assert.equal(s.body.positions.length, 0);
  assert.equal(shellEmptyReason(s.body), "specks");
});

test("nothing over the cut-off: none", () => {
  const [s] = gradeShells(grid(() => 0.2), { cutoffs: [5] });
  assert.equal(s.body.qualified, 0);
  assert.equal(shellEmptyReason(s.body), "none");
});

test("a real shell: no reason", () => {
  const body = enclosedBodies(grid((i, j, k) => (i >= 2 && i <= 4 && j >= 2 && j <= 4 && k >= 2 && k <= 4 ? 10 : 0.2)), { level: 5, field: "prediction" });
  assert.equal(body.qualified, 27);
  assert.equal(shellEmptyReason(body), null);
  assert.equal(shellEmptyReason({ ...body, closed: false }), "open");
});

test("the panel words each reason", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /const why = shellEmptyReason\(s\.body\)/);
  assert.match(s, /why === "specks" \? tr\("\{k\} blocks reach \{cutoff\}\{unit\}, too few for a shell"/);
  assert.match(s, /why === "open" \? tr\("\{cutoff\}\{unit\} shell not closed"/);
  assert.match(s, /tr\("no block reaches \{cutoff\}\{unit\}: no shell", sv\)/);
});
