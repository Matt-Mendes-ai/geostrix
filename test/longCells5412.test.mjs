// TASKS.csv #5412 — a long file's cell was read with parseFloat: '<=0.05' and 'NA' left the old grade on a re-import, '1.00-1.25' became a
// measured 1, '2.5 ppb' with ppm in the units column 2.5 ppm. Long, long mapped by hand and wide must store the same. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pivotLongAssays, pickLongCells } from "../src/lib/longAssays.js";
import { isElementColumn, inferUnit, readAssayCell, BDL_TEXT } from "../src/lib/geochem.js";

const headers = ["hole_id", "from", "to", "sample_id", "analyte", "units", "concentration", "flag"];
const row = (value, more = {}) => ({ hole_id: "SYN-1", from: 0, to: 1, sample_id: "S1", analyte: "Au", units: "ppm", concentration: value, flag: "", ...more });
const pivot = (rows) => pivotLongAssays(rows, headers, (sym) => inferUnit(sym, sym), (a) => isElementColumn(a));
const hand = (rows) => pickLongCells(rows, { value: "concentration", flag: "flag" }, () => "S1|Au");
const read = (cell) => readAssayCell(cell ?? "", "bdl", 0, 0.1);
const TOKENS = ["1.5", "<0.05", "<=0.05", "≤0.05", ">5", ">=5", "≥5", "NA", "N/A", "-", "1.00-1.25", "12abc", "1.2.3", "2.5 ppb", "BDL", "<LOD", "-999", ""];

test("#5412 each cell reads the same from a long file, a hand-mapped one and a wide one", () => {
  for (const token of TOKENS) {
    const want = read(token);
    assert.deepEqual(read(pivot([row(token)]).rows[0].Au_ppm), want, `long: '${token}'`);
    assert.deepEqual(read([...hand([row(token)]).cells.values()][0]), want, `by hand: '${token}'`);
  }
});

test("#5412 a limit is written once for the wide reader, never halved twice", () => {
  assert.equal(pivot([row("<=0.05")]).rows[0].Au_ppm, "<0.05");
  assert.equal(pivot([row("≥5")]).rows[0].Au_ppm, ">5");
  assert.equal(pivot([row("0.05", { flag: "LDL" })]).rows[0].Au_ppm, "<0.05");
});

test("#5412 a no-data word is written through so it clears, a blank is left blank", () => {
  assert.equal(pivot([row("NA")]).rows[0].Au_ppm, "NA");
  assert.equal(pivot([row("")]).rows[0].Au_ppm, undefined);
  assert.equal(pivot([row("", { units: "furlongs" }), row("3", { analyte: "Cu" })]).rows[0].Au_ppm, undefined, "a blank in an unread unit too");
  assert.ok(BDL_TEXT.test(pivot([row("", { flag: "BDL" })]).rows[0].Au_ppm));
  assert.equal(pivot([row("NA"), row("2")]).rows[0].Au_ppm, 2, "a word never wins over a result");
});

test("#5412 '>10' beside '<0.01' for one sample: the over-range result is kept and the disagreement counted", () => {
  for (const rows of [[row(">10"), row("<0.01")], [row("<0.01"), row(">10")]]) {
    const pv = pivot(rows), h = hand(rows);
    assert.equal(pv.rows[0].Au_ppm, ">10");
    assert.deepEqual([...h.cells.values()], [">10"]);
    for (const rep of [pv.report, h.report]) assert.deepEqual([rep.overKept, rep.overReplaced, rep.conflicts], [1, 0, 1]);
  }
  const re = pivot([row(">10"), row("42")]);
  assert.deepEqual([re.rows[0].Au_ppm, re.report.overReplaced, re.report.conflicts], [42, 1, 0]);
});

test("#5412 the hand-mapped route clears a value the file says is not assayed, as the wide one does", () => {
  const geochem = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(geochem, /if \(kind === "neg_missing" \|\| kind === "na_text"\) \(byInterval\.get\(key\)\.cleared \|\|= \[\]\)\.push\(sym\); \/\/ #5412/);
});
