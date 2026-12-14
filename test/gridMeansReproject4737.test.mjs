// TASKS.csv #4737 (Codex audit 14, GS-109) — a block-averaged value grid (#2831) keeps each block's highest and lowest value (maxValues /
// minValues), indexed by its cells. A project CRS change resamples the means onto new cells but kept the old arrays (the object spread), so a
// cell's mean could fall outside its own limits: Codex's 4 x 4 grid of uniform blocks 1..16, 32610 -> 32611, showed cell (2, 1) with mean 6.68
// and min = max = 7. The per-cell extremes describe the old cells only, so the move drops them; the source grid's own range (sourceRange) and
// the averaging factor stay, as they still describe the file the means came from.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { blockExtremesAt, averagedInfo } from "../src/lib/gridMeans.js";
import { b64ToF32, f32ToB64 } from "../src/lib/inversion.js";

const grid = () => {
  const v = Float32Array.from({ length: 16 }, (_, i) => i + 1);
  return { nx: 4, ny: 4, x0: 500000, yTop: 5400040, dx: 10, dy: 10, values: f32ToB64(v), valid: 16, averagedBy: 2, sourceSize: [8, 8],
    maxValues: f32ToB64(v), minValues: f32ToB64(v), sourceRange: [1, 16] };
};
const move = () => reprojectProject({ project: { epsg: 32610 }, collars: [], rasters: [{ id: "r1", name: "Synthetic means", grid: grid() }] }, 32610, 32611, {}).fields.rasters[0].grid;

test("#4737 no cell of a moved block-mean grid shows a mean outside its own limits", () => {
  const g = move(), v = b64ToF32(g.values);
  for (let row = 0; row < g.ny; row++) for (let col = 0; col < g.nx; col++) {
    const m = v[row * g.nx + col], ex = blockExtremesAt(g, col, row);
    if (ex && Number.isFinite(m)) assert.ok(ex.min <= m + 1e-6 && m <= ex.max + 1e-6, `cell (${col}, ${row}): mean ${m}, min ${ex.min}, max ${ex.max}`);
  }
});

test("#4737 the old cells' extremes are dropped; the source range and the averaging stay", () => {
  const g = move();
  assert.equal(g.maxValues, undefined);
  assert.equal(g.minValues, undefined);
  assert.deepEqual(g.sourceRange, [1, 16]);
  assert.equal(g.averagedBy, 2);
  assert.deepEqual(averagedInfo(g).source, [1, 16]);
});

test("#4737 a grid that was not averaged moves as before", () => {
  const plain = { ...grid(), averagedBy: 1 };
  delete plain.maxValues; delete plain.minValues; delete plain.sourceRange;
  const g = reprojectProject({ project: { epsg: 32610 }, collars: [], rasters: [{ id: "r1", grid: plain }] }, 32610, 32611, {}).fields.rasters[0].grid;
  assert.deepEqual(Object.keys(g).sort(), Object.keys(plain).sort());
});
