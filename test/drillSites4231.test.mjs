// TASKS.csv #4231 (Kendal review, remainder of #4213) — Min distinct holes: holes of one pad (the #4293 pad rule) count once where the samples
// they give the block lie within the pad distance of each other (Main's rule B), and Grade-tonnage's 'only interpolated' and its Interpolated share leave out the blocks between holes whose samples used do not
// surround them (oneSided, #3275), read from a per-block flag. Synthetic holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimateBlockModel, siteCounter, retallyKeptCells } from "../src/lib/estimation.js";
import { cellsFromColumns } from "../src/lib/estimationCells.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";

// pad A: two holes from one collar, fanned east and west; B and C single holes 400 m away
const hole = (id, x0, y0, dipDeg, azDeg, len = 240) => {
  const out = [], d = (dipDeg * Math.PI) / 180, a = (azDeg * Math.PI) / 180;
  for (let md = 1; md < len; md += 2) { const r = md * Math.cos(d); out.push({ x: x0 + r * Math.sin(a), y: y0 + r * Math.cos(a), z: 500 - md * Math.sin(d), value: 100 + (md % 37), hole_id: id, length: 2 }); }
  return out;
};
const pts = [...hole("DH-23-001", 0, 0, 60, 90), ...hole("DH-23-002", 0, 0, 60, 270), ...hole("DH-23-003", 400, 0, 70, 0), ...hole("DH-23-004", 0, 400, 70, 180)];

test("holes of one pad count once where their samples lie together; fans spread apart at depth count apart", () => {
  const sites = siteCounter(pts, 2);
  const at = (id, md0, md1) => pts.filter((p) => p.hole_id === id).slice(Math.floor(md0 / 2), Math.floor(md1 / 2)).map((p) => ({ hole_id: id, p }));
  const H = (...ids) => new Set(ids);
  assert.equal(sites(H("DH-23-001", "DH-23-002"), [...at("DH-23-001", 0, 10), ...at("DH-23-002", 0, 10)]), 1); // by the shared collar
  assert.equal(sites(H("DH-23-001", "DH-23-002"), [...at("DH-23-001", 180, 200), ...at("DH-23-002", 180, 200)]), 2); // ~180 m apart down the fan
  assert.equal(sites(H("DH-23-001", "DH-23-003"), [...at("DH-23-001", 0, 10), ...at("DH-23-003", 0, 10)]), 2); // another site
  assert.equal(sites(H("DH-23-001", "DH-23-002", "DH-23-003"), [...at("DH-23-001", 0, 10), ...at("DH-23-002", 0, 10), ...at("DH-23-003", 0, 10)]), 2);
  assert.equal(siteCounter(pts, 1)(H("DH-23-001", "DH-23-002"), []), 2); // Min 1: nothing to count
});

test("Min distinct holes 2: a block by the collar, reached only by one pad's holes, is not estimated; one between the fans at depth is", () => {
  const padOnly = pts.filter((p) => p.hole_id === "DH-23-001" || p.hole_id === "DH-23-002");
  const o = { method: "idw2", searchRadius: 150, minSamples: 1, maxSamples: 16, minHoles: 2, maxPerHole: 8, cellSize: { dx: 10, dy: 10, dz: 10 } };
  const collar = { xmin: -15, xmax: 15, ymin: -15, ymax: 15, zmin: 480, zmax: 500 }, deep = { xmin: -100, xmax: 100, ymin: -15, ymax: 15, zmin: 300, zmax: 360 };
  assert.equal(estimateBlockModel(padOnly, { ...o, bounds: collar }).blocksEstimated, 0); // was every block (two holes)
  assert.ok(estimateBlockModel(padOnly, { ...o, bounds: collar, minHoles: 1 }).blocksEstimated > 0);
  assert.ok(estimateBlockModel(padOnly, { ...o, bounds: deep }).blocksEstimated > 0);
});

test("the one-sided flag rides on each block, as an object and through the worker's columns", () => {
  const opts = { bounds: { xmin: -100, xmax: 500, ymin: -100, ymax: 500, zmin: 300, zmax: 500 }, cellSize: { dx: 25, dy: 25, dz: 25 }, method: "idw2", searchRadius: 300, minSamples: 1, maxSamples: 16, minHoles: 2, maxPerHole: 8, support: true };
  const a = estimateBlockModel(pts, opts), b = estimateBlockModel(pts, { ...opts, columns: true });
  const flagged = a.cells.filter((c) => c.oneSided === true);
  assert.ok(flagged.length > 0 && flagged.length === a.supportCounts.oneSided, `${flagged.length} vs ${a.supportCounts.oneSided}`);
  assert.ok(flagged.every((c) => c.support === "interpolated"));
  const fromCols = cellsFromColumns(b.columns);
  assert.equal(fromCols.filter((c) => c.oneSided === true).length, flagged.length);
  // the kept blocks' recount reads the flags: half the blocks kept, the one-sided count follows them
  const kept = a.cells.filter((_, i) => i % 2 === 0);
  const t = retallyKeptCells(kept, { method: "idw2", supportCounts: a.supportCounts });
  assert.equal(t.supportCounts.oneSided, kept.filter((c) => c.oneSided === true).length);
});

test("Grade-tonnage: one-sided blocks are not counted interpolated", () => {
  const blk = (value, support, oneSided) => ({ x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value, support, ...(oneSided ? { oneSided: true } : {}) });
  const cells = [blk(2, "interpolated"), blk(2, "interpolated", true), blk(2, "extrapolated"), blk(2, "interpolated", true)];
  const [all] = gradeTonnageTable(cells, { cutoffs: [0] });
  assert.equal(all.blocks, 4);
  assert.equal(all.interpolatedShare, 0.25); // was 0.75
  const [only] = gradeTonnageTable(cells, { cutoffs: [0], interpolatedOnly: true });
  assert.equal(only.blocks, 1);
  assert.equal(only.interpolatedShare, 1);
});

test("the tooltip says the rule in one sentence", () => {
  assert.match(readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8"), /within its search radius: two or three is usual\. Holes of one pad count once where their samples lie close together\./);
});
