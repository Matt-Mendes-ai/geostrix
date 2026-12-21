// TASKS.csv #5292 (Matt's screenshot, 2026-12-20: a stack run's fault sheets stood far above the terrain) — a fault runs through the whole model box (GemPy
// cannot end one), and a stack's box is padded past the drilling (a structural trend enlarges it further), so it reaches past the terrain's edge. The ground
// cut skipped everything outside the terrain (no ground there), and those strips of the sheets stood up to the box top. Past the edge a FAULT is now cut at the
// terrain's nearest edge (as #2410 cuts at a flat ground there), in a stack run and in the Faults pane alike (#5295: a stack's tops and block too).
// Synthetic terrain and sheets only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clipMesh } from "../src/lib/clipMesh.js";
import { groundOrEdge, groundPastEdge, sceneAboveGround } from "../src/lib/cutAtGround.js";
import { faultPlaneMeshes } from "../src/modules/viewer/faultGather.js";
import { terrainGroundAt } from "../src/lib/viewer/geomath.js";
import { normalOf } from "../src/lib/sheetedPlanes.js";

// a 1 km square of gentle relief (400-470 m) at E 1000-2000, N 5000-6000, 41 x 41 nodes
const W = 41;
const terrain = { name: "dem", bbox: [1000, 5000, 2000, 6000], gridW: W, gridH: W, elevations: Array.from({ length: W * W }, (_, k) => {
  const x = 1000 + ((k % W) / (W - 1)) * 1000, y = 6000 - (Math.floor(k / W) / (W - 1)) * 1000; // row 0 is the top (y max)
  return 400 + 50 * Math.sin((x - 1000) / 300) * Math.cos((y - 5000) / 400) + 0.02 * (x - 1000);
}) };
const edgeGround = (x, y) => terrainGroundAt(terrain, Math.min(2000, Math.max(1000, x)), Math.min(6000, Math.max(5000, y)));
const highestAboveEdge = (pts) => { let worst = -Infinity; for (const [x, y, z] of pts) worst = Math.max(worst, z - edgeGround(x, y)); return worst; };

test("#5292 groundOrEdge: the terrain inside it, its nearest edge past it, null with no terrain", () => {
  const g = groundOrEdge(terrain);
  assert.equal(g(1500, 5500), terrainGroundAt(terrain, 1500, 5500));
  assert.equal(g(2600, 5500), terrainGroundAt(terrain, 2000, 5500), "east of it: its east edge, same northing");
  assert.equal(g(500, 6400), terrainGroundAt(terrain, 1000, 6000), "past a corner: the corner");
  assert.equal(groundOrEdge(null), null);
});

// a stack run's mesh is in the scene frame: x = E - ox, y = elevation - oz, z = -(N - oy)
const origin = { x: 1500, y: 5500, z: 0 };
// a vertical fault striking north through a box 1.6 km north-south (300 m past each terrain edge), from RL -200 to RL 800, a 40 m grid
function faultSheet() {
  const verts = [], faces = [], ny = 41, nz = 26;
  for (let j = 0; j < nz; j++) for (let i = 0; i < ny; i++) { const N = 4700 + (1600 * i) / (ny - 1), Z = -200 + (1000 * j) / (nz - 1); verts.push({ x: 1600 - origin.x, y: Z - origin.z, z: -(N - origin.y) }); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < ny - 1; i++) { const a = j * ny + i; faces.push([a, a + 1, a + ny], [a + 1, a + ny + 1, a + ny]); }
  return { verts, faces };
}
const world = (v) => [v.x + origin.x, -v.z + origin.y, v.y + origin.z];
const used = (c) => { const k = new Set(c.faces.flat()); return c.verts.filter((_, i) => k.has(i)); };
const clipGround = { kind: "terrain", name: "dem", bbox: terrain.bbox, at: (x, y) => terrainGroundAt(terrain, x, y) };

test("#5292 a stack run's fault sheet past the terrain's edge is cut at that edge, not left standing to the box top", () => {
  const s = faultSheet();
  const c = clipMesh(s.verts, s.faces, sceneAboveGround(groundPastEdge(clipGround), origin));
  const pts = used(c).map(world);
  assert.ok(highestAboveEdge(pts) < 0.05, `a vertex stands ${highestAboveEdge(pts).toFixed(1)} m above the ground (or its edge)`);
  const past = pts.filter(([, y]) => y > 6000 + 1 || y < 5000 - 1);
  assert.ok(past.length > 50, "the sheet still runs on past the terrain, below the edge's ground");
  assert.ok(Math.max(...past.map(([, , z]) => z)) < 480, "past the edge its top is at the edge's ground (400-470 m), not RL 800");
});

test("#5292 the terrain's own ground cuts nothing past it (groundPastEdge does, #5295); a collar surface is never extended", () => {
  const s = faultSheet();
  const c = clipMesh(s.verts, s.faces, sceneAboveGround(clipGround, origin));
  const pts = used(c).map(world);
  const inside = pts.filter(([, y]) => y > 5000 + 1 && y < 6000 - 1);
  assert.ok(Math.max(...inside.map(([x, y, z]) => z - terrainGroundAt(terrain, x, y))) < 0.05, "inside the terrain: cut at the ground");
  assert.ok(Math.max(...pts.filter(([, y]) => y > 6001).map(([, , z]) => z)) > 790, "past it: kept to the box top, as before");
  const collar = { kind: "collars", name: "collar surface", bbox: terrain.bbox, at: clipGround.at };
  const c2 = clipMesh(s.verts, s.faces, sceneAboveGround(groundPastEdge(collar), origin));
  assert.ok(Math.max(...used(c2).map(world).filter(([, y]) => y > 6001).map(([, , z]) => z)) > 790, "a collar surface is not extended past its collars");
});

test("#5292 a Faults-pane sheet in a box wider than the terrain is cut at the edge past it too", () => {
  const spec = { points: [{ x: 1600, y: 5300, z: 300 }, { x: 1600, y: 5700, z: 300 }, { x: 1600, y: 5500, z: 100 }], orientations: [] };
  const box = { x0: 700, x1: 2300, y0: 4700, y1: 6300, z0: -200, z1: 800 };
  const r = faultPlaneMeshes({ spec, extent: "box", box, ground: groundOrEdge(terrain), groundStepM: 25, normal: normalOf(90, 90) });
  assert.ok(r.ok && r.sheets.length === 1);
  const m = r.sheets[0], pts = [];
  for (let i = 0; i < m.positions.length; i += 3) pts.push([m.positions[i], m.positions[i + 1], m.positions[i + 2]]);
  assert.ok(highestAboveEdge(pts) < 0.05, `a vertex stands ${highestAboveEdge(pts).toFixed(1)} m above the ground (or its edge)`);
  assert.ok(pts.some(([, y]) => y > 6100), "the sheet still reaches the box's north face, under the edge's ground");
});

test("#5292 wiring: a stack run cuts with sceneAboveGround past the edge (#5295: groundPastEdge), the Faults pane with groundOrEdge", () => {
  const run = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(run, /if \(clipGround\) \{[\s\S]{0,900}sceneAboveGround\(cutGround, originRef\.current, \{ memo: groundMemo \}\)[\s\S]{0,300}const c = clipMesh\(sceneVerts, faces, above\);/);
  const fr = readFileSync(new URL("../src/modules/viewer/faultRun.js", import.meta.url), "utf8");
  assert.match(fr, /ground = terrain \? groundOrEdge\(terrain\) : null/);
});
