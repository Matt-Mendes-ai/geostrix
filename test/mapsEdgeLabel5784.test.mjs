// TASKS.csv #5784 — a grid label that does not fit inside the plan is left out, never drawn cut: an easting past the right edge, a northing past
// the top.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the plan writes no edge label it cannot write whole", () => {
  const plan = readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8");
  assert.match(plan, /xs\.forEach\(\(x\) => \{ const t = gridLabel\(x, "E"\)[^\n]*if \(px \+ w <= size\.w\) ctx\.fillText\(t, px, py\); \}\);/);
  assert.match(plan, /ys\.forEach\(\(y\) => \{ const t = gridLabel\(y, "N"\)[^\n]*if \(py >= fh\) ctx\.fillText\(t, px, py\); \}\);/);
});
