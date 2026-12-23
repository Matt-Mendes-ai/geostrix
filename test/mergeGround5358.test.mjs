// TASKS.csv #5358 — an excavation merged with sloping ground: synthetic pits with known volumes.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeWithGround, groundGrid } from "../src/lib/mergeGround.js";
import { runSolidToolJob } from "../src/lib/solidToolsJob.js";

const ground = (x, y) => (x < 0 || x > 1000 || y < 0 || y > 1000 ? NaN : 500 + 0.1 * x); // a 10 % slope
const bbox = [0, 0, 1000, 1000];
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= want * tol, `${what}: ${got} vs ${want}`);
// a flat-floored pit with vertical walls reaching above the ground: floor [x0,x1] x [y0,y1] at z, walls up to `top`
function boxPit(x0, y0, x1, y1, z, top) {
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], P = [], I = [];
  for (const [x, y] of c) P.push(x, y, z);
  for (const [x, y] of c) P.push(x, y, top);
  I.push(0, 1, 2, 0, 2, 3);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; I.push(i, j, j + 4, i, j + 4, i + 4); }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) };
}
// a cone's frustum: floor radius r0 at z0, opening outwards to radius r1 at z1
function cone(cx, cy, r0, z0, r1, z1, n = 90) {
  const P = [cx, cy, z0], I = [];
  for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; P.push(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a), z0); }
  for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; P.push(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a), z1); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j); }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) };
}

test("a box pit in sloping ground: volume within 1 %, one surface with the whole terrain, the rim on the walls", () => {
  const r = mergeWithGround(boxPit(403, 397, 603, 497, 500, 600), ground, bbox, 10);
  near(r.cutM3, 200 * 100 * (500 + 0.1 * 503 - 500), 0.01, "cut");
  assert.equal(r.whole, true);
  assert.equal(r.fillM3, 0);
  assert.equal(r.gapM, 0); // the walls go above the ground everywhere
  assert.equal(r.offShare, 0);
  const xs = r.positions.filter((_, i) => i % 3 === 0);
  assert.ok(Math.min(...xs) < 1 && Math.max(...xs) > 999);
  // no vertex of the new ground stands above the old one
  for (let i = 0; i < r.positions.length; i += 3) assert.ok(r.positions[i + 2] <= ground(r.positions[i], r.positions[i + 1]) + 0.05);
});

test("a cone frustum meets the slope on its own line: volume within 1 % of the integral", () => {
  const [cx, cy, r0, z0, r1, z1] = [500, 500, 50, 500, 250, 700]; // wall slope 1:1
  // depth of the pit at radius rho, angle a: ground - max(floor, wall)
  let want = 0;
  const nr = 1500, na = 360;
  for (let i = 0; i < nr; i++) {
    const rho = ((i + 0.5) / nr) * r1, wall = z0 + Math.max(0, rho - r0);
    for (let j = 0; j < na; j++) { const d = ground(cx + rho * Math.cos((2 * Math.PI * j) / na), cy) - wall; if (d > 0) want += d * rho * (r1 / nr) * ((2 * Math.PI) / na); }
  }
  const r = mergeWithGround(cone(cx, cy, r0, z0, r1, z1), ground, bbox, 10);
  near(r.cutM3, want, 0.01, "cone");
  assert.equal(r.gapM, 0);
});

test("a rim that stops short of the ground is measured, not walled; past the terrain is a share", () => {
  const low = mergeWithGround(boxPit(403, 397, 603, 497, 500, 520), ground, bbox, 10); // walls 20 m high, ground 40 to 60 m up
  near(low.gapM, 600, 0.01, "gap");
  near(low.rimM, 600, 0.01, "rim");
  const off = mergeWithGround(boxPit(900, 400, 1100, 500, 500, 700), ground, bbox, 10);
  near(off.offShare, 0.5, 0.05, "off");
});

test("above the ground: nothing cut, unless filled", () => {
  const above = boxPit(100, 100, 200, 200, 600, 700);
  assert.equal(mergeWithGround(above, ground, bbox, 10).unchanged, true);
  assert.ok(mergeWithGround(above, ground, bbox, 10, { fill: true }).fillM3 > 0);
  assert.equal(mergeWithGround(boxPit(5000, 0, 5100, 100, 0, 1), ground, bbox, 10).reason, "off-terrain");
});

test("a terrain too big for the cap is kept around the excavation only", () => {
  const g = groundGrid([0, 0, 100000, 100000], { x0: 5000, y0: 5000, x1: 5200, y1: 5100 }, 10);
  assert.equal(g.whole, false);
  assert.deepEqual(g.bounds, { x0: 4800, y0: 4800, x1: 5400, y1: 5300 });
});

test("the job the worker runs takes plain data: a terrain grid, not a function", () => {
  const terrain = { bbox: [0, 0, 1000, 1000], gridW: 101, gridH: 101, elevations: Array.from({ length: 101 * 101 }, (_, i) => 500 + (i % 101)) };
  const r = runSolidToolJob({ kind: "merge", mesh: boxPit(403, 397, 603, 497, 500, 600), terrain: structuredClone(terrain), fill: false });
  assert.ok(Math.abs(r.cutM3 - 200 * 100 * 50.3) < 200 * 100 * 0.5, String(r.cutM3));
});

const turnedAtRandom = (m) => {
  let seed = 7;
  const I = Uint32Array.from(m.indices);
  for (let t = 0; t < I.length; t += 3) if ((seed = (seed * 16807) % 2147483647) % 2) [I[t], I[t + 1]] = [I[t + 1], I[t]];
  return { positions: m.positions, indices: I };
};
const facingDown = ({ positions: P, indices: I }) => {
  let n = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    if ((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]) < -1e-6) n++;
  }
  return n;
};
const both = (a, b) => ({ positions: Float64Array.from([...a.positions, ...b.positions]), indices: Uint32Array.from([...a.indices, ...Array.from(b.indices, (i) => i + a.positions.length / 3)]) });

test("an open pit with random facing, and a pit in two parts: the same volume, the new ground all facing up", () => {
  const one = mergeWithGround(boxPit(403, 397, 603, 497, 500, 600), ground, bbox, 10);
  const random = mergeWithGround(turnedAtRandom(boxPit(403, 397, 603, 497, 500, 600)), ground, bbox, 10);
  near(random.cutM3, one.cutM3, 1e-6, "random facing");
  assert.equal(facingDown(random), 0);
  const second = boxPit(103, 697, 203, 797, 480, 600);
  const two = mergeWithGround(turnedAtRandom(both(boxPit(403, 397, 603, 497, 500, 600), second)), ground, bbox, 10);
  near(two.cutM3, 200 * 100 * 50.3 + 100 * 100 * (500 + 0.1 * 153 - 480), 0.01, "two parts");
  assert.equal(facingDown(two), 0);
});

test("the pit keeps its own triangles away from the ground", () => {
  const pit = cone(500, 500, 50, 500, 250, 700); // 270 triangles
  const r = mergeWithGround(pit, ground, bbox, 10);
  const groundTriangles = 2 * 100 * 100;
  assert.ok(r.indices.length / 3 < groundTriangles + 3000, String(r.indices.length / 3));
});
