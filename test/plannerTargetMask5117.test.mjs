// TASKS.csv #5117 (Codex audit 39, GS-454) and #5118 (GS-455) — the selected target boundary in the final forecast, and out-of-target
// metres as a hard boundary for the length rule. Synthetic data only: a zero-nugget spherical model of range 5 m, five composites at
// 1, 3, 5, 7 and 9 m down a 10 m hole, low grade (0.1) over the first two and high (5) over the rest.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitNormalScore } from "../src/lib/drillPlanner/normalScore.js";
import { predictHole, predictForHole } from "../src/lib/drillPlanner/holePrediction.js";
import { seriesIntercepts } from "../src/lib/drillPlanner/seriesIntercepts.js";
import { runPlanner } from "../src/lib/drillPlanner/drillPlannerClient.js";

function modelOf(xs, grades) {
  const ns = fitNormalScore(grades);
  return {
    n: xs.length, holes: 1, centre: { x: 0, y: 0, z: 0 }, frame: null, table: { v: Array.from(ns.table.v), y: Array.from(ns.table.y) }, min: ns.min, max: ns.max,
    vg: { model: "spherical", nugget: 0, sill: 1, range: 5 }, fit: { rSquared: 0.9, nuggetRatio: 0, range: 5, weak: false },
    data: { x: Float64Array.from(xs), y: new Float64Array(xs.length), z: new Float64Array(xs.length), ns: Float64Array.from(grades, (g) => ns.forward(g)) },
    ids: xs.map(() => "D1"),
  };
}
const trace = [{ md: 0, x: 0, y: 0, z: 0 }, { md: 10, x: 10, y: 0, z: 0 }];
const rules = { cutoff: 1, minLength: 2, maxInternalDilution: 2 };
const opts = { step: 2, realizations: 50, searchRadius: 5 };
const model = () => modelOf([1, 3, 5, 7, 9], [0.1, 0.1, 5, 5, 5]);

test("#5117: a hole's own target intervals keep the forecast inside the target (the final run, worker and inline)", async () => {
  const m = model();
  assert.equal(predictHole(m, trace, rules, opts).pHit, 1, "without the mask the high grades at 4-10 m hit");
  assert.equal(predictHole(m, trace, rules, { ...opts, inside: [[0, 4]] }).pHit, 0, "inside 0-4 m only the low grades");
  // predictForHole: the hole's own intervals, over the shared options
  assert.equal(predictForHole(m, { id: "a", trace, inside: [[0, 4]] }, rules, opts).pHit, 0);
  assert.equal(predictForHole(m, { id: "b", trace, inside: [[4, 10]] }, rules, opts).pHit, 1);
  assert.equal(predictForHole(m, { id: "c", trace }, rules, opts).pHit, 1, "no target: unrestricted");
  // the inline path of runPlanner (Node has no Worker): two holes with different boundaries
  const r = await runPlanner({ kind: "predict", model: m, holes: [{ id: "a", trace, inside: [[0, 4]] }, { id: "b", trace, inside: [[4, 10]] }], rules, opts });
  assert.equal(r.a.pHit, 0); assert.equal(r.b.pHit, 1);
  // the worker path
  const posted = [];
  globalThis.self = { postMessage: (x) => posted.push(x) };
  await import("../src/lib/drillPlanner/drillPlanner.worker.js");
  globalThis.self.onmessage({ data: { kind: "predict", model: m, holes: [{ id: "a", trace, inside: [[0, 4]] }, { id: "b", trace, inside: [[4, 10]] }], rules, opts } });
  const done = posted.find((x) => x.type === "done").result;
  assert.equal(done.a.pHit, 0); assert.equal(done.b.pHit, 1);
});

test("#5117: the program section hands each chosen hole's target intervals to the final prediction", () => {
  const section = readFileSync(new URL("../src/components/DrillProgramSection.jsx", import.meta.url), "utf8");
  assert.match(section, /byId\.get\(h\.id\)\.inside/);
  const pred = readFileSync(new URL("../src/lib/drillPlanner/drillPlannerClient.js", import.meta.url), "utf8") + readFileSync(new URL("../src/lib/drillPlanner/drillPlanner.worker.js", import.meta.url), "utf8");
  assert.equal((pred.match(/predictForHole\(/g) || []).length, 2, "both paths use the one function");
});

test("#5118: two target windows at 4-6 and 8-10 m are not one 6 m intercept; one continuous window and a genuinely unsampled gap still are", () => {
  const m = modelOf([1, 3, 5, 7, 9], [5, 5, 5, 5, 5]);
  const r6 = { cutoff: 1, minLength: 6, maxInternalDilution: 2 };
  assert.equal(predictHole(m, trace, r6, { ...opts, inside: [[4, 6], [8, 10]] }).pHit, 0, "4 m of target is not a 6 m intercept");
  assert.equal(predictHole(m, trace, r6, { ...opts, inside: [[4, 10]] }).pHit, 1, "one continuous 6 m target");
  // an unsampled gap (no composite within the search radius of 4-6 m) is still bridged by the dilution: it is not a boundary
  const gap = modelOf([1, 3, 7, 9], [5, 5, 5, 5]);
  const p = predictHole(gap, trace, r6, { ...opts, searchRadius: 1.2 });
  assert.equal(p.pHit, 1);
  assert.ok(p.beyondM > 0, "the 4-6 m bin is beyond the drilling, not outside a target");
});

test("#5118: seriesIntercepts breaks an intercept at a hard boundary and still bridges a NaN gap", () => {
  const tops = Float64Array.from([0, 2, 4, 6, 8]), v = Float64Array.from([5, 5, NaN, 5, 5]);
  const r = { cutoff: 1, minLength: 0, maxInternalDilution: 2 };
  assert.equal(seriesIntercepts(tops, 2, v, r).best.length, 10, "an unsampled gap within the dilution is bridged");
  const hard = seriesIntercepts(tops, 2, v, r, Uint8Array.from([0, 0, 1, 0, 0]));
  assert.equal(hard.best.length, 4); assert.equal(hard.count, 2, "two separate intercepts");
});
