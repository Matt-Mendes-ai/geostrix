// TASKS.csv #4186 — Grade stats' Cut-offs box read every comma as a list separator: a pt / es / fr user's '0,5' % cut-off became two cut-offs, 0 and 5, and '1.234,5' became 1.234 and 5, with
// no word. A decimal comma is read as a decimal, the list is separated by ';', spaces and ', ', a token that mixes the marks is refused and said so. SYNTHETIC text.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseCutoffs, readCutoffs } from "../src/lib/cutoffTable.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("a decimal comma is a decimal: '0,5' is one cut-off, 0.5", () => {
  assert.deepEqual(readCutoffs("0,5"), { values: [0.5], rejected: [] });
  assert.deepEqual(readCutoffs("500,5"), { values: [500.5], rejected: [] });
  assert.deepEqual(readCutoffs("-0,25"), { values: [-0.25], rejected: [] });
});

test("the list is separated by ';', spaces, and a comma followed by a space; a list typed with commas and no spaces is still a list", () => {
  assert.deepEqual(parseCutoffs("320, 480, 680"), [320, 480, 680], "the box's own placeholder");
  assert.deepEqual(parseCutoffs("50, 55;60  x"), [50, 55, 60], "the old behaviour for such lists (an unreadable word is dropped)");
  assert.deepEqual(parseCutoffs("500,5 1000"), [500.5, 1000]);
  assert.deepEqual(parseCutoffs("0,5; 1,5; 2"), [0.5, 1.5, 2]);
  assert.deepEqual(parseCutoffs("0,5, 1,5"), [0.5, 1.5], "decimal commas in a comma-and-space list");
  assert.deepEqual(parseCutoffs("320,480,680"), [320, 480, 680], "three or more numbers between commas is a list, not a decimal");
  assert.deepEqual(parseCutoffs("1,2, 3"), [1.2, 3]);
  assert.deepEqual(parseCutoffs(",5"), [5], "a stray separator is not a value");
  assert.deepEqual(parseCutoffs(""), []); assert.deepEqual(parseCutoffs(null), []);
});

test("a number with both marks, or text, is not guessed at: it comes back in `rejected` (and the box says so)", () => {
  assert.deepEqual(readCutoffs("1.234,5"), { values: [], rejected: ["1.234,5"] });
  assert.deepEqual(readCutoffs("1,234.5"), { values: [], rejected: ["1,234.5"] });
  assert.deepEqual(readCutoffs("500,5; 1.234,5"), { values: [500.5], rejected: ["1.234,5"] });
  assert.deepEqual(readCutoffs("abc"), { values: [], rejected: ["abc"] });
  assert.deepEqual(readCutoffs("0,5 abc 2"), { values: [0.5, 2], rejected: ["abc"] });
  assert.deepEqual(readCutoffs("1,2,x"), { values: [], rejected: ["1,2,x"] });
});

test("plain numbers keep working: dots, signs, exponents, a leading dot", () => {
  assert.deepEqual(parseCutoffs("0.5 1 2.25"), [0.5, 1, 2.25]);
  assert.deepEqual(parseCutoffs("1e3 .5 +4"), [1000, 0.5, 4]);
  assert.deepEqual(readCutoffs("1.5.2").rejected, ["1.5.2"]);
});

test("wired: the box shows what it read and what it did not, and the two lines are in every language", () => {
  const g = read("../src/components/GradeStatistics.jsx");
  assert.match(g, /const cutRead = useMemo\(\(\) => readCutoffs\(cutText\), \[cutText\]\);/); assert.match(g, /const cutTyped = cutRead\.values;/);
  assert.match(g, /tr\("Read: \{v\}"/); assert.match(g, /tr\("Ignored: \{v\}"/);
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`../src/locales/${l}.json`)); for (const k of ["Read: {v}", "Ignored: {v}"]) assert.ok(d[k] && d[k].includes("{v}"), `${l}: ${k}`); }
});
