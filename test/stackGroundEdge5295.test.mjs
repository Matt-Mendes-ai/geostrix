// TASKS.csv #5295 (the #5292 follow-up) — a stack run's model box is padded past the drilling (a structural trend enlarges it further) and can reach past
// the terrain. #5292 cut its FAULTS at the terrain's nearest edge there; its unit tops ("fill the box", or wherever their reach runs past the edge) and its
// lithology block kept everything past the edge up to the box top: air drawn as rock, and counted in the unit volumes. Every cut of a stack run on a
// terrain now takes the edge's ground past it (groundPastEdge); a collar surface still stops at its collars, and #2410's flat fallback ground is kept.
// Synthetic terrain, surface and block only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clipMesh } from "../src/lib/clipMesh.js";
import { groundPastEdge, sceneAboveGround } from "../src/lib/cutAtGround.js";
import { capBlockAtGround } from "../src/lib/modelCheck.js";
import { terrainGroundAt } from "../src/lib/viewer/geomath.js";

// a 1 km square of gentle relief (400-470 m) at E 1000-2000, N 5000-6000, 41 x 41 nodes
const W = 41;
const terrain = { name: "dem", bbox: [1000, 5000, 2000, 6000], gridW: W, gridH: W, elevations: Array.from({ length: W * W }, (_, k) => {
  const x = 1000 + ((k % W) / (W - 1)) * 1000, y = 6000 - (Math.floor(k / W) / (W - 1)) * 1000; // row 0 is the top (y max)
  return 400 + 50 * Math.sin((x - 1000) / 300) * Math.cos((y - 5000) / 400) + 0.02 * (x - 1000);
}) };
const edgeGround = (x, y) => terrainGroundAt(terrain, Math.min(2000, Math.max(1000, x)), Math.min(6000, Math.max(5000, y)));
const past = (x, y) => x < 999 || x > 2001 || y < 4999 || y > 6001;
const clipGround = { kind: "terrain", name: "dem", bbox: terrain.bbox, at: (x, y) => terrainGroundAt(terrain, x, y) };

test("#5295 groundPastEdge: a terrain ground reaches past its edge at the edge's elevation; a collar surface and #2410's fallback are left as they are", () => {
  const g = groundPastEdge(clipGround);
  assert.deepEqual(g.bbox, [-Infinity, -Infinity, Infinity, Infinity]);
  assert.equal(g.kind, "terrain");
  assert.equal(g.at(1500, 5500), clipGround.at(1500, 5500));
  assert.equal(g.at(2600, 5500), clipGround.at(2000, 5500), "east of it: its east edge, same northing");
  assert.equal(g.at(500, 6400), clipGround.at(1000, 6000), "past a corner: the corner");
  const collar = { kind: "collars", name: "collar surface", bbox: terrain.bbox, at: clipGround.at };
  assert.equal(groundPastEdge(collar), collar);
  const fallback = { kind: "terrain", name: "dem", bbox: [-Infinity, -Infinity, Infinity, Infinity], at: (x, y) => clipGround.at(x, y) ?? 300 };
  assert.equal(groundPastEdge(fallback), fallback);
  assert.equal(groundPastEdge(null), null);
});

// a stack run's mesh is in the scene frame: x = E - ox, y = elevation - oz, z = -(N - oy)
const origin = { x: 1500, y: 5500, z: 0 };
// a "fill the box" unit top in a box 300 m past each terrain edge (E 700-2300, N 4700-6300): it dips east and, up-dip, runs flat along the box top (RL 800)
function fillBoxTop() {
  const verts = [], faces = [], n = 41;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const E = 700 + (1600 * i) / (n - 1), N = 4700 + (1600 * j) / (n - 1), Z = Math.min(800, 100 + 0.6 * (2300 - E));
    verts.push({ x: E - origin.x, y: Z - origin.z, z: -(N - origin.y) });
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; faces.push([a, a + 1, a + n], [a + 1, a + n + 1, a + n]); }
  return { verts, faces };
}
const world = (v) => [v.x + origin.x, -v.z + origin.y, v.y + origin.z];
const used = (c) => { const k = new Set(c.faces.flat()); return c.verts.filter((_, i) => k.has(i)); };

test("#5295 a stack's unit top past the terrain's edge is cut at that edge, not left along the box top", () => {
  const s = fillBoxTop();
  const pts = used(clipMesh(s.verts, s.faces, sceneAboveGround(groundPastEdge(clipGround), origin))).map(world);
  const worst = Math.max(...pts.map(([x, y, z]) => z - edgeGround(x, y)));
  assert.ok(worst < 0.05, `a vertex stands ${worst.toFixed(1)} m above the ground (or its edge)`);
  const out = pts.filter(([x, y]) => past(x, y));
  assert.ok(out.length > 50, "the top still runs on past the terrain, under the edge's ground");
  assert.ok(Math.max(...out.map(([, , z]) => z)) < 480, "past the edge it is at most the edge's ground (400-470 m), not RL 800");
  // the terrain's own ground (no edge) cuts nothing past it: what the run did before
  const before = used(clipMesh(s.verts, s.faces, sceneAboveGround(clipGround, origin))).map(world);
  assert.ok(Math.max(...before.filter(([x, y]) => past(x, y)).map(([, , z]) => z)) > 790);
});

// the lithology block: every cell rock (id 1), 16 x 16 x 10 cells over the same box, RL -200 to 800, in world coordinates
const block = { extent: [700, 2300, 4700, 6300, -200, 800], resolution: [16, 16, 10], ids: new Int32Array(16 * 16 * 10).fill(1) };
const centres = (b) => {
  const out = [], [x0, x1, y0, y1, z0, z1] = b.extent, [nx, ny, nz] = b.resolution;
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    if (b.ids[ix * ny * nz + iy * nz + iz]) out.push([x0 + ((ix + 0.5) * (x1 - x0)) / nx, y0 + ((iy + 0.5) * (y1 - y0)) / ny, z0 + ((iz + 0.5) * (z1 - z0)) / nz]);
  }
  return out;
};

test("#5295 the stack's block past the terrain's edge is capped at that edge: no air counted as rock there", () => {
  const id = (q) => q;
  const cap = capBlockAtGround(block, groundPastEdge(clipGround).at, id);
  const kept = centres(cap.block);
  const worst = Math.max(...kept.map(([x, y, z]) => z - edgeGround(x, y)));
  assert.ok(worst <= 0, `a cell centre ${worst.toFixed(1)} m above the ground (or its edge) is still rock`);
  assert.ok(kept.some(([x, y]) => past(x, y)), "cells past the edge under its ground stay rock");
  const before = capBlockAtGround(block, clipGround.at, id);
  assert.ok(centres(before.block).some(([x, y, z]) => past(x, y) && z > 700), "before: past the edge the block was rock up to the box top");
  assert.ok(cap.cut > before.cut);
});

test("#5295 wiring: a stack run cuts its surfaces, its block, its cake slabs and its ensemble's air cells at groundPastEdge; the incrop lines stay on the terrain", () => {
  const run = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(run, /const clipGround = ground\.ground;\s*\r?\n\s*const cutGround = groundPastEdge\(clipGround\);/);
  assert.match(run, /const above = sceneAboveGround\(cutGround, originRef\.current, \{ memo: groundMemo \}\);/);
  assert.match(run, /const groundOf = cutGround\.at;/);
  assert.match(run, /const v = cutGround\.at\(x \+ o\.x, y \+ o\.y\);/);
  assert.match(run, /capBlockAtGround\(\{ \.\.\.r\.block, ids: new Int32Array\(r\.block\.ids\.length\)\.fill\(1\) \}, cutGround\.at, toWorld\)/);
  assert.equal((run.match(/clipGround\.at\b/g) || []).length, 1, "only the incrop lines read the terrain's own ground");
  assert.match(run, /groundMemo\.set\(gk, \(g = clipGround\.at\(x, y\)\)\)/);
});
