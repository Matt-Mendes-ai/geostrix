// TASKS.csv #5502 — the sounding's reading / model axis runs from the lowest to the highest value, with zero marked: negative ppm readings were
// all drawn on the zero point.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { valueAxis } from "../src/lib/fdem.js";

test("#5502 negative readings have their own places, zero marked", () => {
  const a = valueAxis([-200, -100, 0, 300], 10, 110);
  assert.deepEqual([-200, -100, 0, 300].map(a.at), [10, 30, 50, 110]);
  assert.equal(a.zero, 50);
});

test("#5502 readings above zero keep the axis they had, from zero", () => {
  const a = valueAxis([5, 20], 10, 110);
  assert.equal(a.at(20), 110);
  assert.equal(a.at(10), 60);
  assert.equal(a.zero, null);
  assert.equal(valueAxis([], 10, 110).at(0), 10);
  assert.equal(valueAxis([-4, -2], 10, 110).zero, 110);
});

test("#5502 the sounding view uses it", () => {
  const src = fs.readFileSync(new URL("../src/components/FdemPane.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /Math\.max\(0, v\) \/ \(vmax/);
  assert.match(src, /valueAxis\(vals, pl \+ 6, w - pr - 14\)/);
});
