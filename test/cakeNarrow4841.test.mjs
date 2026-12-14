// TASKS.csv #4841 — the layer-cake grid had square cells sized for the longer side and at least two rows, so a 1,000 x 1 m strip got 7.8 m
// cells and its two rows of nodes at y = -2.9 and -10.7 m: no vertex of the top inside the strip. Each axis now has its own cell size,
// fitted to its span (the nodes sit at cell centres inside the box), and the grid reads back the same on both axes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cakeGrid, gridAt, layerCake } from "../src/lib/layerCake.js";

const inside = (v, e) => v[0] >= e[0] && v[0] <= e[1] && v[1] >= e[2] && v[1] <= e[3];

test("a 1,000 x 1 m strip: every vertex of the top inside it, at the picks' 25 m", () => {
  const e = [0, 1000, 0, 1, 0, 50];
  const top = { meshName: "Top", points: [[0, 0], [1000, 0], [500, 1]].map(([x, y], i) => ({ x, y, z: 25, hole_id: `DH-23-00${i}` })) };
  const r = layerCake([top], e, [10, 2, 5]);
  const s = r.surfaces[0];
  assert.ok(s.vertices.length > 0 && s.faces.length > 0);
  for (const v of s.vertices) { assert.ok(inside(v, e), JSON.stringify(v)); assert.ok(Math.abs(v[2] - 25) < 1e-6); }
});

test("non-divisible and narrow extents: nodes at cell centres inside the box on both axes", () => {
  for (const e of [[0, 1000, 0, 1], [0, 1000, 0, 333], [0, 7, 0, 1000], [100, 101, 200, 200.5], [0, 1000, 0, 1000]]) {
    const g = cakeGrid(e);
    assert.ok(Math.abs(g.xmin + g.nx * g.cellX - e[1]) < 1e-9 && Math.abs(g.ymax - g.ny * g.cellY - e[2]) < 1e-9, JSON.stringify(g));
    assert.ok(g.nx >= 2 && g.ny >= 2);
    const vals = Float64Array.from({ length: g.nx * g.ny }, (_, k) => (k % g.nx) * 3 + Math.floor(k / g.nx) * 7);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const x = g.xmin + (i + 0.5) * g.cellX, y = g.ymax - (j + 0.5) * g.cellY;
      assert.ok(x > e[0] && x < e[1] && y > e[2] && y < e[3]);
      assert.ok(Math.abs(gridAt(vals, g, x, y) - (i * 3 + j * 7)) < 1e-9);
    }
  }
});
