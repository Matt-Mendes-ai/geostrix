// TASKS.csv #5944 — what another place asks of the Block models panel: open one model's legend (#1417, #1593: the palette link on a row of the 3D View), or read files that were
// dropped or chosen elsewhere (#3756, #3883). The panel loads on demand, so the request waits here until it mounts; one that is open already hears the event.
const WAIT = { legend: 5000, newer: 5000 /* TASKS.csv #6117: the Newer holes pane, on one model */, files: 120000 }; // ms: files wait longer, as an action that carries data does (lib/menuRequests.js, #995)
const EVENT = "geostrix-block-models";
const asked = {}; // kind -> { value, at }

export function askBlockModels(kind, value) {
  asked[kind] = { value, at: Date.now() };
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT));
}

// what was asked, once (null when nothing was, or too long ago); test: only what this caller can answer
export function takeAsked(kind, test = () => true) {
  const a = asked[kind];
  if (!a || !test(a.value)) return null;
  delete asked[kind];
  return Date.now() - a.at < WAIT[kind] ? a.value : null;
}

export function onAsked(fn) {
  fn();
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
