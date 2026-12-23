// TASKS.csv #5490, #5491 — the tilt's "nothing here" limit does not depend on the grid's background; the two parts of a depth
// separation still add up on very fine cells. Synthetic grids.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { applyGridFilter, matchedFilter } from "../src/lib/gridFilters.js";

const grid = (n, dx, f) => ({ nx: n, ny: n, dx, dy: dx, values: Float32Array.from({ length: n * n }, (_, k) => f(k % n, Math.floor(k / n))) });
const weak = (base) => grid(96, 25, (i, j) => base + 0.1 * Math.cos(i * 0.18) + 0.03 * Math.sin(j * 0.21));
const finite = (v) => v.filter(Number.isFinite).length;

test("#5490 a weak grid keeps its tilt on a 50,000 nT background", () => {
  const at0 = finite(applyGridFilter(weak(0), "tilt").values), high = finite(applyGridFilter(weak(50000), "tilt").values);
  assert.ok(at0 > 9100 && high >= 0.98 * at0, `${high} of ${at0}`);
});

test("#5490 an exact plane stays blank on the background too, and is said", () => {
  for (const [n, dx] of [[5, 100], [96, 25], [256, 5]]) for (const [a, b] of [[0.37, -0.21], [0.001, 0.002], [0, 0]]) {
    const r = applyGridFilter(grid(n, dx, (i, j) => 50000 + a * i + b * j), "tilt");
    assert.equal(finite(r.values), 0, `${n} ${a} ${b}`);
    assert.match(r.warning || "", /No tilt/);
  }
  assert.equal(applyGridFilter(weak(0), "tilt").warning, undefined);
});

test("#5491 deep and shallow parts add up to the grid on 2 m cells over 600 / 200 m", () => {
  const g = grid(32, 2, (i, j) => Math.sin(i * 0.4) + 0.5 * Math.cos(j * 0.9));
  const { deep, shallow } = matchedFilter(g, { deep: { h: 600, c: 20 }, shallow: { h: 200, c: 10 } });
  let sum = 0;
  for (let k = 0; k < g.values.length; k++) { assert.ok(Number.isFinite(deep[k]) && Number.isFinite(shallow[k])); sum = Math.max(sum, Math.abs(deep[k] + shallow[k] - g.values[k])); }
  assert.ok(sum < 1e-3, String(sum));
});

test("#5489 observed ship readings are asked about with no Bouguer correction too", () => {
  const src = fs.readFileSync(new URL("../src/components/GravityReductionBox.jsx", import.meta.url), "utf8");
  assert.match(src, /const askBelow = correction === "none" \? input === "observed" && stationBelow/);
});
