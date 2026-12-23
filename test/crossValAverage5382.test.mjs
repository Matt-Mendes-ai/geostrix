// TASKS.csv #5382 — Grade estimation's Hole-out check also gives the plain average's error at the same composites: each left-out hole given the mean of
// the OTHER holes' composites, as the run takes them (capped, length-weighted, and only the estimate's domain when the search honours domains), so a
// user sees when kriging or IDW does no better than the average. Synthetic holes (DH-23-nnn), expected values worked out by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crossValidate } from "../src/lib/estimation.js";
import { crossValStats } from "../src/lib/crossValRows.js";

const at = (hole, x, z, value, more = {}) => ({ hole_id: `DH-23-00${hole}`, x, y: 0, z, value, length: 2, ...more });
const opts = { method: "idw2", searchRadius: 1000, minSamples: 1, maxSamples: 16, cellSize: { dx: 10, dy: 10, dz: 5 } };
const byHole = (r, a) => Object.fromEntries(r.holeIds.map((h, k) => [h.slice(-1), +a[k].toFixed(9)]));

test("by number: each hole gets the mean of the other holes' composites, never its own", () => {
  // hole 1: 1, 3; hole 2: 5; hole 3: 9, 11 -> without 1: 25/3; without 2: 24/4 = 6; without 3: 9/3 = 3
  const r = crossValidate([at(1, 0, 0, 1), at(1, 0, -2, 3), at(2, 50, 0, 5), at(3, 120, 0, 9), at(3, 120, -2, 11)], opts);
  assert.equal(r.n, 5); assert.equal(r.average.length, 5);
  assert.deepEqual(byHole(r, r.average), { 1: +(25 / 3).toFixed(9), 2: 6, 3: 3 });
  // errors: 22/3, 16/3, 1, 6, 8 -> squares 484/9 + 256/9 + 1 + 36 + 64
  assert.ok(Math.abs(crossValStats(r.actual, r.average).rmse - Math.sqrt((740 / 9 + 101) / 5)) < 1e-9);
});

test("weighted by length and coverage as the estimate weights them, and unweighted when it does not", () => {
  const pts = [at(1, 0, 0, 1), at(2, 50, 0, 4), at(3, 120, 0, 10, { length: 4, coverage: 0.25 })]; // weights 2, 2, 1
  assert.deepEqual(byHole(crossValidate(pts, opts), crossValidate(pts, opts).average), { 1: 6, 2: 4, 3: 2.5 });
  const flat = crossValidate(pts, { ...opts, lengthWeight: false });
  assert.deepEqual(byHole(flat, flat.average), { 1: 7, 2: 5.5, 3: 2.5 });
});

test("with the search held to a domain, the average is that domain's: the one the estimate used at the spot, not the left-out composite's own code", () => {
  const pts = [at(1, 0, 0, 2, { domain: "vein" }), at(2, 50, 0, 4, { domain: "vein" }), at(3, 120, 0, 8, { domain: "vein" }), at(4, 1000, 0, 100, { domain: "host" }), at(5, 1050, 0, 300, { domain: "host" }), at(6, 1055, 0, 7, { domain: "vein" })];
  const o = { ...opts, searchRadius: 5000, restrictToDomain: true }, r = crossValidate(pts, o);
  // hole 6 is logged vein but its nearest neighbour (hole 5) is host: the estimate there is made of host grades, so the average is host's (200)
  assert.deepEqual(byHole(r, r.average), { 1: +(19 / 3).toFixed(9), 2: +(17 / 3).toFixed(9), 3: +(13 / 3).toFixed(9), 4: 300, 5: +(21 / 4).toFixed(9), 6: 200 });
  const all = crossValidate(pts, { ...o, restrictToDomain: false });
  assert.equal(byHole(all, all.average)[1], +(419 / 5).toFixed(9));
});

test("composites with no code as a domain of their own (#2541)", () => {
  const pts = [at(1, 0, 0, 2), at(2, 50, 0, 4), at(3, 120, 0, 9), at(4, 1000, 0, 100, { domain: "host" }), at(5, 1050, 0, 300, { domain: "host" })];
  const r = crossValidate(pts, { ...opts, searchRadius: 5000, restrictToDomain: true, noCodeAsDomain: true });
  assert.deepEqual(byHole(r, r.average), { 1: 6.5, 2: 5.5, 3: 3, 4: 300, 5: 100 });
});

test("a log10 run: the average is the mean in data units, not the geometric mean", () => {
  const r = crossValidate([at(1, 0, 0, 0), at(2, 50, 0, 1), at(3, 120, 0, 2)], { ...opts, log10: true }); // 1, 10, 100
  assert.deepEqual(byHole(r, r.average), { 1: 55, 2: 50.5, 3: 5.5 });
});

test("a composite the check skips takes no place in the average's array, and a big run stays a sample averaged over every other hole", () => {
  const r = crossValidate([at(1, 0, 0, 1), at(2, 50, 0, 5), at(3, 9000, 0, 9)], { ...opts, searchRadius: 100 });
  assert.equal(r.n, 2); assert.equal(r.skipped, 1);
  assert.deepEqual(byHole(r, r.average), { 1: 7, 2: 5 }); // hole 3 is out of the search's reach but still a hole of the average
  const big = Array.from({ length: 300 }, (_, i) => ({ ...at(1, 10 * i, 0, i), hole_id: `H${i}` })), b = crossValidate(big, opts);
  assert.equal(b.capped, true);
  for (let k = 0; k < b.n; k++) assert.ok(Math.abs(b.average[k] - (44850 - b.actual[k]) / 299) < 1e-9);
});

test("the estimate itself is unchanged by it, and the dialog shows it, for a log run in data units", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const c = read("components/GradeEstimationCrossVal.jsx");
  assert.match(c, /averageRmse: crossValStats\(r\.actual, r\.average\)\.rmse/); assert.match(c, /RMSE \{rmse\} \(plain average \{avg\}\)/);
  assert.match(read("components/GradeEstimationModal.jsx"), /const cvRun = .*logInfo \? \{ log10: true \} : \{\}/);
  assert.match(read("lib/estimation.worker.js"), /result\.average\.buffer/);
  const pts = Array.from({ length: 40 }, (_, i) => at(1, 0, 0, 0, { hole_id: `H${i % 8}`, x: 40 * (i % 8), z: -2 * Math.floor(i / 8), value: (i * 7) % 11, domain: i % 3 ? "a" : "b" }));
  const plain = crossValidate(pts, { ...opts, restrictToDomain: true });
  assert.ok(plain.n > 0 && [...plain.estimate].every(Number.isFinite) && [...plain.average].every(Number.isFinite));
});
