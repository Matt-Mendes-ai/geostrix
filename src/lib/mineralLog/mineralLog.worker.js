// TASKS.csv #5677 — a mineral table of some 40,000 rows read off the window's thread; only its small arrays come back
import { decodeTableBytes } from "../tabular.js";
import { readMineralTable } from "./table.js";

self.onmessage = async (e) => {
  try {
    const t = readMineralTable(decodeTableBytes(await e.data.file.arrayBuffer()).text);
    self.postMessage({ t }, t.refused ? [] : [t.count.buffer, t.hole.buffer, t.mid.buffer, t.start.buffer, t.col.buffer, t.share.buffer]);
  } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
