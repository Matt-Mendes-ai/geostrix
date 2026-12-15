// The stope audit's reference case (#4886-#4899), synthetic: one 1 m3 block at (0.5, 0.5, 0.5), 5 ppm Au, cut-off 1 ppm, level 1 m, 2 t/m3
export const block = (extra = {}) => ({ x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 5, ...extra });
export const opts = { cutoff: 1, levelH: 1, density: 2 };
export const near = (a, b) => Math.abs(a - b) < 1e-6;
// run the worker module's handler in Node with a stand-in `self` (one import per test process)
let loaded = null;
export async function viaWorker(model, o = opts, extra = {}) {
  const { blockColumnsOf } = await import("../../src/lib/stopeOutlinesClient.js");
  const posted = [];
  globalThis.self ??= {};
  globalThis.self.postMessage = (m) => posted.push(m);
  loaded ??= import("../../src/lib/stopeOutlines.worker.js");
  await loaded;
  globalThis.self.onmessage({ data: { columns: blockColumnsOf(model), opts: o, ceiling: null, ...extra } });
  const failed = posted.find((m) => m.failed);
  if (failed) throw new Error(failed.failed);
  return posted.find((m) => "result" in m).result;
}
