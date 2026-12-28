// TASKS.csv #4165 — Matt: "we need an option on targeting that will let the user adjust the thickness of the drawn planned drill holes". The width in px kept with the
// project (project.plannedHoleWidth; unset = today's look), set in Targeting's Planned drillholes pane, read by the 3D view, the section and the level plan.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clampPlannedWidth, plannedWidthOf, plannedStroke, plannedDash, PLANNED_WIDTH_DEFAULT } from "../src/lib/plannedHoleWidth.js";
import { plannedBand, BAND_OPACITY } from "../src/lib/viewer/plannedLine.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the width: whole pixels from 1 to 20 (the section's Hole width range); unset or blank is today's look (1)", () => {
  assert.equal(PLANNED_WIDTH_DEFAULT, 1);
  assert.equal(plannedWidthOf({}), 1); assert.equal(plannedWidthOf(null), 1);
  assert.equal(plannedWidthOf({ plannedHoleWidth: 6 }), 6);
  assert.equal(clampPlannedWidth(0), 1); assert.equal(clampPlannedWidth(99), 20); assert.equal(clampPlannedWidth(3.6), 4);
  assert.equal(clampPlannedWidth(""), 1); assert.equal(clampPlannedWidth("abc"), 1);
});

test("a 2D view keeps its own stroke at the default and widens to the chosen width, its dashes scaled with it", () => {
  assert.equal(plannedStroke(1.6, 1), 1.6); assert.equal(plannedStroke(1.6, undefined), 1.6); assert.equal(plannedStroke(1.6, 8), 8);
  assert.equal(plannedDash([6, 4], 1.6, 1), "6 4");
  assert.equal(plannedDash([6, 4], 1.6, 8), "30 20");
});

test("above 1 px the 3D view adds a translucent band of that width (Line2, solid) under the thin dashed line, one per hole", () => {
  const band = plannedBand([{ x: 0, y: 0, z: 0 }, { x: 0, y: -50, z: 20 }, { x: 0, y: -100, z: 40 }], { color: "#0aa", width: 6 });
  assert.equal(band.isLine2, true);
  assert.equal(band.material.linewidth, 6);
  assert.equal(band.material.dashed, false, "solid: a dashed wide line read as a ladder of bars from a project-wide view");
  assert.equal(band.material.opacity, BAND_OPACITY); assert.ok(BAND_OPACITY < 1);
  assert.equal(band.renderOrder, -1, "under the dashes");
  assert.equal(band.userData.screenWidthPx, 6);
  band.geometry.dispose(); band.material.dispose();
});

test("wiring: the store keeps it with the project; the pane sets it; the 3D view, section and level plan read it", () => {
  const store = src("lib/store.jsx");
  assert.match(store, /const setProjectPlannedHoleWidth = useCallback\(\(w\) => setProject\(\(p\) => \{ const \{ plannedHoleWidth: _old, \.\.\.rest \} = p; const n = clampPlannedWidth\(w\); return n === PLANNED_WIDTH_DEFAULT \? rest : \{ \.\.\.rest, plannedHoleWidth: n \}; \}\), \[\]\);/);
  assert.match(store, /setProjectPlannedHoleWidth \/\* #4165 \*\/, /);
  const parts = src("components/PlannedHoleParts.jsx");
  assert.match(parts, /export function PlannedWidthField\(\) \{\n  const \{ project, setProjectPlannedHoleWidth \} = useStore\(\);/);
  assert.match(parts, /<StepBox label=\{`\$\{tr\("Hole width"\)\} \(px\)`\} name=\{tr\("Hole width"\)\} min=\{PLANNED_WIDTH_MIN\} max=\{PLANNED_WIDTH_MAX\} value=\{plannedWidthOf\(project\)\} onChange=\{\(v\) => setProjectPlannedHoleWidth\(v\)\}/);
  assert.ok(!/data-planned-width[^>]*title=/.test(parts), "no tooltip (less text)");
  const v = src("modules/ViewerModule.jsx");
  assert.match(parts, /<PlannedWidthField \/>/); assert.match(v, /resultBody=\{plannedHoles\.length > 0 && <PlannedHoleChecks/);
  assert.match(v, /holeGroup\.add\(line\);\n      if \(fat\) holeGroup\.add\(fat\.plannedBand\(pts, \{ color: PLANNED_COLOR, width \}\)\);/);
  assert.match(v, /if \(width > 1 && !plannedFatRef\.current\) import\("\.\.\/lib\/viewer\/plannedLine\.js"\)/);
  assert.match(v, /\}, \[plannedHoles, deferRound, plannedWidth, plannedFatReady, planTracks\]\);/);
  assert.match(v, /plannedHoleTrace, plannedWidth \/\* #4165 \*\//);
  assert.match(src("modules/viewer/sectionPayload.js"), /plannedOnSection\.push\(\{ name: h\.name \|\| h\.id, width: plannedWidthOf\(project\)/);
  assert.match(src("modules/viewer/levelPlanBuild.js"), /planned\.push\(\{ name: ph\.name \|\| ph\.id, width: ctx\.plannedWidth/);
  assert.match(src("components/SectionWindow.jsx"), /strokeWidth=\{plannedStroke\(1\.6, ph\.width\)\} strokeDasharray=\{plannedDash\(\[6, 4\], 1\.6, ph\.width\)\}/);
  assert.match(src("components/LevelPlanWindow.jsx"), /strokeWidth=\{plannedStroke\(2\.4, p\.width\)\} strokeDasharray=\{plannedDash\(\[5, 3\], 2\.4, p\.width\)\}/);
});
