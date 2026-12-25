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

test("close up a marker is capped; far away, and a size the user set larger, are as before", async () => {
  const { collarMarkerFactor: f } = await import("../src/lib/viewer/collarMarkerShader.js");
  assert.ok(Math.abs(3.2 * f(3.2, 50, 2.4, 800, 2.5, 0, 2.65) - 2.65) < 1e-9);
  assert.equal(f(3.2, 20000, 2.4, 800, 2.5, 0, 2.65), f(3.2, 20000, 2.4, 800, 2.5, 0));
  assert.equal(f(10, 50, 2.4, 800, 2.5, 0, 0), 1);
});
