// TASKS.csv #5487 — what the store needs on every render for late writes (the writer itself is lib/lateWriter.js, loaded just after):
// field setters that can be pointed at another project, and how often each project's fields have changed.
import { useRef, useState } from "react";

// The setters of the project's fields: useState, except that while `box.into` is set they change that instead of the shown project
export const createFieldBox = () => ({ into: null });
export function useBoxField(box, key, init) {
  const [value, set] = useState(init);
  const stable = useRef(null);
  // box.unrendered: TASKS.csv #5476 — a write React has not rendered yet (store.jsx waits for it before a tab is left)
  if (!stable.current) { stable.current = (u) => (box.into ? box.into.set(key, u) : ((box.unrendered = true), set(u))); stable.current.field = key; }
  return [value, stable.current];
}

// The late writer (lib/lateWriter.js), loaded just after startup: a write that needs it before then waits for load(); a failed load is tried again
export function createLateLoader() {
  const late = { writer: null };
  let pending = null;
  late.load = () => (late.writer ? Promise.resolve(late.writer) : (pending ||= import("./lateWriter.js").then((m) => (late.writer = m.createLateWriter()), (e) => { pending = null; throw e; })));
  return late;
}

// How often each field of each project has changed, and each visit (one stay of a project on screen) with the counts it was left with
export function createRevisions() {
  let shown = null, last = null, visit = null;
  const counts = new Map();
  const of = (key) => { let r = counts.get(key); if (!r) counts.set(key, (r = {})); return r; };
  return {
    // every render, with the shown project's key and field values -> the visit
    see(key, live) {
      if (key === shown) { const r = of(key); for (const f in live) if (live[f] !== last[f]) r[f] = (r[f] || 0) + 1; }
      else { if (visit) visit.left = { ...of(visit.key) }; shown = key; visit = { key, left: null, said: new Set() }; } // a load is not a change
      last = { ...live };
      return visit;
    },
    changedSince: (v, f) => (of(v.key)[f] || 0) !== (v.left?.[f] || 0),
    wrote(v, fields) {
      const r = of(v.key);
      for (const f of fields) { const own = v.left && (v.left[f] || 0) === (r[f] || 0); r[f] = (r[f] || 0) + 1; if (own) v.left[f] = r[f]; }
    },
  };
}
