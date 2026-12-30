// TASKS.csv #3962 (P1) — the drill planner's grade model off the interface thread (drillPlannerClient.js runPlanner).
//   { kind: "fit", points, modelType, searchTrend }            -> the normal-score model (fitGradeModel)
//   { kind: "predict", model, holes: [{ id, trace, inside? }], rules, opts } -> { [id]: prediction }, with progress per hole (inside: the hole's target intervals, #5117)
//   { kind: "program", model, candidates, rules, opts }        -> selectProgram's suggested program (#3962 P2)
//   { kind: "decide", mode, a, b, candidates, opts }              -> the deciding holes (#5303, decidingHole.js): the candidates that best tell two interpretations apart, or (entropy) the most uncertain ground
//   { kind: "score", model, candidates, rules, opts }          -> scoreCandidates: the first pass for a share of the candidates (speed)
import { fitGradeModel, predictForHole } from "./holePrediction.js";
import { selectProgram, scoreCandidates } from "./program.js"; // #3962 P2
import { decideJob } from "./decidingHole.js"; // #5303 — the deciding hole joins the worker chunk (never the startup)

self.onmessage = (e) => {
  const d = e.data || {};
  try {
    if (d.kind === "fit") { self.postMessage({ type: "done", result: fitGradeModel(d.points, { model: d.modelType, searchTrend: d.searchTrend }) }); return; }
    if (d.kind === "predict") {
      const out = {}, holes = d.holes || [];
      holes.forEach((h, i) => { out[h.id] = predictForHole(d.model, h, d.rules, d.opts); self.postMessage({ type: "progress", fraction: (i + 1) / holes.length }); });
      self.postMessage({ type: "done", result: out });
      return;
    }
    if (d.kind === "decide") { self.postMessage({ type: "done", result: decideJob(d) }); return; } // #5303
    if (d.kind === "score") { self.postMessage({ type: "done", result: scoreCandidates(d.model, d.candidates, d.rules, { ...d.opts, onProgress: (f) => self.postMessage({ type: "progress", fraction: f }) }) }); return; }
    if (d.kind === "program") { self.postMessage({ type: "done", result: selectProgram(d.model, d.candidates, d.rules, { ...d.opts, onProgress: (f) => self.postMessage({ type: "progress", fraction: f }) }) }); return; }
    self.postMessage({ type: "error", message: `unknown job ${d.kind}` });
  } catch (err) {
    self.postMessage({ type: "error", message: err?.message || String(err), code: err?.code, details: err?.details }); // #5162: a refusal keeps its code, worded on the interface side
  }
};
