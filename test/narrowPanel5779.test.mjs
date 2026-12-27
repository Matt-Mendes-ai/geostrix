// TASKS.csv #5779 (group 17) — the panel at its narrowest (220 px) with larger text: a pair of boxes goes one under the other instead of
// cutting its words, a code's role gives way before its name does, and the arrows of an open code keep their size.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const css = read("styles/app.css");
const rule = (sel) => { const i = css.indexOf(`\n${sel} {`); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf("}", i)); };

test("pairs of boxes wrap in a narrow panel", () => {
  assert.match(read("modules/viewer/panes/AlterationPane.jsx"), /<Pair wrap><PickBox/);
  assert.match(read("modules/viewer/panes/AlterationPane.jsx"), /className="al-where"/);
  assert.match(rule(".al-where"), /flex-wrap: wrap/);
  assert.doesNotMatch(read("components/ModellingCodesPane.jsx"), /<Pair>/);
  assert.match(read("components/SculptPanel.jsx"), /repeat\(auto-fit, minmax\(min\(110px, 100%\), 1fr\)\)/);
});

test("the role gives way before the code's name", () => {
  assert.match(rule(".mc-name"), /flex: 1 0 auto; max-width: 56%/);
  assert.match(rule(".mc-line > select"), /flex: 0 1 auto; min-width: 0/);
});

test("the list's menu and Map contacts' rows stay inside the panel", () => {
  assert.match(rule("[data-codes-more] > div"), /max-width: 100%/);
  assert.match(css, /@container \(max-width: 190px\) \{ \.co-contacts > div \{ flex-wrap: wrap; \} \}/);
  assert.match(read("modules/viewer/panes/CorrelationPane.jsx"), /<div className="co-contacts"><SurfaceGeologyProjection/);
});

test("the small arrows of an open code have no side padding", () => assert.match(rule(".mc-acts .gs-btn--icon"), /padding: 0/));
