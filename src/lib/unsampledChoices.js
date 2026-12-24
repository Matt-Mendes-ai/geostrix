// TASKS.csv #2417 / #3700 (7) — the user's choice of how unsampled metres are read, per tool and element, for this session (moved here from
// components/UnsampledChoice.jsx for TASKS.csv #3920, so the guided Grade model can read and reset it without loading the component).
// TASKS.csv #5488 — per project: it drives estimates, and the next project started with it
import { shownObject, shownScope } from "./keptState.js";
const here = () => shownObject("unsampled", () => ({ choices: new Map() /* "tool|symbol" -> { mode, value } */, lastUnknown: new Map() }));
const listeners = new Set();
let version = 0;
export const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const getVersion = () => `${shownScope()}|${version}`;
export function getUnsampledChoice(tool, symbol) { return here().choices.get(`${tool}|${symbol}`) || null; }
// TASKS.csv #3700 (7) — "not known: left out" says nothing about an element (no value to type), so it follows the user to the tool's next element:
// switching the Grade shell from Zn to Pb set '— choose —' again in the same holes. A choice of its own always wins; barren and log stay per element.
export const lastUnknown = { get: (tool) => here().lastUnknown.get(tool) }; // true while the tool's latest explicit choice was 'not known'
export function setUnsampledChoice(tool, symbol, patch) {
  const k = `${tool}|${symbol}`, { choices, lastUnknown } = here();
  if (patch.mode !== undefined) { if (patch.mode === "unknown") lastUnknown.set(tool, true); else lastUnknown.delete(tool); }
  choices.set(k, { ...(choices.get(k) || { mode: null }), ...patch }); // no value until one is typed: barren then takes the default (#3920)
  version++; listeners.forEach((f) => f());
}
