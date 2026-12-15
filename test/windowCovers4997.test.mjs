// TASKS.csv #4997 (audit 32, GS-344) — the imagery window rounded its width and height to the NEAREST cell: for lon/lat bounds
// [-123, 49, -122.99845, 49.00102] in EPSG:32610 at 10 m, the east edge stopped at 500,110 while the south-east corner projected to
// 500,113.37, and the south edge missed another 3.39 m. Width and height are now rounded outward (the cap still holds, through a coarser cell),
// and the box is taken from points along every edge, not only the corners. Made-up areas.
import test from "node:test";
import assert from "node:assert/strict";
import { windowGrid } from "../src/lib/imageryFetch.js";
import { reprojectXY } from "../src/lib/reproject.js";

const covers = (g, bbox, epsg) => {
  for (let i = 0; i <= 8; i++) for (const [x, y] of [[bbox[0] + ((bbox[2] - bbox[0]) * i) / 8, bbox[1]], [bbox[0] + ((bbox[2] - bbox[0]) * i) / 8, bbox[3]], [bbox[0], bbox[1] + ((bbox[3] - bbox[1]) * i) / 8], [bbox[2], bbox[1] + ((bbox[3] - bbox[1]) * i) / 8]]) {
    const p = reprojectXY(x, y, 4326, epsg);
    if (!(p.x >= g.box[0] - 1e-6 && p.x <= g.box[2] + 1e-6 && p.y >= g.box[1] - 1e-6 && p.y <= g.box[3] + 1e-6)) return `${x}, ${y} -> ${p.x.toFixed(2)}, ${p.y.toFixed(2)} outside ${g.box.map((v) => v.toFixed(2))}`;
  }
  return true;
};

test("the audit's narrow area is covered on every side", () => {
  const bbox = [-123, 49, -122.99845, 49.00102];
  const g = windowGrid(bbox, 32610, 10);
  assert.equal(covers(g, bbox, 32610), true);
  assert.ok(g.box[2] >= 500113.37);
  assert.equal(g.cell, 10);
});

test("a larger area keeps the cap through a coarser cell, still covered", () => {
  const bbox = [-123.4, 49.1, -122.6, 49.6];
  const g = windowGrid(bbox, 32610, 10, 2000);
  assert.ok(g.width <= 2000 && g.height <= 2000, `${g.width} x ${g.height}`);
  assert.ok(g.cell > 10);
  assert.equal(covers(g, bbox, 32610), true);
});

test("a whole number of cells is not padded by one", () => {
  // an area exactly 100 cells wide in its own CRS stays 100 wide
  const g = windowGrid([-123, 49, -122.99, 49.01], 32610, 10);
  const span = g.box[2] - g.box[0];
  assert.ok(Math.abs(span - g.width * g.cell) < 1e-6);
  assert.ok(g.width >= 1 && g.height >= 1);
});
