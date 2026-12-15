// TASKS.csv #865 — UI-thread side of the explicit surface fit (explicitSurface.worker.js), on the meshLodClient.js
// pattern: one shared worker, requests answered by id. The language dictionary and the terrain grid are sent only when
// they change. If no worker can start, the same fit runs here instead: slower to feel, same result.
import { currentLanguage, currentDictionary } from "./i18n.js";

let worker = null, seq = 0, sentLang = null, sentTerrain = null, sentFault = null;
const waiting = new Map();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./explicitSurface.worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (e) => {
    const w = waiting.get(e.data.id);
    if (!w) return;
    waiting.delete(e.data.id);
    if (e.data.failed) w.reject(new Error(e.data.failed)); else w.resolve(e.data.stale ? null : e.data.res); // stale: #957
  };
  worker.onerror = (e) => { e.preventDefault?.(); for (const w of waiting.values()) w.reject(new Error(e.message || "explicit surface worker stopped")); waiting.clear(); worker = null; sentLang = null; sentTerrain = null; sentFault = null; };
  return worker;
}

// TASKS.csv #5173 — the end of a fitting session (the panel closes, the project changes): the worker drops its terrain grid and fault mesh, this side
// forgets what it sent (the next fit that needs them sends them again), and a fit still waiting is answered null, as a superseded one is
export function releaseExplicitSurface() {
  const all = [...waiting.values()];
  waiting.clear();
  if (worker) worker.postMessage({ type: "release" });
  sentTerrain = null; sentFault = null;
  all.forEach((w) => w.resolve(null));
}

// points: [{ x, y, z, ... }]; opts: fitExplicitSurface's options without groundAt; terrain: the project terrain to cut at
// (or null). Resolves with fitExplicitSurface's result, or null when a newer fit superseded it before it ran (#957);
// rejects with its Error (already in the interface language).
// TASKS.csv #957 — trim: { key, side, mesh: () => the fault's world mesh } to cut the surface at a fault in the worker; the
// mesh is built and sent only when the key (the fault geometry's uuid) changes. res.trim then says what happened.
export function fitExplicitSurfaceAsync(points, opts, terrain, trim = null) {
  const plain = points.map(({ x, y, z, src, ref, dir, hole, md }) => ({ x, y, z, src, ref, dir, hole, md }));
  try {
    const w = getWorker(), id = ++seq;
    const lang = currentLanguage();
    if (sentLang !== lang) { w.postMessage({ type: "lang", code: lang, dict: currentDictionary() }); sentLang = lang; }
    if (terrain && sentTerrain !== terrain) { w.postMessage({ type: "terrain", terrain: { bbox: terrain.bbox, gridW: terrain.gridW, gridH: terrain.gridH, elevations: terrain.elevations } }); sentTerrain = terrain; }
    // TASKS.csv #5173 — a fit that uses neither lets both sides drop what they hold (a large terrain grid and a fault mesh stayed until replaced)
    else if (!terrain && sentTerrain) { w.postMessage({ type: "terrain", terrain: null }); sentTerrain = null; }
    if (!trim && sentFault) { w.postMessage({ type: "fault", key: null, mesh: null }); sentFault = null; }
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      if (trim && sentFault !== trim.key) { w.postMessage({ type: "fault", key: trim.key, mesh: trim.mesh() }); sentFault = trim.key; }
      w.postMessage({ id, points: plain, opts, cut: !!terrain, ...(trim ? { trim: { key: trim.key, side: trim.side } } : {}) });
    });
  } catch {
    return Promise.all([import("./explicitSurface.js"), import("./viewer/geomath.js"), import("./explicitTrim.js")]).then(([{ fitExplicitSurface }, { terrainGroundAt }, { fitBoundedSurface }]) => {
      const groundAt = terrain ? (x, y) => terrainGroundAt(terrain, x, y) : null; // TASKS.csv #927
      const fit = (pts) => fitExplicitSurface(pts, { ...opts, groundAt });
      return trim ? fitBoundedSurface(points, fit, trim.mesh(), trim.side) : fit(points); // #941
    });
  }
}
