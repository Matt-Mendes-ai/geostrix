// TASKS.csv #5286 (usability phase 3 sweep) — Geochem's errors and dialogs on the standard pieces of #5214 (docs/convert-dialogs-and-errors.md): an error is
// describeError (what happened, how to go on; the raw message behind More), never a bare e.message; a dialog's "Fine-tune…" fold is AdvancedFold with the changed
// count; StepDialog's error may carry the details too. Source pins, as test/dialogPieces5214.test.mjs does for the first two conversions.
import test from "node:test";
import assert from "node:assert/strict";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const geochem = readSrc("src/modules/GeochemModule.jsx");
const publicG = readSrc("src/components/PublicGeochemModal.jsx");
const stats = readSrc("src/components/GradeStatistics.jsx");
const isocon = readSrc("src/components/IsoconTool.jsx");
const dialog = readSrc("src/components/StepDialog.jsx");

test("Geochem module: no caught error is shown as its bare message", () => {
  assert.ok(!/errorNotice\(String\(err\?\.message \|\| err\)\)/.test(geochem), "recalculating the stale elements");
  assert.ok(!geochem.includes("Couldn't load the sample assays: {message}"), "the sample assays");
  assert.ok(!geochem.includes("could not be read: {error}"), "the surface-sample join");
  assert.match(geochem, /failure\(tr\("Couldn't recalculate \{list\}\."/);
  assert.match(geochem, /failure\(tr\("Couldn't load the sample assays\."\), err\)/);
  assert.match(geochem, /\.catch\(\(e\) => \{ setNotices\(\(p\) => \[\.\.\.p, tableProblem\(file, "read", e\)\]\)/); // the join's read error is the table-read error
});

test("Public geochemistry: a failed load keeps the dialog and says what, how to go on, and the message behind More", () => {
  assert.ok(!/setError\(e\.message \|\| String\(e\)\)/.test(publicG));
  assert.equal((publicG.match(/setError\(loadFailed\(e\)\)/g) || []).length, 2);
  assert.match(publicG, /const loadFailed = \(e\) => describeError\(\{ what: tr\("Couldn't load these samples\."\)/);
  assert.match(publicG, /error=\{error\}/);
  assert.match(dialog, /error\.more/); // StepDialog shows a notice's details behind More
});

test("StepDialog: an error given as a notice shows its text and keeps the details behind More", () => {
  assert.match(dialog, /typeof error === "string" \? error : error\.text/);
});

test("Grade statistics and Isocon: Fine-tune is the Advanced fold, with what changed", () => {
  for (const [name, src] of [["GradeStatistics", stats], ["IsoconTool", isocon]]) {
    assert.ok(!src.includes('tr("Fine-tune…")'), name);
    assert.match(src, /<AdvancedFold data-fine-tune="[a-z-]+"(?: style=\{\{ marginBottom: 0 \}\})? changes=\{changedOf\(/, name);
  }
  assert.match(stats, /\[logLabel, logScale, false\]/);
  assert.match(stats, /\[weightLabel, lengthWeighted, true\]/);
  assert.match(isocon, /\[commonLabel, commonOnly, true\]/);
  assert.equal((stats.match(/tr\("Log scale"\)/g) || []).length, 1, "one string, so the words are counted once"); // the word ratchet counts a string once per use
});

test("the new strings are in every language, the replaced ones are gone", () => {
  assert.deepEqual(localeMissing(["Couldn't recalculate {list}.", "Couldn't load the sample assays.", "Couldn't load these samples.", "Try again."]), []);
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readSrc(`src/locales/${l}.json`));
    assert.ok(!("Couldn't load the sample assays: {message}" in d), l);
  }
});
