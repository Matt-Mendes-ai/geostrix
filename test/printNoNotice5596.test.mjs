// TASKS.csv #5596 — a section PDF made soon after another export had the 'Saved ... to <folder>' notice printed on it: in print only the figure and what holds it show
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5596 the section window prints an allow-list: the notices are not on it", () => {
  const css = read("styles/app.css");
  const print = css.slice(css.indexOf(".ge-section-toolbar, .ge-section-chips"));
  assert.match(print.slice(0, print.indexOf("\n}\n")), /body:has\(\.ge-section-body\) \*:not\(:has\(\.ge-section-body\)\):not\(\.ge-section-body\):not\(\.ge-section-body \*\):not\(style\):not\(script\) \{ display: none !important; \}/);
  // the notice is drawn outside the figure's frame, in both of the section window's forms
  assert.doesNotMatch(read("components/SectionWindow.jsx"), /<ExportToast/);
  assert.match(read("components/SectionTabs.jsx"), /<ExportToast \/>/);
});

test("#5596 the Layout's print keeps its own allow-list, so the main window's notices stay off its pages", () => {
  assert.match(read("styles/app.css"), /body:has\(\.ge-print-root\) \*:not\(:has\(\.ge-print-root\)\):not\(\.ge-print-root\):not\(\.ge-print-root \*\):not\(style\):not\(script\) \{ display: none !important; \}/);
});
