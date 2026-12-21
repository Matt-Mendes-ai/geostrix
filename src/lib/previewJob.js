// TASKS.csv #5290 — a tool's live preview (StepDialog / StepPane's Preview slot, #5214): every preview behaves the same.
//   - It starts `delay` ms (250) after the last change of its inputs, so typing a number asks once, not once per key.
//   - The newest request wins: a newer one aborts the older one's signal (a worker job is terminated) and an older answer is dropped.
//   - While a new answer is on its way the last one stays, marked stale; cancel() stops the job and keeps the last answer.
//   - It only computes: the caller draws the answer and never writes it to the project, the settings or Undo.
// run(args, signal) -> Promise of the answer (a rejected promise whose error has .cancelled is not a failure). onState(state) is called
// with { key, status: "waiting" | "running" | "done" | "failed" | "cancelled", result, resultKey, error }. Pure: no React (usePreviewJob.js is the hook).
export function makePreviewJob(run, { delay = 250, onState = () => {}, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let timer = null, ac = null, seq = 0, stopped = false;
  let state = { key: null, status: "done", result: null, resultKey: null, error: null };
  const set = (patch) => { state = { ...state, ...patch }; if (!stopped) onState(state); };
  const abort = () => { if (timer != null) { clearTimer(timer); timer = null; } if (ac) { ac.abort(); ac = null; } };
  return {
    // key: what the answer depends on (a string); null = nothing to preview (the last answer is cleared)
    request(key, args) {
      if (stopped) return;
      if (key == null) { abort(); seq++; set({ key: null, status: "done", result: null, resultKey: null, error: null }); return; }
      if (key === state.key && state.status !== "cancelled" && state.status !== "failed") return; // already asked, or answered
      abort();
      const id = ++seq;
      set({ key, status: "waiting", error: null });
      timer = setTimer(() => {
        timer = null;
        if (id !== seq || stopped) return;
        const mine = new AbortController(); ac = mine;
        set({ status: "running" });
        Promise.resolve().then(() => run(args, mine.signal)).then(
          (result) => { if (id !== seq || stopped) return; ac = null; set({ status: "done", result, resultKey: key }); },
          (error) => { if (id !== seq || stopped) return; ac = null; set(error?.cancelled || mine.signal.aborted ? { status: "cancelled" } : { status: "failed", error }); },
        );
      }, delay);
    },
    cancel() { if (state.status !== "waiting" && state.status !== "running") return; abort(); seq++; set({ status: "cancelled" }); },
    stop() { abort(); seq++; stopped = true; },
    get state() { return state; },
  };
}
// stale: the answer shown is not the one the current inputs ask for (a newer one is waiting or running, or it was cancelled)
// rows a preview composites or places per task (compositeSliced.js; the run's 20,000 make one task of about 190 ms on the WA lode gold sample at a
// 4x CPU slowdown): about 15 ms a slice on this machine
export const PREVIEW_SLICE = 2000;
export const previewStale = (s) => !!s && s.result != null && s.resultKey !== s.key;
export const previewBusy = (s) => !!s && (s.status === "waiting" || s.status === "running");
