// TASKS.csv #5779 (group 15) — the catchment ranking (lib/catchments.js) off the UI thread: the window ranks again at every choice, and a big terrain with a geology layer takes seconds.
import { analyseCatchments } from "./catchments.js";

self.onmessage = (e) => {
  const { samples, route, terrain, opts, ctx } = e.data;
  try {
    const { g, ...result } = analyseCatchments(samples, route, terrain, opts, ctx); // g holds functions: the window makes its own (gridGeometry)
    self.postMessage({ result });
  } catch (err) { self.postMessage({ failed: String(err?.message || err) }); }
};
