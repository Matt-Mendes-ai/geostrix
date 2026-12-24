// TASKS.csv #5593 — the surface-sample dialog asks about degree-like x / y before Import.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("surface samples: Import waits for the answer", () => {
  const s = src("components/SurfaceImportModal.jsx");
  assert.match(s, /degreesState\(\{ project: svStore\.project, rows: modal\.allRows/);
  assert.match(s, /disabled: [^\n]*degrees === "ask"/);
  assert.match(s, /<DegreesLine state=\{degrees\}/);
});
