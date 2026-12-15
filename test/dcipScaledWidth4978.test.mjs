// TASKS.csv #4978 — a chained-scale line's section boxes are scaled along the line, so neighbours still meet
import test from "node:test";
import assert from "node:assert/strict";
import { lineGeometry, sectionCells } from "../src/lib/dcip.js";

const result = { cells: { s: [5, 15], z: [0, 0], ds: [10, 10], dz: [5, 5], support: [1, 1], resistivity: [1, 2] } };

test("#4978 widths along the line follow the chaining scale; the thickness across does not", () => {
  for (const k of [2, 0.5, 1]) {
    const [a, b] = sectionCells(result, lineGeometry([0, 0], [100, 0], k), "resistivity", 7);
    assert.deepEqual([a.x, b.x, a.dx, b.dx, a.dy], [5 * k, 15 * k, 10 * k, 10 * k, 7], `scale ${k}`);
    const [n] = sectionCells(result, lineGeometry([0, 0], [0, 100], k), "resistivity", 7);
    assert.deepEqual([n.dy, n.dx], [10 * k, 7], `north, scale ${k}`);
  }
});
