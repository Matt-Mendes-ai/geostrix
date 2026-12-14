// TASKS.csv #3009 — the UI side of variogram.worker.js: one worker per dialog; a points array goes once (as columns) and is named by key
// after, for the direction table. Cancel terminates the worker (the next request starts a new one). With no worker the same code runs
// here, as before.
import { experimentalVariogram, directionRow, suggestBetweenHoleLag, suggestLagDistance } from "./variogram.js";
import { packPointsSliced } from "./pointColumns.js"; // sliced: TASKS.csv #3403

export function makeVariogramClient() {
  let worker = null, nextId = 0, sentKey = null, seq = 0, ready = Promise.resolve(); // ready: #3403 — requests post in the order they were made, after their points are packed
  const ids = new WeakMap(), pending = new Map();
  // TASKS.csv #4663 (audit of 5dd0fc2, GS-41) — Cancel reaches the packing (aborted: it stops at its next slice; a request cancelled before its turn never
  // starts it), and the no-worker requests' timers are kept so Cancel clears them and rejects. Packing went on after Cancel (50,000 points: 100,000 reads
  // of x) and a cancelled no-worker request still resolved. A no-worker request that has started runs to its end: it is one call on this thread, so
  // nothing (Cancel included) can run until it returns; only its timer can be cleared.
  let abort = new AbortController();
  const timers = new Map(); // no-worker requests: timer -> reject
  const cancelledError = () => Object.assign(new Error("Cancelled."), { cancelled: true });
  const dropTimers = (why) => { const all = [...timers]; timers.clear(); all.forEach(([t, reject]) => { clearTimeout(t); if (why) reject(why); }); };
  // #3403 — 'suggest': the two lag suggestions (the spacing between holes, the nearest-neighbour spacing), each a grid search over every point
  const suggestOf = (points, o) => ({ between: o?.between ? suggestBetweenHoleLag(points) : null, lag: o?.lag ? suggestLagDistance(points) : null });
  const local = (kind, points, opts, dir, model) => (kind === "suggest" ? suggestOf(points, opts) : kind === "dir" ? directionRow(points, opts, dir, model) : experimentalVariogram(points, opts));
  const start = () => {
    if (worker || typeof Worker === "undefined") return worker;
    try { worker = new Worker(new URL("./variogram.worker.js", import.meta.url), { type: "module" }); } catch { worker = null; return null; }
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.failed) p.reject(new Error(e.data.failed)); else p.resolve(e.data.result); };
    worker.onerror = (e) => { e.preventDefault?.(); const all = [...pending.values()]; pending.clear(); worker?.terminate(); worker = null; sentKey = null; all.forEach((p) => { try { p.resolve(local(p.kind, p.points, p.opts, p.dir, p.model)); } catch (err) { p.reject(err); } }); };
    return worker;
  };
  const request = (kind, points, opts, { dir = null, model = null } = {}) => {
    if (!ids.has(points)) ids.set(points, ++seq);
    const key = ids.get(points), id = ++nextId, w = start();
    if (!w) return new Promise((resolve, reject) => {
      const t = setTimeout(() => { timers.delete(t); try { resolve(local(kind, points, opts, dir, model)); } catch (err) { reject(err); } }, 0);
      timers.set(t, reject);
    });
    const { signal } = abort;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, kind, points, opts, dir, model });
      // TASKS.csv #3403 — packed in slices (it was one 0.25-0.4 s task on 147,601 points); a later request for the same points waits behind this one
      // TASKS.csv #4664 (audit of 5dd0fc2, GS-42) — a post that threw rejected the queue, not the caller (who waited until Cancel; the rejection went
      // unhandled), the next requests failed with its error, and the points counted as sent. Now each step decides at its turn whether the worker has
      // the points, marks them sent only once the post went, and turns any packing or posting error into its own caller's rejection; the queue never rejects.
      ready = ready.then(async () => {
        if (!pending.has(id) || signal.aborted) return;
        const send = sentKey !== key;
        const packed = send ? await packPointsSliced(points, { signal }) : null;
        if (!pending.has(id)) return;
        w.postMessage({ id, kind, key, ...(packed ? { packed } : {}), opts, dir, model });
        if (send) sentKey = key;
      }).catch((err) => { if (pending.delete(id)) reject(err); });
    });
  };
  return {
    variogram: (points, opts) => request("vg", points, opts),
    suggest: (points, o) => request("suggest", points, o), // { between, lag }: #3403
    directionRow: (points, base, dir, model) => request("dir", points, base, { dir, model }),
    // Cancel: whatever is running is dropped (its promise rejects with .cancelled)
    cancel() { const all = [...pending.values()]; pending.clear(); abort.abort(); abort = new AbortController(); ready = Promise.resolve(); worker?.terminate(); worker = null; sentKey = null; all.forEach((p) => p.reject(cancelledError())); dropTimers(cancelledError()); },
    stop() { worker?.terminate(); worker = null; sentKey = null; pending.clear(); abort.abort(); abort = new AbortController(); ready = Promise.resolve(); dropTimers(null); },
  };
}
