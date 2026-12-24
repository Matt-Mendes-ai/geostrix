// TASKS.csv #5634 — matching thousands of readings off the window's thread
import { prepareLibrary, matchAll } from "./match.js";
import { loadUsgsSubset } from "../usgsSpectra.js";

self.onmessage = async (e) => {
  try { self.postMessage({ rows: matchAll(prepareLibrary(await loadUsgsSubset()), e.data.spectra) }); } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
