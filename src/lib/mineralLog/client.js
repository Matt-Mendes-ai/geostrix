// TASKS.csv #5677 — the mineral table read in its worker (on this thread where none can start)
export function readMineralFile(file) {
  const here = async () => { const [{ decodeTableBytes }, { readMineralTable }] = await Promise.all([import("../tabular.js"), import("./table.js")]); return readMineralTable(decodeTableBytes(await file.arrayBuffer()).text); };
  let w = null;
  try { w = new Worker(new URL("./mineralLog.worker.js", import.meta.url), { type: "module" }); } catch { return here(); }
  return new Promise((resolve, reject) => {
    w.onmessage = (e) => { w.terminate(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.t); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); here().then(resolve, reject); };
    w.postMessage({ file });
  });
}
