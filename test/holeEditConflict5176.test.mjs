// TASKS.csv #5176 (Codex audit 42, GS-511) — renaming a hole to an id that only appears in other tables (assays, survey, interval or custom layers kept without a collar) passed the
// check, and those rows were then merged into one hole (two values at depth 0 shared an id). The rename now finds the rows the new id already has in each table and asks before it
// merges them. Synthetic rows only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renameConflicts, renameProblem } from "../src/lib/holeEdit.js";

const f = {
  collars: [{ hole_id: "H" }],
  survey: [{ hole_id: "H", depth: 0 }, { hole_id: "K", depth: 0 }],
  layers: { litho: [{ hole_id: "K", from: 0, to: 1 }, { hole_id: "H", from: 0, to: 1 }], geophys_pts: [{ hole_id: "K" }] },
  assays: [{ hole_id: "H", from: 0, to: 1 }, { hole_id: "K", from: 0, to: 1 }, { hole_id: "K", from: 1, to: 2 }],
  customLayers: [{ id: "c", rows: [{ hole_id: "K", depth: 3 }] }],
};
test("#5176 the rows an id already has in each table (no collar needed)", () => {
  assert.equal(renameProblem(f.collars, "H", "K"), "", "the collar check alone passes");
  const c = renameConflicts(f, "K");
  assert.deepEqual([c.survey, c.intervals, c.assays, c.custom, c.total], [1, 1, 2, 1, 5]);
  assert.equal(renameConflicts(f, "NEW").total, 0);
  assert.equal(renameConflicts({ ...f, assays: [], survey: [], layers: {}, customLayers: [] }, "K").total, 0);
});
test("#5176 each table is checked on its own", () => {
  assert.deepEqual(renameConflicts({ collars: [], survey: [{ hole_id: "K" }] }, "K"), { collars: 0, survey: 1, intervals: 0, assays: 0, custom: 0, total: 1 });
  assert.equal(renameConflicts({ assays: [{ hole_id: "K" }] }, "K").assays, 1);
  assert.equal(renameConflicts({ layers: { alt: [{ hole_id: "K" }] } }, "K").intervals, 1);
  assert.equal(renameConflicts({ customLayers: [{ rows: [{ hole_id: "K" }] }] }, "K").custom, 1);
});
test("#5176 the viewer asks before it merges, and says so in one undoable step", () => {
  const v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /renameConflicts\(\{ collars, survey, layers, assays, customLayers \}, next\)/);
  assert.match(v, /await confirmDestructive\(tr\("\{next\} has \{total\} rows but no collar\. Merge \{hole\} into it\?"/);
});
