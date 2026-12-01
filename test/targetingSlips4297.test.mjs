// TASKS.csv #4297 (the remainder of #4287, Kendal review): the Evidence overlay's occurrences open on the project's lead commodity, not the first element; the Area list does not offer a
// field of whole dates; the Add evidence list says how long each part is and lists the lead commodity's grades first; a shell's thin-data notice counts one-hole blocks as the planned-hole
// check does. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { occurrenceSymbol } from "../src/lib/evidenceSources.js";
import { collarAttrChoices } from "../src/lib/holeFilter.js";
import { voxelShell } from "../src/lib/voxelShell.js";
import { unitSupport } from "../src/lib/unitSupport.js";
import { oneHoleBlock } from "../src/lib/modelSupport.js";
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("(9) the occurrence element: a grade card's, else the lead commodity when offered, else the current one", () => {
  const list = [{ symbol: "Au" }, { symbol: "Ag" }, { symbol: "Cu" }, { symbol: "Mo" }];
  assert.equal(occurrenceSymbol([], list, "Au", "Cu"), "Cu", "a copper project does not open on gold");
  assert.equal(occurrenceSymbol([{ kind: "grade", ref: "Mo" }], list, "Au", "Cu"), "Mo", "a grade card still comes first");
  assert.equal(occurrenceSymbol([], list, "Ag", "Zn"), "Ag", "a lead the list lacks: the current element");
  assert.equal(occurrenceSymbol([], list, "Zn", null), "Au", "no lead: the list's first, as before");
});

test("(9) the Area list's 'Holes where…' does not offer a field of whole dates; its year field stays", () => {
  const collars = ["2024-09-05", "2024-09-11", "2023-07-02", "2023-07-20"].map((d, i) => ({ hole_id: `H${i}`, attrs: { date_collared: d, "date_collared year": d.slice(0, 4), type: i % 2 ? "DD" : "RC", note: i < 2 ? "2024-09-05" : "see log" } }));
  assert.deepEqual(collarAttrChoices(collars).map((c) => c.key), ["date_collared year", "type", "note"], "mixed values (a note that is sometimes a date) stay");
});

test("(10) a shell's one-hole share counts the blocks one hole carries 95 % of, as the planned-hole check does", () => {
  const cells = [];
  for (let k = 0; k < 6; k++) for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) cells.push({ x: 5 + i * 10, y: 5 + j * 10, z: 5 + k * 10, dx: 10, dy: 10, dz: 10, value: 1, nHoles: 3, holeShare: i < 3 ? 0.97 : 0.5 });
  const r = voxelShell({ cells }, { lo: 0.5 });
  assert.equal(r.support.cellsEstimated, 216);
  assert.equal(r.support.singleHoleCells, 108, "the half of the blocks one hole carries (nHoles is 3 on all of them)");
  assert.ok(oneHoleBlock(cells[0]) && !oneHoleBlock(cells[3]));
  assert.equal(unitSupport(r.support).oneHoleShare, 0.5);
  const only = voxelShell({ cells: cells.map((c) => ({ ...c, nHoles: 1, holeShare: undefined })) }, { lo: 0.5 });
  assert.equal(only.support.singleHoleCells, 216, "an nHoles of 1 still counts");
});

test("(10) wiring: the lead-first grades, the group counts and the lead default are in the pane", () => {
  const p = read("src/components/EvidenceOverlayPane.jsx");
  assert.match(p, /const gradeEls = lead \? \[\.\.\.labElements\]\.sort/);
  assert.match(p, /gradeEls\.forEach\(\(e\) => out\.push\(\{ key: `grade:/);
  assert.match(p, /gradeEls\.forEach\(\(e\) => out\.push\(\{ key: `gtpick:/);
  assert.match(p, /label=\{`\$\{tr\(g\)\} \(\$\{list\.length\}\)`/);
  assert.match(read("src/lib/voxelShell.js"), /oneHoleBlock\(c\)/);
});
