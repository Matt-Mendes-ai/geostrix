// TASKS.csv #5373 — a long assay file's detection limits are each element's own, and a "<LOD" / "BDL" cell is read, not dropped. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pivotLongAssays, pickLongCells, longElementCells } from "../src/lib/longAssays.js";
import { columnDetectionLimit, columnPositiveMax, readAssayCell } from "../src/lib/geochem.js";

const cols = { value: "value", flag: "flag", method: null };
const row = (element, value, flag = "") => ({ element, value, flag });
const symOf = (r) => r.element || null;
const cellsOf = (map, sym) => map.get(sym).map((r) => r.value);

test("#5373 each element's limits are read from its own rows, flags applied", () => {
  const rows = [row("Au", "0.005"), row("Cu", "100"), row("Au", "0.01", "LDL"), row("Cu", "0"), row("Au", "", "BDL"), row("K", "9.5"), row("K", "-10"), row("P", "-999", "LDL")];
  const m = longElementCells(rows, cols, symOf);
  assert.deepEqual(cellsOf(m, "Au"), ["0.005", "<0.01", "BDL"]);
  assert.deepEqual(cellsOf(m, "Cu"), ["100", "0"], "gold's small reading is not copper's");
  assert.equal(columnDetectionLimit(cellsOf(m, "Au")), 0.01);
  assert.equal(columnDetectionLimit(cellsOf(m, "Cu")), null, "no limit is made up");
  assert.equal(readAssayCell("-10", "bdl", columnPositiveMax(m.get("K"), "value")).qualifier, ">", "K -10 beside 9.5 % is over 10 %");
  assert.deepEqual(cellsOf(m, "P"), ["-999"], "a no-data code is not a limit, whatever the flag");
});

test("#5373 a blank value flagged below detection is read as BDL", () => {
  const rows = [row("Au", "", "LDL"), row("Au", "-999")];
  const { cells } = pickLongCells(rows, cols, () => "s|Au");
  assert.deepEqual([...cells.values()], ["BDL"]);
});

test("#5373 a '<x' written as a negative code is a result when the element reports more than x, as the pivot reads it", () => {
  const rows = [row("P", "-100"), row("P", "150")];
  assert.deepEqual([...pickLongCells(rows, cols, () => "s|P", "bdl", () => 300).cells.values()], ["-100"]);
});

test("#5373 the pivot keeps a '<LOD' / BDL cell for the import to read", () => {
  const headers = ["hole_id", "from", "to", "element", "value", "flag"];
  const r = (from, element, value, flag = "") => ({ hole_id: "SYN-1", from, to: from + 1, element, value, flag });
  const p = pivotLongAssays([r(0, "Au", "<0.01"), r(1, "Au", "BDL"), r(2, "Au", "<LOD"), r(2, "Au", "-999"), r(3, "Au", "", "LDL"), r(4, "Au", "BDL"), r(4, "Au", "3"), r(5, "Au", "")], headers);
  assert.deepEqual(p.rows.map((x) => x.Au_ppm), ["<0.01", "BDL", "<LOD", "BDL", 3, undefined]);
});

test("#5373 the dialog reads a hand-mapped long file's limits by element", () => {
  const geochem = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.ok(geochem.includes("longColumns = longElementCells(picked, pickCols, symOf)"));
  assert.ok(geochem.includes("columnPositiveMax(...columnOf(header))"));
  assert.ok(geochem.includes("columnDetectionLimit(col.map((r) => r[key]))"));
  assert.ok(geochem.includes("for (const r of col) { const x = parseAssayValue(r[key]);"), "the zero's limit too");
});
