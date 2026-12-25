// TASKS.csv #5442 — at 1,024 px with Larger text the language list ran past the window's edge. What gives way: the desurvey item (its label, then its box), then the
// cursor readouts (each whole or not at all), beside the credit and the name (#3661); the text size and the language never. Measured in the running app, five languages at 1,024 px.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = read("../src/styles/app.css"), app = read("../src/App.jsx");

// What gives way, in this order: the credit (#3661), the project name, the desurvey label then its box, and last the cursor readouts, which are read while working
const factor = (re) => [...css.matchAll(re)].map((m) => Number(m[1]));
test("#5442 the credit, then the name, then the desurvey item, then the readouts", () => {
  const credit = [...factor(/\.ge-status > \.ge-credit \{ flex-shrink: (\d+);/g), ...factor(/\.ge-status \.ge-credit \{ flex: 0 (\d+) auto;/g)];
  const [name] = factor(/\.ge-status > \.ge-status-name \{ flex-shrink: (\d+);/g);
  const [desurvey] = factor(/\.ge-status > \.ge-desurvey \{ flex-shrink: (\d+);/g);
  const [readout] = factor(/\.ge-status > \.ge-status-readout \{[^}]*flex-shrink: (\d+);/g);
  assert.equal(credit.length, 2);
  assert.equal(credit[0], credit[1], "the later .ge-credit rule must not undo the order");
  assert.ok(credit[0] >= 1000 * name && name >= 1000 * desurvey && desurvey >= 1000 * readout && readout === 1, `${credit} ${name} ${desurvey} ${readout}`);
  assert.match(css, /\.ge-status > \.ge-desurvey \{ flex-shrink: \d+; min-width: calc\(4em \+ 4px\);/);
  assert.match(css, /\.ge-desurvey > span \{ flex: 0 1000 auto; min-width: 0; overflow: hidden; display: flex; flex-wrap: wrap; height: 1\.5em; line-height: 1\.5em; \}/); // #5785: the label drops out whole
  assert.match(css, /\.ge-desurvey > span::before \{ content: ""; height: 1\.5em; \}/);
  assert.match(css, /\.ge-desurvey > select \{ flex: 0 1 auto; min-width: 4em; \}/);
  assert.match(app, /className="ge-desurvey"[^\n]*<span>\{tr\("Desurvey:"\)\}<\/span><select aria-label=\{tr\("Desurvey method"\)\}/);
});

test("#5442 then the cursor readouts drop out whole, and the two lists at the end keep their width", () => {
  assert.match(css, /\.ge-status > \.ge-status-readout \{ display: flex; flex-wrap: wrap;[^}]*height: 1\.5em; line-height: 1\.5em; flex-shrink: 1; min-width: 0; overflow: hidden; \}/);
  assert.match(css, /\.ge-status-readout::before \{ content: ""; margin-inline-end: -16px; \}/);
  // an empty last item takes the fraction of a pixel a higher rank leaves the readouts, so the last coordinate does not drop for nothing
  assert.match(css, /\.ge-status-readout::after \{ content: ""; flex: 0 0 4px; margin-inline-start: -16px; \}/);
  assert.match(css, /\.ge-status-readout > \* \{ flex-shrink: 0; \}/);
  const from = app.indexOf('<span className="ge-status-readout">'), to = app.indexOf("</span>{/* ge-status-readout */}");
  assert.ok(from > 0 && to > from);
  const inside = app.slice(from, to);
  for (const item of ['tr("Holes:")', "fmt(cursor.x)", "fmt(cursor.z)", "Latitude, longitude"]) assert.ok(inside.includes(item), item);
  for (const item of ["ge-desurvey", "currentLanguage()", "textSizeNow", "onPython", "taskProgress"]) assert.ok(!inside.includes(item), item);
  assert.match(css, /\.ge-textsize \{[^}]*flex: 0 0 auto;/);
  assert.match(css, /\.ge-lang \{[^}]*flex: 0 0 auto;/);
});

// A local grid's name is the user's own text: at 1,024 px a long one pushed the lists out, so it shortens like the project name, the whole name in its tooltip
test("#5442 a long local grid name shortens with the project name", () => {
  assert.match(css, /\.ge-status > \.ge-status-crs \{ flex-shrink: 1000000; min-width: 6em; overflow: hidden; text-overflow: ellipsis; \}/);
  assert.match(app, /className="ge-status-crs"[^\n]*<span className="val" title=\{project\.localGrid\.name\}>/);
});
