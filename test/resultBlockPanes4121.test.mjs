// TASKS.csv #4121 (#4107 sweep) — the unit model's Result block (its long 'Built N blocks...' line) showed under every 3D Modelling pane, and in
// the geoML pane it stacked with geoML's own block. Each block now shows in the panes that make its kind of result, and with no pane open.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const v = viewerWithSidebar().replace(/\r\n/g, "\n");
const setOf = (name) => new Set(JSON.parse(`[${v.match(new RegExp(`const ${name} = new Set\\(\\[([^\\]]*)\\]`))[1].replace(/\/\*[\s\S]*?\*\//g, "")}]`));

test("the unit model's block: the unit-model panes, no pane, or Solid blocks from surfaces opened", () => {
  const lith = setOf("LITH_RESULT_PANES");
  assert.deepEqual([...lith].sort(), ["explicit", "implicit", "mapmodel", "settings", "stack", "structural"]);
  for (const p of ["alteration", "vein", "faults", "geoml", "shell", "gradeEst"]) assert.ok(!lith.has(p), p);
  for (const p of lith) assert.ok(setOf("MODELLING_PANES").has(p), `${p} is a pane id`);
  assert.match(v, /\{\(surfaceSolidsOpen \|\| \(lastLithBlock && \(!toolPane \|\| LITH_RESULT_PANES\.has\(toolPane\)\)\)\) && \(/);
});

test("geoML's block: the geoML pane or no pane; pinned unless the unit model's block sits above it", () => {
  assert.match(v, /\{\(!toolPane \|\| toolPane === "geoml"\) && <GeomlResultBlock /);
  assert.match(v, /sticky=\{!\(surfaceSolidsOpen \|\| \(lastLithBlock && !toolPane\)\)\}/);
  // the same rule on plain values: never two pinned blocks
  const shown = (toolPane, last, solidsOpen) => {
    const lith = solidsOpen || (last && (!toolPane || ["settings", "implicit", "stack", "mapmodel", "explicit", "structural"].includes(toolPane)));
    const geoml = !toolPane || toolPane === "geoml";
    return { lith: !!lith, geoml, geomlSticky: geoml && !(solidsOpen || (last && !toolPane)) };
  };
  assert.deepEqual(shown("geoml", true, false), { lith: false, geoml: true, geomlSticky: true });
  assert.deepEqual(shown("gradeEst", true, false), { lith: false, geoml: false, geomlSticky: false });
  assert.deepEqual(shown(null, true, false), { lith: true, geoml: true, geomlSticky: false });
  assert.deepEqual(shown("stack", true, false), { lith: true, geoml: false, geomlSticky: false });
  assert.deepEqual(shown("geoml", true, true), { lith: true, geoml: true, geomlSticky: false });
});
