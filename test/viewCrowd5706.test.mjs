// TASKS.csv #5706
import test from "node:test";
import assert from "node:assert/strict";
import { collarMarkerFactor } from "../src/lib/viewer/collarMarkerShader.js";

test("a collar's floor shrinks only where collars crowd on screen, never under 1.2 px", () => {
  const px = (spacing) => collarMarkerFactor(1, 1000, 2, 1000, 2.5, spacing); // 1 m at this view is 1 px
  assert.equal(px(0), 2.5, "no spacing known");
  assert.equal(px(100), 2.5, "far apart");
  assert.equal(px(5), 1.5);
  assert.equal(px(1), 1.2);
});
