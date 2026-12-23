// TASKS.csv #5540 — a pane's typed settings belong to the project they were typed for: the Grade shell pane kept a 10 m cell, its search and 'Close shell' from one project
// tab to the next (the viewer stays mounted). Kept per tab while the app runs; a New or opened project starts from the defaults.
import { useEffect, useRef } from "react";

// kept: Map(tab -> values); values: the ones on screen, typed for prevTab. -> the values for nextTab (the same tab: another project was opened in it)
export function settingsFor(kept, prevTab, nextTab, values, defaults) {
  if (prevTab === nextTab) { kept.delete(nextTab); return defaults; }
  kept.set(prevTab, values);
  return kept.get(nextTab) || defaults;
}
// fields: [[value, set, default]]; seq changes with every project shown (store.viewerUiStateSeq)
export function usePerProject(seq, tabId, fields) {
  const kept = useRef(new Map()), at = useRef({ seq, tabId });
  useEffect(() => {
    if (at.current.seq === seq) return;
    const next = settingsFor(kept.current, at.current.tabId, tabId, fields.map((f) => f[0]), fields.map((f) => f[2]));
    at.current = { seq, tabId };
    fields.forEach((f, i) => f[1](next[i]));
  }, [seq, tabId]);
}
