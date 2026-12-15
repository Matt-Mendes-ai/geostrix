// TASKS.csv #5033 (Codex audit 35, GS-379) — a block's whole plan footprint is in the panels: the grid took the smaller side as its cell and
// credited one cell per block, so a 10 x 20 m block counted 100 of its 200 m²
import test from "node:test";
import assert from "node:assert/strict";
import { blockModelGrid, gridPanels } from "../src/lib/flatPanels.js";

const block = (x, y, dx, dy, value = 5, z = 1, dz = 2) => ({ x, y, z, dx, dy, dz, value });
const totals = (cells, panelM = 1000) => gridPanels(blockModelGrid(cells, 1), { panelM, gtCut: 0, density: 2 }).totals;

test("a 10 x 20 m block of 2 m at density 2: 200 m² and 800 t", () => {
  const t = totals([block(5, 10, 10, 20)]);
  assert.equal(t.area, 200); assert.equal(t.tonnes, 800); assert.equal(t.grade, 5); assert.equal(t.thick, 2);
});

test("square, rectangular and mixed-size blocks: the area and tonnes are the sum of the blocks'", () => {
  const sets = [
    [block(5, 5, 10, 10), block(15, 5, 10, 10)],
    [block(10, 2.5, 20, 5), block(10, 7.5, 20, 5), block(30, 5, 20, 10)],
    [block(5, 5, 10, 10), block(11.25, 1.25, 2.5, 2.5), block(15, 7.5, 10, 5)], // a sub-blocked model
    [block(5, 7.5, 10, 15), block(15, 5, 10, 10, 9)],
  ];
  for (const cells of sets) {
    const area = cells.reduce((s, c) => s + c.dx * c.dy, 0), t = totals(cells);
    assert.ok(Math.abs(t.area - area) < 1e-6, `area ${t.area} of ${area}`);
    assert.ok(Math.abs(t.tonnes - area * 2 * 2) < 1e-6, `tonnes ${t.tonnes}`);
    const metal = cells.reduce((s, c) => s + c.dx * c.dy * c.dz * c.value, 0);
    assert.ok(Math.abs(t.gtArea - metal) < 1e-6, `grade × volume ${t.gtArea} of ${metal}`);
  }
});

test("blocks stacked in a column add their thickness, not their area", () => {
  const t = totals([block(5, 10, 10, 20, 5, 1), block(5, 10, 10, 20, 5, 3)]);
  assert.equal(t.area, 200); assert.equal(t.thick, 4); assert.equal(t.tonnes, 1600);
});

test("blocks off any common lattice: still the blocks' own area and volume", () => {
  const cells = [block(5, 5, 10, 10), block(15.0004, 5, 10, 10), block(5, 18.333333, 10, 10)];
  const t = totals(cells);
  assert.ok(Math.abs(t.area - 300) < 0.5, `area ${t.area}`);
  assert.ok(Math.abs(t.tonnes - 1200) < 2, `tonnes ${t.tonnes}`);
});
