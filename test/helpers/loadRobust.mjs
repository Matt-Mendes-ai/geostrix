// Timing guards that hold under load (Main, 2026-11-30: blockModelCsv1041 and estimatePerf2547 passed alone and failed in full-suite runs, when several
// sessions share the machine). A fixed wall-clock budget measures the machine's load as much as the code, so a guard is a RATIO to a reference workload
// run in the same process a moment before: a load that slows the operation slows the reference by the same factor, and a code regression (an object per
// block again, a scan per composite again) changes the ratio.
//   warmBest(fn, runs)                one warm-up, then the fastest of `runs` timed runs (ms): noise only adds time, so the minimum is the best estimate
//   relativeTime({ op, ref, limit })  op() and ref() each return the milliseconds of one run; the reference is measured before every attempt of the operation,
//                                     up to `attempts` attempts, stopping at the first ratio within the limit; returns the best attempt
import { performance } from "node:perf_hooks";

export const timeMs = (fn) => { const t0 = performance.now(); fn(); return performance.now() - t0; };
export function warmBest(fn, runs = 3) {
  fn();
  let best = Infinity;
  for (let i = 0; i < runs; i++) best = Math.min(best, timeMs(fn));
  return best;
}
export function relativeTime({ op, ref, limit, attempts = 3 }) {
  let best = null, made = 0;
  for (let a = 1; a <= attempts; a++) {
    made = a;
    const refMs = ref(), opMs = op(), ratio = opMs / Math.max(refMs, 0.01);
    if (!best || ratio < best.ratio) best = { ratio, opMs, refMs };
    if (best.ratio <= limit) break;
  }
  return { ...best, tries: made, ok: best.ratio <= limit, text: `${best.opMs.toFixed(0)} ms for the operation, ${best.refMs.toFixed(0)} ms for the reference: x${best.ratio.toFixed(2)} (limit x${limit}, ${made} attempt${made === 1 ? "" : "s"})` };
}

// TASKS.csv #5291 — a fixed budget that holds when the machine is idle fails in a full gate when other sessions load it (contactPicks2931 400 ms against 1,500 ms alone, over
// it with 16 busy loops). loadFactor() times a fixed CPU loop (about 50 ms idle; long enough to span several scheduler time slices, so it sees a busy machine and a 20 ms one
// would not), takes the fastest of `runs` and divides by its idle time, never below 1: how many times slower this machine is right now. A budget is then `base * factor`.
// A code regression (a scan per interval again, 10 s for 0.4 s) is far over any such scale; a busy machine is not.
const REF_IDLE_MS = 50;
const refLoop = () => { const t = performance.now(); let s = 0; for (let i = 0; i < 2e6; i++) s += Math.sqrt(i % 977) * Math.sin(i % 1013); return performance.now() - t + (s === Infinity ? 1 : 0); };
export function loadFactor(runs = 5) {
  let best = Infinity;
  for (let i = 0; i < runs; i++) best = Math.min(best, refLoop());
  return Math.max(1, best / REF_IDLE_MS);
}
// Up to `attempts` runs of op(), each against a budget scaled by the load measured just before it; stops at the first run inside every budget. `bases` is { name: ms } and op()
// returns { name: ms } for the same names. Returns { ok, results, limits, factor, tries, text } of the best attempt (the one with the smallest worst ratio).
export function scaledWithin({ bases, op, attempts = 3 }) {
  let best = null, made = 0;
  for (let a = 1; a <= attempts; a++) {
    made = a;
    const factor = loadFactor(), results = op(), limits = {};
    let worst = 0;
    for (const k of Object.keys(bases)) { limits[k] = bases[k] * factor; worst = Math.max(worst, results[k] / limits[k]); }
    if (!best || worst < best.worst) best = { worst, results, limits, factor };
    if (best.worst <= 1) break;
  }
  const text = Object.keys(bases).map((k) => `${k} ${best.results[k].toFixed(0)} ms (limit ${best.limits[k].toFixed(0)})`).join(", ") + `; the machine is x${best.factor.toFixed(1)} slower than idle; ${made} ${made === 1 ? "try" : "tries"}`;
  return { ok: best.worst <= 1, results: best.results, limits: best.limits, factor: best.factor, tries: made, text };
}

// TASKS.csv #5291 — for a test whose operation is timed once, inline, and whose budget is a fixed number: `const lg = loadGuard();` before the timing, then `ms < lg.limit(400)`
// where it said `ms < 400`. limit(base) is base times the machine's slowness (loadFactor) measured before the run and again when the limit is asked for (after the run), whichever is
// larger, so a load that arrives or goes during the run is seen. Never below the base.
export function loadGuard() {
  const before = loadFactor(3);
  return { limit: (base) => base * Math.max(before, loadFactor(3)) };
}
