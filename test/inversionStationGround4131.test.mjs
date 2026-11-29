// TASKS.csv #4131 — Inversion > Invert on a ground built from the stations' own elevations was refused: "N station(s) come out below the
// terrain although the z column puts each 1 m above its own ground ... (or build the ground from the stations)". The ground reaches the
// engine decimated (terrainPoints' stride) and is interpolated linearly between the nodes it gets, and a few stations' elevations disagree
// with their neighbours' (two readings at one spot, an elevation near 0), so no smooth ground passes through them all. withStationGround adds
// each station's own ground as an exact vertex (the lowest where several share a spot). Synthetic stations only; the engine's own check is
// python-sidecar/tests/test_potential.py test_plan_station_ground_vertices_4131.
import test from "node:test";
import assert from "node:assert/strict";
import { Delaunay } from "d3-delaunay";
import { terrainFromSurveyElevations } from "../src/lib/terrainFromPoints.js";
import { terrainPoints, withStationGround } from "../src/lib/inversion.js";

// linear interpolation over a Delaunay triangulation of [x, y, z] points (what scipy's griddata(method="linear") does in the engine)
function linearAt(points, qs) {
  const del = Delaunay.from(points, (p) => p[0], (p) => p[1]), T = del.triangles;
  return qs.map(([x, y]) => {
    for (let t = 0; t < T.length; t += 3) {
      const A = points[T[t]], B = points[T[t + 1]], C = points[T[t + 2]];
      const det = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(det) < 1e-12) continue;
      const l1 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / det, l2 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / det, l3 = 1 - l1 - l2;
      if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) return l1 * A[2] + l2 * B[2] + l3 * C[2];
    }
    return NaN;
  });
}

// a 24 x 24 station grid 100 m apart over rolling ground, one station read twice 300 m apart in elevation, one with an elevation of 0.3 m
function stations() {
  const out = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) {
    const x = 500000 + i * 100 + 20 * rnd(), y = 6250000 + j * 100 + 20 * rnd();
    out.push({ x, y, z: 300 + 25 * Math.sin(i / 2.3) * Math.cos(j / 3.1) + 8 * rnd() });
  }
  out.push({ x: out[100].x, y: out[100].y, z: out[100].z + 300 });
  out[300].z = 0.3;
  return out;
}

test("#4131: every station is at or above the decimated station ground once its own ground is a vertex", () => {
  const rows = stations(), h = 1;
  const t = terrainFromSurveyElevations(rows, { sensorHeight: 0 });
  const box = [499000, 6249000, 503400, 6253400];
  const topo = terrainPoints(t, box, 3000); // decimated, as a large survey's ground is at the panel's 40,000 points
  assert.ok(topo.spacing > t.stats.cellM * 1.5, `decimated (${topo.spacing} m nodes from ${t.stats.cellM} m)`);
  const st = rows.map((r) => [r.x, r.y, r.z + h]); // ground mode: the z column is the ground, the sensor 1 m above it
  const clearance = (pts) => linearAt(pts, st).map((g, i) => st[i][2] - g);
  const before = clearance(topo.points).filter((c) => c < 0);
  assert.ok(before.length >= 5, `the decimated ground alone puts stations below it (${before.length})`);
  const after = clearance(withStationGround(topo.points, rows.map((r) => [r.x, r.y, r.z])));
  assert.equal(after.filter((c) => !(c >= h - 1e-6)).length, 0, "every station at least its height above the ground");
  assert.ok(Math.abs(Math.min(...after) - h) < 1e-6);
});

test("#4131: withStationGround keeps the lowest ground where stations share a spot and skips incomplete points", () => {
  const out = withStationGround([[0, 0, 5]], [[10, 10, 300], [10.02, 10.01, 0.3], [20, 20, NaN], [30, 30, 7]]);
  assert.deepEqual(out, [[0, 0, 5], [10.02, 10.01, 0.3], [30, 30, 7]]);
});

test("#4138: a survey named '... stations' is not doubled in the ground's name", async () => {
  const { surveyNameForGround } = await import("../src/lib/inversion.js");
  assert.equal(surveyNameForGround("Example gravity stations"), "Example gravity");
  assert.equal(surveyNameForGround("Line 3 Station"), "Line 3");
  assert.equal(surveyNameForGround("TMI survey 2024"), "TMI survey 2024");
  assert.equal(surveyNameForGround(""), "");
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8"), /tr\("Ground from the \{survey\} stations", \{ survey: surveyNameForGround\(activeSurvey\) \|\| tr\("survey"\) \}\)/);
});
