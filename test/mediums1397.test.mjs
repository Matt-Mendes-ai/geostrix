// TASKS.csv #1397 — log classes with zeros: zeros in the lowest class, geometric above the smallest positive value
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyBreaks } from "../src/lib/layers.js";

test("#1397: 915 zeros no longer turn 'log' into equal intervals", () => {
  const vals = [...Array(915).fill(0), 0.05, 0.1, 0.2, 1, 2, 10, 28, 100];
  const b = classifyBreaks(vals, 5, "log");
  assert.equal(b.length, 5);
  assert.equal(b[0], 0);
  assert.ok(Math.abs(b[1] - 0.05) < 1e-12, String(b));
  for (let i = 2; i < b.length; i++) assert.ok(Math.abs(b[i] / b[i - 1] / (b[2] / b[1]) - 1) < 0.012, "geometric above the zeros"); // to 3 significant figures since #1422
  assert.deepEqual(classifyBreaks([0.1, 1, 10, 100], 3, "log").map((v) => +v.toPrecision(3)), [0.1, 1, 10]);
  assert.deepEqual(classifyBreaks([-5, -1, 0], 2, "log"), classifyBreaks([-5, -1, 0], 2, "equal"), "nothing positive: equal intervals as before");
});

test("#1454: a planned hole from an existing pad is 'same pad', compared below its collar zone", async () => {
  const { planChecks, drilledTraceIndex, COLLAR_ZONE_M } = await import("../src/lib/plannedHoleChecks.js");
  const drilled = drilledTraceIndex([{ hole_id: "D1", x: 0, y: 0, z: 1000, azimuth: 0, dip: 90, length: 300 }], [], "minimumCurvature");
  const angled = (h) => Array.from({ length: 101 }, (_, i) => ({ x: 2 + i * 3 * 0.7, y: 0, z: 1000 - i * 3 * 0.7, md: i * 3 })); // 45° away from D1, collar 2 m off
  const [r] = planChecks([{ id: "P1" }], drilled, [], angled);
  assert.deepEqual(r.samePad, ["D1"]);
  assert.ok(r.nearestReal.md >= COLLAR_ZONE_M, String(r.nearestReal.md));
  assert.ok(r.nearestReal.distance > 30, String(r.nearestReal.distance));
});

test("#1412: ordinary kriging never writes a negative grade", async () => {
  const { estimateBlockModel } = await import("../src/lib/estimation.js");
  // TASKS.csv #4110 — the floor is now the poorest sample used (>= 0 for grades), not zero: still never negative
  // a rich sample screened by two poor ones takes a negative weight; the block is set to the poorest sample, and counted
  const pts = [[10, 0.01], [12, 0.02], [30, 50]].map(([x, value], i) => ({ x, y: 0, z: 0, value, hole_id: "H" + i, length: 1 }));
  const r = estimateBlockModel(pts, { method: "ok", variogram: { model: "gaussian", range: 60, sill: 1, nugget: 0.001 }, searchRadius: 100, minSamples: 1, maxSamples: 8, cellSize: { dx: 2, dy: 2, dz: 2 }, bounds: { xmin: -1, xmax: 1, ymin: -1, ymax: 1, zmin: -1, zmax: 1 } });
  assert.equal(r.okCounts.clampedLow + r.okCounts.clampedHigh, 1);
  assert.ok(r.cells[0].value === 0.01 || r.cells[0].value === 50, String(r.cells[0].value));
});
