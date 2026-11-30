// TASKS.csv #4246 (Kendal review) — a column of numbers with 'NULL' text in 60 of 195 cells became 136 one-sample classes on a map layer (31 % of its filled cells were
// not numbers). The null words of #4163 are no value. Synthetic features only.
import test from "node:test";
import assert from "node:assert/strict";
import { isNumericField, graduatedStyle, graduatedClassKey } from "../src/lib/mapGraduated.js";
import { autoCategories, featureCategoryValue } from "../src/lib/mapLayers.js";
import { isNoValue } from "../src/lib/nullText.js";

const feat = (v) => ({ attributes: { w: v, flag: v === "NULL" ? "NULL" : v % 2 } });
const features = [
  ...Array.from({ length: 135 }, (_, i) => feat(2198.8 + i * 0.1380597014925373)), // 17-digit floats, as the workbook holds them
  ...Array.from({ length: 60 }, () => feat("NULL")),
];

test("'NULL' cells do not make a numeric column a text one, and are the (no value) class of its graduated legend", () => {
  assert.ok(isNumericField(features, "w"));
  const st = graduatedStyle(features, "w");
  assert.ok(st && st.styleBreaks.length > 0);
  const none = st.categories.find((c) => c.value === null);
  assert.equal(none.label, "(no value)"); assert.equal(none.count, 60);
  assert.equal(graduatedClassKey("NULL", st.styleBreaks), null);
  assert.ok(st.categories.length <= 8, "a handful of classes, not one per sample");
});

test("a column that really is text stays categorical, and the null words are its no-value class", () => {
  const words = [...Array.from({ length: 20 }, (_, i) => ({ attributes: { l: ["Vm", "Pf", "Vi"][i % 3] } })), { attributes: { l: "NULL" } }, { attributes: { l: "n/a" } }, { attributes: { l: "" } }, { attributes: { l: "none" } }];
  assert.ok(!isNumericField(words, "l"));
  const cats = autoCategories(words, "l", () => "#000000");
  assert.deepEqual(cats.map((c) => [c.value, c.count]), [["Vm", 7], ["Pf", 7], ["Vi", 6], [null, 3], ["none", 1]]);
  assert.equal(featureCategoryValue({ attributes: { l: "NA" } }, "l"), null);
  assert.equal(featureCategoryValue({ attributes: { l: "none" } }, "l"), "none", "'none' is a class of an alteration field");
  assert.ok(isNoValue(" null ") && isNoValue("-") && !isNoValue("0") && !isNoValue("none"));
});
