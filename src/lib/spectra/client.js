// TASKS.csv #5634 — the library once, and the match log in a worker (on this thread where there is none)
import { prepareLibrary, matchAll } from "./match.js";
import { loadUsgsSubset } from "../usgsSpectra.js";
import { LOG_ID, LOG_NAME } from "./sets.js";

let ready = null;
export const loadLibrary = () => (ready ||= loadUsgsSubset().then(prepareLibrary));

export function matchRows(spectra) {
  const here = () => loadLibrary().then((lib) => matchAll(lib, spectra));
  let w = null;
  try { w = new Worker(new URL("./spectra.worker.js", import.meta.url), { type: "module" }); } catch { return here(); }
  return new Promise((resolve, reject) => {
    w.onmessage = (e) => { w.terminate(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.rows); };
    w.onerror = () => { w.terminate(); here().then(resolve, reject); };
    w.postMessage({ spectra });
  });
}

// the custom layers with the match log in its place: replaced when it is there, gone when there is no reading left. Its rev goes up with new
// rows, so the open 3D View takes them (viewer/customLayerSync.js)
export function withMatchLog(customLayers, rows) {
  const list = customLayers || [];
  if (!rows.length) return list.filter((l) => l.id !== LOG_ID);
  const layer = { id: LOG_ID, name: LOG_NAME, rows };
  return list.some((l) => l.id === LOG_ID) ? list.map((l) => (l.id === LOG_ID ? { ...l, rows, rev: (l.rev || 0) + 1 } : l)) : [...list, layer];
}
