// TASKS.csv #3180 (#3028 (4), review #2876 WA iron) — the Atlas dialog stayed open after a run with 'Generate 143 pages' still live, and it
// opened with a 1.1 s stall drawing 6,390 checkboxes
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const s = readFileSync(new URL("../src/components/GenerateAtlasModal.jsx", import.meta.url), "utf8");

test("the hole list draws only the rows in view, at a fixed row height", () => {
  assert.match(s, /useVirtualRows\(Math\.ceil\(items\.length \/ across\), ITEM_ROW_H, \{ containerHeight: 340 \}\)/);
  assert.match(s, /Array\.from\(\{ length: Math\.max\(0, endIndex - startIndex\) \}, \(_, i\) => startIndex \+ i\)\.map\(/); // up to three to a row (#5779)
  assert.match(s, /style=\{\{ height: ITEM_ROW_H \}\}/);
  assert.match(s, /<div ref=\{scrollRef\} onScroll=\{onScroll\}/);
  assert.doesNotMatch(s, /\{items\.map\(\(it\) => \{/, "no longer every row");
});

test("after a run Generate waits for a new selection, and Close sits by the result", () => {
  assert.match(s, /setRanOn\(choice\); \/\/ #3180\r?\n\s*setResult\(\{ of: choice, ok: !failed\.length( && !noLog)?, text: tr\("Generated \{n\} page\(s\)\."/);
  assert.match(s, /onClick: generate, disabled: busy \|\| !count \|\| ran /); // the window's gold button
  assert.match(s, /cancelLabel=\{ran \? tr\("Close"\) : null\}/); // #5779 — Cancel reads Close, beside it
});
