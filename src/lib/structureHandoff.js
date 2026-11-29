// TASKS.csv #4128 — a table of outcrop measurements handed from the 3D View's import dialog to Geological Mapping > Outcrop structures.
// A module action would not do: it is consumed by the first listener (the StrixViewer instance of the view, which has the same panel mounted),
// and the Geological Mapping instance is mounted lazily, after the tab switch. The files wait here until that instance takes them.
let waiting = null;
const EVENT = "geostrix-structure-handoff";

export function handStructureFiles(files) {
  waiting = files && files.length ? Array.from(files) : null;
  if (waiting) window.dispatchEvent(new Event(EVENT));
}
export function takeHandedStructureFiles() { const f = waiting; waiting = null; return f; }
export function onStructureHandoff(cb) { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb); }
