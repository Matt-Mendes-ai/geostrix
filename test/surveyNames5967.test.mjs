// TASKS.csv #5967 — with larger text the survey cards of a radiometric file all read "rad_made_up.csv ·…": K, eTh and eU could not be told apart. The name wraps, whole; the arrow,
// the eye and the menu stay on its first line. Pure: reads the source (the widths were measured in the app).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("a survey card's name is never cut", () => {
  assert.match(read("modules/geophysics/SurveyCards.jsx"), /<div className="gs-survey-row">\n\s+\{renaming[^]*?className="cp-head"[^\n]*<b>\{key\}<\/b>/);
  const css = read("styles/app.css"), name = css.match(/\.gs-survey-row > \.cp-head b \{([^}]*)\}/)?.[1] ?? "";
  assert.match(name, /white-space: normal/); assert.match(name, /overflow-wrap: anywhere/); // a file name has no spaces to break at
  assert.doesNotMatch(name, /line-clamp|ellipsis/); // the last part tells the surveys apart
  assert.ok(css.indexOf(".gs-survey-row > .cp-head b") > css.indexOf(".cp-head b { display: block"));
});

test("the arrow, the eye and the menu stay on the first line", () => {
  const css = read("styles/app.css");
  assert.match(css, /\.gs-survey-row \{[^}]*align-items: flex-start/); assert.match(css, /\.gs-survey-row > \.cp-head \{ align-items: flex-start; \}/);
});
