// TASKS.csv #1284, #1174 — App mounts Geochem, Geophysics, Maps and Layout only while their tab is active, so a panel's useState was thrown
// away on every tab switch: the diagram and colour mode, a filled-in inversion form, a DC/IP result. A panel's choices now live here,
// per project: a new or reopened project starts clean, and a project tab gets its own back when it returns.
import { useEffect, useRef, useState } from "react";

const MAX_SCOPES = 8; // open project tabs and recent projects; the oldest is forgotten
const scopes = new Map();

export function keptIn(scope) {
  let s = scopes.get(scope);
  if (!s) {
    s = new Map();
    scopes.set(scope, s);
    if (scopes.size > MAX_SCOPES) scopes.delete(scopes.keys().next().value);
  }
  return s;
}

const start = (scope, key, initial) => {
  const s = keptIn(scope);
  return s.has(key) ? s.get(key) : (typeof initial === "function" ? initial() : initial);
};

// useState that survives the panel's unmount. scope: the project (see scopeOf); key: unique across panels
export function useKeptState(scope, key, initial) {
  const [value, setValue] = useState(() => start(scope, key, initial));
  const was = useRef(scope);
  if (was.current !== scope) { // a different project in a panel that stayed open
    was.current = scope;
    const next = start(scope, key, initial);
    setValue(next);
  }
  useEffect(() => { keptIn(scope).set(key, value); }, [scope, key, value]);
  return [value, setValue];
}

// TASKS.csv #5599 — a choice that belongs to one thing (a survey and its method): `of` names it, and each keeps its own
export function useKeptBy(scope, key, of, initial) {
  const [all, setAll] = useKeptState(scope, key, {});
  return [all[of] ?? initial, (next) => setAll((a) => ({ ...a, [of]: typeof next === "function" ? next(a[of] ?? initial) : next }))];
}

// TASKS.csv #5337 — a result a job delivers: written under its project (setKept), so it is there also for a panel opened after the run started,
// and never on screen with another project. read: useKeptResult (null until written)
const listeners = new Set();
export function setKept(scope, key, value) { keptIn(scope).set(key, value); for (const fn of listeners) fn(scope, key); }
export function useKeptResult(scope, key) {
  const [, again] = useState(0), drawn = useRef();
  useEffect(() => {
    const fn = (s, k) => { if (s === scope && k === key) again((n) => n + 1); };
    listeners.add(fn);
    if (keptIn(scope).get(key) !== drawn.current) again((n) => n + 1); // written after the drawing, before this listened
    return () => listeners.delete(fn);
  }, [scope, key]);
  const now = drawn.current = keptIn(scope).get(key);
  return now ?? null;
}

// TASKS.csv #5488 — the project on screen, told by the store on every render: for a lib or a pane with no store at hand
let shown = "";
export const showScope = (scope) => { shown = scope; };
export const shownScope = () => shown;
// a mutable object of this session's choices, one per project
export function shownObject(key, make) { const s = keptIn(shown); let o = s.get(key); if (!o) s.set(key, (o = make())); return o; }

// TASKS.csv #5488 — a reprojection gives the project a new key: the person's choices go with it (one of them drives estimates: never back to the
// default without a word). Not what holds coordinates (the grade × thickness circles on the plan, pane results): that stays behind
const CHOICES = ["unsampled", "predictive.runs", "endInOre", "designLines.next", "designLines.toTarget", "designStrings.draw", "geophys.sourceEpsg", "raster.sourceEpsg"];
export function moveChoices(from, to) { const a = scopes.get(from); if (a) for (const k of CHOICES) if (a.has(k)) keptIn(to).set(k, a.get(k)); }

// TASKS.csv #5476 — a ref that stays with the project: a run's abort handle, still there for Cancel in a pane mounted again
export function keptRef(scope, key) { const s = keptIn(scope); let r = s.get(key); if (!r) s.set(key, (r = { current: null })); return r; }

// TASKS.csv #5476 — a pane's message line whose run outcome is kept per project (its onDone may find the pane that started it gone):
// [the message, set (this pane only; clears the outcome), say how the run ended]
export function useKeptOutcome(scope, key) {
  const [msg, setLocal] = useState(null);
  const [done, setDone] = useKeptPane(scope, key, null);
  return [msg || done, (m) => { setDone(null); setLocal(m); }, (m) => { setLocal(null); setDone(m); }];
}

// TASKS.csv #5477 — a pane's whole state, per project: as useKeptState, but written at once under the project it was rendered for, so a run that ends
// after the pane has gone (another project tab) is there when that project is shown again, and never on screen with another one. set: as useState's
export function useKeptPane(scope, key, initial) {
  useKeptResult(scope, key); // hears every write
  const read = () => keptIn(scope).get(key) ?? initial;
  return [read(), (next) => setKept(scope, key, typeof next === "function" ? next(read()) : next)];
}

// The store's getProjectToken() -> the scope of the project now in this tab. #5337: its key, which the project keeps when its tab is shown again
// (the load counter moves on every tab switch, so what a finished run left for its panel was not found again); tab and counter without one
export const scopeOf = (token) => token?.key || `${token?.tabId}:${token?.seq}`;
