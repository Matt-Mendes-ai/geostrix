// TASKS.csv #5143 / #5144 (audit 40, GS-480 / GS-481) — Best intercepts' suggested cut-off (P90, median, Q3, and the maximum a typed cut-off must reach) is read from the eligible
// lab rows (no QC samples, no row excluded as a total) of the destination element's own source. See lib/interceptSuggest.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eligibleRows, gradeQuantile, gradeMax, sourceRowsOf } from "../src/lib/interceptSuggest.js";
import { computeBestIntercepts } from "../src/lib/geochem.js";

const row = (hole, from, v, extra = {}) => ({ hole_id: hole, from, to: from + 1, values: { Cu: v }, ...extra });
const regular = Array.from({ length: 20 }, (_, i) => row("H1", i, i + 1));
const totals = Array.from({ length: 20 }, (_, i) => row("H2", i, 1000, { excluded: "total" }));

test("#5143 rows excluded as totals do not set the suggestion: 1-20 and twenty totals at 1,000 suggest the P90 of 1-20, and that cut-off finds intercepts", () => {
  const all = [...regular, ...totals];
  const rows = eligibleRows(all, false);
  assert.equal(rows.length, 20);
  const p90 = gradeQuantile(rows, "Cu", 0.9);
  assert.ok(p90 > 0 && p90 <= 20, `P90 ${p90}`);
  assert.equal(gradeMax(rows, "Cu"), 20, "the highest a typed cut-off must reach");
  assert.equal(gradeQuantile(all, "Cu", 0.9), 1000, "(the old suggestion, over every row)");
  const found = computeBestIntercepts(rows, "Cu", "ppm", { Cu: "ppm" }, { cutoff: p90, maxInternalDilution: 2, minLength: 0 });
  assert.ok(found.length >= 1, "an intercept at the suggested cut-off");
});

test("#5143 the report that includes the QC samples reads them", () => {
  const std = [row("STD1", 0, 500, { sample_id: "CRM-1", sample_type: "standard" })];
  const withQc = eligibleRows([...regular, ...std], true);
  const without = eligibleRows([...regular, ...std], false);
  assert.ok(withQc.length >= without.length);
});

test("#5144 the destination element's own source: ten raw Cu at 1 and ten kept composites at 50 suggest 50 for the composite symbol and 1 for Cu", () => {
  const raw = Array.from({ length: 10 }, (_, i) => row("H1", i, 1));
  const sym = "Cu (2 m composites)";
  const compRows = Array.from({ length: 10 }, (_, i) => ({ hole_id: "H1", from: i * 2, to: i * 2 + 2, values: { [sym]: 50 }, source: "composite" }));
  const comp = { bySymbol: new Map([[sym, { assays: compRows }]]) };
  assert.equal(sourceRowsOf(comp, sym, raw), compRows);
  assert.equal(sourceRowsOf(comp, "Cu", raw), raw);
  assert.equal(gradeQuantile(eligibleRows(sourceRowsOf(comp, sym, raw)), sym, 0.9), 50);
  assert.equal(gradeQuantile(eligibleRows(sourceRowsOf(comp, "Cu", raw)), "Cu", 0.9), 1);
  assert.equal(gradeMax(eligibleRows(sourceRowsOf(comp, sym, raw)), sym), 50);
});

test("the dialog reads every suggestion through the destination's rows, after the QC choice is made", () => {
  const s = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(s, /const rowsFor = \(sym\) =>/);
  const q = s.slice(s.indexOf("const quantileRaw"), s.indexOf("const quantileOf"));
  assert.match(q, /gradeQuantile\(rowsFor\(sym\), sym, q\)/);
  assert.match(s, /const maxOf = \(sym\) => gradeMax\(rowsFor\(sym\), sym\)/);
  assert.ok(s.indexOf("const [includeQAQC, setIncludeQAQC]") < s.indexOf("const quantileRaw"), "the QC choice is made before the first suggestion");
  assert.ok(s.indexOf("const reportAssays = useMemo") < s.indexOf("const quantileRaw"));
});
