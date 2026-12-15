// TASKS.csv #5006 (Codex audit 33, GS-353) — the structure-table number reader removed every degree mark, so a dip of 3°5 (3 degrees 5 minutes)
// joined into 35 with no word. A degree mark is read only at the end of a number; anything else in the middle is unreadable (counted, never
// guessed). Synthetic rows.
import test from "node:test";
import assert from "node:assert/strict";
import { parseStructureRows } from "../src/lib/mapStructures.js";

const cols = { x: "x", y: "y", dip: "dip", dipDir: "dd" };
const one = (dip, dd = "120", x = "500100") => parseStructureRows([{ x, y: "6100100", dip, dd }], cols);

test("3°5 and 3°05 are not read as 35 or 305; 35° and 35 deg still are 35", () => {
  for (const d of ["3°5", "3°05", "3º5"]) { const r = one(d); assert.equal(r.rows.length, 0, d); assert.equal(r.skipWhy.badDip, 1, d); }
  for (const d of ["35°", "35 °", "35 deg", "35 degrees", "dip 35°", "35"]) assert.equal(one(d).rows[0]?.dip, 35, d);
  assert.equal(one("40", "12°0").rows.length, 0); // a bearing of 12°0 is not 120
  assert.equal(one("40", "120°").rows[0].dipDir, 120);
});

test("a coordinate with a degree mark inside it is not joined into another number", () => {
  assert.equal(one("40", "120", "50°0100").skipWhy.noXY, 1);
});
