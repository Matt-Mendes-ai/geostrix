// TASKS.csv #6087 — a table's stamp (a short hash of all its rows) worked out once per table, in slices: at 222,000 assays of 20 elements it held the
// window for half a second to a second. Any table's stamp can be made of this (assayStamp.js is): `steps(rows)` is a generator that returns the
// stamp and yields every few rows, the same code in one go or in slices, so the same stamp. The app replaces a table when it changes: the array is the key.
//   now(rows)          the stamp, worked out (or finished) at once
//   soon(rows)         the stamp, or null while it is not known: a small table is done in the first slice, so it never waits
//   watch(rows, done)  works it out in slices and calls `done`; -> stop. A table nobody watches any more (edited again, its project closed) stops there
//   whole(rows)        a promise of it: a run asks for the table it reads, and gets that table's, whatever the project holds by then
import { budgetPause, nextTask, runSteps } from "./compactTable.js";

export const FIRST_SLICE_MS = 8, SLICE_MS = 12;
export function pacedStamp(steps, { first = FIRST_SLICE_MS, pause = () => budgetPause(SLICE_MS, nextTask), clock = () => performance.now() } = {}) {
  const jobs = new WeakMap(); // rows -> { value } or { it, watchers, on }
  const jobOf = (rows) => { let j = jobs.get(rows); if (!j) jobs.set(rows, (j = { rows, it: steps(rows), watchers: new Set(), on: false })); return j; };
  const end = (j, value) => { const w = [...j.watchers]; j.value = value; j.it = null; j.watchers.clear(); for (const f of w) f.done(); return value; };
  const next = (j) => { try { return j.it.next(); } catch (e) { jobs.delete(j.rows); j.it = null; throw e; } }; // a generator that threw would answer "done" next
  const isTable = (rows) => !!rows && typeof rows === "object";
  const now = (rows) => { if (!isTable(rows)) return runSteps(steps(rows)); const j = jobOf(rows); return j.it ? end(j, runSteps({ next: () => next(j) })) : j.value; };
  const soon = (rows) => {
    if (!isTable(rows)) return now(rows);
    const known = jobs.get(rows); if (known) return known.it ? null : known.value;
    const j = jobOf(rows), t0 = clock();
    for (;;) { const r = next(j); if (r.done) return end(j, r.value); if (clock() - t0 >= first) return null; }
  };
  const pump = async (j) => {
    if (j.on) return; j.on = true;
    try {
      await nextTask(); // never on top of the first slice
      const wait = pause();
      while (j.it && j.watchers.size) { const r = next(j); if (r.done) { end(j, r.value); return; } const p = wait(); if (p) await p; }
    } catch (e) { const w = [...j.watchers]; j.watchers.clear(); for (const f of w) f.failed?.(e); } finally { j.on = false; }
  };
  const watch = (rows, done, failed) => {
    if (!isTable(rows)) return () => {};
    const j = jobOf(rows); if (!j.it) return () => {};
    const w = { done, failed }; j.watchers.add(w); pump(j);
    return () => { j.watchers.delete(w); };
  };
  const whole = (rows) => {
    if (!isTable(rows) || (jobs.get(rows) && !jobs.get(rows).it)) return Promise.resolve(now(rows));
    const p = new Promise((yes, no) => { watch(rows, () => yes(jobs.get(rows).value), no); });
    p.catch(() => {}); // a run that stopped early never asks
    return p;
  };
  return { now, soon, watch, whole };
}
