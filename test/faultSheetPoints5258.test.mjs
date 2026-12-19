// TASKS.csv #5258 (study #5256) — a fault built in the Faults pane goes to the stack with points on its own sheet: a sheet from one oriented pick was left
// out of the stack ("under two points") and one from two picks came back from GemPy as a bent 10° sheet instead of the 35° plane built.
// The fault surfaces are also no longer in the stack's "Out of order at the collars" check (faults have no place in the stack's order).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sheetPoints } from "../src/lib/faultSheetPoints.js";

// a plane dipping 35° to the north through (1000, 1000, 300), as a grid mesh over 0..2000 m (made-up numbers)
const t35 = Math.tan((35 * Math.PI) / 180);
const zOn = (x, y) => 300 - (y - 1000) * t35;
const grid = () => { const v = []; for (let y = 0; y <= 2000; y += 100) for (let x = 0; x <= 2000; x += 100) v.push(x, y, zOn(x, y)); return v; };

test("points on the sheet, inside the box, spread over it", () => {
  const box = { xmin: 400, xmax: 1600, ymin: 600, ymax: 1400, zmin: 0, zmax: 600 };
  const pts = sheetPoints(grid(), box, { k: 8 });
  assert.equal(pts.length, 8);
  for (const [x, y, z] of pts) {
    assert.ok(x >= 400 && x <= 1600 && y >= 600 && y <= 1400 && z >= 0 && z <= 600, "inside the box");
    assert.ok(Math.abs(z - zOn(x, y)) < 1e-9, "on the sheet");
  }
  let near = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) near = Math.min(near, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
  assert.ok(near >= 200, `spread out (closest pair ${near} m)`);
});

test("nothing outside the box, nothing from an empty or missing mesh", () => {
  assert.deepEqual(sheetPoints(grid(), { xmin: 5000, xmax: 6000, ymin: 0, ymax: 2000, zmin: 0, zmax: 600 }), []);
  assert.deepEqual(sheetPoints([], { xmin: 0, xmax: 1, ymin: 0, ymax: 1, zmin: 0, zmax: 1 }), []);
  assert.deepEqual(sheetPoints(null, null), []);
  // no box: the whole sheet
  assert.equal(sheetPoints(grid(), null, { k: 5 }).length, 5);
});

test("the stack takes a Faults-pane fault with points on its sheet, and leaves faults out of the order check", () => {
  const src = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  const surf = src.slice(src.indexOf('if (type === "surf")'), src.indexOf("const rows = (layers.structure || [])"));
  assert.match(surf, /sheetPoints\(/, "the surf branch adds points on the built sheet");
  assert.match(src, /gatherFaultSpec\(key, traces, unitBox\)/, "the stack passes the units' box, so the sampled points do not grow the solve's box");
  assert.match(src, /if \(specs\.length > 1 && !spec\.fault\) orderSurfs\.push/, "faults stay out of the order check");
});

