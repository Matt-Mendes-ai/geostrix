// TASKS.csv #4736 — grid -> survey took every stride-th node from (0, 0): a sparse grid gave no stations, or all of them past the cap.
// Made-up grids.
import test from "node:test";
import assert from "node:assert/strict";
import { gridToSurveyRows } from "../src/lib/raster.js";

const raster = (nx, ny, keep) => {
  const v = new Float32Array(nx * ny).fill(NaN);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (keep(i, j)) v[j * nx + i] = i + j;
  return { name: "g", grid: { nx, ny, x0: 1000, yTop: 5000, dx: 10, dy: 10, values: Buffer.from(v.buffer).toString("base64") } };
};
const inside = (rows, nx, ny) => { for (const r of rows) { assert.equal(r.value, (r.x - 1000) / 10 + (5000 - r.y) / 10); assert.ok(r.x >= 1000 && r.x <= 1000 + 10 * (nx - 1) && r.y <= 5000 && r.y >= 5000 - 10 * (ny - 1)); } };

for (const [what, keep] of [["even rows and columns", (i, j) => !(i % 2) && !(j % 2)], ["odd rows and columns", (i, j) => i % 2 && j % 2], ["every node", () => true]]) {
  test(`400 x 400, ${what}: stations within the cap, spread over the grid`, () => {
    const { rows, stride, spacing } = gridToSurveyRows(raster(400, 400, keep));
    assert.ok(rows.length > 5000 && rows.length <= 20000, `${rows.length}`);
    inside(rows, 400, 400);
    assert.deepEqual(spacing, [10 * stride, 10 * stride]);
    for (const q of [(r) => r.x < 3000 && r.y > 3000, (r) => r.x >= 3000 && r.y <= 3000]) assert.ok(rows.filter(q).length > rows.length / 5);
  });
}

test("a narrow strip and a single node are not empty; a small grid keeps every node", () => {
  const strip = gridToSurveyRows(raster(500, 500, (i) => i === 301), 100);
  assert.ok(strip.rows.length >= 50 && strip.rows.length <= 100, `${strip.rows.length}`);
  assert.equal(gridToSurveyRows(raster(101, 101, (i, j) => i === 99 && j === 57), 1).rows.length, 1);
  const small = gridToSurveyRows(raster(20, 10, () => true));
  assert.equal(small.rows.length, 200);
  assert.equal(small.stride, 1);
  assert.equal(gridToSurveyRows(raster(5, 5, () => false)).rows.length, 0);
});
