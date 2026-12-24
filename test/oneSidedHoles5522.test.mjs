// TASKS.csv #5522 — 'between holes' and Grade-tonnage's interpolated blocks: judged on the drill holes within the search, not on the 16 samples kept (the two
// nearest holes); the flag goes to the block CSV. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, summarizeSupport } from "../src/lib/estimation.js";
import { blockModelCsvTextSync, blockModelRows, blockModelParamLines } from "../src/lib/blockModelExport.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";

const rad = Math.PI / 180;
// holes collared at the given points, `len` m long, sampled every 2 m
const holes = (cs, len = 200) => cs.flatMap(([x, y, az = 0, dip = -90], i) => Array.from({ length: len / 2 }, (_, k) => { const d = 2 * k + 1, h = d * Math.cos(dip * rad); return { hole_id: `DH-${i + 1}`, x: x + h * Math.sin(az * rad), y: y + h * Math.cos(az * rad), z: d * Math.sin(dip * rad), length: 2, from: d - 1, to: d + 1, value: 1 }; }));
const grid = (n, step, az, dip) => Array.from({ length: n * n }, (_, i) => [(i % n) * step, Math.floor(i / n) * step, az, dip]);
const run = (pts, b, search = 170) => estimateBlockModel(pts, { bounds: b, cellSize: { dx: 10, dy: 10, dz: 10 }, maxBlocks: 1e6, method: "idw2", searchRadius: search, minSamples: 1, maxSamples: 16, minHoles: 2, materialHoles: true, support: true }).cells;
const kept = (cells) => cells.filter((c) => c.support === "interpolated" && !c.oneSided);

for (const [name, az, dip] of [["vertical", 0, -90], ["inclined", 90, -60]]) test(`a ${name} grid: the blocks inside the drilling count as interpolated, those outside it do not`, () => {
  const cells = run(holes(grid(5, 60, az, dip)), { xmin: -80, xmax: 420, ymin: -80, ymax: 320, zmin: -150, zmax: 0 });
  const shift = (c) => (dip === -90 ? 0 : -c.z / Math.tan(60 * rad)); // where the holes are at this depth
  const inside = cells.filter((c) => c.z < -30 && c.z > -130 && c.x > shift(c) + 20 && c.x < shift(c) + 220 && c.y > 20 && c.y < 220);
  const outside = cells.filter((c) => c.y < -30 || c.y > 270);
  assert.ok(inside.length > 1000 && kept(inside).length > 0.97 * inside.length, `${kept(inside).length} of ${inside.length} inside`);
  assert.ok(outside.length > 1000 && kept(outside).length < 0.03 * outside.length, `${kept(outside).length} of ${outside.length} outside`);
});

test("two holes facing each other across a block are round it; two on one side are not", () => {
  const two = run(holes([[0, 0], [80, 6]]), { xmin: -60, xmax: 140, ymin: -60, ymax: 60, zmin: -150, zmax: 0 }), at = (cells, x, y) => cells.find((c) => Math.abs(c.x - x) < 6 && Math.abs(c.y - y) < 6 && Math.abs(c.z + 95) < 6);
  assert.ok(at(two, 45, 5) && at(two, 45, 5).support !== "unsupported" && !at(two, 45, 5).oneSided);
  // an L of holes: the corner block outside them is bracketed along x, y and z, but every hole is on one side of it
  const L = run(holes([[0, 0], [60, -60], [120, -120], [180, -180]]), { xmin: -40, xmax: 220, ymin: -220, ymax: 40, zmin: -150, zmax: 0 });
  const c = at(L, 125, -65);
  assert.equal(c.support, "interpolated"); assert.equal(c.oneSided, true);
});

test("the flag is in the CSV, so the table of interpolated blocks can be built again from it", () => {
  const cells = run(holes([[0, 0], [60, -60], [120, -120], [180, -180]]), { xmin: -40, xmax: 220, ymin: -220, ymax: 40, zmin: -150, zmax: 0 }), model = { name: "M", property: "Cu_pct", params: { unit: "%" }, cells };
  const one = cells.filter((c) => c.oneSided).length;
  assert.ok(one > 0);
  const [head, ...rows] = blockModelCsvTextSync(model).split("\r\n").map((l) => l.split(",")), S = head.indexOf("SUPPORT"), O = head.indexOf("ONE_SIDED"), V = head.indexOf("XINC");
  assert.ok(O > 0 && rows.filter((r) => r[O] === "1").length === one);
  assert.equal(blockModelRows(model).filter((r) => r.ONE_SIDED === 1).length, one);
  assert.ok(blockModelParamLines(model).some((l) => /^ONE_SIDED: 1 = /.test(l)));
  const fromCsv = rows.filter((r) => r[S] === "interpolated" && r[O] !== "1").length;
  assert.equal(fromCsv, kept(cells).length); assert.ok(V > 0);
  const t = gradeTonnageTable(cells, { cutoffs: [0.5], density: 2.7, interpolatedOnly: true });
  assert.equal(t[0].blocks, fromCsv);
});

test("the summary says what the count is", () => {
  assert.match(summarizeSupport({ interpolated: 10, extrapolated: 5, unsupported: 0, oneSided: 3 }), /3 have the holes within the search on one side of them only/);
});
