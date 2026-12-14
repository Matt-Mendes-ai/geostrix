// TASKS.csv #4915 — "Mark them as over the limit ('>')" marks exactly the results the line above it counts: not the pXRF or totals-excluded rows
// that are in the store beside them, and never one below detection.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileCeiling, markCeiling, labAssays, excludeQAQC } from "../src/lib/qaqc.js";

const units = { Cu: "ppm" };
const row = (i, cu, extra = {}) => ({ hole_id: "A", from: i, to: i + 1, values: { Cu: cu }, ...extra });
const store = [
  ...[0, 1, 2, 3, 4].map((i) => row(i, 10)),
  row(5, 9),
  row(6, 10, { source: "pXRF" }),
  row(7, 10, { excluded: "total" }),
  row(8, 10, { qualifiers: { Cu: ">" } }),
];

test("the marked rows are the counted rows", () => {
  const shown = excludeQAQC(labAssays(store));
  const c = fileCeiling(shown, "Cu", "ppm", units);
  assert.equal(c.n, 5);
  const m = markCeiling(store, "Cu", c.ceiling, "ppm", units, shown);
  assert.equal(m.n, c.n);
  assert.ok(m.rows.slice(0, 5).every((r) => r.qualifiers.Cu === ">"));
  for (let i = 5; i < store.length; i++) assert.equal(m.rows[i], store[i], `row ${i} is left as it was`);
});

test("a below-detection result is never marked '>', whatever rows are asked for", () => {
  const m = markCeiling([row(0, 10, { bdl: ["Cu"] }), row(1, 10)], "Cu", 10, "ppm", units);
  assert.equal(m.n, 1);
  assert.equal(m.rows[0].qualifiers, undefined);
});

test("Grade statistics marks the rows it counted", () => {
  const gs = readFileSync(new URL("../src/components/GradeStatistics.jsx", import.meta.url), "utf8");
  assert.match(gs, /markCeiling\(surface \? store\.surfaceSamples : store\.assays, symbol, ceil\.ceiling, ceilUnit, [^;]*, surface \? surfaceSamples : statsAssays\)/);
});
