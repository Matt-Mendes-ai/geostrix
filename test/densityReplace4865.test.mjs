// TASKS.csv #4865 (audit 24, GS-218) — 'Keep this density with the block model' left a block's OLD density where the new source gave none: two
// blocks kept at 3 t/m³, then a density model giving 2 and nothing (no default) saved [2, 3]; Grade-tonnage left the second block out of the
// tonnes while its CSV still carried 3, and the saved note named only the new source. Keeping now REPLACES: a block the new source does not
// cover has no density, and the note counts them. Synthetic blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { keptDensities } from "../src/lib/densityFromModel.js";
import { blockModelRows } from "../src/lib/blockModelExport.js";

const blocks = () => [{ x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1, density: 3 }, { x: 1.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1, density: 3 }];
const of = (c) => (c.x < 1 ? 2 : null);

test("a second keep replaces: the uncovered block loses its old density, and the count says so", () => {
  const r = keptDensities(blocks(), { of, fallback: null });
  assert.deepEqual(r.cells.map((c) => c.density ?? null), [2, null]);
  assert.equal("density" in r.cells[1], false);
  assert.equal(r.kept, 1);
  assert.equal(r.none, 1);
});

test("the default fills an uncovered block; a known density of the source wins over it", () => {
  const r = keptDensities(blocks(), { of, fallback: 2.7 });
  assert.deepEqual(r.cells.map((c) => c.density), [2, 2.7]);
  assert.equal(r.none, 0);
  const one = keptDensities(blocks(), { of: null, fallback: 2.5 });
  assert.deepEqual(one.cells.map((c) => c.density), [2.5, 2.5]);
});

test("nothing is kept for an out-of-range or non-numeric density; the other block fields are untouched", () => {
  const r = keptDensities(blocks(), { of: (c) => (c.x < 1 ? 0 : NaN), fallback: null });
  assert.deepEqual(r.cells.map((c) => c.density ?? null), [null, null]);
  assert.deepEqual(r.cells.map((c) => c.value), [1, 1]);
});

test("the exported DENSITY column after the second keep: blank for the uncovered block, not its old 3", () => {
  const model = { name: "Cu", params: { element: "Cu", unit: "%" }, cells: keptDensities(blocks(), { of, fallback: null }).cells };
  const rows = blockModelRows(model);
  assert.equal(rows[0].DENSITY, 2);
  assert.equal(rows[1].DENSITY, undefined);
});
