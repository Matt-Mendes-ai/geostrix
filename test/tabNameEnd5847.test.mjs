// TASKS.csv #5847 — in Arabic a long Latin project name lost its start in the tab ("…A lode gold (sample)"): the ellipsis goes to the end of the box's own
// direction, right to left there. The name now sets the direction (dir="auto": its first letter), so the end is what is cut, in either script.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the project tab's name takes its direction from its own first letter, and is still cut with an ellipsis", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8"), css = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  assert.match(app, /<span className="ge-tab-label" dir="auto">\{label\}<\/span>/);
  const rule = css.match(/\.ge-tab-label \{[^}]*\}/)[0];
  assert.match(rule, /text-overflow: ellipsis/);
  assert.doesNotMatch(rule, /direction:/, "a direction here would win over the name's own");
});
