// TASKS.csv #1533 — a hole hidden in the Holes list leaves the 3D view (trace, collar, label) and the sections / level plans
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { viewerSource } from "./helpers/viewerSource.mjs"; // #2176 — the drillhole build moved out of ViewerModule

const v = viewerSource();

test("the trace line carries its hole id, so the visibleHoles effect hides it", () => {
  assert.match(v, /traceHoles\.push\(\{ holeId: c\.hole_id, pts, dashed: assumedVertical \|\| methodAssumed \}\);/); // #2176 — a merged chunk knows each hole's range
  assert.match(v, /if \(child\.userData\?\.traceChunk\) \{ hideTraceHoles\(child, visibleHoles\); return; \}/);
  assert.match(v, /const holeId = child\.userData\?\.holeId \?\? /);
});

test("label sprites remember they are hidden and decluttering keeps them so", () => {
  assert.match(v, /if \(child\.isSprite\) child\.userData\.holeHidden = !child\.visible;/);
  const h = readFileSync(new URL("../src/lib/viewer/holeLabels.js", import.meta.url), "utf8");
  assert.match(h, /sp\.visible = !hidden\(sp\) && show\[i\] !== false;/);
});

test("sections and level plans leave hidden holes out", () => {
  assert.match(v, /selectSectionTraces\)\(tracesRef\.current, a, b, corridor, \{ visibleHoles, holeAsked: scope\.holeAsked/); // #3680: the hole asked for by name; #5210: the selection is lib/sectionHoles.js
  assert.match(readFileSync(new URL("../src/lib/sectionHoles.js", import.meta.url), "utf8"), /if \(visibleHoles\[t\.hole_id\] !== false \|\| t\.hole_id === holeAsked\) inRange\.push/);
  const b = readFileSync(new URL("../src/modules/viewer/levelPlanBuild.js", import.meta.url), "utf8"); // #3137 — the level plan's build moved here
  assert.equal((b.match(/if \(visibleHoles\[t\.hole_id\] === false\) continue; \/\/ #1533/g) || []).length, 2, "the holes-only pass and the full build");
});

test("the moved assay helpers behave as before", async () => {
  const { assaySizeFor, assayPassesCutoff } = await import("../src/lib/viewer/assaySize.js");
  assert.equal(assaySizeFor(5, { min: 0, max: 10 }), 2.5);
  assert.equal(assaySizeFor(1, { min: 1, max: 1 }), 1.2 + 2.6 * 0.3);
  assert.equal(assayPassesCutoff(1, { minCutoff: 2 }), false); assert.equal(assayPassesCutoff(3, {}), true);
});
