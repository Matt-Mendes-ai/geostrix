// TASKS.csv #5927 — cubeView.js cubeReader off the UI thread: a packed cube takes seconds to unpack for its picture. One worker per chosen file; calls are answered in turn.
import { cubeReader } from "./cubeView.js";
import { useDictionary as setDictionary } from "./i18n.js"; // not a React hook: it only sets the module's dictionary

let reader = null, last = Promise.resolve();
self.onmessage = ({ data: d }) => {
  if (d.lang) setDictionary(d.lang.code, d.lang.dict);
  if (d.file) { reader = cubeReader(d.file); return; }
  last = last.then(async () => { try { self.postMessage({ id: d.id, res: await reader[d.op](...d.args) }); } catch (e) { self.postMessage({ id: d.id, error: String(e?.message || e) }); } });
};
