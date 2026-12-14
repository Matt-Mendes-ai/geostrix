// TASKS.csv #3604 (Fireweed rehearsal, Macpass) — the Maps plan forgot its set-up on every tab switch: the collar colouring, the hole ids and the
// zoom were back to 'One colour', no labels and the whole project after a visit to Layout (the tab unmounts the plan). The choices are kept for
// the session, per project, outside the component; not saved in the project file (a view preference, like the 3D view's own camera).
// useKept(scope, name, initial) is useState that starts from the kept value.
// TASKS.csv #4670 — kept under the open project's KEY (#3953, getProjectToken().key), never its name and collar count: a second 'Untitled
// project' opened at the first one's view and colours. A rename or Save As keeps the key; the store moves the set-up when a reprojection gives
// the project a new key (movePlan) and forgets it when the project closes (forgetPlan), loading this module only then (it is not in the
// startup bundle). A project switched in while the plan stays mounted (a project tab, Maps still shown) shows its own choices.
import { useCallback, useRef, useState } from "react";

const kept = new Map(); // project key -> Map(name -> value)
export const planScope = (projectKey) => String(projectKey ?? "");
export const keptGet = (scope, name) => kept.get(scope)?.get(name);
export function keptSet(scope, name, v) {
  if (!kept.has(scope)) kept.set(scope, new Map());
  kept.get(scope).set(name, v);
}
export function forgetPlan(projectKey) { kept.delete(planScope(projectKey)); }
export function movePlan(fromKey, toKey, { newCoordinates = false } = {}) {
  const from = planScope(fromKey), m = kept.get(from);
  if (!m || from === planScope(toKey)) return;
  kept.delete(from);
  if (newCoordinates) m.delete("view"); // { cx, cy } in the old coordinates
  kept.set(planScope(toKey), m);
}
export function useKept(scope, name, initial) {
  const initialRef = useRef(initial); initialRef.current = initial;
  const start = (s) => { const k = keptGet(s, name); const i = initialRef.current; return k !== undefined ? k : typeof i === "function" ? i() : i; };
  const [st, setSt] = useState(() => ({ scope, v: start(scope) }));
  let cur = st;
  if (st.scope !== scope) { cur = { scope, v: start(scope) }; setSt(cur); } // another project came forward
  const set = useCallback((next) => setSt((p) => {
    const prev = p.scope === scope ? p.v : start(scope);
    const n = typeof next === "function" ? next(prev) : next;
    keptSet(scope, name, n);
    return { scope, v: n };
  }), [scope, name]);
  return [cur.v, set];
}
