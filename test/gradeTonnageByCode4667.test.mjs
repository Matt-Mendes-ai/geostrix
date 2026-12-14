// TASKS.csv #4667 — a density by code with no default density: the rows count the blocks that have one (#3270), so the table and CSV show
// their tonnes, the others are counted under No density, and the stamp says the same. Before: no Tonnes column over rows cut to those blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gradeTonnageTable, gradeTonnageRows, tonnesShown } from "../src/lib/gradeTonnage.js";

const cell = (value, code) => ({ value, code, x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 10 });
const cells = [cell(1, "A"), cell(2, "A"), cell(3, null), cell(4, "B"), cell(5, null)];
const by = (d) => (c) => d[c.code] ?? null;

test("#4667 some blocks with a code density and no default: tonnes are shown, for those blocks", () => {
  const densityOf = by({ A: 2, B: 3 });
  assert.equal(tonnesShown(cells, { densityOf }), true);
  const rows = gradeTonnageTable(cells, { cutoffs: [0, 4.5], densityOf });
  assert.deepEqual([rows[0].blocks, rows[0].noDensityBlocks, rows[0].volumeM3, rows[0].tonnes], [3, 2, 3000, 7000]);
  const csv = gradeTonnageRows(rows, { vname: "au", density: "by code" });
  assert.deepEqual([csv[0].tonnes, csv[0].blocks_no_density, csv[0].volume_only_no_density], [7000, 2, "no"]);
  assert.deepEqual([csv[1].tonnes, csv[1].blocks, csv[1].volume_only_no_density], ["", 1, "yes"]); // #4629: nothing dense above 4.5
});

test("#4667 no density at all is volumes only; a default density is tonnes", () => {
  assert.equal(tonnesShown(cells, { densityOf: by({}) }), false);
  assert.equal(tonnesShown(cells, {}), false);
  assert.equal(tonnesShown(cells, { density: 2.7 }), true);
  assert.equal(tonnesShown(cells, { density: 2.7, densityOf: by({}) }), true);
});

test("#4667 the dialog's table, CSV header and note follow the same answer", () => {
  const m = readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8");
  assert.match(m, /const tonnesOn = !!byModel \|\| tonnesShown\(cellsUsed, \{ density: rho, densityOf: byCode\?\.of \}\);/);
  assert.match(m, /\.\.\.\(tonnesOn && anyVolumeOnly \? \["volume_only_no_density = yes/);
  assert.match(m, /\{untypedCodes\.length > 0 && tonnesOn && /);
});
