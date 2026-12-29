// TASKS.csv #6042 — in Arabic a percent sign went to the wrong side of a number after an Arabic word ("%84") and of a name ("%Mt%, PY"), and a pair typed in a text box turned
// round ("122.98 ,31.6-"). lib/ltrNumbers.js marks the first two on the page; the boxes are left to right once something is typed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ltrNumbers, markRun } from "../src/lib/ltrNumbers.js";
import { noMarks } from "../src/lib/pageText.js";

const L = "\u2066", E = "\u2069";
test("a percentage in an Arabic sentence is one run, whole", () => {
  for (const s of ["84%", "84 %", "0.5 ‰", "1,234.5 %", "<5 %"]) assert.equal(ltrNumbers(`بلغ ${s} هنا`), `بلغ ${L}${s}${E} هنا`, s);
  assert.equal(ltrNumbers("نسبة (50%)"), `نسبة (${L}50%${E})`);
  assert.equal(ltrNumbers("من 10%، ثم 20%"), `من ${L}10%${E}، ثم ${L}20%${E}`);
});
test("an angle, and a limit or a tolerance with its unit, keep their sign after an Arabic word", () => {
  for (const s of ["60°", "60 °", "<0.005", ">10", "≤5", "≥ 0.5 g/t", "±2", "± 2 m", "<-10", "≈45°", "~120 m", "5 ± 2 m"]) assert.equal(ltrNumbers(`الميل ${s} هنا`), `الميل ${L}${s}${E} هنا`, s);
  assert.equal(ltrNumbers("(<0.005)"), `(${L}<0.005${E})`); assert.deepEqual(markRun(["الحد ", "<", "0.005"]), ["الحد ", `${L}<`, `0.005${E}`]);
});
test("after a Latin word they read right already; an arrow, a tag and a plain number are not limits", () => {
  for (const s of ["Au <0.005", "dip 60°", "Au > 0.5 g/t", "a -> 5", "<b>", "الميل 60 هنا"]) assert.equal(ltrNumbers(s), s, s);
});
test("a name ending in %, or a list of them, is one run", () => {
  for (const s of ["Mt%", "K%", "RQD %", "Fe2O3_%", "Mt%, PY%", "Au (g/t), Cu%", "CI 95%"]) {
    assert.equal(ltrNumbers(s), L + s + E, s);
    assert.equal(ltrNumbers(`عمود "${s}" هنا`), `عمود "${L}${s}${E}" هنا`, s);
  }
  assert.equal(ltrNumbers("جيوتقني (RQD %)"), `جيوتقني (${L}RQD %${E})`);
});
test("a % inside a Latin name or sentence already reads right and is left alone", () => {
  for (const s of ["Cu% calc", "Mt%, PY%, Cu", "within 95% of the range", "SiO2 (95%) XRF", "a%b"]) assert.equal(ltrNumbers(s), s, s);
});
test("written in pieces, twice as once, and nothing lost", () => {
  assert.deepEqual(markRun(["بلغ ", "84", "%", " هنا"]), ["بلغ ", `${L}84`, `%${E}`, " هنا"]);
  for (const s of ["بلغ 84% من Mt%, PY%", "نطاق 10–20 % و -1 و RQD %"]) { const once = ltrNumbers(s); assert.equal(ltrNumbers(once), once); assert.equal(noMarks(once), s); }
});
test("a long Latin text is read quickly", () => {
  const t = Date.now(); ltrNumbers("word (a b) other, ".repeat(3000) + "%"); assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});
test("the boxes that take signed numbers are left to right once something is typed", () => {
  const read = (p) => fs.readFileSync(new URL("../src/" + p, import.meta.url), "utf8");
  assert.match(read("styles/app.css"), /\[dir="rtl"\] input\[data-numbers\]:not\(:placeholder-shown\)[^{]*\{ direction: ltr; text-align: right; \}/);
  assert.match(read("components/ProjectCrsModal.jsx"), /<input data-numbers="" value=\{where\}/);
  assert.match(read("components/GridContourControls.jsx"), /<input data-numbers="" type="text" className="tl-in" value=\{text\}/);
  assert.match(read("components/BreaksBox.jsx"), /<input data-numbers="" type="text" value=\{text\}/);
  assert.match(read("components/ImportMappingModal.jsx"), /<textarea dir="ltr" value=\{modal\.localGridText/);
  assert.match(read("components/TemGridTie.jsx"), /<textarea dir="ltr" value=\{text\}/);
});
