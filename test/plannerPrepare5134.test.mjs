// TASKS.csv #5134 (Codex audit 39, GS-471), #5135 (GS-472) and #5122 (GS-459) — the grade-model cache and what a result keeps of the settings it
// was made with. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareKey, prepareWithCache } from "../src/lib/drillPlanner/prepareCache.js";
import { predictionRecord, modelStamp } from "../src/lib/drillPlanner/predictionInputs.js";

const weak = { model: { fit: { weak: true, rSquared: 0.2 } }, values: [], points: [] };
const strong = { model: { fit: { weak: false, rSquared: 0.9 } }, values: [], points: [] };
const refs = [{}, [], []];
const make = (value) => { const calls = { builds: 0, asks: 0 }; return { calls, cache: { current: null }, args: (o = {}) => ({ key: "k", refs, build: async () => { calls.builds++; return value; }, confirmWeak: async () => { calls.asks++; return o.answer ?? true; }, ...o }) }; };

test("#5134: preparing for a comparison without asking does not skip the weak-fit question for a prediction; either order", async () => {
  const a = make(weak);
  assert.ok(await prepareWithCache(a.cache, a.args({ ask: false })));
  assert.ok(await prepareWithCache(a.cache, a.args({ ask: true })));
  assert.equal(a.calls.builds, 1, "one fit");
  assert.equal(a.calls.asks, 1, "and the warning, once");
  // asked first, then not: still one fit and one question
  const b = make(weak);
  await prepareWithCache(b.cache, b.args({ ask: true })); await prepareWithCache(b.cache, b.args({ ask: false }));
  assert.deepEqual(b.calls, { builds: 1, asks: 1 });
  // an acknowledged weak fit is not asked again
  await prepareWithCache(b.cache, b.args({ ask: true }));
  assert.equal(b.calls.asks, 1);
  // declined: nothing returned, and it is asked again next time
  const c = make(weak);
  assert.equal(await prepareWithCache(c.cache, c.args({ ask: true, answer: false })), null);
  assert.equal(await prepareWithCache(c.cache, c.args({ ask: true, answer: false })), null);
  assert.deepEqual(c.calls, { builds: 1, asks: 2 });
  // a good fit is never asked
  const d = make(strong);
  await prepareWithCache(d.cache, d.args({ ask: true }));
  assert.equal(d.calls.asks, 0);
});

test("#5135: the cache is keyed by the model's settings and the desurvey method, not by the input arrays alone", async () => {
  const src = { id: "est:1", element: "Au", compositeLengthM: 2, composited: true, minCoverage: 0.5, capValue: null, searchRadiusM: 80, vgModel: "spherical", searchTrend: null };
  const k = (o = {}, m = "minimumCurvature") => prepareKey({ ...src, ...o }, "g/t", 2, m);
  assert.notEqual(k(), k({}, "tangential"), "a method switch");
  assert.notEqual(k(), k({ capValue: 30 }), "a cap edit with the same id");
  assert.notEqual(k(), k({ minCoverage: 0.8 }));
  assert.notEqual(k(), k({ vgModel: "exponential" }));
  assert.notEqual(k(), k({ searchTrend: { name: "T", ratios: [1, 0.5, 0.2] } }));
  assert.equal(k(), k());
  const a = make(strong);
  await prepareWithCache(a.cache, a.args({ key: k() }));
  await prepareWithCache(a.cache, a.args({ key: k({}, "tangential") }));
  assert.equal(a.calls.builds, 2, "the same arrays, a new method: prepared again");
  await prepareWithCache(a.cache, a.args({ key: k({}, "tangential") }));
  assert.equal(a.calls.builds, 2);
  await prepareWithCache(a.cache, a.args({ key: k({}, "tangential"), refs: [{}, [], []] }));
  assert.equal(a.calls.builds, 3, "new input arrays");
  const panel = readFileSync(new URL("../src/components/ProbableGradePanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /prepareKey\(src, u, st, desurveyMethod\)/);
});

test("#5122: a program result keeps the element, unit, step and stamp it was made with; adding and exporting read those, not the source picked since", () => {
  const section = readFileSync(new URL("../src/components/DrillProgramSection.jsx", import.meta.url), "utf8");
  const add = section.slice(section.indexOf("const addHoles"), section.indexOf("const ruleName"));
  const exp = section.slice(section.indexOf("const exportCsv"), section.indexOf("const off ="));
  for (const code of [add, exp]) {
    const live = code.replace(/result\.(src|step|unit)\b/g, "").replace(/\b(unit|step|source): /g, "");
    assert.doesNotMatch(live, /\b(source|step|unit)\b[.,}]/, "no read of the live source, step or unit after the run");
  }
  assert.match(add, /predictionRecord\(pred, \{ source: result\.src/);
  assert.match(exp, /source: result\.src/);
  // the record carries the run's element and unit, and a stamp of that run's own source
  const runSrc = { element: "Au", unit: "g/t", name: null, compositeLengthM: 2, capValue: null }, model = { n: 10, holes: 3, vg: { model: "spherical", range: 50, nugget: 0.1 }, fit: { rSquared: 0.8, weak: false } };
  const pred = { step: 2, beyond: false, realizations: 200, pHit: 1, gtMean: 30, length: [2, 4, 6], gt: [10, 30, 50], totalM: [2, 4, 6], hitLength: [2, 4, 6], hitGrade: [1, 2, 3], hitFrom: [0, 2, 4], band: { md: [1], p10: [1], p50: [1], p90: [1] } };
  const rec = predictionRecord(pred, { source: runSrc, model, rules: { cutoff: 1, minLength: 2, maxInternalDilution: 2 }, hole: { x: 0, y: 0, z: 0, azimuth: 0, dip: -60, length: 10 }, stamp: modelStamp(runSrc, model, [1, 2]) });
  assert.equal(rec.element, "Au"); assert.equal(rec.unit, "g/t");
  assert.notEqual(modelStamp(runSrc, model, [1, 2]), modelStamp({ ...runSrc, element: "Cu" }, model, [1, 2]));
});
