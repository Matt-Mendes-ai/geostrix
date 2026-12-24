// TASKS.csv #5615 — a gridded soil map keeps no lowest and highest, so its bar read '<= 40' at an end no cell goes past. The grid's own cells are read instead.
import test from "node:test";
import assert from "node:assert/strict";
import { rasterLegendGroups } from "../src/lib/legendGroups.js";
import { clippedEnds } from "../src/lib/legendScale.js";
import { f32ToB64 } from "../src/lib/base64.js";

const stops = (lo, hi) => [0, 0.25, 0.5, 0.75, 1].map((t) => ({ value: lo + t * (hi - lo), color: "#440154" }));
const soil = (cells, range, stretch = "log") => ({
  id: "s", name: "Cu (ppm) IDW", geochem: {}, unit: "ppm", colourStyle: { palette: "viridis", stretch }, colourRange: range, colourStops: stops(...range),
  grid: { nx: cells.length, ny: 1, x0: 0, yTop: 0, dx: 1, dy: 1, values: f32ToB64(Float32Array.from(cells)), valid: cells.length },
});
const ends = (r) => { const [g] = rasterLegendGroups([r]); return [g.ramp.minLabel.startsWith("≤"), g.ramp.maxLabel.startsWith("≥")]; };

test("#5615 an end no cell goes past has no mark", () => {
  assert.deepEqual(ends(soil([40, 40, NaN, 200, 510], [40, 324])), [false, true]);
  assert.deepEqual(ends(soil([12, 40, 324, 324], [40, 324], "p2-98")), [true, false]);
  assert.deepEqual(ends(soil([12, 40, 200, 510], [40, 324])), [true, true]);
  assert.deepEqual(ends(soil([40, NaN, 200, 324], [40, 324])), [false, false]);
});

test("#5615 cells given as numbers are read too; a stored lowest and highest still win", () => {
  const r = soil([40, 510], [40, 324]);
  assert.deepEqual(clippedEnds({ ...r, grid: { ...r.grid, values: Float32Array.from([40, 510]) } }, 40, 324), { below: false, above: true });
  assert.deepEqual(clippedEnds({ ...r, gridMin: 3, gridMax: 324 }, 40, 324), { below: true, above: false });
});

test("#5615 a block-averaged grid is judged by its source's range, not by its means", () => {
  const r = soil([60, 300], [40, 324]);
  assert.deepEqual(clippedEnds({ ...r, grid: { ...r.grid, averagedBy: 4, sourceRange: [2, 900] } }, 40, 324), { below: true, above: true });
});
