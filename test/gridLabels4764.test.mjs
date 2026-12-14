// TASKS.csv #4764 — the Layout grid rounded every coordinate label to whole metres: a 0.2 m grid around (0, 0) printed
// '-0, -0, 0, 0, 0' and a 2.5 m grid '0, 3, 5, 8, 10'. Labels now take their decimals from the step (the same rule on both axes),
// never print a negative zero, and the line values are k·step rather than a running sum (0.2 added up drifts off the grid).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gridDecimals, gridLabel, gridValues } from "../src/lib/layoutGeometry.js";

const labels = (lo, hi, step) => gridValues(lo, hi, step).map((v) => gridLabel(v, step, "en-US"));

test("decimals come from the step", () => {
  assert.equal(gridDecimals(100), 0);
  assert.equal(gridDecimals(30), 0);
  assert.equal(gridDecimals(2.5), 1);
  assert.equal(gridDecimals(0.2), 1);
  assert.equal(gridDecimals(0.25), 2);
  assert.equal(gridDecimals(0.1 + 0.2), 1); // 0.30000000000000004 is a 0.3 m step
});

test("fine and half-metre grids print distinct, accurate labels; no negative zero", () => {
  assert.deepEqual(labels(-0.5, 0.5, 0.2), ["-0.4", "-0.2", "0.0", "0.2", "0.4"]);
  assert.deepEqual(labels(0, 10, 2.5), ["0.0", "2.5", "5.0", "7.5", "10.0"]);
  assert.deepEqual(labels(-150, 250, 100), ["-100", "0", "100", "200"]);
  assert.deepEqual(labels(684950, 685300, 100), ["685,000", "685,100", "685,200", "685,300"]);
  assert.equal(gridLabel(-1e-12, 0.2, "en-US"), "0.0");
  assert.equal(gridLabel(-0.04, 0.2, "en-US"), "0.0");
  for (const lo of [-1, -0.6, 0.1]) { const l = labels(lo, lo + 1, 0.2); assert.equal(new Set(l).size, l.length, l.join(" ")); }
});

test("line values are whole multiples of the step, ends included", () => {
  const v = gridValues(-0.4, 0.4, 0.2);
  assert.equal(v.length, 5);
  assert.equal(v[4], 2 * 0.2);
  assert.deepEqual(gridValues(0.05, 0.15, 0.2), []);
});

test("UtmGridOverlay labels both axes with gridLabel over gridValues", () => {
  const src = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  const i = src.indexOf("function UtmGridOverlay"), body = src.slice(i, src.indexOf("\nfunction ", i + 10));
  assert.equal((body.match(/gridLabel\(/g) || []).length, 2);
  assert.equal((body.match(/gridValues\(/g) || []).length, 2);
  assert.doesNotMatch(body, /Math\.round\([en]\)\.toLocaleString/);
});
