// TASKS.csv #4070 — the follow-ups from side 2's consistency pass (2026-11-25): the house run labels (Build + what; Compute for an index or score; Find for a search),
// no typed "+", Fine-tune for settings and Details for a result's notes, one step pane on the Geological Mapping tab at a time, the tab home's Help links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
test("run labels: a model-making primary says Build + what (Implicit: Build surfaces, Structures: Build structures), no typed '+' on Add hole / New group", () => {
  const i = read("src/modules/viewer/panes/ImplicitPane.jsx"), st = read("src/modules/viewer/panes/StructuralPane.jsx");
  assert.match(i, /label: implicitBusy \? tr\("Building surfaces…"\) : tr\("Build surfaces"\)/);
  assert.match(st, /label: implicitBusy \? tr\("Building structures…"\) : tr\("Build structures"\)/);
  assert.match(read("src/components/PlannedHoleParts.jsx"), /onClick=\{submit\}[^\n]*\{tr\("Add hole"\)\}<\/button>/);
  assert.match(read("src/modules/viewer/panes/LithoGroupsPane.jsx"), /label: tr\("New group"\)/);
  assert.doesNotMatch(i + st + read("src/components/PlannedHoleParts.jsx") + read("src/modules/viewer/panes/LithoGroupsPane.jsx"), /tr\("\+ (Add hole|New group)"\)|tr\("Run"\)/);
});

test("folds: Details holds a result's notes (Undrilled zones), the step is Coverage; Pit design carries the conceptual line; the map step panes hide under Unit polygons / Interpret and the tab home has its Help links", () => {
  const u = read("src/components/UndrilledZonesPane.jsx"), d = read("src/components/PitDesignPane.jsx"), v = read("src/modules/ViewerModule.jsx"), m = read("src/components/SurfaceMappingPanel.jsx");
  assert.match(u, /<details open hidden=\{!details\}>.*data-undrilled-details=""/ /* #5779: the Details square */);
  assert.match(u, /key: "cover", label: tr\("Coverage"\)/);
  assert.match(d, /tr\("Conceptual: not a mine plan, a Reserve or a Resource\."\)/);
  assert.match(v, /<div hidden=\{interpretShown\}>/);
  assert.match(m, /\{part == null && <div[^\n]*<HelpLink id="geology-map"/);
  assert.match(m, /\{part == null && <div[^\n]*<HelpLink id="outcrop-structures"/);
  assert.match(v, /toolPane === "sgMaps" && !interpretShown && paneHeader/); // #5779: nor their empty header under the drawing pane
  assert.match(v, /toolPane === "sgStructs" && !interpretShown && paneHeader/);
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const t = JSON.parse(read(`src/locales/${lang}.json`));
    for (const k of ["Build surfaces", "Build structures", "Building surfaces…", "Building structures…", "Add hole", "New group", "Conceptual: not a mine plan, a Reserve or a Resource."]) assert.ok(t[k], `${lang}: ${k}`);
  }
});
