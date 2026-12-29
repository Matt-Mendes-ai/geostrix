// TASKS.csv #6052 — kriging with a drift and "restrict to domain": one trend was fitted through every domain's samples together, so a step between two
// domains read as a gradient inside each (a domain with every sample at 1 g/t gave -7.88 to 9.88), and the hold on a kriged grade was put on the
// residual, before the trend came back, so its counts stayed 0. The trend is now each domain's own and the final grade stays within the samples it
// was made from. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimateBlockModel, estimateDenseGrid, crossValidate } from "../src/lib/estimation.js";

const P = (hole_id, x, y, z, value, domain) => ({ hole_id, x, y, z, value, length: 2, domain });
// four holes, unit A (0 and 10 m) under unit B (20 and 30 m)
const two = (a, b) => [[-10, -10], [-10, 10], [10, -10], [10, 10]].flatMap(([x, y], i) => [0, 10, 20, 30].map((z) => P(`DH-${i + 1}`, x, y, z, (z < 15 ? a : b)(x, y, z), z < 15 ? "A" : "B")));
const flat = (v) => () => v;
const vg = { model: "spherical", nugget: 1, sill: 10, range: 80 };
const box = { bounds: { xmin: -15, xmax: 15, ymin: -15, ymax: 15, zmin: -5, zmax: 35 }, cellSize: { dx: 10, dy: 10, dz: 10 } };
const opt = { ...box, method: "ok", searchRadius: 100, minSamples: 1, maxSamples: 16, minHoles: 1, variogram: vg, drift: "z", restrictToDomain: true };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

test("two units with one grade each keep it, whatever the contrast, in cells and in the worker's columns", () => {
  for (const b of [1, 10, 100]) for (const drift of ["z", "xyz"]) {
    const r = estimateBlockModel(two(flat(1), flat(b)), { ...opt, drift });
    assert.equal(r.cells.length, 36);
    for (const c of r.cells) assert.ok(near(c.value, c.domain === "A" ? 1 : b), `${drift} B ${b}: ${c.domain} ${c.value}`);
    assert.equal(r.okCounts.clampedLow + r.okCounts.clampedHigh, 0, "nothing to hold: rounding is not counted");
    const w = estimateBlockModel(two(flat(1), flat(b)), { ...opt, drift, columns: true });
    assert.deepEqual(Array.from(w.columns.value), r.cells.map((c) => c.value));
  }
});

test("each domain carries its own gradient", () => {
  const pts = two((x, y, z) => 1 + 0.1 * z, (x, y, z) => 50 - 0.5 * z);
  const r = estimateBlockModel(pts, opt), d = Object.fromEntries(r.drift.domains.map((q) => [q.domain, q]));
  assert.deepEqual(r.drift.domains.map((q) => [q.domain, q.samples]), [["A", 8], ["B", 8]]);
  assert.ok(d.A.coef[1] > 0 && d.B.coef[1] < 0, "opposite gradients");
  assert.deepEqual([d.A.range.z, d.B.range.z], [[0, 10], [20, 30]]);
  assert.equal(r.drift.noTrend, undefined);
  for (const c of r.cells) assert.ok(near(c.value, c.z < 15 ? 1 + 0.1 * c.z : 50 - 0.5 * c.z, 1e-6), `${c.z}: ${c.value}`);
});

test("a domain with too few samples gets no trend, is named, and is kriged as without a drift", () => {
  const pts = [...two((x, y, z) => 1 + 0.1 * z, flat(5)).filter((p) => p.domain === "A"), P("DH-1", -10, -10, 30, 4, "C"), P("DH-2", -10, 10, 32, 6, "C")];
  const r = estimateBlockModel(pts, opt), plain = estimateBlockModel(pts, { ...opt, drift: "none" });
  assert.deepEqual(r.drift.noTrend, ["C"]);
  const C = (q) => q.cells.filter((c) => c.domain === "C").map((c) => c.value);
  assert.ok(C(r).length > 0);
  C(r).forEach((v, i) => assert.ok(near(v, C(plain)[i]), `${v} ${C(plain)[i]}`));
  const none = estimateBlockModel(pts.filter((p) => p.domain === "C"), opt);
  assert.equal(none.drift.unfitted, true);
});

test("samples with no code: not named unless they are a domain of their own", () => {
  const pts = [...two(flat(1), flat(10)), P("DH-1", -10, -10, 45, 3, null), P("DH-2", -10, 10, 45, 3, null)];
  assert.equal(estimateBlockModel(pts, opt).drift.noTrend, undefined);
  assert.deepEqual(estimateBlockModel(pts, { ...opt, noCodeAsDomain: true }).drift.noTrend, [null]);
});

test("the final grade, trend included, stays within the samples used, and every block held is counted once", () => {
  const pts = two(flat(1), flat(100)), o = { ...opt, restrictToDomain: false };
  const r = estimateBlockModel(pts, o), v = r.cells.map((c) => c.value);
  assert.ok(Math.min(...v) >= 1 && Math.max(...v) <= 100, `${Math.min(...v)} to ${Math.max(...v)}`);
  const { clampedLow: lo, clampedHigh: hi } = r.okCounts;
  const onSample = (q) => r.cells.filter((c) => c.value === q && Math.abs(c.x) > 5 && Math.abs(c.y) > 5).length; // the 16 blocks on a sample read it: not held
  assert.equal(r.okCounts.exact, 16);
  assert.equal(lo, v.filter((x) => x === 1).length - onSample(1));
  assert.equal(hi, v.filter((x) => x === 100).length - onSample(100));
  assert.ok(lo > 0 && hi > 0);
});

test("a signed variable is held within its own samples, not at zero", () => {
  const v = estimateBlockModel(two(flat(-50), flat(-5)), { ...opt, restrictToDomain: false }).cells.map((c) => c.value);
  assert.ok(Math.min(...v) >= -50 && Math.max(...v) <= -5 && Math.min(...v) < -40);
});

test("the hole-out check fits each domain's trend too, and holds the grade", () => {
  const cv = crossValidate(two(flat(1), flat(100)), opt);
  assert.equal(cv.n, 16);
  for (let i = 0; i < cv.n; i++) assert.ok(near(cv.estimate[i], cv.actual[i]), `${cv.estimate[i]} for ${cv.actual[i]}`);
  const open = crossValidate(two(flat(1), flat(100)), { ...opt, restrictToDomain: false });
  for (const e of open.estimate) assert.ok(e >= 1 && e <= 100, String(e));
});

test("the plan preview's grid gives the block model's grades under a drift (it left the drift out)", () => {
  for (const restrictToDomain of [true, false]) {
    const pts = two((x, y, z) => 1 + 0.1 * z + 0.02 * x, (x, y, z) => 20 - 0.1 * z), o = { ...opt, restrictToDomain };
    const g = estimateDenseGrid(pts, o), r = estimateBlockModel(pts, o);
    assert.deepEqual(Array.from(g.values), r.cells.map((c) => c.value));
    assert.deepEqual(g.okCounts, r.okCounts);
  }
});

test("wired: the result names the domains with no trend", () => {
  const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
  assert.match(m, /no trend in \{list\}: too few samples/);
});
