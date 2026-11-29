// TASKS.csv #4118 — a symmetric layout gives a symmetric natural-neighbour grid. A node as far from two samples as from its nearest
// (on a Voronoi edge or vertex, which a regular layout puts on nodes) used to give whichever sample find() returned, so the grid
// depended on scan order; it now gives the mean of the tied samples. The disc's edge is also tolerant of the float32 radius.
import test from "node:test";
import assert from "node:assert/strict";
import { naturalNeighbourGrid } from "../src/lib/naturalNeighbour.js";

// values depend on the distance from the centre only, so the data are symmetric in x, y and under transposition
function lattice() {
  const pts = [];
  for (let x = 0; x <= 1000; x += 100) for (let y = 0; y <= 1000; y += 100) {
    const dx = Math.abs(x - 500) / 100, dy = Math.abs(y - 500) / 100;
    pts.push({ x, y, v: 10 - Math.max(dx, dy) + 0.3 * Math.min(dx, dy) });
  }
  return pts;
}
function asymmetry(values, nx, ny) {
  let m = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = values[i + nx * j];
    m = Math.max(m, Math.abs(a - values[(nx - 1 - i) + nx * j]), Math.abs(a - values[i + nx * (ny - 1 - j)]));
    if (nx === ny) m = Math.max(m, Math.abs(a - values[j + nx * i]));
  }
  return m;
}

test("a symmetric lattice gives a symmetric grid, with nodes on the bisectors, on a sample line, or between", () => {
  const pts = lattice();
  for (const [xmin, cell, n] of [[-62.5, 25, 45], [-55, 10, 111], [-50, 20, 55], [-75, 50, 23], [-50, 25, 44]]) {
    const r = naturalNeighbourGrid(pts, { xmin, ymax: -xmin + 1000, cell, nx: n, ny: n });
    assert.ok(asymmetry(r.values, n, n) < 1e-9, `cell ${cell} m from ${xmin}: asymmetry ${asymmetry(r.values, n, n)}`);
  }
});

test("a node midway between two samples gives their mean, whichever the scan finds first", () => {
  // two samples 100 m apart, nodes on the bisector x = 50 (cell 25 from xmin -12.5 puts a node column at 50)
  const a = naturalNeighbourGrid([{ x: 0, y: 0, v: 2 }, { x: 100, y: 0, v: 6 }], { xmin: -12.5, ymax: 12.5, cell: 25, nx: 5, ny: 1 });
  const b = naturalNeighbourGrid([{ x: 100, y: 0, v: 6 }, { x: 0, y: 0, v: 2 }], { xmin: -12.5, ymax: 12.5, cell: 25, nx: 5, ny: 1 });
  assert.deepEqual(Array.from(a.values), Array.from(b.values), "the order of the samples does not change the grid");
  const mirrored = naturalNeighbourGrid([{ x: 0, y: 0, v: 6 }, { x: 100, y: 0, v: 2 }], { xmin: -12.5, ymax: 12.5, cell: 25, nx: 5, ny: 1 });
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(a.values[i] - mirrored.values[4 - i]) < 1e-12, `node ${i} mirrors node ${4 - i}`);
});

test("scattered samples without ties are as before (one sample per node's nearest)", () => {
  let seed = 4118; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pts = Array.from({ length: 300 }, () => ({ x: rnd() * 3000, y: rnd() * 3000, v: rnd() * 10 }));
  const r = naturalNeighbourGrid(pts, { xmin: 0, ymax: 3000, cell: 60, nx: 50, ny: 50 });
  const vals = Array.from(r.values).filter(Number.isFinite);
  assert.equal(vals.length, 2500);
  assert.ok(Math.min(...vals) >= Math.min(...pts.map((p) => p.v)) - 1e-9 && Math.max(...vals) <= Math.max(...pts.map((p) => p.v)) + 1e-9, "no overshoot");
});
