// TASKS.csv #4942 (Codex audit 29, GS-294) — on an exact regional plane (a 5 x 5 Float32 grid, 10 m, 100 + 2 x column + 3 x row, indices 1 and 3
// missing) tilt-depth reported five contacts: with the plane removed nothing is left but roundoff, and the tilt's angle turned those
// residual derivatives (~1e-14) into full-range angles. A node whose residual gradient is negligible beside the grid's own numbers (under a
// millionth of its largest value per cell) now has no tilt, so no contact. Synthetic grids.
import test from "node:test";
import assert from "node:assert/strict";
import { tiltDepth, applyGridFilter } from "../src/lib/gridFilters.js";

const plane = (holes = [], bump = 0) => {
  const values = new Float32Array(25);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) values[r * 5 + c] = 100 + 2 * c + 3 * r + (r === 2 && c === 2 ? bump : 0);
  for (const k of holes) values[k] = NaN;
  return { nx: 5, ny: 5, dx: 10, dy: 10, values };
};

test("an exact plane, with and without gaps: no tilt, no contact", () => {
  for (const holes of [[1, 3], []]) {
    assert.equal(tiltDepth(plane(holes)).count, 0, `holes ${holes}`);
    assert.ok(applyGridFilter(plane(holes), "tilt").values.every((v) => !Number.isFinite(v)));
  }
});

test("a small resolved anomaly on the same plane still has its tilt and contacts (the control)", () => {
  const t = applyGridFilter(plane([1, 3], 2), "tilt").values;
  assert.ok(t.filter(Number.isFinite).length >= 20);
  assert.ok(tiltDepth(plane([1, 3], 2)).count > 0);
});
