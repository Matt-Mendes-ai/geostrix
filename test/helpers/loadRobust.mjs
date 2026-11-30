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
