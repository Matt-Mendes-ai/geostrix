// TASKS.csv #5554 — the hole-out check can fit the variogram again without the tested hole (off by default). Made-up holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { crossValidate } from "../src/lib/estimation.js";
import { crossValSettings } from "../src/lib/crossValRows.js";

let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const pts = [];
for (let h = 0; h < 16; h++) { const x = rnd() * 400, y = rnd() * 400; for (let k = 0; k < 12; k++) pts.push({ hole_id: `H${h}`, x, y, z: -k * 2, value: Math.sin(x / 90) + Math.cos(y / 120) + Math.sin(k / 6) + 0.3 * rnd(), length: 2 }); }
const opts = { method: "ok", searchRadius: 300, minSamples: 1, maxSamples: 16, cellSize: { dx: 10, dy: 10, dz: 5 }, variogram: { model: "spherical", nugget: 0.05, sill: 1.5, range: 150, fitted: true } };

test("off by default; on, each left-out hole gets its own fit", () => {
  const once = crossValidate(pts, opts), refit = crossValidate(pts, { ...opts, refitVariogram: true });
  assert.equal(once.keptFit, undefined);
  assert.equal(typeof refit.keptFit, "number");
  assert.equal(refit.n, once.n);
  assert.ok(refit.keptFit < refit.holes, "some hole was refitted");
  assert.ok(refit.estimate.some((v, i) => Math.abs(v - once.estimate[i]) > 1e-9), "the refitted variograms change the estimates");
});

test("an entered variogram is never refitted", () => {
  const entered = { ...opts, variogram: { ...opts.variogram, fitted: false } };
  const a = crossValidate(pts, entered), b = crossValidate(pts, { ...entered, refitVariogram: true });
  assert.equal(b.keptFit, undefined);
  assert.deepEqual([...b.estimate], [...a.estimate]);
});

test("the CSV says which it was", () => {
  const line = (o, k) => crossValSettings({ opts: o }, {}, k).find((l) => l.startsWith("Variogram:"));
  assert.match(line(opts), /fitted once on every hole/);
  assert.match(line({ ...opts, refitVariogram: true }, 2), /fitted again without each left-out hole \(2 hole\(s\) kept the full fit\)/);
});
