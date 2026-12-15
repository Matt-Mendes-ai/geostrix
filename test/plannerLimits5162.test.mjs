// TASKS.csv #5162 (GS-497) and #5163 (GS-498), Codex audit 41 — a hole too long to forecast is refused before its matrix is allocated, and the
// candidate limit stops the construction at the first candidate over it.
import test from "node:test";
import assert from "node:assert/strict";
import { fitGradeModel, predictHole, holePosterior, maxReachBins, MAX_BINS } from "../src/lib/drillPlanner/holePrediction.js";
import { candidateHoles, PROGRAM_DEFAULTS } from "../src/lib/drillPlanner/program.js";
import { plannedTrace } from "../src/lib/plannedTrace.js";
import { normalStream } from "../src/lib/drillPlanner/gaussian.js";

const RULES = { cutoff: 1.5, minLength: 3, maxInternalDilution: 3 };
function model() {
  const e = normalStream(5), pts = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 20; k++) pts.push({ x: i * 30, y: j * 30, z: 500 - k * 3, value: Math.exp(0.3 * e()), hole_id: `D${i}${j}` });
  return fitGradeModel(pts);
}

test("#5162: the cap follows the memory budget and the workers sharing it", () => {
  assert.equal(maxReachBins(1), MAX_BINS);
  assert.equal(maxReachBins(4), 2896);
  assert.ok(maxReachBins(16) < maxReachBins(4));
  assert.ok(maxReachBins(10000) >= 200, "never below a floor");
});

test("#5162: a hole with more composites in reach than the cap is refused with the step that would fit; at the cap it is predicted", () => {
  const m = model(), trace = plannedTrace({ x: 60, y: 45, z: 500, azimuth: 90, dip: -80, length: 150 });
  const n = holePosterior(m, trace, { step: 3 }).m;
  assert.ok(n > 10, `${n} composites in reach`);
  const ok = predictHole(m, trace, RULES, { step: 3, maxBins: n });
  assert.equal(ok.beyond, false, "at the cap: predicted as before");
  assert.deepEqual(ok.band.md.length, n);
  assert.throws(() => predictHole(m, trace, RULES, { step: 3, maxBins: n - 1 }), (e) => e.code === "tooLong" && e.details.m === n && e.details.max === n - 1 && e.details.s === Math.ceil(3 * n / (n - 1) * 10) / 10 && /composite length of/.test(e.message));
});

test("#5162: 2,000 m at 0.1 m is refused before any matrix is built", () => {
  const m = model(), trace = plannedTrace({ x: 60, y: 45, z: 500, azimuth: 0, dip: -90, length: 2000 });
  const t0 = Date.now();
  assert.throws(() => holePosterior(m, trace, { step: 0.1, maxBins: 500 }), (e) => e.code === "tooLong" && e.details.m > 500 && e.details.s > 0.1);
  assert.ok(Date.now() - t0 < 20000);
});

// #5163 (GS-498)
const pads = (n) => Array.from({ length: n }, (_, i) => ({ id: `pad:${i + 1}`, x: i * 100, y: 0, z: 100 }));
const azimuths = [0, 45, 90, 135, 180, 225, 270, 315];

test("#5163: 100 pads x 8 bearings x 3 dips, all accepted: the limit stops it at the first one over, not after 2,400", () => {
  let calls = 0;
  const r = candidateHoles(pads(100), { azimuths, dips: [-50, -65, -80], maxLength: 100, insideOf: (trace) => { calls++; return [[0, trace[trace.length - 1].md]]; } });
  assert.equal(r.capped, true);
  assert.equal(r.candidates.length, PROGRAM_DEFAULTS.maxCandidates);
  assert.equal(calls, PROGRAM_DEFAULTS.maxCandidates + 1, "2,001 asked, 399 never built");
});

test("#5163: exactly 2,000 accepted is not capped; 2,001 is", () => {
  const all = (n) => candidateHoles(pads(n), { azimuths: [0, 90], dips: [-60, -70, -80, -85], maxLength: 50, maxCandidates: 2000, insideOf: () => [[0, 10]] });
  const exact = all(250); // 250 x 2 x 4 = 2,000
  assert.deepEqual([exact.candidates.length, exact.capped], [2000, false]);
  const over = all(251); // 2,008
  assert.deepEqual([over.candidates.length, over.capped], [2000, true]);
  const plain = candidateHoles(pads(251), { azimuths: [0, 90], dips: [-60, -70, -80, -85], maxLength: 50, maxCandidates: 2000 });
  assert.deepEqual([plain.candidates.length, plain.capped], [2000, true], "without a target too");
});

test("#5163: clipped traces: the holes that miss the target are counted and do not count toward the limit", () => {
  let calls = 0;
  const r = candidateHoles(pads(30), { azimuths, dips: [-60], maxLength: 100, maxCandidates: 50, minLength: 5, insideOf: (trace) => { calls++; return calls % 2 ? [[0, 20]] : []; } });
  assert.equal(r.candidates.length, 50); assert.equal(r.capped, true);
  assert.equal(r.outside, 50, "every other one missed");
  assert.equal(calls, 101);
});
