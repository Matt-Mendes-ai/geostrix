// TASKS.csv #5358 / #5359 — UI side of solidTools.worker.js. -> { promise, cancel }; a cancelled job resolves { cancelled: true }.
export function runSolidToolAsync(job) {
  let worker = null, settle = null;
  const promise = new Promise((resolve, reject) => {
    settle = resolve;
    worker = new Worker(new URL("./solidTools.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { worker.terminate(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.result); };
    worker.onerror = (e) => { e.preventDefault?.(); worker.terminate(); reject(new Error(e.message || "worker failed")); };
    const t = job.terrain;
    worker.postMessage(t ? { ...job, terrain: { bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask } } : job);
  });
  return { promise, cancel: () => { worker?.terminate(); settle?.({ cancelled: true }); } };
}
