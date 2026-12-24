// TASKS.csv #5594 — a soil grid's colour bar ran from the 2nd to the 98th percentile of its cells and printed them as plain ends: '15 ... 341' for a grid
// up to 417. The ends read <= / >= where the grid holds values past them, on every bar of a grid (#4280 did it for imported geophysics grids)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rasterLegendGroups } from "../src/lib/legendGroups.js";
import { clippedEnds } from "../src/lib/legendScale.js";

const stops = (lo, hi) => [0, 0.25, 0.5, 0.75, 1].map((t) => ({ value: lo + t * (hi - lo), color: "#440154" }));
const grid = { nx: 2, ny: 2, x0: 0, yTop: 0, dx: 1, dy: 1, values: "", valid: 4 };
const soil = (gridMin, gridMax, stretch = "log") => ({ id: "s", name: "Cu (ppm) IDW", grid, geochem: {}, unit: "ppm", gridMin, gridMax, colourStyle: { palette: "viridis", stretch }, colourRange: [15, 341], colourStops: stops(15, 341) });
const ends = (r) => { const [g] = rasterLegendGroups([r]); return [g.ramp.minLabel.startsWith("≤"), g.ramp.maxLabel.startsWith("≥")]; };

test("#5594 an end is marked where the grid goes past it, and only there", () => {
  assert.deepEqual(ends(soil(15, 416.7)), [false, true]);
  assert.deepEqual(ends(soil(2.5, 341)), [true, false]);
  assert.deepEqual(ends(soil(2.5, 416.7)), [true, true]);
  for (const stretch of ["log", "p2-98", "custom"]) assert.deepEqual(ends(soil(2.5, 416.7, stretch)), [true, true], stretch);
  for (const stretch of ["linear", "equalise"]) assert.deepEqual(ends({ ...soil(15, 341, stretch), colourRange: [15, 341] }), [false, false], stretch);
});

test("#5594 a rounding difference is not a clipped end; a picture has none", () => {
  assert.deepEqual(clippedEnds(soil(15 - 1e-7, 341 + 1e-5), 15, 341), { below: false, above: false });
  assert.deepEqual(clippedEnds({ gridMin: 0, gridMax: 900 }, 15, 341), { below: false, above: false });
});

test("#5594 a grid that keeps no lowest and highest: the 2-98 % and log stretches clip both ends", () => {
  for (const stretch of ["log", "p2-98"]) assert.deepEqual(ends({ ...soil(undefined, undefined, stretch) }), [true, true], stretch);
  assert.deepEqual(ends(soil(undefined, undefined, "linear")), [false, false]);
});

test("#5594 the plan's figure legend and the raster card use the same rule", () => {
  const read = (f) => readFileSync(new URL(`../src/components/${f}`, import.meta.url), "utf8");
  for (const [f, call] of [["MapsPlanView.jsx", /const ends = clippedEnds\(f\.r, stops\[0\]\.value, stops\[stops\.length - 1\]\.value\)/], ["RasterColourControls.jsx", /const ends = clippedEnds\(r, range\[0\], range\[1\]\)/]]) {
    assert.match(read(f), call, f);
    assert.match(read(f), /ends\.below \? "≤ " : ""[\s\S]*ends\.above \? "≥ " : ""/, f);
  }
});
