// TASKS.csv #5338 — a project opened after another could have its terrain turned half see-through (and be marked unsaved) by the first project's
// holes: on a tab switch the new terrain arrives before the hole traces are rebuilt. The traces now say which collars they were built from.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seeThroughPlan } from "../src/lib/viewer/seeThrough.js";

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const terrain = { id: "t", opacity: 1, bbox: [0, 0, 100, 100], gridW: 2, gridH: 2, elevations: [1000, 1000, 1000, 1000] };
const tracesOf = (collars, toe) => Object.assign([{ wx: [50, 50], wy: [50, 50], wz: [1001, toe] }], { from: collars });

test("made-up holes: traces built from another project's collars decide nothing", () => {
  const mine = [{ hole_id: "UP-1" }], other = [{ hole_id: "DOWN-1" }];
  assert.equal(seeThroughPlan(terrain, [], tracesOf(other, 900), mine), null, "the previous project's holes under the ground");
  assert.equal(seeThroughPlan(terrain, [], tracesOf(mine, 1100), mine), null, "own holes above the ground");
  assert.deepEqual(seeThroughPlan(terrain, [], tracesOf(mine, 900), mine)?.terrain, { opacity: 0.5, seeThrough: true }, "own holes under the ground");
  assert.equal(seeThroughPlan(terrain, [], [{ wx: [50], wy: [50], wz: [900] }], mine), null, "traces that do not say are not this project's");
});

test("the scene stamps its traces, and the 3D view and the exaggeration hint ask for their own", () => {
  assert.match(read("modules/viewer/drillholeScene.js"), /tracesRef\.current\.from = collars;/);
  assert.match(read("modules/ViewerModule.jsx"), /seeThroughPlan\(terrain, rasters, tracesRef\.current, collars\)/);
  assert.match(read("modules/viewer/useVeSuggestion.js"), /tracesRef\.current\?*\.from !== collars/);
  assert.match(read("modules/ViewerModule.jsx"), /useVeSuggestion\(\{ tracesRef, .*, collars, setNotices \}\)/);
});
