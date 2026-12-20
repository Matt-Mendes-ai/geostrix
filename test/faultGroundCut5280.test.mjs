// TASKS.csv #5280 (Matt, 2026-12-19: "faults should be cut on the terrain"; a shot of a faulted model: the fault sheets stood far above the terrain
// while the unit tops were cut at it) — a fault surface built in the Faults pane (flat sheets and an order 2 / 3 surface) is cut AT the ground, along the
// ground line inside each triangle (as #568 / #5236 do), not by dropping whole cells whose centre is above it (cells of a box-sized sheet are 50-100 m,
// so the sheet stood up to a cell above the relief). Synthetic sheet against a synthetic DEM; the evidence and the fit inputs keep the full plane.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { faultPlaneMeshes, polynomialSurfaceMesh } from "../src/modules/viewer/faultGather.js";
import { terrainGroundAt } from "../src/lib/viewer/geomath.js";
import { normalOf } from "../src/lib/sheetedPlanes.js";
import { cutMeshAtGround, terrainStepM } from "../src/lib/cutAtGround.js";

// a 3 km square of relief: a ridge and a valley, 61 x 61 nodes (50 m)
const W = 61, SIZE = 3000;
const terrain = { bbox: [0, 0, SIZE, SIZE], gridW: W, gridH: W, elevations: Array.from({ length: W * W }, (_, k) => {
  const x = ((k % W) / (W - 1)) * SIZE, y = SIZE - (Math.floor(k / W) / (W - 1)) * SIZE; // row 0 is the top (y max)
  return 300 + 90 * Math.sin(x / 420) * Math.cos(y / 510) + 0.02 * x;
}) };
const ground = (x, y) => terrainGroundAt(terrain, x, y);
const step = terrainStepM(terrain);
const box = { x0: 0, x1: SIZE, y0: 0, y1: SIZE, z0: -1500, z1: 1500 };
const normal = normalOf(60, 90); // dips 60 degrees to the east
const spec = { points: [{ x: 1500, y: 1000, z: 200 }, { x: 1500, y: 2000, z: 200 }, { x: 1200, y: 1500, z: 200 + 1.732 * 300 }], orientations: [] };

const tris = (m) => { const out = []; for (let i = 0; i < m.indices.length; i += 3) out.push([0, 1, 2].map((k) => { const v = m.indices[i + k] * 3; return [m.positions[v], m.positions[v + 1], m.positions[v + 2]]; })); return out; };
// vertices in the terrain's footprint, 1 m in from its edge (past the edge there is no ground to cut against: the same rule as a stack's tops)
const aboveGround = (m) => { let worst = -Infinity; for (let i = 0; i < m.positions.length; i += 3) { const x = m.positions[i], y = m.positions[i + 1]; if (x < 1 || y < 1 || x > SIZE - 1 || y > SIZE - 1) continue; const g = ground(x, y); if (Number.isFinite(g)) worst = Math.max(worst, m.positions[i + 2] - g); } return worst; };
const area = (m) => tris(m).reduce((s, [a, b, c]) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return s + 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); }, 0);
// the area of the plane below the ground, by a fine grid over the plane (z = 200 - tan(30 deg) ... the plane's own coordinates): the truth to compare with
const planeBelowArea = () => {
  const n = 600, cell = (SIZE / n), tilt = 1 / normal[2]; let a = 0; // a plane's area is its plan area / |n_z|
  const zOf = (x) => 200 - (normal[0] / normal[2]) * (x - 1500);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + 0.5) * cell, y = (j + 0.5) * cell, z = zOf(x), g = ground(x, y); if (z <= g && z >= box.z0 && z <= box.z1) a += cell * cell * tilt; }
  return a;
};

test("#5280 a box-wide sheet is cut at the ground: no vertex above it, the cut edge on it, and the area below it kept", () => {
  const r = faultPlaneMeshes({ spec, extent: "box", box, ground, groundStepM: step, normal });
  assert.ok(r.ok && r.sheets.length === 1);
  const m = r.sheets[0];
  assert.ok(aboveGround(m) < 0.05, `a vertex stands ${aboveGround(m).toFixed(2)} m above the ground`);
  // the cut edge: vertices ON the ground (within the bisection's few cm), a clean line, not the cell grid's staircase
  let onLine = 0; for (let i = 0; i < m.positions.length; i += 3) { const g = ground(m.positions[i], m.positions[i + 1]); if (Number.isFinite(g) && Math.abs(m.positions[i + 2] - g) < 0.05) onLine++; }
  assert.ok(onLine > 40, `only ${onLine} vertices on the ground line`);
  const truth = planeBelowArea(), got = area(m);
  assert.ok(Math.abs(got - truth) / truth < 0.02, `area ${got.toFixed(0)} against ${truth.toFixed(0)} m2 below the ground`);
  // the fit inputs are the full evidence, not the cut mesh
  assert.equal(m.inputs.points.length, 3);
});

test("#5280 an order 2 surface is cut the same way", () => {
  const c = { x: 1500, y: 1500, z: 200 }, n = normal, u = [0, 1, 0], v = [n[2], 0, -n[0]];
  const surface = {
    centre: c, frame: { n },
    localOf: (p) => [(p.x - c.x) * u[0] + (p.y - c.y) * u[1] + (p.z - c.z) * u[2], (p.x - c.x) * v[0] + (p.y - c.y) * v[1] + (p.z - c.z) * v[2]],
    pointAt: (a, b) => ({ x: c.x + u[0] * a + v[0] * b + n[0] * 2e-4 * a * a, y: c.y + u[1] * a + v[1] * b + n[1] * 2e-4 * a * a, z: c.z + u[2] * a + v[2] * b + n[2] * 2e-4 * a * a }),
  };
  const m = polynomialSurfaceMesh({ surface, points: spec.points, extent: "box", box, ground, groundStepM: step });
  assert.ok(m.indices.length > 0);
  assert.ok(aboveGround(m) < 0.05, `a vertex stands ${aboveGround(m).toFixed(2)} m above the ground`);
});

test("#5280 cutMeshAtGround: the cut keeps a triangle's part below the ground exactly; no ground (null) changes nothing; off the terrain is kept", () => {
  // one big triangle over a flat ground at 10: its part below 10 only
  const flat = () => 10;
  const m = { positions: [0, 0, 0, 100, 0, 0, 0, 100, 40], indices: [0, 1, 2] };
  const c = cutMeshAtGround(m, flat);
  for (let i = 2; i < c.positions.length; i += 3) assert.ok(c.positions[i] <= 10 + 0.05, "on the ground within the bisection's centimetres");
  assert.ok(Math.abs(area(c) - area(m) * (1 - 0.75 * 0.75)) / area(m) < 1e-3, "the kept share of a planar triangle cut at one quarter of its height");
  assert.deepEqual(cutMeshAtGround(m, null), m);
  const off = cutMeshAtGround(m, () => NaN);
  assert.equal(off.indices.length, 3, "no ground there: kept whole");
});

// the follow-up: the model box's own faces are cut the same way (it was every cell whose centre is outside the box: a sawtooth along the bottom edge)
const outsideBox = (m, b = box) => { let worst = 0; for (let i = 0; i < m.positions.length; i += 3) { const [x, y, z] = [m.positions[i], m.positions[i + 1], m.positions[i + 2]]; worst = Math.max(worst, b.x0 - x, x - b.x1, b.y0 - y, y - b.y1, b.z0 - z, z - b.z1); } return worst; };
test("#5280 the box's faces are cut along their line too: nothing outside the box, the bottom edge on the plane z = z0", () => {
  const b = { x0: 0, x1: SIZE, y0: 0, y1: SIZE, z0: -150, z1: 900 }; // the sheet (dips 60 degrees) runs out through the bottom of this box
  const r = faultPlaneMeshes({ spec, extent: "box", box: b, ground, groundStepM: step, normal });
  const m = r.sheets[0];
  assert.ok(outsideBox(m, b) < 0.02,  `a vertex ${outsideBox(m, b).toFixed(3)} m outside the box`);
  let onBottom = 0; for (let i = 0; i < m.positions.length; i += 3) if (Math.abs(m.positions[i + 2] - b.z0) < 0.02) onBottom++;
  assert.ok(onBottom > 20, `only ${onBottom} vertices on the box bottom`);
  // and a cell-sized sawtooth is gone: the area is the area of the plane inside the box and below the ground, to 2 %
  const n = 600, cell = SIZE / n; let truth = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + 0.5) * cell, y = (j + 0.5) * cell, z = 200 - (normal[0] / normal[2]) * (x - 1500), g = ground(x, y); if (z <= g && z >= b.z0 && z <= b.z1) truth += (cell * cell) / normal[2]; }
  assert.ok(Math.abs(area(m) - truth) / truth < 0.02, `area ${area(m).toFixed(0)} against ${truth.toFixed(0)}`);
  const c = cutMeshAtGround({ positions: [0, 0, 0, 100, 0, 0, 0, 100, 0], indices: [0, 1, 2] }, null, { box: { x0: 0, x1: 50, y0: -1, y1: 101, z0: -1, z1: 1 } });
  assert.ok(Math.abs(area(c) - 3750) < 25, "a triangle cut at a box face keeps the exact part inside it: " + area(c));
});

// TASKS.csv #5284 / #5280 — the limit is measured, not fixed: a fixed 250 ms failed once in a full gate on a loaded machine. A small fixed loop (about 20 ms idle) is timed
// beside the cut, so a busy machine stretches both; the best of three cuts must stay under 250 ms or 15 times the loop, whichever is more. A cut that went quadratic is
// hundreds of times slower and still fails.
test("#5280 speed: a 120 x 120 cell sheet is cut in well under a quarter second (scaled by the machine's own speed)", () => {
  const loop = () => { const t = performance.now(); let s = 0; for (let i = 0; i < 2e5; i++) s += Math.sqrt(i) * Math.sin(i); return performance.now() - t + (s === Infinity ? 1 : 0); };
  const cuts = [], loops = [];
  let r;
  for (let k = 0; k < 3; k++) { loops.push(loop()); const t = performance.now(); r = faultPlaneMeshes({ spec, extent: "box", box, ground, groundStepM: 25, normal }); cuts.push(performance.now() - t); }
  const ms = Math.min(...cuts), limit = Math.max(250, 15 * Math.min(...loops));
  assert.ok(r.sheets[0].indices.length > 5000);
  assert.ok(ms < limit, `best of three cuts ${ms.toFixed(0)} ms (limit ${limit.toFixed(0)} ms: the reference loop took ${Math.min(...loops).toFixed(1)} ms)`);
});

test("#5280 the solve inputs are untouched: the stack's fault surfaces were already cut at the ground, and the Faults pane's callers pass the terrain's step", () => {
  const run = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(run, /if \(clipGround\) \{[\s\S]{0,2500}const c = clipMesh\(sceneVerts, faces, above\);/, "a stack run's surfaces, fault surfaces too, are cut at the ground with clipMesh");
  const fr = readFileSync(new URL("../src/modules/viewer/faultRun.js", import.meta.url), "utf8");
  assert.match(fr, /groundStepM/);
});
