// TASKS.csv #5164-#5166 (GS-499 to GS-501) and #5171 (GS-506), Codex audit 41 — the planner client's job ends once (abort, error, a send that throws, a
// result), a failed worker stops its siblings, the same-thread fallback can be cancelled, and screening sends a compact summary.
import test from "node:test";
import assert from "node:assert/strict";
import { runPlanner, runProgram, plannerError } from "../src/lib/drillPlanner/drillPlannerClient.js";
import { fitGradeModel, predictHole } from "../src/lib/drillPlanner/holePrediction.js";
import { candidateHoles, padsFromCollars, selectProgram, scoreCandidates } from "../src/lib/drillPlanner/program.js";
import { normalStream } from "../src/lib/drillPlanner/gaussian.js";

class MockWorker {
  static all = []; static failSend = null;
  constructor() { this.terminated = 0; this.sent = []; MockWorker.all.push(this); }
  postMessage(m) { if (MockWorker.failSend) throw MockWorker.failSend; this.sent.push(m); }
  terminate() { this.terminated++; }
}
const withWorkers = (fn) => async () => { MockWorker.all = []; MockWorker.failSend = null; globalThis.Worker = MockWorker; try { await fn(); } finally { delete globalThis.Worker; } };
const noWorker = (fn) => async () => { delete globalThis.Worker; await fn(); };
const watchedSignal = () => { const s = { aborted: false, ls: new Set(), addEventListener(t, f) { this.ls.add(f); }, removeEventListener(t, f) { this.ls.delete(f); }, abort() { this.aborted = true; [...this.ls].forEach((f) => f()); } }; return s; };
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const RULES = { cutoff: 1.5, minLength: 3, maxInternalDilution: 3 };

function field() {
  const e = normalStream(9), pts = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 24; k++) pts.push({ x: i * 40, y: j * 40, z: 500 - k * 3, value: Math.exp(0.4 * e()), hole_id: `D${i}${j}` });
  return { model: fitGradeModel(pts), pts };
}

test("#5166: a send that throws ends the job once: one termination, the abort listener removed, the original error", withWorkers(async () => {
  MockWorker.failSend = new Error("DataCloneError");
  const signal = watchedSignal();
  await assert.rejects(runPlanner({ kind: "fit", points: [] }, { signal }), (e) => e === MockWorker.failSend);
  assert.equal(MockWorker.all.length, 1); assert.equal(MockWorker.all[0].terminated, 1);
  assert.equal(signal.ls.size, 0, "listener removed");
  for (let i = 0; i < 3; i++) await runPlanner({ kind: "fit", points: [] }, { signal: watchedSignal() }).catch(() => {});
  assert.deepEqual(MockWorker.all.map((w) => w.terminated), [1, 1, 1, 1], "repeated failures leave no worker running");
}));

test("#5166: a result, an error and an abort each end the worker once, and later messages say nothing", withWorkers(async () => {
  const seen = [];
  const p = runPlanner({ kind: "fit", points: [] }, { onProgress: (f) => seen.push(f) });
  const w = MockWorker.all[0];
  w.onmessage({ data: { type: "progress", fraction: 0.5 } });
  w.onmessage({ data: { type: "done", result: 7 } });
  w.onmessage({ data: { type: "progress", fraction: 0.9 } });
  w.onmessage({ data: { type: "error", message: "late" } });
  assert.equal(await p, 7); assert.equal(w.terminated, 1); assert.deepEqual(seen, [0.5]);
  const s = watchedSignal(), q = runPlanner({ kind: "fit", points: [] }, { signal: s });
  s.abort();
  await assert.rejects(q, (e) => e.cancelled === true);
  assert.equal(MockWorker.all[1].terminated, 1);
}));

test("#5164: with 301 candidates on four workers, one error stops the other three and is the error thrown; late progress is not passed on", withWorkers(async () => {
  const candidates = Array.from({ length: 301 }, (_, i) => ({ id: "c" + i, trace: [] }));
  const seen = [];
  const p = runProgram({ kind: "program", model: { data: {} }, candidates, rules: RULES, opts: {} }, { workers: 4, onProgress: (f) => seen.push(f) });
  assert.equal(MockWorker.all.length, 4);
  const [a, b, c, d] = MockWorker.all;
  a.onmessage({ data: { type: "progress", fraction: 0.4 } });
  b.onmessage({ data: { type: "error", message: "the model is not defined" } });
  await assert.rejects(p, (e) => e.message === "the model is not defined" && !e.cancelled, "the original error, not a sibling's cancellation");
  assert.deepEqual(MockWorker.all.map((w) => w.terminated), [1, 1, 1, 1], "every worker ended once");
  const before = seen.length;
  c.onmessage({ data: { type: "progress", fraction: 0.175 } }); d.onmessage({ data: { type: "done", result: {} } });
  assert.equal(seen.length, before, "nothing after the rejection");
  assert.equal(MockWorker.all.length, 4, "the program stage never started");
}));

test("#5164: the caller's abort stops the whole group; a signal already aborted starts none", withWorkers(async () => {
  const candidates = Array.from({ length: 301 }, (_, i) => ({ id: "c" + i, trace: [] }));
  const s = watchedSignal(), p = runProgram({ kind: "program", model: {}, candidates, rules: RULES, opts: {} }, { workers: 4, signal: s });
  s.abort();
  await assert.rejects(p, (e) => e.cancelled === true);
  assert.deepEqual(MockWorker.all.map((w) => w.terminated), [1, 1, 1, 1]);
  assert.equal(s.ls.size, 0, "the link to the caller is removed");
  const done = watchedSignal(); done.aborted = true;
  await assert.rejects(runProgram({ kind: "program", model: {}, candidates, rules: RULES, opts: {} }, { workers: 4, signal: done }), (e) => e.cancelled === true);
  assert.equal(MockWorker.all.length, 4, "no worker for an aborted call");
}));

test("#5165: on this thread, an abort at once rejects and nothing is computed; the same job not aborted gives its result", noWorker(async () => {
  const { model, pts } = field();
  const holes = [{ id: "a", trace: [{ md: 0, x: 40, y: 40, z: 500 }, { md: 60, x: 40, y: 40, z: 440 }] }, { id: "b", trace: [{ md: 0, x: 80, y: 40, z: 500 }, { md: 60, x: 80, y: 40, z: 440 }] }];
  const ctl = new AbortController(), seen = [];
  const p = runPlanner({ kind: "predict", model, holes, rules: RULES, opts: { step: 3 } }, { signal: ctl.signal, onProgress: (f) => seen.push(f) });
  ctl.abort();
  await assert.rejects(p, (e) => e.cancelled === true);
  await wait(50);
  assert.deepEqual(seen, [], "the import's continuation did no work");
  const out = await runPlanner({ kind: "predict", model, holes, rules: RULES, opts: { step: 3 } });
  assert.deepEqual(Object.keys(out), ["a", "b"]);
  assert.deepEqual(out.a, predictHole(model, holes[0].trace, RULES, { step: 3 }));
  const fit = await runPlanner({ kind: "fit", points: pts });
  assert.ok(fit.vg.range > 0);
  for (const kind of ["fit", "score", "program"]) { // the other kinds bypassed the check altogether
    const c2 = new AbortController(), q = runPlanner({ kind, points: pts, model, candidates: [], rules: RULES, opts: {} }, { signal: c2.signal });
    c2.abort();
    await assert.rejects(q, (e) => e.cancelled === true, kind);
  }
}));

test("#5165: after the worker could not start, the same-thread run can still be cancelled between slices", withWorkers(async () => {
  const { model, pts } = field();
  const collars = [...new Set(pts.map((p) => p.hole_id))].map((id, i) => ({ hole_id: id, x: (i % 5) * 40, y: Math.floor(i / 5) * 40, z: 500 }));
  const { candidates } = candidateHoles(padsFromCollars(collars), { azimuths: [0, 45, 90, 135, 180, 225, 270, 315], dips: [-50, -65, -80], maxLength: 60 });
  assert.ok(candidates.length > 100);
  const ctl = new AbortController(), seen = [];
  const p = runPlanner({ kind: "score", model, candidates, rules: RULES, opts: { step: 3, runs: 10 } }, { signal: ctl.signal, onProgress: (f) => { seen.push(f); if (seen.length === 2) ctl.abort(); } });
  MockWorker.all[0].onerror({ message: "blocked", preventDefault() {} }); // it never ran
  await assert.rejects(p, (e) => e.cancelled === true);
  assert.equal(MockWorker.all[0].terminated, 1);
  await wait(50);
  assert.ok(seen.length < Math.ceil(candidates.length / 25), `${seen.length} slices of ${Math.ceil(candidates.length / 25)}`);
}));

test("#5165: the program on this thread, sliced, is the program one call gives", noWorker(async () => {
  const { model, pts } = field();
  const collars = [...new Set(pts.map((p) => p.hole_id))].map((id, i) => ({ hole_id: id, x: (i % 5) * 40, y: Math.floor(i / 5) * 40, z: 500 }));
  const { candidates } = candidateHoles(padsFromCollars(collars).slice(0, 8), { azimuths: [0, 90, 180, 270], dips: [-55, -75], maxLength: 60 });
  const opts = { rule: "balanced", step: 3, runs: 10, minSpacing: 12, rates: { "": 100 }, limits: { maxHoles: 4, perPad: 2 } };
  const one = selectProgram(model, candidates, RULES, opts);
  const sliced = await runPlanner({ kind: "program", model, candidates, rules: RULES, opts });
  assert.deepEqual(sliced.chosen.map((h) => [h.id, h.score]), one.chosen.map((h) => [h.id, h.score]));
  assert.deepEqual(sliced.counts, one.counts);
}));

test("#5171: screening keeps every decision input but not the band: the same program, a smaller payload", () => {
  const { model, pts } = field();
  const collars = [...new Set(pts.map((p) => p.hole_id))].map((id, i) => ({ hole_id: id, x: (i % 5) * 40, y: Math.floor(i / 5) * 40, z: 500 }));
  const { candidates } = candidateHoles(padsFromCollars(collars).slice(0, 8), { azimuths: [0, 90, 180, 270], dips: [-55, -75], maxLength: 60 });
  const opts = { rule: "balanced", step: 3, runs: 10, minSpacing: 12, rates: { "": 100 }, limits: { maxHoles: 4, perPad: 2 } };
  const scored = scoreCandidates(model, candidates, RULES, opts);
  const live = Object.values(scored).filter((s) => s.pred);
  assert.ok(live.length > 0);
  for (const s of live) { assert.equal("band" in s.pred, false); assert.ok(s.pred.reach > 0); assert.ok(Number.isFinite(s.pred.gtMean) && Number.isFinite(s.pred.varM) && s.pred.gt.length === 3); }
  const full = candidates.map((c) => predictHole(model, c.trace, RULES, { step: 3, realizations: 10, inside: c.inside, maxData: 200, searchRadius: model.vg.range })).filter((p) => !p.beyond);
  const bytes = (x) => JSON.stringify(x).length;
  assert.ok(bytes(scored) < 0.5 * bytes(full), `${bytes(scored)} against ${bytes(full)} bytes`);
  const one = selectProgram(model, candidates, RULES, opts);
  const split = selectProgram(model, candidates, RULES, { ...opts, prescored: JSON.parse(JSON.stringify(scored)) });
  assert.deepEqual(split.chosen, one.chosen, "order, scores, facts and tie breaks");
  assert.deepEqual(split.counts, one.counts);
});

test("#5162: a refusal keeps its code through the worker and is worded on this side", () => {
  const e = plannerError(Object.assign(new Error("English"), { code: "tooLong", details: { m: 5000, max: 2896, s: 0.2 } }));
  assert.equal(e.code, "tooLong"); assert.match(e.message, /5000 composites/); assert.match(e.message, /0\.2 m/);
  assert.equal(plannerError(new Error("x")).message, "x");
});
