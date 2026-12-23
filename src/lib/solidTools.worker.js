// TASKS.csv #5358 / #5359 — runs a Solid tools job off the UI thread.
import { runSolidToolJob } from "./solidToolsJob.js";

self.onmessage = (e) => {
  try {
    const result = runSolidToolJob(e.data);
    self.postMessage({ result }, [result.positions, result.indices].filter(ArrayBuffer.isView).map((a) => a.buffer));
  } catch (err) {
    self.postMessage({ error: String(err?.message || err) });
  }
};
