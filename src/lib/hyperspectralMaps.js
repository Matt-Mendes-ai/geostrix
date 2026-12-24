// TASKS.csv #5638 — the Hyperspectral feature maps: the cube's window read ONCE, featureMap run ONCE (it gives depth and wavelength together),
// each asked-for map coloured from that, all in hyperspectralMaps.worker.js so the window stays free and closing the tab stops it. The maps
// used to be two imports, each reading the file and analysing it on the page.
import { parseGeoTIFF } from "./raster.js";
import { featureMap, noiseDepth } from "./hyperspectral.js";
import { currentLanguage, currentDictionary } from "./i18n.js";

// samples: the window's bands; wl: their wavelengths; kinds: "depth" / "wavelength" -> { parsed: [parseGeoTIFF's result per kind], stats, noise }
export async function featureMaps(file, { samples, wl, minDepth, kinds }) {
  let stats = null, noise = null;
  const { products } = await parseGeoTIFF(file, { samples, bandFn: (bands, isNoData) => {
    const made = featureMap(bands, wl, { isNoData, minDepth });
    stats = { valid: made.valid, noFeature: made.noFeature };
    if (kinds.includes("wavelength")) noise = noiseDepth(bands, wl, { isNoData });
    return { products: kinds.map((k) => made[k]) };
  } });
  return { parsed: products, stats, noise };
}

const stopped = () => new DOMException("stopped", "AbortError");
// featureMaps in a worker. signal: stops it. Without a worker (or one without an OffscreenCanvas) the page does the work. makeWorker: tests
export function featureMapsOffThread(file, opts, { signal = null, makeWorker = null } = {}) {
  if (signal?.aborted) return Promise.reject(stopped());
  let w;
  try { w = makeWorker ? makeWorker() : new Worker(new URL("./hyperspectralMaps.worker.js", import.meta.url), { type: "module" }); } catch { return featureMaps(file, opts); }
  return new Promise((resolve, reject) => {
    const end = () => { w.terminate(); signal?.removeEventListener("abort", stop); };
    const stop = () => { end(); reject(stopped()); };
    const here = () => { end(); featureMaps(file, opts).then(resolve, reject); };
    signal?.addEventListener("abort", stop);
    w.onmessage = (e) => { if (e.data.failed) { here(); return; } end(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.res); };
    w.onerror = (e) => { e?.preventDefault?.(); here(); };
    w.postMessage({ file, opts, lang: { code: currentLanguage(), dict: currentDictionary() } });
  });
}
