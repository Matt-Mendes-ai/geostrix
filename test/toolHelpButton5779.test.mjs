// TASKS.csv #5779 — the "?" of the Strip log and the Layer inspector is the bordered button of the other tool windows (StepDialog), as drawn.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const helpClass = (t) => t.match(/<button\b[^\n]*?className="([^"]*)"[^\n]*>\?<\/button>/)?.[1].split(" ");

test("the same bordered icon button in every tool window; F1 and the first focus still know it", () => {
  const drawn = ["gs-btn", "gs-btn--icon"];
  assert.deepEqual(helpClass(src("components/StepDialog.jsx")), drawn);
  for (const f of ["StripLog", "LayerInspector"]) assert.deepEqual(helpClass(src(`components/${f}.jsx`)), [...drawn, "ge-pane-help"], f); // ge-pane-help: helpTarget.js and useFocusTrap.js find it by this
});

test("a pane's bare '?' stays bold; the bordered one takes the buttons' own weight", () => {
  const css = src("styles/app.css");
  assert.match(css, /\.ge-pane-help:not\(\.gs-btn\) \{ font-weight: 700;/);
  assert.match(css, /\.gs-btn \{[^}]*border: 1px solid/);
});
