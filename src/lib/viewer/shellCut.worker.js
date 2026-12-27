// TASKS.csv #5290 — the Grade shell pane's cut-off preview, off the window's thread: "field" computes and keeps the coarse IDW field (the slow part,
// once per element and search), "cut" cuts the kept field at a cut-off (about 20 ms). The window terminates this worker when a field it no longer
// wants is still being computed (lib/viewer/shellCutClient.js).
import { estimateDenseGrid } from "../estimation.js";
import { unpackPoints } from "../pointColumns.js";
import { cutMesh, limitField, previewFieldOpts } from "./shellCutPreview.js";
import { sampleSpacing } from "../sampleSpacing.js"; // TASKS.csv #5852

let field = null;
self.onmessage = (e) => {
  const d = e.data || {};
  try {
    if (d.type === "field") {
      const points = unpackPoints(d.packed), spacingM = sampleSpacing(points)?.medianM || 0; // #5852 — the run's hole spacing
      const g = estimateDenseGrid(points, previewFieldOpts(points, { ...d.settings, spacingM }));
      field = { key: d.key, points, spacingM, values: g.values, nx: g.nx, ny: g.ny, nz: g.nz, origin: g.origin, cellSize: g.cellSize };
      self.postMessage({ id: d.id, ok: true, nodes: g.nx * g.ny * g.nz, estimated: g.estimated });
    } else if (d.type === "cut") {
      if (!field || field.key !== d.key) throw new Error("no field");
      const m = cutMesh({ ...field, values: limitField(field, d.iso, field.points, { spacingM: field.spacingM, ...d.limits }) }, d.iso, d.origin, { closed: d.closed });
      self.postMessage({ id: d.id, ok: true, ...m }, [m.positions.buffer, m.index.buffer]);
    }
  } catch (err) { self.postMessage({ id: d.id, ok: false, message: String(err?.message || err) }); }
};
