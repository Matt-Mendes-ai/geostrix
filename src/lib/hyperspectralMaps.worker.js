// TASKS.csv #5638 — hyperspectralMaps.js featureMaps off the UI thread. Without an OffscreenCanvas it answers `failed` and the page does it.
import { featureMaps } from "./hyperspectralMaps.js";
import { useDictionary as setDictionary } from "./i18n.js"; // not a React hook: it only sets the module's dictionary

self.onmessage = async (e) => {
  const d = e.data || {};
  if (d.lang) setDictionary(d.lang.code, d.lang.dict);
  if (typeof OffscreenCanvas === "undefined") { self.postMessage({ failed: "no OffscreenCanvas" }); return; }
  try {
    const res = await featureMaps(d.file, d.opts);
    const transfer = res.parsed.flatMap((p) => [p.pixels.data.buffer, ...(p.grid ? [p.grid.values, p.grid.maxValues, p.grid.minValues].filter(Boolean).map((a) => a.buffer) : [])]);
    self.postMessage({ res }, transfer);
  } catch (err) {
    self.postMessage({ error: String(err?.message || err) });
  }
};
