// TASKS.csv #4618 (#4612's follow-up) — on a widened Cross-section sheet the ground past the section's ends stopped up to one DEM cell short of
// the frame's edges. The section window now puts one ground point exactly at each frame edge, interpolated between the terrain samples either
// side of it, and never past the terrain's own extent: groundPastEnds adds a sample exactly where the line leaves the grid. Synthetic grids only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groundPastEnds, sampleTerrainElevation } from "../src/lib/viewer/geomath.js";
import { groundToFrame } from "../src/lib/sectionGround.js";

// a 2 km grid of 10 m cells, z = f(x, y) at its nodes (row 0 = north)
const grid = (f, size = 2000, cell = 10) => {
  const n = size / cell + 1, elevations = new Float64Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) elevations[r * n + c] = f(c * cell, size - r * cell);
  return { bbox: [0, 0, size, size], gridW: n, gridH: n, elevations };
};

test("#4618 a plane: a point exactly at each frame edge, at the terrain's height there", () => {
  const plane = (x, y) => 500 + 0.1 * x + 0.05 * y, t = grid(plane);
  const a = { x: 900, y: 1000 }, b = { x: 1100, y: 1000 };
  const g = groundToFrame(groundPastEnds(t, a, b), -250.3, 450.7); // edges between two samples
  assert.equal(g[0].d, -250.3);
  assert.equal(g[g.length - 1].d, 450.7);
  for (const p of [g[0], g[g.length - 1]]) assert.ok(Math.abs(p.z - plane(900 + p.d, 1000)) < 1e-6, `z at the edge d ${p.d}`);
  assert.ok(g.slice(1, -1).every((p) => p.d > -250.3 && p.d < 450.7), "the rest strictly inside");
});

test("#4618 a curved grid on a diagonal line: the edge point is within a centimetre of the bilinear terrain there", () => {
  const t = grid((x, y) => 400 + 0.0001 * x * y + 20 * Math.sin(x / 150));
  const a = { x: 700, y: 650 }, b = { x: 900, y: 850 }, len = Math.hypot(200, 200), u = [200 / len, 200 / len];
  for (const [lo, hi] of [[-180.37, 461.9], [-95.01, 377.77]]) {
    const g = groundToFrame(groundPastEnds(t, a, b), lo, hi);
    for (const p of [g[0], g[g.length - 1]]) {
      const want = sampleTerrainElevation(t, a.x + u[0] * p.d, a.y + u[1] * p.d);
      assert.ok(Math.abs(p.z - want) < 0.01, `d ${p.d}: ${p.z} against ${want}`);
    }
    assert.deepEqual([g[0].d, g[g.length - 1].d], [lo, hi]);
  }
});

test("#4618 the terrain ends before the frame: the line ends at the terrain's edge, never extrapolated", () => {
  const plane = (x, y) => 500 + 0.1 * x + 0.05 * y, t = grid(plane);
  const a = { x: 100, y: 1000 }, b = { x: 300, y: 1000 }; // 100 m inside the grid's west edge
  const wide = groundPastEnds(t, a, b);
  assert.equal(wide[0].d, -100, "a sample exactly on the west edge");
  assert.ok(Math.abs(wide[0].z - plane(0, 1000)) < 1e-6);
  const g = groundToFrame(wide, -300, 500);
  assert.equal(g[0].d, -100, "no point at the frame edge west of the grid");
  assert.equal(g[g.length - 1].d, 500, "the east edge, on the grid, has its point");
  // a diagonal line leaving through the north-east corner region: the crossing sample is on the bbox, not a rounding off it
  const ne = groundPastEnds(t, { x: 1800, y: 1700 }, { x: 1900, y: 1800 });
  const last = ne[ne.length - 1], s = Math.SQRT1_2;
  assert.ok(Math.abs(1800 + s * last.d - 2000) < 1e-6 || Math.abs(1700 + s * last.d - 2000) < 1e-6, "the last sample is on the grid's edge");
});

test("#4618 a gap in the samples (a fill or off the grid) is not bridged to a frame edge", () => {
  const wide = [0, 10, 20, 30, 40, 100, 110, 120].map((d) => ({ d, z: 100 + d }));
  assert.equal(groundToFrame(wide, 60, 115)[0].d, 100, "the frame edge falls in the gap: the line starts at the next sample");
  assert.deepEqual(groundToFrame(wide, 15, 115).map((p) => p.d), [15, 20, 30, 40, 100, 110, 115]);
  assert.equal(groundToFrame(wide, 15, 115)[0].z, 115);
  assert.equal(groundToFrame(wide, 15, 500).at(-1).d, 120, "past the last sample: no point");
  assert.equal(groundToFrame([], 0, 1), null);
  assert.equal(groundToFrame(wide, 5, 5), null);
});

test("#4618 still at most 800 points with both edge samples, and the section window uses it", () => {
  const fine = { bbox: [0, 0, 20000, 20000], gridW: 2001, gridH: 2001, elevations: new Float32Array(2001 * 2001) };
  const g = groundPastEnds(fine, { x: 500, y: 10000 }, { x: 19500, y: 10000 }); // runs off the grid at both ends
  assert.ok(g.length <= 800, `${g.length}`);
  assert.equal(g[0].d, -500);
  assert.equal(g[g.length - 1].d, 19500);
  const w = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.match(w, /const wideGround = spanWide && data\.elevationProfileWide\?\.length > 1 \? groundToFrame\(data\.elevationProfileWide, minL, maxL\) : null;/);
});
