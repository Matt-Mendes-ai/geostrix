// TASKS.csv #5146 (audit 40, GS-483) — a row that already held a qualifier on the equivalent's symbol ('<' on a CuEq imported with the assays) kept it after the equivalent was recalculated
// from prices and recoveries, so the new CuEq 19.58 read as below detection and a cut-off of 1 found no intercept. The recalculation owns the symbol: the old flag is dropped and
// only the one derived from the metals is set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withMetalEquivalent, computeBestIntercepts } from "../src/lib/geochem.js";

const units = { Cu: "ppm", Au: "ppm", CuEq: "ppm" };
const metals = [{ symbol: "Cu", unit: "ppm", price: 4, recovery: 1 }, { symbol: "Au", unit: "ppm", price: 1500, recovery: 1 }];
const rows = (extra = {}) => [{ hole_id: "H1", from: 0, to: 2, values: { Cu: 5, Au: 1, CuEq: 0.001 }, qualifiers: { CuEq: "<", ...extra } }];

test("an old '<' on the equivalent's symbol does not survive the recalculation", () => {
  const { rows: out, symbol } = withMetalEquivalent(rows(), metals, units);
  assert.equal(symbol, "CuEq");
  assert.ok(out[0].values.CuEq > 1, `recalculated ${out[0].values.CuEq}`);
  assert.equal(out[0].qualifiers?.CuEq, undefined, "no stale flag");
});
test("an old '>' is dropped too, and the other elements' qualifiers are kept", () => {
  const { rows: out } = withMetalEquivalent(rows({ CuEq: ">", Au: "<" }), metals, units);
  assert.equal(out[0].qualifiers?.CuEq, undefined);
  assert.equal(out[0].qualifiers?.Au, "<", "Au's own '<' (all-below-detection is false: Cu is a result) is untouched");
});
test("a derived qualifier still applies: a '>' on a metal makes the equivalent a minimum", () => {
  const { rows: out } = withMetalEquivalent([{ hole_id: "H1", from: 0, to: 2, values: { Cu: 5, Au: 1 }, qualifiers: { Au: ">" } }], metals, units);
  assert.equal(out[0].qualifiers.CuEq, ">");
});
test("a cut-off of 1 on the recalculated equivalent finds the intercept", () => {
  const eq = withMetalEquivalent(rows(), metals, units);
  const found = computeBestIntercepts(eq.rows, eq.symbol, "ppm", eq.units, { cutoff: 1, maxInternalDilution: 2, minLength: 0 });
  assert.equal(found.length, 1);
});
