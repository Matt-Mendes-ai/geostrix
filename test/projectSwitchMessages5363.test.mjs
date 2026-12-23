// TASKS.csv #5363 — Geophysics, Maps and Layout are mounted only while shown, so their messages (and a half-finished picker) stayed in the panel when the project
// tab changed under them: a new project read "Imported 36 point(s) from …" from the last one. They are keyed on the project tab, so a switch mounts them afresh.
// Geochem and the 3D View keep one message list per tab (lib/useTabNotices.js) and are not keyed: a remount would lose those lists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("Geophysics, Layout and the Maps panes start afresh when the project tab changes", () => {
  const app = src("App.jsx"), maps = src("modules/MapsModule.jsx");
  assert.match(app, /<GeophysicsModule key=\{activeTabId\}/);
  assert.match(app, /<LayoutModule key=\{store\.getProjectToken\(\)\.key\}/);
  for (const m of ["RasterModule", "GeophysicsModule", "CartographyModule"]) assert.match(maps, new RegExp(`<${m} key=\\{activeTabId\\}`), `Maps: ${m}`);
  assert.match(maps, /\bactiveTabId \} = useStore\(\)/);
});

test("the lists that are kept per tab are not remounted (their stash would be lost)", () => {
  const app = src("App.jsx"), maps = src("modules/MapsModule.jsx");
  assert.doesNotMatch(app, /<GeochemModule key=/);
  assert.doesNotMatch(app, /<MemoViewerModule key=/);
  assert.doesNotMatch(app, /<MapsModule key=/, "the Maps tab keeps its chosen pane; only what is in the pane starts afresh");
  assert.match(maps, /useState\("raster"\)/);
});
