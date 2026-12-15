// TASKS.csv #5034 (Codex audit 35, GS-380) — a panel takes the part of a cell it covers: by the cell's centre, one 5 m panel was given the
// whole 10 x 10 m cell
import test from "node:test";
import assert from "node:assert/strict";
import { blockModelGrid, gridPanels } from "../src/lib/flatPanels.js";

const block = (x, value, dz = 2) => ({ x, y: 5, z: 1, dx: 10, dy: 10, dz, value });

test("5 m panels over one 10 m cell: four panels of 25 m²", () => {
  const r = gridPanels(blockModelGrid([block(5, 5)], 1), { panelM: 5, gtCut: 0, density: 2 });
  assert.equal(r.panels.length, 4);
  for (const p of r.panels) { assert.equal(p.area, 25); assert.equal(p.tonnes, 100); assert.equal(p.gt, 10); }
  assert.equal(r.totals.area, 100); assert.equal(r.totals.tonnes, 400);
});

test("15 m panels over 10 m cells of different grade: each panel's grade is from the area it covers", () => {
  const g = blockModelGrid([block(5, 2), block(15, 8), block(25, 4)], 1);
  const r = gridPanels(g, { panelM: 15, gtCut: 0, density: 2 });
  assert.equal(r.panels.length, 2);
  const [a, b] = r.panels;
  assert.equal(a.area, 150); assert.ok(Math.abs(a.gt - (2 * 2 * 100 + 8 * 2 * 50) / 150) < 1e-9, String(a.gt));
  assert.equal(b.area, 150); assert.ok(Math.abs(b.gt - (8 * 2 * 50 + 4 * 2 * 100) / 150) < 1e-9, String(b.gt));
  assert.equal(r.totals.area, 300); assert.equal(r.totals.tonnes, 1200);
  assert.ok(Math.abs(r.panels.reduce((s, p) => s + p.nodes, 0) - 3) < 1e-9);
});

test("a panel side so small that the panels could not be listed gives nothing", () => {
  const g = blockModelGrid([block(5, 2), block(9995, 2)], 1);
  assert.equal(gridPanels(g, { panelM: 0.01, gtCut: 0, density: 2 }), null);
});
