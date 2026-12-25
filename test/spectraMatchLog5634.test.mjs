// TASKS.csv #5634 — new spectra give the match log new rows under its own id. The 3D View went on showing the old rows and its next
// custom-layer change wrote them back over the new ones. Since #5718 the view has no copy: it shows the project's list, and an edit in the
// view is an update of that list (customLayerSync.js). Made-up layers.
import test from "node:test";
import assert from "node:assert/strict";
import { withMatchLog } from "../src/lib/spectra/client.js";
import { LOG_ID } from "../src/lib/spectra/sets.js";
import { viewLayerWrite } from "../src/modules/viewer/customLayerSync.js";
import { customView } from "./helpers/customView.mjs";

const log = (list) => list.find((l) => l.id === LOG_ID).rows;

test("#5634 new match rows reach the open 3D View, and its next change does not write the old ones back", () => {
  const first = withMatchLog([{ id: "other", name: "Other", rows: [] }], [{ hole_id: "A", from: 1, to: 2 }]);
  const view = customView();
  assert.deepEqual(log(view.sync(first).list), log(first));
  const second = withMatchLog(first, [{ hole_id: "B", from: 3, to: 4 }]);
  assert.deepEqual(log(view.sync(second).list), log(second), "the view shows the new rows");
  const stored = viewLayerWrite((p) => p.map((l) => (l.id === "other" ? { ...l, name: "Renamed" } : l)))(second);
  assert.deepEqual(log(stored), log(second), "a change in the view keeps them");
  assert.deepEqual(log(view.sync(first).list), log(first), "Undo brings the old rows back to the view too");
});
