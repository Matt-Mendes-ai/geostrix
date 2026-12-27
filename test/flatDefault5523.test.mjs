// TASKS.csv #5523 — Estimation starts from the flat search and cells when the body is clearly flat. A made-up level sheet, 7 m thick, under vertical
// holes 50 m apart: the flat cells give about the right tonnes at each cut-off, the 10 m cubes do not.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flatIsClear, flatSearchProposal, flatSearchTrend } from "../src/lib/estimationShape.js";
import { estimatePlane } from "../src/lib/estimatePlane.js";
import { estimateBlockModel } from "../src/lib/estimation.js";
import { trendBasis, trendSearchScales } from "../src/lib/trend.js";

const NX = 8, NY = 6, THICK = 7, TOP = -8;
const grade = (x, y, z) => { const u = (TOP - z) / THICK; return u >= 0 && u <= 1 ? 0.4 + 1.2 * Math.sin(Math.PI * u) * (0.8 + 0.4 * Math.sin(x / 90) * Math.cos(y / 110)) : 0.05; };
const points = [], traces = [];
for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
  const x = i * 50, y = j * 50, hole_id = `DH-${i}-${j}`;
  traces.push([{ x, y, z: 0 }, { x, y, z: -24 }]);
  for (let d = 0; d < 24; d += 2) { let v = 0; for (let k = 0; k < 10; k++) v += grade(x, y, -d - 0.1 - k * 0.2) / 10; points.push({ hole_id, x, y, z: -d - 1, from: d, to: d + 2, length: 2, value: v }); }
}
const proposal = flatSearchProposal({ traces, spans: traces.map(() => 24), spacingM: 50, compositeM: 2 }), plane = estimatePlane(points, null)?.trend;

test("clear: every hole vertical and the plane of the grades near level; a steep plane, no plane or tilted holes stay an offer", () => {
  assert.ok(proposal && plane && plane.dip < 2, JSON.stringify([proposal, plane]));
  assert.equal(flatIsClear(proposal, plane), true);
  assert.equal(flatIsClear(proposal, { ...plane, dip: 35 }), false);
  assert.equal(flatIsClear(proposal, null), false);
  assert.equal(flatIsClear({ ...proposal, vertical: 0.92 }, plane), false);
  assert.equal(flatIsClear(null, plane), false);
});

test("on a level sheet the flat cells give the tonnes at each cut-off, the cubes do not", () => {
  const cuts = [0.3, 0.8, 1.2], inXY = (c) => c.x >= 0 && c.x <= NX * 50 && c.y >= 0 && c.y <= NY * 50;
  const truth = cuts.map(() => 0);
  for (let x = 5; x < NX * 50; x += 10) for (let y = 5; y < NY * 50; y += 10) for (let z = -24; z < 0; z += 0.25) { const g = grade(x, y, z); cuts.forEach((c, i) => { if (g >= c) truth[i] += 25; }); }
  const vol = (cell, dz, trend, radius) => {
    const r = estimateBlockModel(points, { bounds: { xmin: -25, xmax: NX * 50 + 25, ymin: -25, ymax: NY * 50 + 25, zmin: -49, zmax: 25 }, cellSize: { dx: cell, dy: cell, dz }, maxBlocks: 1e6, method: "idw2", searchRadius: radius, minSamples: 1, maxSamples: 16, minHoles: 2, trend: { basis: trendBasis(trend), scales: trendSearchScales(trend) } });
    return cuts.map((c) => r.cells.filter((q) => inXY(q) && q.z <= 0 && q.value >= c).reduce((s, q) => s + q.dx * q.dy * q.dz, 0));
  };
  const flat = vol(proposal.cell, proposal.cellHeight, flatSearchTrend(proposal.radius, proposal.reachV), proposal.radius), cube = vol(10, 10, plane, 236);
  const err = (a) => a.map((v, i) => v / truth[i] - 1);
  assert.ok(err(flat).slice(0, 2).every((e) => Math.abs(e) < 0.2) && Math.abs(err(flat)[2]) < 0.6, `flat ${err(flat)}`);
  assert.ok(err(cube)[1] < -0.6 && err(cube)[2] < -0.9, `cubes ${err(cube)}`);
});

test("the dialog starts from it once, with nothing typed or remembered, and cubic is one press away", () => {
  const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
  assert.match(m, /const flatStarted = useRef\(!!saved\)/);
  assert.match(m, /if \(searchTouched\.current \|\| cellTyped\.current \|\| Number\(flatReach\) > 0 \|\| Number\(cellHeight\) > 0\) return;\s+setFlatByDefault\(true\); startFlat\(\);/);
  assert.match(m, /tr\("Use cubic"\), startCubic, "cubic"/);
});
