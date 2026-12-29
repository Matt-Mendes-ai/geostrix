// TASKS.csv #6038 — the second method column, or the over-limit column, of an oxide was read as per cent of the ELEMENT: SiO2 51 % became 109.1 in a project that
// stores SiO2, and stayed 51 % Si in one that stores Si (23.8). Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickElementColumns, convertUnit, importStoreUnit } from "../src/lib/geochem.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.05, `${msg ?? ""} ${a} is not ${b}`);
const pick = (headers, rows, symbol) => pickElementColumns(headers, rows).find((e) => e.symbol === symbol);
// six samples by one method, three by another
const two = Array.from({ length: 9 }, (_, i) => (i < 6 ? { SiO2_XRF_pct: String(48 + i), SiO2_ICP_pct: "" } : { SiO2_XRF_pct: "", SiO2_ICP_pct: "51" }));

test("a second oxide column carries its oxide, in a project that stores the oxide, the element, or neither yet", () => {
  const e = pick(["SiO2_XRF_pct", "SiO2_ICP_pct"], two, "Si"), mc = e.methodCols[0];
  assert.deepEqual([mc.header, mc.unit, e.join], ["SiO2_ICP_pct", "% SiO2", true]);
  near(convertUnit(51, mc.unit, "% SiO2"), 51, "stores SiO2"); near(convertUnit(51, mc.unit, "%"), 23.84, "stores Si");
  near(convertUnit(51, mc.unit, importStoreUnit(e)), 51, "new, kept as the oxide"); near(convertUnit(51, mc.unit, importStoreUnit({ ...e, keepOxide: false })), 23.84, "new, stored as the element");
});
test("the over-limit column of an oxide does too, in its own per cent or ppm", () => {
  const rows = [...Array.from({ length: 8 }, (_, i) => ({ Ta2O5_ppm: String(100 + i), Ta2O5_pct: "" })), ...[1.2, 1.5].map((v) => ({ Ta2O5_ppm: "1000", Ta2O5_pct: String(v) }))];
  const e = pick(["Ta2O5_ppm", "Ta2O5_pct"], rows, "Ta");
  assert.deepEqual([e.overLimit.header, e.overLimit.unit, importStoreUnit(e)], ["Ta2O5_pct", "% Ta2O5", "ppm Ta2O5"]);
  near(convertUnit(1.2, e.overLimit.unit, importStoreUnit(e)), 12000);
});
test("an oxide beside its element: each in its own", () => {
  const rows = Array.from({ length: 9 }, (_, i) => (i < 6 ? { Fe_pct: String(30 + i), Fe2O3_pct: "" } : { Fe_pct: "", Fe2O3_pct: "50" }));
  const e = pick(["Fe_pct", "Fe2O3_pct"], rows, "Fe");
  assert.deepEqual([e.unit, e.methodCols[0].unit], ["%", "% Fe2O3"]); near(convertUnit(50, e.methodCols[0].unit, importStoreUnit(e)), 34.97);
});
test("columns that are no oxide keep their unit, and a thousandfold clash is still said between oxide columns", () => {
  const cu = pick(["Cu_ppm", "Cu_pct"], [...Array.from({ length: 8 }, (_, i) => ({ Cu_ppm: String(500 + i), Cu_pct: "" })), { Cu_ppm: "10000", Cu_pct: "1.4" }], "Cu");
  assert.deepEqual([cu.overLimit.unit, convertUnit(1.4, cu.overLimit.unit, importStoreUnit(cu))], ["%", 14000]);
  const far = two.map((r) => (r.SiO2_ICP_pct ? { ...r, SiO2_ICP_pct: "0.05" } : r));
  assert.equal(pick(["SiO2_XRF_pct", "SiO2_ICP_pct"], far, "Si").methodCols[0].rangeClash, true);
  assert.equal(pick(["SiO2_XRF_pct", "SiO2_ICP_pct"], two, "Si").methodCols[0].rangeClash, undefined);
});
test("both imports turn those columns into the unit the element is stored in, not the bare per cent", () => {
  const g = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(g, /convertUnit\([^\n]*existingUnit\[e\.symbol\] \|\| e\.unit\)/);
  assert.equal(g.match(/convertUnit\((og, ol\.unit|c2\.value, mc\.unit|c3\.value, mc\.unit), existingUnit\[e\.symbol\] \|\| importStoreUnit\(e\)\)/g).length, 4);
});
