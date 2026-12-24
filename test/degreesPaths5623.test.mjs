// TASKS.csv #5623 — in a project in degrees there is no hole path and no size taken from hole spacing. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { desurveyHole } from "../src/lib/desurvey.js";
import { setPlanInDegrees as setPathsInDegrees } from "../src/lib/planFrame.js";
import { drillSiteSpacing } from "../src/lib/drillSpacing.js";
import { siteSpacingM } from "../src/lib/siteYardstick.js";
import { autoGridSize } from "../src/lib/viewer/gridGroup.js";

const collars = [0, 1, 2, 3, 4, 5].map((i) => ({ hole_id: `H${i}`, x: -123 + i * 0.001, y: 54 + (i % 2) * 0.001, z: 100, azimuth: 90, dip: 60, length: 200 }));

test("degrees: no path and no spacing; back in metres, both as before", () => {
  const before = { path: desurveyHole(collars[0], []), site: drillSiteSpacing(collars), spacing: siteSpacingM(collars), grid: autoGridSize(collars) };
  assert.ok(before.path.length > 1 && before.grid);
  setPathsInDegrees(true);
  try {
    assert.deepEqual(desurveyHole(collars[0], []), []);
    assert.deepEqual(desurveyHole({ ...collars[0], dip: 90 }, []), [], "a vertical hole too");
    assert.equal(drillSiteSpacing(collars), null);
    assert.equal(siteSpacingM(collars), null, "also for the same collars array asked before");
    assert.equal(autoGridSize(collars), null);
  } finally { setPathsInDegrees(false); }
  assert.deepEqual(desurveyHole(collars[0], []), before.path);
  assert.equal(siteSpacingM(collars), before.spacing);
});

test("degrees: the collar framing is not kept, so the move to metres frames the holes", () => {
  const src = readFileSync(new URL("../src/modules/viewer/drillholeScene.js", import.meta.url), "utf8");
  assert.match(src, /autoFitInitial\(allTraces, nHoleTraces\); hasAutoFitRef\.current = !planInDegrees\(\); \}/);
});
