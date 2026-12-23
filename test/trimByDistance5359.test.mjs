// TASKS.csv #5359 — a surface or solid trimmed at a distance in plan from holes or a line. Synthetic shapes with known areas and volumes.
import test from "node:test";
import assert from "node:assert/strict";
import { trimByDistance, typicalSpacing } from "../src/lib/trimByDistance.js";
import { isMeshClosed } from "../src/lib/meshQuery.js";

// a flat-ish sheet of two triangles over [0, s] x [0, s]
const sheet = (s, z = 0) => ({ positions: Float64Array.from([0, 0, z, s, 0, z, s, s, z, 0, s, z]), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) });
const boxMesh = (x0, y0, z0, x1, y1, z1) => ({
  positions: Float64Array.from([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]),
  indices: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]),
});
const planArea = ({ positions: P, indices: I }) => { let a = 0; for (let t = 0; t < I.length; t += 3) { const [i, j, k] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3]; a += Math.abs((P[j] - P[i]) * (P[k + 1] - P[i + 1]) - (P[j + 1] - P[i + 1]) * (P[k] - P[i])) / 2; } return a; };
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= want * tol, `${what}: ${got} vs ${want}`);
const vertical = (x, y) => [[x, y], [x, y], [x, y]]; // a vertical hole's trace in plan

test("a surface kept within a distance of one vertical hole is a disc, and beyond it the rest, on the same edge", () => {
  const holes = [vertical(500, 500)], disc = Math.PI * 100 * 100;
  const inside = trimByDistance(sheet(1000), holes, 100);
  near(planArea(inside), disc, 0.01, "within");
  near(planArea(trimByDistance(sheet(1000), holes, 100, { keep: "beyond" })), 1e6 - disc, 0.005, "beyond");
  assert.equal(inside.solid, false);
});

test("along a line (a road): a strip with round ends", () => {
  const r = trimByDistance(sheet(1000), [[[200, 300], [800, 700]]], 50);
  near(planArea(r), Math.hypot(600, 400) * 100 + Math.PI * 2500, 0.01, "strip");
});

test("a closed solid stays closed, with the volume of the cylinder", () => {
  const r = trimByDistance(boxMesh(0, 0, -100, 400, 400, 0), [vertical(200, 200)], 80);
  assert.equal(r.solid, true);
  near(r.volumeM3, Math.PI * 6400 * 100, 0.01, "within");
  assert.equal(isMeshClosed(r.positions, r.indices).closed, true);
  const out = trimByDistance(boxMesh(0, 0, -100, 400, 400, 0), [vertical(200, 200)], 80, { keep: "beyond" });
  near(out.volumeM3, 400 * 400 * 100 - Math.PI * 6400 * 100, 0.01, "beyond");
  assert.equal(isMeshClosed(out.positions, out.indices).closed, true);
});

test("overlapping buffers are one union, and a ring of holes leaves its middle out", () => {
  const two = trimByDistance(boxMesh(0, 0, 0, 1000, 1000, 10), [vertical(400, 500), vertical(500, 500)], 100);
  const overlap = 2 * 100 * 100 * Math.acos(0.5) - 50 * Math.sqrt(4 * 10000 - 10000);
  near(two.volumeM3, (2 * Math.PI * 10000 - overlap) * 10, 0.01, "union");
  const ring = Array.from({ length: 36 }, (_, k) => vertical(500 + 300 * Math.cos((k * Math.PI) / 18), 500 + 300 * Math.sin((k * Math.PI) / 18)));
  const r = trimByDistance(boxMesh(0, 0, 0, 1000, 1000, 10), ring, 40);
  assert.ok(r.volumeM3 < Math.PI * (340 ** 2 - 260 ** 2) * 10 * 1.01 && r.volumeM3 > Math.PI * (340 ** 2 - 260 ** 2) * 10 * 0.85, `${r.volumeM3}`);
  assert.equal(isMeshClosed(r.positions, r.indices).closed, true);
});

test("nothing left, and nothing cut, are said rather than copied", () => {
  for (const mesh of [sheet(100), boxMesh(0, 0, 0, 100, 100, 10)]) {
    assert.equal(trimByDistance(mesh, [vertical(5000, 5000)], 50).empty, true);
    assert.equal(trimByDistance(mesh, [vertical(5000, 5000)], 50, { keep: "beyond" }).unchanged, true);
    assert.equal(trimByDistance(mesh, [vertical(50, 50)], 500).unchanged, true);
    assert.equal(trimByDistance(mesh, [vertical(50, 50)], 500, { keep: "beyond" }).empty, true);
  }
});

test("the default distance is the typical hole spacing", () => {
  const pts = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) pts.push([i * 50, j * 75]);
  assert.equal(typicalSpacing(pts), 50);
  assert.equal(typicalSpacing([[1, 1]]), null);
});

test("2,000 holes stay quick", () => {
  const holes = Array.from({ length: 2000 }, (_, i) => Array.from({ length: 30 }, (_, k) => [(i % 50) * 40 + k * 0.7, Math.floor(i / 50) * 40]));
  const t0 = performance.now();
  assert.ok(trimByDistance(sheet(2000), holes, 30).indices.length > 0);
  assert.ok(trimByDistance(boxMesh(0, 0, 0, 2000, 1600, 100), holes, 30).volumeM3 > 0);
  assert.ok(performance.now() - t0 < 30000);
});
