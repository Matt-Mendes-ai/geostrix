// TASKS.csv #5242 — "Build the blocks" on a folded stack. Each column was coded from every top's HIGHEST crossing, so where a top folds
// back (an overturned limb crosses a column three times) every block under the first crossing took the older unit, and comparing highest
// crossings reported "crossing tops" that were only the fold (synthetic folded case: 26 of 7,128 columns, all 26 in the 303 fold-back
// columns; 16.6 % of the blocks unlike the truth). And the block floor was the lowest top minus a quarter of the stack's height (-92 m),
// not the floor of the model box the run solved in (-229 m), so its volumes did not reach the run's own. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surfacesToBlock, runBoxFloor } from "../src/lib/surfaceSolids.js";

// a polyline in x-z extruded along y (0..Y): a surface whose columns meet it once per segment over them
const Y = 40;
function sheet(name, pts) {
  const pos = [], idx = [];
  pts.forEach(([x, z]) => { pos.push(x, 0, z, x, Y, z); });
  for (let k = 0; k + 1 < pts.length; k++) { const a = 2 * k; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return { name, unit: name.replace(/^Top of /, ""), role: "top", positions: new Float64Array(pos), indices: new Uint32Array(idx) };
}
// crossings of a polyline at x (the segments over x)
const crossings = (pts, x) => { const out = []; for (let k = 0; k + 1 < pts.length; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1]; if ((x - x0) * (x - x1) < 0) out.push(z0 + ((z1 - z0) * (x - x0)) / (x1 - x0)); } return out; };
// below a surface that reaches the top of the column: an odd number of crossings above the point
const below = (pts, x, z) => crossings(pts, x).filter((h) => h > z).length % 2 === 1;

// a Z fold of the top of XX: upper limb at 100, overturned middle limb back from x 100 to 20, lower limb on to x 120
const ZX = [[0, 100], [100, 100], [20, 60], [120, 20]];
const ext = [0, 120, 0, Y, 0, 160];

function coded(r, x, z) {
  const [nx, ny, nz] = r.block.resolution, [x0, x1, , , z0, z1] = r.block.extent;
  const i = Math.floor(((x - x0) / (x1 - x0)) * nx), k = Math.floor(((z - z0) / (z1 - z0)) * nz);
  const id = r.block.ids[i * ny * nz + 0 * nz + k];
  return id ? r.block.labels[id - 1] : null;
}

test("#5242 a top that folds back: each block takes the unit the fold puts there, not the one under the highest crossing", () => {
  const r = surfacesToBlock({ tops: [sheet("Top of YY", [[0, 140], [120, 140]]), sheet("Top of XX", ZX)], extent: ext, cell: 2, extend: false });
  let wrong = 0, n = 0;
  for (let x = 1; x < 120; x += 2) for (let z = 1; z < 140; z += 2) {
    const want = below(ZX, x, z) ? "XX" : "YY";
    n++; if (coded(r, x, z) !== want) wrong++;
  }
  assert.equal(wrong, 0, `${wrong} of ${n} blocks coded unlike the fold`);
  // between the overturned and the lower limb the rock is YY again (two crossings above it)
  assert.equal(coded(r, 60, 50), "YY");
  assert.equal(coded(r, 60, 90), "XX");
});

test("#5242 counted from below: a fold whose upper limb was cut at the ground is still coded right under the ground", () => {
  const ground = () => 99; // the upper limb (at 100) is above it and was clipped away
  const clipped = sheet("Top of XX", ZX.slice(1));
  const r = surfacesToBlock({ tops: [sheet("Top of YY", [[0, 140], [120, 140]]), clipped], extent: ext, cell: 2, extend: false, ground });
  let wrong = 0;
  for (let x = 21; x < 120; x += 2) for (let z = 1; z < 99; z += 2) if (coded(r, x, z) !== (below(ZX, x, z) ? "XX" : "YY")) wrong++;
  assert.equal(wrong, 0);
});

test("#5242 a folded pair whose younger top's upper limb is eroded: no crossing tops, and the blocks follow both folds", () => {
  // YY folds with XX, 10 m outside it: over XX on the upright limbs, under it on the overturned one. Its upper limb (at 110) is above
  // the ground (105), so its highest crossing is its overturned limb, under XX's upper limb: read by highest crossings the tops
  // "crossed" in some 30 columns of each row
  const YYfull = [[0, 110], [108, 110], [104, 96], [35, 56], [120, 30]], YYcut = YYfull.slice(1);
  const ground = () => 105;
  const r = surfacesToBlock({ tops: [sheet("Top of YY", YYcut), sheet("Top of XX", ZX)], extent: ext, cell: 2, extend: false, ground });
  assert.equal(r.inverted.crossingTops, 0);
  let wrong = 0;
  for (let x = 37; x < 120; x += 2) for (let z = 1; z < 105; z += 2) {
    const want = below(ZX, x, z) ? "XX" : below(YYfull, x, z) ? "YY" : null;
    if (coded(r, x, z) !== want) wrong++;
  }
  assert.equal(wrong, 0);
});

test("#5242 tops that do cross, with no fold, are still counted", () => {
  const r = surfacesToBlock({ tops: [sheet("Top of YY", [[0, 90], [120, 90]]), sheet("Top of XX", [[0, 80], [120, 100]])], extent: ext, cell: 2, extend: false });
  assert.ok(r.inverted.crossingTops > 0);
});

test("#5242 the block floor of a stack's surfaces is the floor of the model box they were solved in", () => {
  const p = (runId, extent, extentOrigin) => ({ params: { runId, extent, extentOrigin } });
  assert.equal(runBoxFloor([p("gempy_1", [-1000, 950, -914, 936, -667, 274], [600925, 6200838, 437.5]), p("gempy_1", [-1000, 950, -914, 936, -667, 274], [600925, 6200838, 437.5])]), -229.5);
  assert.equal(runBoxFloor([p("gempy_1", [0, 1, 0, 1, -10, 10], [0, 0, 0]), p("gempy_2", [0, 1, 0, 1, -20, 10], [0, 0, 0])]), null); // two runs: no one box
  assert.equal(runBoxFloor([{ params: {} }]), null); // imported or explicit: none
  const src = readFileSync(new URL("../src/components/SurfaceSolidsPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /runBoxFloor\(/);
});
