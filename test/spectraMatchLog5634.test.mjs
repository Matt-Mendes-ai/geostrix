// TASKS.csv #5634 — new spectra give the match log new rows under its own id. The open 3D View keeps its own copy of each custom layer, so it
// went on showing the old rows, and its next custom-layer change wrote them back over the new ones. The layer's rev goes up with its rows,
// and customLayerSync takes the store's layer again (the #5677 rule).
import test from "node:test";
import assert from "node:assert/strict";
import { withMatchLog } from "../src/lib/spectra/client.js";
import { LOG_ID } from "../src/lib/spectra/sets.js";
import { customLayerSync } from "../src/modules/viewer/customLayerSync.js";
import { mirrorCustomLayers } from "../src/lib/viewerDirty.js";

// the 3D View's list after a store change, as ViewerModule makes it: what customLayerSync keeps, and its own copy of what is missing
function view(store, local, known) {
  const { keep, missing } = customLayerSync(local, store, false, known);
  return [...keep, ...missing.map((l) => ({ ...l, group: {} }))];
}
const log = (list) => list.find((l) => l.id === LOG_ID).rows;

test("#5634 new match rows reach the open 3D View, and its next change does not write the old ones back", () => {
  const first = withMatchLog([{ id: "other", name: "Other", rows: [] }], [{ hole_id: "A", from: 1, to: 2 }]);
  const known = new Set(first.map((l) => l.id));
  const local = view(first, [], new Set());
  const second = withMatchLog(first, [{ hole_id: "B", from: 3, to: 4 }]);
  const after = view(second, local, known);
  assert.deepEqual(log(after), log(second), "the view shows the new rows");
  const stored = mirrorCustomLayers(second, after.map((l) => (l.id === "other" ? { ...l, name: "Renamed" } : l)));
  assert.deepEqual(log(stored), log(second), "a change in the view keeps them");
  assert.deepEqual(log(view(first, after, known)), log(first), "Undo brings the old rows back to the view too");
});
