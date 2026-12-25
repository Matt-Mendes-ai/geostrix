// TASKS.csv #5763 — what an open can tell about custom layers that arrived wrong (v0.2.40 to v0.2.42 could lose them or save another
// project's, #5718). Pure; nothing is removed or repaired here.
import { isTable, colOf, cellOf, lengthOf } from "./rowTable.js";
import { rowsRefOf } from "./tableFields.js";

// The layers none of whose holes is in the project: their names. Nothing with no collars yet. Stops at a layer's first match.
export function strayLayers(collars, layers) {
  if (!lengthOf(collars) || !layers?.length) return [];
  const held = new Set(Array.from(collars, (c) => String(c.hole_id)));
  return layers.filter((l) => {
    const t = rowsRefOf(l), ids = isTable(t) ? colOf(t, "hole_id") : null, n = lengthOf(t);
    let named = false;
    for (let i = 0; i < n; i++) {
      const id = isTable(t) ? cellOf(ids, i) : t[i]?.hole_id;
      if (id == null || id === "") continue;
      if (held.has(String(id))) return false;
      named = true;
    }
    return named;
  }).map((l) => l.name || l.id);
}

// The layer ids a file's view settings name and the file does not hold. None when today's GeoStrix wrote it: its stamp (savedBy) lists the
// layers it held, and an older version, which keeps the stamp as it is, changes the layers under it. Versions before this one leave a deleted
// layer's id in the view settings too, so the ids alone prove no loss: the .bak decides (layersInBackup).
export function missingLayerIds(data) {
  const held = new Set((Array.isArray(data?.customLayers) ? data.customLayers : []).map((l) => l?.id));
  const stamp = data?.savedBy?.layers;
  if (Array.isArray(stamp) && new Set(stamp).size === held.size && stamp.every((id) => held.has(id))) return [];
  return Object.keys(data?.viewerUiState?.customVisible || {}).filter((id) => !held.has(id));
}

const storedRows = (l) => (l.rows?.__compactTable ? l.rows.n : l.rows?.length) || 0;

// How many of the missing layers the .bak's text holds, with rows. 0 for a damaged one, or one that shares no hole with the project.
export function layersInBackup(text, missing, collars) {
  let bak;
  try { bak = JSON.parse(text); } catch { return 0; }
  if (!Array.isArray(bak?.customLayers)) return 0;
  const mine = new Set(Array.from(collars || [], (c) => String(c.hole_id)));
  const theirs = Array.isArray(bak.collars) ? bak.collars : [];
  if (mine.size && theirs.length && !theirs.some((c) => mine.has(String(c?.hole_id)))) return 0;
  const want = new Set(missing);
  return new Set(bak.customLayers.filter((l) => l && want.has(l.id) && storedRows(l) > 0).map((l) => l.id)).size;
}
