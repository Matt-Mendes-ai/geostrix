// TASKS.csv #5930 (Matt, 2026-12-27: "fix the 3D scene cutting off the compass") — in Geophysics the 3D view's box stands beside the sidebar as a flex item. Its canvas has a width in
// pixels, so without min-width: 0 the box kept the width it had in StrixViewer (1,140 px beside a 306 px sidebar in a 1,366 px window) and its right side, with the compass, was outside.
// No layout engine here: the rule, and the structure it relies on.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { viewerWithSidebar } from "./helpers/viewerSource.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5930 the 3D view's box may get narrower than its canvas, so the scene ends at the window's edge", () => {
  const rule = read("../src/styles/app.css").match(/^\.ge-app > \.ge-body > :first-child \{([^}]*)\}/m);
  assert.ok(rule, "a rule for the 3D view's box"); assert.match(rule[1], /min-width: 0;/);
  const app = read("../src/App.jsx"), body = app.slice(app.indexOf('<div className="ge-body">')).replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  assert.match(body, /^<div className="ge-body">\s*<ErrorBoundary [^\n]*>\s*<FreezeStore [^\n]*>\s*<MemoViewerModule /, "the 3D view is the first child, whichever tab is open");
  assert.match(viewerWithSidebar(), /flex: 1, minHeight: 0, width: "100%", order: bare \? 1 : 0/, "it takes the room the sidebar leaves");
});
