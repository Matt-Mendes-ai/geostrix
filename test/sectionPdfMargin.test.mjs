// the section window's PDF had a dark band: printToPDF does not read margins.marginType, so its default 1 cm margin stayed and was filled with the window's background
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("every printToPDF asks for zero margins the way Electron reads them", () => {
  const main = read("electron/main.js");
  const calls = main.match(/printToPDF\(\{[\s\S]*?\}\);/g) || [];
  assert.equal(calls.length, 2);
  for (const c of calls) assert.match(c, /margins: NO_MARGINS/);
  assert.match(main, /const NO_MARGINS = \{ top: 0, bottom: 0, left: 0, right: 0 \};/);
  assert.doesNotMatch(main, /marginType/);
});
test("the section keeps a white 1 cm of its own inside the page", () => {
  const css = read("src/styles/app.css");
  assert.match(css, /\.ge-section-body \{ padding: 1cm !important;/);
  assert.match(css, /\.ge-section-body > svg \{[^}]*height: calc\(98vh - 2cm\) !important;/);
});
