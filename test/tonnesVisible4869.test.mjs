// TASKS.csv #4869 (audit 24, GS-222) — a block below the cut-off with no mapped density could hide the tonnes of the counted blocks: two unit
// blocks at grades 2 and 1, code A (2 t/m³) on the first, the second unmapped, no default; at cut-off 2 the table has 2 t and nothing left out,
// yet the dialog hid the Tonnes and metal columns (it judged every code before the cut-off). Since #4667 the columns show whenever a counted
// block has a density (tonnesShown), which every row's tonnes imply; this pins the audit's case below, at and above the unmapped block's grade.
import test from "node:test";
import assert from "node:assert/strict";
import { gradeTonnageTable, gradeTonnageRows, tonnesShown } from "../src/lib/gradeTonnage.js";
import { densityByCode } from "../src/lib/densityByCode.js";

const cells = [{ x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 2, code: "A" }, { x: 1.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1, code: "B" }];
const byCode = densityByCode((c) => c.code, { A: 2 }, null);

test("the tonnes column shows, and each row keeps its tonnes, with the unmapped block below, at and above the cut-off", () => {
  assert.equal(tonnesShown(cells, { density: null, densityOf: byCode.of }), true);
  const rows = gradeTonnageTable(cells, { cutoffs: [0.5, 1, 2], unit: "%", densityOf: byCode.of });
  const at = (c) => rows.find((r) => r.cutoff === c);
  for (const c of [0.5, 1]) { assert.equal(at(c).tonnes, 2); assert.equal(at(c).noDensityBlocks, 1); } // the unmapped block at or below the cut-off: counted apart
  assert.equal(at(2).tonnes, 2); assert.equal(at(2).noDensityBlocks, 0); // above it: nothing left out
  const csv = gradeTonnageRows(rows, { vname: "Cu_pct", density: "by code", metal: { unit: "t", factor: 0.01 }, columns: [{ key: "metal_t", label: "Cu (t)", factor: 1 }] });
  assert.ok(csv.every((r) => r.tonnes === 2), JSON.stringify(csv));
});

test("no counted block with a density: volumes only (the columns stay hidden)", () => {
  assert.equal(tonnesShown(cells, { density: null, densityOf: densityByCode((c) => c.code, {}, null).of }), false);
});
