// TASKS.csv #3962 (P1) — the interface side of drillPlanner.worker.js, on estimationClient.js's pattern: runPlanner(job, { onProgress,
// signal }) resolves with the worker's result; aborting the signal ends the worker and rejects with .cancelled; with no worker (a
// blocked module worker) the same functions run on this thread.
//
// TASKS.csv #5164-#5166 (Codex audit 41, GS-499 to GS-501) — one job ends once: an abort, a worker error, a send that throws and a result each go through
// `finish`, which removes the abort listener and ends the worker exactly once, and nothing the worker says afterwards (progress) is passed on. The abort
// listener is in place before anything else starts, so the same-thread fallback can be cancelled too and never resolves after it. A group of workers
// (runProgram) has one controller linked to the caller's: the first failure stops the others and its own error is the one thrown.
import { t as tr } from "../i18n.js";
import { metresBlock } from "../metresBlock.js"; // TASKS.csv #5362

const cancelled = () => Object.assign(new Error("Cancelled."), { cancelled: true });
const tick = () => new Promise((r) => setTimeout(r, 0)); // let the interface take its events (a Cancel click) between slices of same-thread work
const SLICE = 25; // candidates scored per slice on this thread

// the planner's own refusals travel as { code, details } and are worded here, in the user's language (#5162)
export const tooLongText = (d) => tr("Hole too long: {m} composites, {max} fit. Use {s} m composites.", { m: d.m, max: d.max, s: d.s });
export function plannerError(e) {
  if (e?.code === "tooLong" && e.details) return Object.assign(new Error(tooLongText(e.details)), { code: e.code, details: e.details });
  return e instanceof Error ? e : Object.assign(new Error(e?.message || String(e)), { code: e?.code, details: e?.details });
}

// the job on this thread, in slices the interface can interrupt: stop() says it was cancelled (checked after the imports and between slices)
async function runInline(job, { onProgress, stop }) {
  const [m, pg] = await Promise.all([import("./holePrediction.js"), import("./program.js")]);
  const check = () => { if (stop()) throw cancelled(); };
  check();
  const score = async (candidates, to) => {
    const out = {};
    for (let i = 0; i < candidates.length; i += SLICE) {
      check();
      Object.assign(out, pg.scoreCandidates(job.model, candidates.slice(i, i + SLICE), job.rules, job.opts));
      onProgress?.(to * Math.min(1, (i + SLICE) / candidates.length));
      await tick();
    }
    return out;
  };
  if (job.kind === "decide") return (await import("./decidingHole.js")).decideJob(job); // #5303
  if (job.kind === "score") return score(job.candidates, 1);
  if (job.kind === "program") {
    const prescored = job.opts?.prescored || await score(job.candidates, 0.6); // the same first pass, then the same picks (#3962 speed)
    check();
    return pg.selectProgram(job.model, job.candidates, job.rules, { ...job.opts, prescored, onProgress });
  }
  if (job.kind === "fit") return m.fitGradeModel(job.points, { model: job.modelType, searchTrend: job.searchTrend });
  const out = {};
  for (let i = 0; i < job.holes.length; i++) {
    check();
    const h = job.holes[i];
    out[h.id] = m.predictForHole(job.model, h, job.rules, job.opts);
    onProgress?.((i + 1) / job.holes.length);
    await tick();
  }
  return out;
}

export function runPlanner(job, { onProgress, signal } = {}) {
  if (metresBlock()) return Promise.reject(new Error(metresBlock())); // TASKS.csv #5362
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(cancelled()); return; }
    let worker = null, settled = false, heard = false;
    const onAbort = () => finish(reject, cancelled());
    const finish = (fn, v) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener?.("abort", onAbort);
      try { worker?.terminate(); } catch { /* already gone */ }
      worker = null;
      fn(v);
    };
    signal?.addEventListener?.("abort", onAbort, { once: true });
    const inline = () => runInline(job, { onProgress: (f) => { if (!settled) onProgress?.(f); }, stop: () => settled }).then((v) => finish(resolve, v), (e) => finish(reject, plannerError(e)));
    try { worker = new Worker(new URL("./drillPlanner.worker.js", import.meta.url), { type: "module" }); } catch { inline(); return; }
    worker.onmessage = (e) => {
      if (settled) return; // a late message from a job already ended (cancelled, failed) says nothing
      heard = true;
      const d = e.data || {};
      if (d.type === "progress") onProgress?.(d.fraction);
      else if (d.type === "done") finish(resolve, d.result);
      else if (d.type === "error") finish(reject, plannerError(Object.assign(new Error(d.message), { code: d.code, details: d.details })));
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      if (settled) return;
      if (heard) { finish(reject, new Error(e.message || tr("The drill planner's worker stopped."))); return; }
      try { worker.terminate(); } catch { /* already gone */ }
      worker = null;
      inline(); // it never ran: the same job on this thread
    };
    // the model's caches (a search index with functions) stay on this side: only its data cross
    try { worker.postMessage(job.model ? { ...job, model: Object.fromEntries(Object.entries(job.model).filter(([k]) => !k.startsWith("_"))) } : job); }
    catch (err) { finish(reject, err); } // a message that cannot be sent ends the job and its worker once, with its own error
  });
}

// #3962 (speed) — a program with its first pass spread over several workers (half the cores, at most 4, as the sidecar's BLAS cap): each
// scores a share of the candidates exactly as one worker would, then one worker picks the program from those scores. The same program.
export async function runProgram(job, { onProgress, signal, workers = null } = {}) {
  if (metresBlock()) throw new Error(metresBlock()); // TASKS.csv #5362
  const cores = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 2;
  const k = Math.max(1, Math.min(4, workers ?? Math.floor(cores / 2), Math.ceil(job.candidates.length / 100)));
  const shares = Array.from({ length: k }, () => []);
  job.candidates.forEach((c, i) => shares[i % k].push(c));
  if (signal?.aborted) throw cancelled();
  // #5164: one controller for the group, ended by the caller's abort or by the first worker to fail
  const group = new AbortController(), link = () => group.abort();
  signal?.addEventListener?.("abort", link, { once: true });
  const done = new Array(k).fill(0), tell = () => { if (!group.signal.aborted) onProgress?.(0.7 * done.reduce((t, f) => t + f, 0) / k); };
  try {
    const parts = await Promise.all(shares.map((cands, w) => runPlanner({ kind: "score", model: job.model, candidates: cands, rules: job.rules, opts: { ...job.opts, workers: k } }, { signal: group.signal, onProgress: (f) => { done[w] = f; tell(); } })));
    const prescored = Object.assign({}, ...parts);
    return await runPlanner({ ...job, opts: { ...job.opts, prescored } }, { signal: group.signal, onProgress: (f) => { if (!group.signal.aborted) onProgress?.(0.7 + 0.3 * Math.max(0, (f - 0.6) / 0.4)); } });
  } finally {
    group.abort(); // the others stop; the error thrown is the first one
    signal?.removeEventListener?.("abort", link);
  }
}
