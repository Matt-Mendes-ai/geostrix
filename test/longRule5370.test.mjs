// TASKS.csv #5370 — the hand-mapped long import kept the last of two results, left an earlier row's '<' on the later value and ignored the flag column.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pickLongCells, pickNotes, pivotLongAssays } from "../src/lib/longAssays.js";
import { mergeAssayRows } from "../src/lib/geochem.js";
import { assayChanges } from "../src/lib/assayStamp.js";

const COLS = { value: "value", flag: "flag", method: "method" };
const row = (value, flag = "", method = "", s = "T1") => ({ s, value, flag, method });
const pick = (rows, mode) => { const out = pickLongCells(rows, COLS, (r) => r.s, mode); return { cells: [...out.cells.values()].map(String), report: out.report }; };

test("#5370 two results: the first is used, counted; no sign is carried from one row to another", () => {
  assert.deepEqual(pick([row("<0.01"), row("5")]).cells, ["<0.01"]);
  const two = pick([row("1"), row("2")]);
  assert.deepEqual(two.cells, ["1"]);
  assert.equal(two.report.conflicts, 1);
  assert.equal(pickNotes(two.report).filter(Boolean).length, 1);
});

test("#5370 the flag column reads as the pivot reads it", () => {
  const cases = [["0.01", "LDL", "<0.01"], ["0.01", "BDL", "<0.01"], ["<0.01", "LDL", "<0.01"], ["-0.005", "LDL", "<0.005"], ["100", "UDL", ">100"], [">100", "UDL", ">100"], ["0.5", "", "0.5"]];
  for (const [value, flag, want] of cases) {
    assert.deepEqual(pick([row(value, flag)]).cells, [want], `${value} ${flag}`);
    const pv = pivotLongAssays([{ hole_id: "SYN-1", from: 0, to: 1, analyte: "Au", value, flag }], ["hole_id", "from", "to", "analyte", "value", "flag"]);
    assert.equal(String(pv.rows[0].Au_ppm), want, `pivot: ${value} ${flag}`);
  }
});

test("#5370 over range gives way to the re-assay, a lab re-run never wins, and a result beats a code", () => {
  const over = pick([row("100", "UDL"), row("10710")]);
  assert.deepEqual([over.cells, over.report.overReplaced, over.report.conflicts], [["10710"], 1, 0]);
  const rerun = pick([row("7", "", "ICP rerun"), row("5", "", "ICP")]);
  assert.deepEqual([rerun.cells, rerun.report.reruns, rerun.report.conflicts], [["5"], 1, 0]);
  for (const code of ["BDL", "", "-999", "4000 µg/g", "NA"]) assert.deepEqual(pick([row(code), row("3")]).cells, ["3"], code);
  assert.deepEqual(pick([row("-0.5"), row("3")], "missing").cells, ["3"]);
  assert.deepEqual(pick([row("-0.5"), row("3")]).cells, ["-0.5"]); // below detection, the dialog's default: the first result
  assert.deepEqual(pick([row(""), row("-999"), row("ND")]).cells, ["ND"]); // no result: the cell that says why
  assert.deepEqual(pick([row(""), row("-999")]).cells, ["-999"]);
  assert.deepEqual(pick([row("", "LDL")]).cells, ["BDL"]); // #5373: flagged below detection with no number
});

test("#5370 importing the same file again replaces what the old import stored", () => {
  const stored = (from, id, au, q) => ({ hole_id: "SYN-1", from, to: from + 1, sample_id: id, values: { Au: au }, ...(q ? { qualifiers: { Au: q } } : {}), source: "assay" });
  const old = [stored(0, "T100", 5, "<"), stored(1, "T101", 2), stored(2, "T102", 0.01), stored(3, "T103", 100)];
  const fresh = [stored(0, "T100", 5), stored(1, "T101", 1), stored(2, "T102", 0.005, "<"), stored(3, "T103", 100, ">")];
  const merged = mergeAssayRows(old, fresh);
  assert.equal(merged.rows.length, 4);
  assert.deepEqual(merged.rows.map((r) => [r.values.Au, r.qualifiers?.Au || ""]), [[5, ""], [1, ""], [0.005, "<"], [100, ">"]]);
});

test("#5370 the change report compares each sample with itself on a shared interval", () => {
  const s = (id, au) => ({ hole_id: "SYN-1", from: 0, to: 1, sample_id: id, values: { Au: au }, source: "assay" });
  const before = [s("T100", 1), s("T101", 9)];
  assert.equal(assayChanges(before, [s("T100", 1), s("T101", 9)]).valuesChanged, 0);
  assert.equal(assayChanges(before, [s("T100", 1), s("T101", 8)]).valuesChanged, 1);
  assert.equal(assayChanges([s("T100", 1)], [s("T100", 1), s("T101", 9)]).valuesChanged, 0); // the added sample is compared with none
  assert.equal(assayChanges([s("T100", 1)], [s("R100", 2)]).valuesChanged, 1); // one sample each side: the same one, renamed
});

test("#5370 the dialog's route uses the rule, and has a flag column to choose", () => {
  const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const geochem = read("src/modules/GeochemModule.jsx");
  assert.match(geochem, /pickCols = \{ value: mapping\.value, flag: mapping\.flag \?\? named\?\.flag, method: mapping\.method \|\| named\?\.method \}/);
  assert.match(geochem, /pickLongCells\(picked, pickCols, .*negativeMode,/);
  assert.match(geochem, /flag: detectLongAssay\(headers\)\?\.flag \|\| ""/);
  assert.match(read("src/components/AssayImportModal.jsx"), /setMapping\("flag", e\.target\.value\)/);
});
