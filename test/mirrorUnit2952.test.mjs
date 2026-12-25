// TASKS.csv #2952 / #2953 — a log layer's unit and valid range are set in Downhole logs on the project's record; the 3D View's old copy put the
// old unit back. Since #5718 the view shows the project's record.
import test from "node:test";
import assert from "node:assert/strict";
import { customView } from "./helpers/customView.mjs";

test("a unit and range set, or cleared, in the project are what the view's layer carries", () => {
  const v = customView(), rows = [{ hole_id: "A", from: 0, to: 1, value: 2.6 }];
  v.sync([{ id: 1, name: "Density_Best", rows, unit: "g/cc" }], true);
  const set = v.sync([{ id: 1, name: "Density_Best", rows, unit: "kg/m³", validRange: [1000, 5000] }]).list[0];
  assert.deepEqual([set.unit, set.validRange], ["kg/m³", [1000, 5000]]);
  assert.equal(v.sync([{ id: 1, name: "Density_Best", rows }]).list[0].unit, undefined);
});
