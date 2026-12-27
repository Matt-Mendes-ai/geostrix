// TASKS.csv #5779 (group 15) — UI side of the catchment ranking worker. Only what the ranking reads travels: the chosen element's value, the chosen geology layer. cancel() stops the
// worker, so a choice made while an older one is still being worked out never waits for it, and the older answer never arrives. If no worker can start, the same code runs here, after a
// pause so the window can draw. -> { promise (the analyseCatchments result), cancel }
import { analyseCatchments } from "./catchments.js";
import { gridGeometry } from "./hydrology.js";
import { mapUnitMetres } from "./metreUnits.js";

export function analyseCatchmentsAsync(samples, route, terrain, opts, { units = {}, thresholds = [], mapLayers = [] } = {}, { makeWorker = null, pause = (f) => setTimeout(f, 0) } = {}) {
  const ctx = { units, thresholds, mapLayers: opts.lithoLayer ? mapLayers.filter((l) => String(l.id) === String(opts.lithoLayer)) : [], metres: mapUnitMetres() }; // metres: the worker does not know the open project
  let cancelled = false, w = null;
  const promise = new Promise((resolve, reject) => {
    const here = () => pause(() => { if (cancelled) return; try { resolve(analyseCatchments(samples, route, terrain, opts, ctx)); } catch (e) { reject(e); } });
    try { w = makeWorker ? makeWorker() : new Worker(new URL("./catchments.worker.js", import.meta.url), { type: "module" }); } catch { here(); return; }
    const stop = () => { w?.terminate?.(); w = null; };
    w.onmessage = (e) => { stop(); if (cancelled) return; if (e.data.failed) reject(new Error(e.data.failed)); else resolve({ ...e.data.result, g: gridGeometry(terrain) }); };
    w.onerror = (e) => { e?.preventDefault?.(); stop(); if (!cancelled) here(); };
    const slim = samples.map((s) => ((s.medium || "") === opts.medium ? { medium: s.medium, sample_id: s.sample_id, x: s.x, y: s.y, values: { [opts.symbol]: s.values?.[opts.symbol] } } : { medium: s.medium }));
    w.postMessage({ samples: slim, route: { dir: route.dir, acc: route.acc, order: route.order, filledCells: route.filledCells }, terrain: { bbox: terrain.bbox, gridW: terrain.gridW, gridH: terrain.gridH }, opts, ctx });
  });
  return { promise, cancel: () => { cancelled = true; w?.terminate?.(); w = null; } };
}
