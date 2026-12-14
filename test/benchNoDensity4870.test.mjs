// TASKS.csv #4870 (audit 24, GS-223) — the bench CSV dropped blocks_no_density and volume_no_density_m3 the dialog shows: two unit blocks on one
// bench, one with a density, read '1 block, 1 m³ left out' on screen and nothing in the file. Since #4629 the bench rows go through the main
// table's row mapper; this pins the audit's case, a fractional count (a block split across two benches) and the visible row against the CSV.
import test from "node:test";
import assert from "node:assert/strict";
import { gradeTonnageByBench, gradeTonnageRows } from "../src/lib/gradeTonnage.js";

const dens = (c) => (c.x < 1 ? 2 : null);
const toCsv = (rows) => gradeTonnageRows(rows.map((r) => ({ ...r, cutoff: 0 })), { vname: "Cu_pct", density: "per block", metal: { unit: "t", factor: 0.01 }, columns: [{ key: "metal_t", label: "Cu (t)", factor: 1 }] });

test("two unit blocks on one bench, one with a density: the CSV row says 1 block and 1 m³ left out, as the dialog does", () => {
  const cells = [{ x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1 }, { x: 1.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1 }];
  const rows = gradeTonnageByBench(cells, { cutoff: 0, benchH: 1, datum: 0, densityOf: dens, unit: "%" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].noDensityBlocks, 1);
  const [csv] = toCsv(rows);
  assert.equal(csv.blocks, rows[0].blocks);
  assert.equal(csv.blocks_no_density, 1);
  assert.equal(csv.volume_no_density_m3, 1);
  assert.equal(csv.tonnes, 2);
});

test("a block with no density split across two benches: half a block left out on each, kept fractional", () => {
  const cells = [{ x: 0.5, y: 0.5, z: 1, dx: 1, dy: 1, dz: 2, value: 1 }, { x: 1.5, y: 0.5, z: 1, dx: 1, dy: 1, dz: 2, value: 1 }];
  const rows = gradeTonnageByBench(cells, { cutoff: 0, benchH: 1, datum: 0, densityOf: dens, unit: "%" });
  assert.equal(rows.length, 2);
  for (const csv of toCsv(rows)) { assert.equal(csv.blocks_no_density, 0.5); assert.equal(csv.blocks, 0.5); }
});
