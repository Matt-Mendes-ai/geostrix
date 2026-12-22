// TASKS.csv #5302 — Compare's session state, shared by the Strat. stack pane's row (InterpretationBar), the view's overlay (CompareOverlay)
// and the section payload (sectionPayload.js). Never saved; never loaded at startup.
//   on: Compare is open; a, b: the two interpretations' ids (two at a time, Matt's decision); diff: the Difference view;
//   result: compareBlocks(...) for a / b, or null while there is none (a side not solved yet).
import { useSyncExternalStore } from "react";

let state = { on: false, a: null, b: null, diff: false, result: null };
const subs = new Set();
export const compareNow = () => state;
export function setCompare(patch) {
  const next = typeof patch === "function" ? patch(state) : { ...state, ...patch };
  if (next === state) return;
  state = next;
  subs.forEach((f) => f());
}
export function useCompare() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, compareNow);
}
