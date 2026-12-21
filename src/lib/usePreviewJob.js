// TASKS.csv #5290 — the React side of previewJob.js: usePreviewJob(key, args, run, { delay, enabled }) -> { result, stale, busy, running, cancel, state }.
// One job for the component's life; it is stopped when the component goes. `enabled` false (a step not on screen): no request, the last answer kept.
import { useEffect, useRef, useState } from "react";
import { makePreviewJob, previewStale, previewBusy } from "./previewJob.js";
export { PREVIEW_SLICE } from "./previewJob.js";

export function usePreviewJob(key, args, run, { delay = 250, enabled = true } = {}) {
  const [state, setState] = useState(null);
  const runRef = useRef(run); runRef.current = run;
  const job = useRef(null);
  if (!job.current) job.current = makePreviewJob((a, signal) => runRef.current(a, signal), { delay, onState: setState });
  useEffect(() => () => job.current?.stop(), []);
  useEffect(() => { if (enabled) job.current.request(key, args); }, [key, enabled]); // args are read with the key that describes them
  return { result: state?.result ?? null, stale: previewStale(state), busy: previewBusy(state), running: state?.status === "running" /* Cancel shows then, not during the wait: no button flicker while typing */, cancel: () => job.current?.cancel(), state };
}
