// TASKS.csv #5286 (usability phase 3 sweep) — Layout's errors and dialogs on the standard pieces of #5214 (docs/convert-dialogs-and-errors.md): a failed export, template
// import or atlas run is describeError (what, how to go on, the raw message behind More), never a bare e.message, and the page keeps what it showed; the "Fine-tune…" folds of
// the table, drill plan and viewport panels are the Advanced fold with the changed count. Source pins, as test/convertGeochem5286.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const layout = readSrc("src/modules/LayoutModule.jsx");
const atlas = readSrc("src/components/GenerateAtlasModal.jsx");

test("a failed export says what and how to go on, keeps the message behind More, and stays until dismissed", () => {
  assert.ok(!/setExportNote\(\{ text: e\.message \|\| String\(e\), error: true \}\)/.test(layout));
  assert.match(layout, /catch \(e\) \{ const n = failure\(tr\("Couldn't export the layout\."\), e\); setExportNote\(\{ text: n\.text, message: e\?\.message \|\| String\(e\), error: true \}\); \}/);
  assert.match(layout, /const failure = \(what, e, file = null\) => describeError\(\{ what, next: tr\("Try again\."\), details: \{ file, message: e\?\.message \|\| String\(e\) \} \}\);/);
  assert.match(layout, /if \(!exportNote \|\| exportNote\.error\) return undefined;/); // an error is not timed out
  assert.match(layout, /title=\{\[exportNote\.text, exportNote\.message\]\.filter\(Boolean\)\.join\("\\n"\)\}/);
});

test("a template that cannot be imported: what, check the file, the file and the message behind More", () => {
  assert.ok(!layout.includes("catch (err) { setTemplateMsg(err.message); }"));
  assert.match(layout, /setTemplateMsg\(failure\(tr\("Couldn't import the template\."\), err, f\.name\)\)/);
  assert.match(layout, /typeof templateMsg === "string" \? templateMsg : templateMsg\.text/);
});

test("the atlas run: a failure is what and how to go on, the message behind More", () => {
  assert.ok(!atlas.includes("setResult({ ok: false, text: err.message })"));
  assert.match(atlas, /describeError\(\{ what: tr\("Couldn't generate the pages\."\), next: tr\("Try again\."\)/);
  assert.match(atlas, /result\.more/);
});

test("the table, drill plan and viewport panels: Fine-tune is the Advanced fold, with what changed", () => {
  // #5779 — the fold's line says what it holds now (the typeface, the frame, the grid); the frame of a view is 1 mm unless changed, any other's is none
  assert.match(layout, /<AdvancedFold data-fine-tune="table" summary=\{tr\("Look"\)\} note=\{/);
  assert.match(layout, /<AdvancedFold data-fine-tune="drillplan" summary=\{tr\("Fine-tune…"\)\} note=\{[^\n]*changes=\{changedOf\(/);
  assert.match(layout, /<AdvancedFold data-fine-tune="viewport" summary=\{tr\("Fine-tune…"\)\} note=\{frameNote\(sel, 1\)\} changes=\{changedOf\(/);
  assert.match(layout, /<FrameFields sel=\{sel\} updateSelected=\{updateSelected\} ink=\{INK\} usual=\{1\} \/>/);
  assert.match(layout, /\[tr\("Rotation"\), sel\.rotation \|\| 0, 0\]/);
  assert.match(layout, /\[tr\("Key lines"\), keyEdited, false\]/);
});

test("the new strings are in every language", () => {
  assert.deepEqual(localeMissing(["Couldn't export the layout.", "Couldn't import the template.", "Couldn't generate the pages.", "Try again.", "Scale text", "Rotation", "Key lines"]), []);
});
