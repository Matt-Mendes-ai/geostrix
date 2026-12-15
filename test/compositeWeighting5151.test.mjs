// TASKS.csv #5151 (audit 40, GS-488) — one weighting label described a composite's secondary grades wrongly: with density weighting on, a window where Au (the primary) had no density took the length
// weighting while Cu, beside it, took length x density (9.2222, not the arithmetic 8.3333), and the CSV's one `grade_weighting` column and the stamp spoke for Au alone. Each element's weighting is
// reported (a column per other element; the stamp names each element's), the fallback to length said as the interval table says it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compositeSet, compositeSetCsvRows, weightingStampLine } from "../src/lib/compositeSet.js";

const units = { Au: "ppm", Cu: "ppm" };
const assays = [
  { hole_id: "H1", from: 0, to: 1, values: { Au: 4, Cu: 1 } },
  { hole_id: "H1", from: 1, to: 2, values: { Cu: 8 } },
  { hole_id: "H1", from: 2, to: 3, values: { Cu: 16 } },
];
const rho = { "0": null, "1": 2, "2": 4 };
const densityAt = (h, from) => rho[String(Math.floor(from + 1e-9))] ?? null;
const opts = { length: 3, minCoverage: 0.3, densityAt };
const base = (set) => set.map(() => ({}));
const sig6 = (v) => String(+Number(v).toPrecision(6));

test("Au (length: no density on its metre) with Cu (length x density): each element's own weighting is carried, and Cu reads 9.2222", () => {
  const set = compositeSet(assays, ["Au", "Cu"], units, opts);
  assert.equal(set.length, 1);
  assert.equal(set[0].values.Au.weighting, "length");
  assert.equal(set[0].values.Cu.weighting, "density");
  assert.ok(Math.abs(set[0].values.Cu.grade - 9.2222) < 1e-3);
  const csv = compositeSetCsvRows(set, ["Au", "Cu"], units, { base: base(set), sig6 })[0];
  assert.equal(csv.grade_weighting, "length", "the primary's, as before");
  assert.equal(csv.weighting_Cu, "length x density", "and the secondary's, which differs");
});

test("reversed (Cu primary): the row's label is length x density and Au's own column says length, with the fallback named", () => {
  const set = compositeSet(assays, ["Cu", "Au"], units, opts);
  const csv = compositeSetCsvRows(set, ["Cu", "Au"], units, { base: base(set), sig6 })[0];
  assert.equal(csv.grade_weighting, "length x density");
  assert.equal(csv.weighting_Au, "length (no density here)");
});

test("without density weighting nothing changes: one label, and a plain 'length' per element", () => {
  const set = compositeSet(assays, ["Au", "Cu"], units, { length: 3, minCoverage: 0.3 });
  const csv = compositeSetCsvRows(set, ["Au", "Cu"], units, { base: base(set), sig6 })[0];
  assert.equal(csv.grade_weighting, "length");
  assert.equal(csv.weighting_Cu, "length");
  assert.equal(weightingStampLine(set, ["Au", "Cu"]), null, "no density asked: nothing to add to the stamp");
});

test("the stamp names each element's weighting when density was asked for", () => {
  const set = compositeSet(assays, ["Au", "Cu"], units, opts);
  const line = weightingStampLine(set, ["Au", "Cu"]);
  assert.match(line, /Au: length \(no density where it was sampled\)/);
  assert.match(line, /Cu: length x density/);
});

test("the dialog's stamp and the kept layer's notes carry the per-element line", async () => {
  const { readFileSync } = await import("node:fs");
  const m = readFileSync(new URL("../src/components/CompositingModal.jsx", import.meta.url), "utf8");
  assert.equal((m.match(/weightingStampLine\(results, syms\)/g) || []).length, 4, "the stamp (twice) and the notes (twice)");
  assert.match(m, /`Weighting by element: \$\{weightingStampLine\(results, syms\)\}`/);
});
