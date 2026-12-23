// TASKS.csv #5426 — a depth up to 1 cm past a bend was placed on the segment before it; and nothing said that a density reading counts for its
// whole sample. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pointOnTrace } from "../src/lib/desurvey.js";

const bent = [{ md: 0, x: 0, y: 0, z: 0 }, { md: 10, x: 0, y: 0, z: -10 }, { md: 20, x: 10, y: 0, z: -10 }];
const at = (md) => { const p = pointOnTrace(bent, md); return [+p.x.toFixed(4), +p.z.toFixed(4)]; };

test("#5426 before, at and after a bend", () => {
  assert.deepEqual([at(9.995), at(10), at(10.005)], [[0, -9.995], [0, -10], [0.005, -10]]);
});

test("#5426 the 1 cm allowance stays at the two ends", () => {
  assert.deepEqual([at(-0.005), at(20.005)], [[0, 0.005], [10.005, -10]]);
  assert.deepEqual([at(-5), at(25)], [[0, 0], [10, -10]]);
});

test("#5426 both weighting dropdowns and both Help entries say what a density reading counts for", () => {
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  for (const f of ["src/components/BestIntercepts.jsx", "src/components/CompositingModal.jsx"]) assert.match(read(f), /densityReadingNote\(\)/, f);
  assert.match(read("src/lib/densityWeight.js"), /tr\("A density reading counts for the whole sample it lies in\."\)/);
  assert.equal(read("src/help/pages/everyday.js").match(/A density reading counts for the whole sample it lies in\./g)?.length, 2);
});
