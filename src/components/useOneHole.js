// TASKS.csv #6055 — the state of Grade-tonnage's one-hole check (lib/oneHole.js): run while its tick is on, again when what the table counts changes, stopped
// when it is taken off or the window closes. live: { run, onRecord } from an Estimation result; without it, what the model kept (params.oneHoleCheck).
import { useEffect, useRef, useState } from "react";
import { runEstimation } from "../lib/estimationClient.js";
import { oneHoleRows, oneHoleRecord, oneHoleRow } from "../lib/oneHole.js";

export function useOneHole({ live, record, cells, view, basis, element, unit, ready }) {
  const [on, setOn] = useState(!!record), [done, setDone] = useState(null), [progress, setProgress] = useState(null), now = useRef(null);
  now.current = { live, cells, view, basis, element, unit };
  const key = live && on && ready && view.cutoffs.length ? JSON.stringify([basis, view.cutoffs, view.whole]) : null;
  useEffect(() => {
    if (!key) return undefined;
    const ac = new AbortController(), id = setTimeout(async () => { // a moment, so a list of cut-offs can be typed
      const { live: { run, onRecord }, cells: all, view: v, basis: b, element: el, unit: u } = now.current;
      setProgress(0);
      try {
        const rows = await oneHoleRows(run, all, v, { estimate: runEstimation, signal: ac.signal, onProgress: (f) => { if (!ac.signal.aborted) setProgress(f); } });
        if (ac.signal.aborted) return;
        const made = oneHoleRecord(rows, { element: el, unit: u, basis: b });
        setDone({ key, record: made }); setProgress(null); onRecord?.(run, made);
      } catch (e) { if (!ac.signal.aborted) { setDone({ key, error: e }); setProgress(null); } }
    }, 300);
    return () => { clearTimeout(id); ac.abort(); setProgress(null); };
  }, [key]); // the rest is read as it stands when the run starts
  const shown = !on || !ready ? null : live ? (done?.key === key ? done.record || null : null) : record;
  return { on, setOn, progress, error: on && done?.key === key ? done?.error || null : null, record: shown, waiting: !!key && done?.key !== key, rowAt: (cutoff) => (shown ? oneHoleRow(shown, basis, cutoff) : null) };
}
