// TASKS.csv #5290 — the Grade shell pane's cut-off preview, off the window's thread: "field" computes and keeps the coarse IDW field (the slow part,
// once per element and search), "cut" cuts the kept field at a cut-off (about 20 ms). The window terminates this worker when a field it no longer
// wants is still being computed (lib/viewer/shellCutClient.js).
import { estimateDenseGrid } from "../estimation.js";
import { unpackPoints } from "../pointColumns.js";
import { cutMesh } from "./shellCutPreview.js";

let field = null;
self.onmessage = (e) => {
  const d = e.data || {};
  try {
    if (d.type === "field") {
      const g = estimateDenseGrid(unpackPoints(d.packed), d.opts);
      field = { key: d.key, values: g.values, nx: g.nx, ny: g.ny, nz: g.nz, origin: g.origin, cellSize: g.cellSize };
      self.postMessage({ id: d.id, ok: true, nodes: g.nx * g.ny * g.nz, estimated: g.estimated });
    } else if (d.type === "cut") {
      if (!field || field.key !== d.key) throw new Error("no field");
      const m = cutMesh(field, d.iso, d.origin);
      self.postMessage({ id: d.id, ok: true, ...m }, [m.positions.buffer, m.index.buffer]);
    }
  } catch (err) { self.postMessage({ id: d.id, ok: false, message: String(err?.message || err) }); }
};
