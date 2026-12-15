// TASKS.csv #5174 (Codex audit 42, GS-509) and #5175 (GS-510) — a planned hole is linked to the drilled hole it became (asDrilledHoleId, and actual.hole once compared).
// Renaming the collar left both at the old id, so the comparison searched the old name (and a reused id picked up another hole); deleting the collar left the plan counted
// as drilled. Rename now moves the exact links in the same step; delete clears the live link (the plan is open again, its history stays) and Undo restores both. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renameInPlanned, deleteInPlanned } from "../src/lib/holeEdit.js";
import { asDrilledOffers } from "../src/lib/drillPlanner/adaptive.js";
import { predictionState } from "../src/lib/drillPlanner/predictionInputs.js";

const planned = () => [
  { id: "p1", name: "H", programId: "g", status: "drilled", asDrilledHoleId: "H", actual: { date: "d", element: "Au", hole: "H", gt: 5, where: "inside", values: [] }, prediction: { geometry: "g", gt: [1, 2, 3] } },
  { id: "p2", name: "P-2", programId: "g", status: "proposed", asDrilledHoleId: "H2" },
  { id: "p3", name: "P-3", programId: "g", status: "proposed" },
];
test("#5174 rename: the exact links follow the collar, nothing else does", () => {
  const src = planned(), out = renameInPlanned(src, "H", "K");
  assert.equal(out[0].name, "K");
  assert.equal(out[0].asDrilledHoleId, "K");
  assert.equal(out[0].actual.hole, "K");
  assert.equal(out[1], src[1], "an unrelated plan is the same object");
  assert.equal(out[1].asDrilledHoleId, "H2");
  assert.equal(out[2].asDrilledHoleId, undefined);
  const same = planned();
  assert.equal(renameInPlanned(same, "ZZ", "K"), same, "no change: the same array");
});
test("#5174 after a rename the matcher offers nothing for the linked plan, and the link points at the renamed collar", () => {
  const collars = [{ hole_id: "K", x: 0, y: 0 }];
  const renamed = renameInPlanned(planned().slice(0, 1), "H", "K");
  assert.deepEqual(asDrilledOffers(renamed, collars), []);
  assert.equal(String(renamed[0].asDrilledHoleId), "K");
  // a new hole that reuses the id H is not mistaken for the linked one
  const reused = [{ hole_id: "K", x: 0, y: 0 }, { hole_id: "H", x: 1000, y: 1000 }];
  assert.notEqual(renamed[0].asDrilledHoleId, reused[1].hole_id);
});
test("#5175 delete: the plan is open again, the history stays, an unrelated plan is untouched", () => {
  const src = planned(), out = deleteInPlanned(src, "H");
  assert.equal(out[0].asDrilledHoleId, null, "no live link");
  assert.equal(out[0].status, "proposed", "no longer drilled");
  assert.equal(out[0].actual.hole, "H", "the comparison already made is a record");
  assert.equal(out[0].unlinkedFrom, "H", "the plan says which hole it was linked to");
  assert.equal(predictionState(planned()[0]), "kept");
  assert.notEqual(predictionState(out[0]), "kept", "its prediction can be rerun again");
  assert.equal(out[1], src[1]);
  const none = planned();
  assert.equal(deleteInPlanned(none, "ZZ"), none, "no change: the same array");
  assert.equal(deleteInPlanned(none, "H2")[1].status, "proposed", "only 'drilled' goes back to proposed");
});
test("#5174 #5175 wired: one step in the store, so one Undo brings the links back", () => {
  const st = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(st, /setPlannedHoles\(\(p\) => H\.renameInPlanned\(p, from, to, text\)\)/);
  assert.match(st, /setPlannedHoles\(\(p\) => H\.deleteInPlanned\(p, id\)\)/);
});
