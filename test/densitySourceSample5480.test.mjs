// TASKS.csv #5480 (Codex geostatistics review GS-01) — "A density reading counts for the whole sample it lies in", but it was looked for on the piece of the sample
// a composite or a range takes: a short density stick was lost when it lay in the other piece. It is read once now, on the whole sample. Made-up numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compositeDownhole, makeRangeAverager, computeBestIntercepts } from "../src/lib/geochem.js";
import { densityLookup } from "../src/lib/densityWeight.js";
import { compositeSet } from "../src/lib/compositeSet.js";

const H = "DH-23-001", U = { Au: "ppm", Cu: "%" };
const a = (from, to, Au, extra = {}) => ({ hole_id: H, from, to, values: { Au, ...extra } }), sg = (from, to, value) => ({ hole_id: H, from, to, value });
const near = (x, y, m) => assert.ok(Math.abs(x - y) < 1e-9, `${m || ""} ${x} for ${y}`);
const rows = [a(0, 2, 10), a(2, 3, 1)]; // a 2 m sample at 10 and a 1 m sample at 1
const sticks = { top: [sg(0, 0.25, 2)], bottom: [sg(1.8, 2, 2)], "whole sample": [sg(0, 2, 2)], several: [sg(0.1, 0.3, 1.5), sg(1.6, 1.8, 2.5)] }; // each says 2 for the first sample
const below = sg(2, 3, 4);

test("#5480 a range that cuts the sample away from its stick still weighs it by that density", () => {
  for (const [name, d] of Object.entries(sticks)) {
    const avg = makeRangeAverager(rows, U, densityLookup([...d, below]));
    near(avg(H, 1, 3, "Au", "ppm"), (10 * 2 + 1 * 4) / 6, name); // 4, not 5.5
    near(avg(H, 0, 1, "Au", "ppm"), 10, name);
    near(avg(H, 0, 3, "Au", "ppm"), (10 * 4 + 1 * 4) / 8, name); // 5.5
  }
});

test("#5480 one-metre composites: every piece of the sample has its density", () => {
  for (const [name, d] of Object.entries(sticks)) {
    const c = compositeDownhole(rows, "Au", "ppm", U, { length: 1, densityAt: densityLookup([...d, below]) });
    assert.deepEqual(c.map((r) => [r.from, r.to, r.avgGrade, r.weighting, r.meanDensity, r.noDensityM]), [[0, 1, 10, "density", 2, 0], [1, 2, 10, "density", 2, 0], [2, 3, 1, "density", 4, 0]], name);
  }
  // a composite over the cut: 1.5-3 is half a metre at 10 (density 2) and one at 1 (density 4)
  const c = compositeDownhole(rows, "Au", "ppm", U, { length: 1.5, densityAt: densityLookup([...sticks.top, below]) });
  near(c[1].avgGrade, (10 * 0.5 * 2 + 1 * 1 * 4) / 5);
});

test("#5480 a domain edge in the sample does not lose its stick", () => {
  const domainRows = [{ hole_id: H, from: 0, to: 1.4, value: "A" }, { hole_id: H, from: 1.4, to: 3, value: "B" }];
  const c = compositeDownhole(rows, "Au", "ppm", U, { length: 2, domainRows, densityAt: densityLookup([...sticks.top, below]) });
  assert.deepEqual(c.map((r) => [r.from, r.to, r.domain]), [[0, 1.4, "A"], [1.4, 3, "B"]]);
  near(c[1].avgGrade, (10 * 0.6 * 2 + 1 * 4) / (0.6 * 2 + 4)); assert.equal(c[1].noDensityM, 0);
});

test("#5480 an intercept, cut and uncut: a re-assay inside a sample cuts it in three, and its stick counts for all three", () => {
  const over = [a(0, 4, 10), a(1, 2, 20), a(4, 6, 1)], at = densityLookup([sg(0, 0.2, 2), sg(1.4, 1.6, 2), sg(4, 6, 4)]);
  // pieces 0-1 at 10, 1-2 at 15 (both results averaged), 2-4 at 10, then 4-6 at 1; the first four metres weigh 2, the last two 4
  const [r] = computeBestIntercepts(over, "Au", "ppm", U, { cutoff: 0.5, topCut: 12, densityAt: at });
  assert.deepEqual([r.from, r.to, r.noDensityM], [0, 6, 0]);
  near(r.avgGrade, (45 * 2 + 2 * 4) / (4 * 2 + 2 * 4));
  near(r.cutGrade, ((30 + (10 + 12) / 2) * 2 + 2 * 4) / 16);
});

test("#5480 overlapping samples: the mean of the densities the two have; one without a reading leaves the other's", () => {
  const over = [a(0, 4, 10), a(1, 2, 20)];
  const rho = (d) => compositeDownhole(over, "Au", "ppm", U, { length: 1, densityAt: densityLookup(d) }).map((r) => r.meanDensity);
  assert.deepEqual(rho([sg(3, 3.2, 3)]), [3, 3, 3, 3]);
  assert.deepEqual(rho([sg(3, 3.2, 3), sg(1, 2, 5)]).map((v) => +v.toFixed(6)), [4.666667, 4.833333, 4.666667, 4.666667]); // the long sample: (0.2 x 3 + 1 x 5) / 1.2
});

test("#5480 none stays none, and only the sample's own metres are looked at", () => {
  const at = densityLookup([sg(2.4, 2.6, 4)]); // a stick in the second sample only
  const c = compositeDownhole(rows, "Au", "ppm", U, { length: 1, densityAt: at });
  assert.deepEqual(c.map((r) => [r.weighting, r.noDensityM]), [["length", 1], ["length", 1], ["density", 0]]);
  near(makeRangeAverager(rows, U, at)(H, 1, 3, "Au", "ppm"), 5.5); // the first sample as an average one
});

test("#5480 density as long as the samples, or longer: composites, ranges and intercepts as before", () => {
  const S = [], D = [];
  for (let i = 0; i < 60; i++) { S.push(a(i * 1.5, i * 1.5 + 1.5, ((i * 37) % 23) / 4)); if (i % 7) D.push(sg(i * 1.5, i * 1.5 + 1.5, 2.5 + ((i * 13) % 11) / 5)); }
  const at = densityLookup(D), piece = (h, f, t) => at(h, f, t); // each piece's own density is its sample's
  for (const length of [1, 2]) for (const r of compositeDownhole(S, "Au", "ppm", U, { length, densityAt: at })) {
    let n = 0, d = 0, any = false; const P = [];
    for (const s of S) { const ov = Math.min(s.to, r.to) - Math.max(s.from, r.from); if (ov > 1e-6) P.push([s.values.Au, ov, piece(H, Math.max(s.from, r.from), Math.min(s.to, r.to))]); }
    const k = P.filter((p) => p[2] != null), m = k.reduce((t, p) => t + p[1] * p[2], 0) / k.reduce((t, p) => t + p[1], 0);
    for (const [v, w, q] of P) { any ||= q != null; const z = q ?? m; n += v * w * z; d += w * z; }
    near(r.avgGrade, any ? n / d : P.reduce((t, p) => t + p[0] * p[1], 0) / P.reduce((t, p) => t + p[1], 0));
  }
});

test("#5480 the density column is not blank where the grade beside it was weighted by density", () => {
  const at = densityLookup([sg(0, 0.25, 2), below]);
  const by = (densityAt) => compositeSet([a(0, 2, 10, { Cu: 1 }), a(2, 3, 1, { Cu: 2 })], ["Au", "Cu"], U, { length: 1, densityAt }, at).map((r) => [r.density, r.weighting]);
  assert.deepEqual(by(at), [[2, "density"], [2, "density"], [4, "density"]]);
  assert.deepEqual(by(null), [[2, null], [null, null], [4, null]], "weighted by length: the layer's own readings, as before");
});
