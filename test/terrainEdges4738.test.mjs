// TASKS.csv #4738 — the terrain derivatives clamped a missing neighbour at the grid's edge to the edge cell itself, so on a plane rising 45°
// (10 m spacing, rows [0, 10, 20]) the edge columns read 26.565° and a curvature of -10 / +10 where the plane has none. A neighbour off the
// grid is now taken as the reflection of the opposite one through the centre (a one-sided difference, exact on a plane), as no-data
// neighbours already were (#3834). Synthetic grids only.
import test from "node:test";
import assert from "node:assert/strict";
import { terrainDerivativeValues, hillshadeValues } from "../src/lib/hillshade.js";

// a plane z = gx * x + gy * (distance south) on a gridW x gridH grid (row 0 = north), node spacing dx, dy
const plane = (gridW, gridH, dx, dy, gx, gy) => Float32Array.from({ length: gridW * gridH }, (_, k) => gx * (k % gridW) * dx + gy * Math.floor(k / gridW) * dy);
const all = (v, f, tol, what) => v.forEach((x, k) => assert.ok(Math.abs(x - f) <= tol, `${what}: node ${k} = ${x}, expected ${f}`));

test("the audit's plane: 45° and no curvature at every node, edges included", () => {
  const z = Float32Array.from([0, 10, 20, 0, 10, 20, 0, 10, 20]);
  all(terrainDerivativeValues("slope", z, 3, 3, 10, 10), 45, 1e-4, "slope");
  all(terrainDerivativeValues("curvature", z, 3, 3, 10, 10), 0, 1e-6, "curvature");
  all(terrainDerivativeValues("aspect", z, 3, 3, 10, 10), 270, 1e-4, "aspect (rising east: faces west)");
});

test("planes along each axis, diagonal, and with unequal spacing: the same slope, aspect and zero curvature everywhere", () => {
  const cases = [
    [6, 5, 10, 10, 0, 1, 45, 0], // rising south: faces north
    [6, 5, 10, 10, 1, 1, (Math.atan(Math.SQRT2) * 180) / Math.PI, 315], // rising south-east: faces north-west
    [7, 4, 10, 5, 0.5, 2, (Math.atan(Math.hypot(0.5, 2)) * 180) / Math.PI, (((Math.atan2(-0.5, 2) * 180) / Math.PI) + 360) % 360], // rising south, a little east: faces north, a little west
  ];
  for (const [w, h, dx, dy, gx, gy, slope, aspect] of cases) {
    const z = plane(w, h, dx, dy, gx, gy);
    all(terrainDerivativeValues("slope", z, w, h, dx, dy), slope, 1e-4, `slope ${gx},${gy}`);
    all(terrainDerivativeValues("aspect", z, w, h, dx, dy), aspect, 1e-3, `aspect ${gx},${gy}`);
    all(terrainDerivativeValues("curvature", z, w, h, dx, dy), 0, 1e-5, `curvature ${gx},${gy}`);
    const hs = hillshadeValues(z, w, h, dx, dy), md = terrainDerivativeValues("hillshade", z, w, h, dx, dy);
    all(hs, hs[w + 1], 1e-6, "hillshade even across the plane");
    all(md, md[w + 1], 1e-6, "multidirectional hillshade even across the plane");
  }
});

test("tiny grids: two nodes give their one difference, a single node or row is flat across", () => {
  all(terrainDerivativeValues("slope", Float32Array.from([0, 10]), 2, 1, 10, 10), 45, 1e-4, "2 x 1");
  all(terrainDerivativeValues("slope", Float32Array.from([0, 10, 0, 10]), 2, 2, 10, 10), 45, 1e-4, "2 x 2");
  all(terrainDerivativeValues("slope", Float32Array.from([5]), 1, 1, 10, 10), 0, 0, "1 x 1");
  all(terrainDerivativeValues("curvature", Float32Array.from([0, 10, 20]), 3, 1, 10, 10), 0, 1e-6, "3 x 1");
});

test("a real bend is still curvature, and the interior is unchanged", () => {
  // a valley along north-south: z = (x - 20)^2 / 10 on 5 columns, 10 m apart
  const w = 5, h = 4, z = Float32Array.from({ length: w * h }, (_, k) => ((k % w) * 10 - 20) ** 2 / 10);
  const c = terrainDerivativeValues("curvature", z, w, h, 10, 10);
  for (let r = 0; r < h; r++) for (let col = 1; col < w - 1; col++) assert.ok(Math.abs(c[r * w + col] - -2 * (2 / 10 / 2) * 100) < 1e-4, `node ${r},${col}: ${c[r * w + col]}`);
});
