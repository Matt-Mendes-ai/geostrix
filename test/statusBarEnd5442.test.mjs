// TASKS.csv #5442 — at 1,024 px with Larger text the language list ran past the window's edge. What gives way: the desurvey item (its label, then its box), then the
// cursor readouts (each whole or not at all), beside the credit and the name (#3661); the text size and the language never. Measured in the running app, five languages at 1,024 px.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = read("../src/styles/app.css"), app = read("../src/App.jsx");

test("#5442 the desurvey item gives way first, its label before its box", () => {
  assert.match(css, /\.ge-status > \.ge-desurvey \{ flex-shrink: 1000; min-width: calc\(4em \+ 4px\);/);
  assert.match(css, /\.ge-desurvey > span \{ flex: 0 1000 auto; min-width: 0; overflow: hidden; \}/);
  assert.match(css, /\.ge-desurvey > select \{ flex: 0 1 auto; min-width: 4em; \}/);
  assert.match(app, /className="ge-desurvey"[^\n]*<span>\{tr\("Desurvey:"\)\}<\/span><select aria-label=\{tr\("Desurvey method"\)\}/);
});

test("#5442 then the cursor readouts drop out whole, and the two lists at the end keep their width", () => {
  assert.match(css, /\.ge-status > \.ge-status-readout \{ display: flex; flex-wrap: wrap;[^}]*height: 1\.5em; line-height: 1\.5em; flex-shrink: 1; min-width: 0; overflow: hidden; \}/);
  assert.match(css, /\.ge-status-readout::before \{ content: ""; margin-inline-end: -16px; \}/);
  assert.match(css, /\.ge-status-readout > \* \{ flex-shrink: 0; \}/);
  const from = app.indexOf('<span className="ge-status-readout">'), to = app.indexOf("</span>{/* ge-status-readout */}");
  assert.ok(from > 0 && to > from);
  const inside = app.slice(from, to);
  for (const item of ['tr("Holes:")', "fmt(cursor.x)", "fmt(cursor.z)", "Latitude, longitude"]) assert.ok(inside.includes(item), item);
  for (const item of ["ge-desurvey", "currentLanguage()", "textSizeNow", "onPython", "taskProgress"]) assert.ok(!inside.includes(item), item);
  assert.match(css, /\.ge-textsize \{[^}]*flex: 0 0 auto;/);
  assert.match(css, /\.ge-lang \{[^}]*flex: 0 0 auto;/);
});
