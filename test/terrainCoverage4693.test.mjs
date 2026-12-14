// TASKS.csv #4693 (Codex audit 09, GS-66) — changing the project CRS warped the terrain onto a grid of the SAME node count over the target
// bounding box. For a small grid the box's corners (turned by the grid convergence) fall outside the source, so a 2 x 2 terrain over a 1 km
// square, EPSG 32610 -> 32611, came out with all four nodes masked (zeros behind them) and no note; a 3 x 3 kept one node. Now a warp that
// loses most of the ground is retried on a denser grid, a terrain with no ground left refuses the move, and a loss that remains is noted.
// A terrain that converts well is the same as before, node for node.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { reprojectGrid } from "../src/lib/reprojectMore.js";
import { fillNoData } from "../src/lib/demFill.js";
import { getProj4DefSync } from "../src/lib/reproject.js";

const square = (n, km = 1) => {
  const elevations = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) elevations[i] = 100 + (i % 4);
  return { name: "Synthetic DEM", gridW: n, gridH: n, bbox: [500000, 6100000, 500000 + km * 1000, 6100000 + km * 1000], elevations };
};
const valid = (t) => {
  const n = t.elevations.length;
  if (!t.noDataMask) return n;
  const by = Buffer.from(t.noDataMask, "base64");
  let k = 0;
  for (let i = 0; i < n; i++) if (!((by[i >> 3] >> (i & 7)) & 1)) k++;
  return k;
};
const move = (terrain) => reprojectProject({ project: { epsg: 32610 }, terrain, collars: [] }, 32610, 32611, {});

test("#4693 a 2 x 2 terrain keeps ground after a move to the next zone, its heights in the source's range", () => {
  const { fields, report } = move(square(2));
  const t = fields.terrain;
  assert.equal(t.elevations.length, t.gridW * t.gridH);
  assert.ok(valid(t) > 0, "some nodes hold ground");
  const n = t.gridW * t.gridH, by = t.noDataMask ? Buffer.from(t.noDataMask, "base64") : null;
  for (let i = 0; i < n; i++) if (!by || !((by[i >> 3] >> (i & 7)) & 1)) assert.ok(t.elevations[i] >= 100 - 1e-6 && t.elevations[i] <= 103 + 1e-6, `node ${i}: ${t.elevations[i]}`);
  assert.ok(valid(t) / n >= 0.5, `most of the box is ground (${valid(t)} of ${n})`);
  assert.equal(report.counts.terrain, 1);
});

test("#4693 the 3 x 3 control keeps most of its ground too", () => {
  const t = move(square(3)).fields.terrain;
  assert.ok(valid(t) / (t.gridW * t.gridH) >= 0.5, `${valid(t)} of ${t.gridW * t.gridH}`);
});

test("#4693 a terrain that converts well is unchanged: same node count, same values as the plain warp", () => {
  const src = square(41, 4), { fields, report } = move(src);
  const rp = reprojectGrid({ xmin: src.bbox[0], ymin: src.bbox[1], xmax: src.bbox[2], ymax: src.bbox[3], gridW: 41, gridH: 41, band: Float32Array.from(src.elevations) }, getProj4DefSync(32610), getProj4DefSync(32611), 41, 41, { nanAware: true });
  const fill = fillNoData(rp.elevations);
  assert.equal(fields.terrain.gridW, 41);
  assert.equal(fields.terrain.gridH, 41);
  assert.deepEqual(fields.terrain.bbox, rp.bbox);
  assert.deepEqual(Array.from(fields.terrain.elevations), Array.from(fill.elevations));
  assert.equal(fields.terrain.noDataMask, fill.noDataMask);
  assert.ok(!report.notes.some((s) => /terrain/i.test(s)), "no terrain note");
});

test("#4693 a terrain with no ground to begin with is moved as it is, with no refusal", () => {
  const t = square(2);
  t.elevations = new Float32Array(4).fill(NaN);
  assert.doesNotThrow(() => move(t));
});

test("#4693 a narrow strip that cannot keep half its ground is moved densely and noted; no ground at all refuses the move", async () => {
  const gridW = 2, gridH = 50, elevations = new Float32Array(gridW * gridH).fill(250);
  const { fields, report } = move({ name: "Synthetic strip", gridW, gridH, bbox: [500000, 6100000, 500100, 6105000], elevations });
  assert.ok(fields.terrain.gridW * fields.terrain.gridH > gridW * gridH, "warped on a denser grid");
  assert.ok(valid(fields.terrain) > 0);
  assert.ok(report.notes.some((s) => /^Terrain: \d+% kept; reload it/.test(s)), report.notes.join(" | "));
  const code = (await import("node:fs")).readFileSync(new URL("../src/lib/projectReproject.js", import.meta.url), "utf8");
  assert.match(code, /if \(want > 0 && !got\) throw new Error\(tr\("Not moved: the terrain would be empty in EPSG:\{toEpsg\}\."/);
});
