// TASKS.csv #3239 — the 3D View's write-back of its own copy dropped fields it did not set (sourceModel, a valid range). Since #5718 it has no
// copy: an edit in the view is made on the project's own record, so nothing else in it moves.
import test from "node:test";
import assert from "node:assert/strict";
import { viewLayerWrite } from "../src/modules/viewer/customLayerSync.js";

const rows = [{ hole_id: "A", from: 0, to: 1, value: 2, modelled: true }];
const group = { isGroup: true, children: [] };

test("an edit in the view keeps every field of the project's record", () => {
  const store = [{ id: "c1", name: "On holes: Mag", rows, sourceModel: "vm7", unit: "SI", validRange: [0, 5], despikeM: 1, colour: "#123456" }];
  const out = viewLayerWrite((p) => p.map((l) => ({ ...l, name: "Mag on holes" })))(store);
  assert.deepEqual(out[0], { ...store[0], name: "Mag on holes" });
});

test("an edit that changes nothing gives the same list (the undo watcher compares by reference, #1656)", () => {
  const store = [{ id: "c1", name: "L", rows }];
  assert.equal(viewLayerWrite((p) => p.filter((l) => l.id !== "other"))(store), store);
});

test("a layer new to the project keeps every field but the three.js group", () => {
  const out = viewLayerWrite((p) => [...p, { id: "c2", name: "log: Gamma", rows, group, unit: "cps", binM: 0.5, validRange: [0, null], despikeM: 2 }])([]);
  assert.deepEqual(out, [{ id: "c2", name: "log: Gamma", rows, unit: "cps", binM: 0.5, validRange: [0, null], despikeM: 2 }]);
});
