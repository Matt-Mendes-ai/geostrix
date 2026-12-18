// TASKS.csv #5231 — 'Add unit volumes (closed)' after a layer-cake (Strat. stack, Flat-lying) built each unit from the block grid: a 1-2 m coal
// seam on 10 m blocks came out as strike-parallel strips with gaps, a staircase at VE 5-10x, and a seam thinning to nothing could not be seen.
// A layer-cake's units are the slabs between its gridded tops: the volume is that slab, roof on the unit's top, floor on the next top down,
// both cut at the ground and the model box, meeting where the unit thins to nothing. Synthetic grids and picks only.
import test from "node:test";
import assert from "node:assert/strict";
import { slabShell, meshVolume } from "../src/lib/unitVolumes.js";
import { isMeshClosed } from "../src/lib/meshQuery.js";
import { layerCake } from "../src/lib/layerCake.js";

// a grid of nx x ny nodes over a box nx cell by ny cell, node (i, j) at x = xmin + (i + 0.5) cellX, y = ymax - (j + 0.5) cellY; tops[k][j * nx + i].
// The tops are held at the edge nodes out to the box (layerCake gridAt), so a profile in x integrates over the whole box.
const grid = (nx, ny, cell, tops, extra = {}) => ({ nx, ny, xmin: 0, ymax: ny * cell, cellX: cell, cellY: cell, tops: tops.map((f) => { const a = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) a[j * nx + i] = f(i, j); return a; }), zmin: -100, zmax: 100, ...extra });
const zRange = (p) => { let lo = Infinity, hi = -Infinity; for (let i = 2; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return [lo, hi]; };

test("#5231 a seam pinching out east is one closed smooth slab that thins to nothing", () => {
  // top 10 m everywhere; the seam 2 m thick in the west, thinning to 0 at the fourth column, absent east of it
  const s = grid(8, 5, 10, [() => 10, (i) => 10 - Math.max(0, 2 - (2 * i) / 3), () => -50]);
  const sh = slabShell(s, 0, { x: 500000, y: 6200000, z: 0 });
  assert.ok(sh, "a slab");
  const c = isMeshClosed(sh.positions, sh.indices);
  assert.equal(c.closed, true, "closed");
  assert.equal(c.boundaryEdges, 0);
  // 50 m wide (5 rows of 10 m) times the profile 2, 4/3, 2/3, 0 at x = 5, 15, 25, 35, held at 2 to the west edge: 10 + 16.67 + 10 + 3.33 = 40 m2
  assert.ok(Math.abs(meshVolume(sh.positions, sh.indices) - 2000) < 1e-6, "volume = the slab between the surfaces, to the box edge");
  const [lo, hi] = zRange(sh.positions);
  assert.equal(hi, 10); assert.equal(lo, 8); // roof on the top, floor on the next top: no 10 m block steps
  // nothing east of the pinch-out: every vertex at x <= the node where the seam ends (i = 3)
  let xmax = -Infinity; for (let i = 0; i < sh.positions.length; i += 3) xmax = Math.max(xmax, sh.positions[i]);
  assert.ok(xmax <= 500000 + 3.5 * 10 + 1e-9, `east edge at ${xmax - 500000}`);
  let xmin = Infinity; for (let i = 0; i < sh.positions.length; i += 3) xmin = Math.min(xmin, sh.positions[i]);
  assert.equal(xmin, 500000, "out to the west edge of the box");
  // the roof and floor meet where the seam thins to nothing: one vertex, not two
  const atPinch = []; for (let i = 0; i < sh.positions.length; i += 3) if (Math.abs(sh.positions[i] - (500000 + 35)) < 1e-9) atPinch.push(sh.positions[i + 2]);
  assert.ok(atPinch.length > 0 && atPinch.every((z) => z === 10), "the edge of the seam is a line, not a wall");
});

test("#5231 a constant slab has the volume of its area times its thickness; the lowest unit runs to the box floor", () => {
  const s = grid(6, 4, 5, [() => 20, () => 17.5]);
  const sh = slabShell(s, 0);
  assert.ok(Math.abs(meshVolume(sh.positions, sh.indices) - 30 * 20 * 2.5) < 1e-6, "the whole 30 x 20 m box");
  const low = slabShell(s, 1); // under the last top: to zmin
  assert.ok(Math.abs(meshVolume(low.positions, low.indices) - 30 * 20 * (17.5 + 100)) < 1e-4);
  assert.equal(isMeshClosed(low.positions, low.indices).closed, true);
});

test("#5231 cut at the ground and the model box; a unit wholly above the ground or absent has no slab", () => {
  const ground = new Float32Array(6 * 4).fill(15);
  const s = grid(6, 4, 5, [() => 20, () => 12, () => 8], { ground });
  const sh = slabShell(s, 0); // 20 .. 12, the ground at 15: 15 .. 12
  assert.deepEqual(zRange(sh.positions), [12, 15]);
  assert.ok(Math.abs(meshVolume(sh.positions, sh.indices) - 30 * 20 * 3) < 1e-6);
  assert.equal(slabShell(grid(6, 4, 5, [() => 20, () => 18], { ground }), 0), null, "above the ground");
  assert.equal(slabShell(grid(6, 4, 5, [() => 20, () => 20]), 0), null, "no thickness anywhere");
  const box = slabShell(grid(6, 4, 5, [() => 150, () => 90], {}), 0); // the box top at 100
  assert.deepEqual(zRange(box.positions), [90, 100]);
});

test("#5231 a seam that thins to nothing along a line inside it stays closed", () => {
  const s = grid(9, 5, 10, [() => 0, (i) => -Math.abs(i - 4) * 0.5]); // 0 thick along the middle column, thicker either side
  const sh = slabShell(s, 0);
  const c = isMeshClosed(sh.positions, sh.indices);
  assert.equal(c.closed, true);
  // 50 m wide; the profile 2, 1.5, 1, 0.5, 0, 0.5, 1, 1.5, 2 at 10 m, held 5 m to each edge: 10 + 80 + 10 = 100 m2
  assert.ok(Math.abs(meshVolume(sh.positions, sh.indices) - 5000) < 1e-6);
});

test("#5231 a layer-cake gives its tops for the slabs: a thin seam thinning east is a slab, not 10 m blocks", () => {
  // three units dipping gently west under each other; the seam S 2 m thick in the west, 0 in the east holes. Holes on a 100 m grid.
  const holes = [];
  for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: 50 + a * 100, y: 50 + b * 100 });
  const rl = (h) => 100 - 0.1 * (400 - h.x); // dips west, about 6 degrees
  const seam = (h) => Math.max(0, 2 - (2 * h.x) / 300); // 2 m at x = 0, nothing from x = 300
  const pts = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
  const specs = [
    { meshName: "Top of A", points: pts(rl) },
    { meshName: "Top of S", points: pts((h) => rl(h) - 20) },
    { meshName: "Top of B", points: pts((h) => rl(h) - 20 - seam(h)) },
  ];
  const r = layerCake(specs, [0, 400, 0, 300, 0, 120], [40, 30, 12]);
  assert.ok(r.slabs, "the cake's tops for the slabs");
  assert.equal(r.slabs.tops.length, 3);
  const sh = slabShell(r.slabs, 1);
  assert.equal(isMeshClosed(sh.positions, sh.indices).closed, true);
  const [lo, hi] = zRange(sh.positions), v = meshVolume(sh.positions, sh.indices);
  assert.ok(hi - lo < 50, "a thin dipping slab");
  // the seam's own volume (area under 2 - 2x/300 over 0..300 by 300 m) is 90,000 m3; the cake's thickness field is fitted through 12 holes
  assert.ok(Math.abs(v - 90_000) < 0.1 * 90_000, `slab ${Math.round(v)} m3`);
  // its thickness is the seam's, at most about 2 m, and 0 where the seam pinches out (the 10 m blocks were 10 m tall where present)
  const t = r.slabs.tops[1].map((z, i) => z - r.slabs.tops[2][i]);
  assert.ok(Math.max(...t) < 2.3 && Math.min(...t) < 1e-6, `thickness ${Math.min(...t)} .. ${Math.max(...t)}`);
});

test("#5231 a block height typed in the Result panel is pending until Build the blocks uses it", async () => {
  const { blockSettingsPending } = await import("../src/lib/surfaceSolids.js");
  const now = { cell: 10, cellZ: 1, base: -50, extend: true, cutGround: true };
  assert.equal(blockSettingsPending(now, null, false), false, "nothing typed: the defaults, nothing to apply");
  assert.equal(blockSettingsPending(now, null, true), true, "typed, never built here: the last model (the stack's) does not have it");
  assert.equal(blockSettingsPending(now, { ...now }, true), false, "built with it");
  assert.equal(blockSettingsPending(now, { ...now, cellZ: null }, true), true, "the height changed after the build");
  assert.equal(blockSettingsPending({ ...now, cutGround: false }, now, true), true);
});

test("#5231 the layer-cake worker passes the tops for the slabs on (it listed what it sends, and the app got none)", async () => {
  const sent = [];
  globalThis.self = { postMessage: (m) => sent.push(m) };
  await import("../src/lib/layerCake.worker.js");
  const pts = (z) => [[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y], i) => ({ x, y, z, hole_id: `DH-23-00${i + 1}` }));
  globalThis.self.onmessage({ data: { id: 1, specs: [{ meshName: "Top of A", points: pts(50) }, { meshName: "Top of B", points: pts(48) }], extent: [0, 100, 0, 100, 0, 60], resolution: [10, 10, 6], evalPts: null, faults: [] } });
  delete globalThis.self;
  const res = sent.find((m) => m.res)?.res;
  assert.ok(res?.slabs?.tops?.length === 2, "slabs in the worker's answer");
});

test("#5231 a slab's record has its volume and no block count; its export says what it is", async () => {
  const { shellRecord, unitShell } = await import("../src/lib/unitVolumes.js");
  const { provenanceLines } = await import("../src/lib/meshExport.js");
  const s = grid(6, 4, 5, [() => 20, () => 17.5]), sh = slabShell(s, 0), vol = meshVolume(sh.positions, sh.indices);
  const rec = shellRecord(sh, vol); // the record read s.cellVolume.toFixed and threw: no volume was added
  assert.deepEqual(rec, { slab: true, shellVolumeM3: 1500 });
  const lines = provenanceLines("SB volume", { tool: "unit volume from the implicit model's lithology block", unit: "SB", model: "stack SA over SB", builtAt: "2026-12-17T10:00:00Z", ...rec }).join("\n");
  assert.match(lines, /slab between the layer-cake's gridded tops/);
  assert.match(lines, /1,?500 m3/);
  assert.doesNotMatch(lines, /COUNT of model blocks/);
  // a block shell keeps its count
  const block = { extent: [0, 10, 0, 10, 0, 10], resolution: [2, 2, 2], ids: Int32Array.from([1, 1, 1, 1, 1, 1, 1, 1]), labels: ["U"] };
  const bs = unitShell(block, "U");
  assert.deepEqual(shellRecord(bs, meshVolume(bs.positions, bs.indices)), { cells: 8, cellVolumeM3: 125, cellsVolumeM3: 1000, shellVolumeM3: 1000 });
});

test("#5231 a slab cut by the ground is sampled at the block size: within 1 % of a fine cell-sum (the cake's 100 m nodes left a seam 11 % short)", async () => {
  const { refineSlabs, slabFactor, gridAt } = await import("../src/lib/layerCake.js");
  // 12 holes 250 m apart; the seam S (2 m) and the unit under it dip west; the ground falls east and cuts S in the east half
  const holes = [];
  for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: 125 + a * 250, y: 125 + b * 250 });
  const rl = (h) => 100 - 0.1 * (1000 - h.x);
  const pts = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
  const specs = [{ meshName: "S", points: pts(rl) }, { meshName: "B", points: pts((h) => rl(h) - 2) }];
  const extent = [0, 1000, 0, 750, -100, 150], resolution = [60, 45, 25];
  const r = layerCake(specs, extent, resolution);
  const groundAt = (x) => 120 - 0.05 * x; // above S in the west, under its top in the east
  const f = slabFactor(r.slabs, extent, resolution);
  assert.ok(f >= 2, `refined (${f})`);
  const fine = refineSlabs(r.slabs, f, groundAt);
  assert.equal(fine.nx, r.slabs.nx * f);
  // the reference: the cake's own (bilinear) tops at 2.5 m cells, cut at the ground there
  const g = r.grid; let ref = 0;
  for (let y = 1.25; y < 750; y += 2.5) for (let x = 1.25; x < 1000; x += 2.5) { const a = Math.min(gridAt(r.slabs.tops[0], g, x, y), groundAt(x)), b = Math.min(gridAt(r.slabs.tops[1], g, x, y), a); ref += (a - b) * 6.25; }
  const sh = slabShell(fine, 0), v = meshVolume(sh.positions, sh.indices);
  assert.equal(isMeshClosed(sh.positions, sh.indices).closed, true);
  assert.ok(Math.abs(v - ref) < 0.01 * ref, `refined slab ${Math.round(v)} m3 against ${Math.round(ref)} m3`);
  // on the cake's own nodes the ground cut was that coarse (11 % short); since #5236 each triangle is cut along the ground line, so with a
  // plane ground the cake's own nodes are as close (the block-size nodes still follow a real terrain between them)
  const coarse = { ...r.slabs, ground: Float32Array.from({ length: r.slabs.nx * r.slabs.ny }, (_, i) => groundAt(r.slabs.xmin + ((i % r.slabs.nx) + 0.5) * r.slabs.cellX)) };
  const shC = slabShell(coarse, 0), vc = meshVolume(shC.positions, shC.indices);
  assert.ok(Math.abs(vc - ref) < 0.001 * ref, `coarse ${Math.round(vc)} m3 against ${Math.round(ref)} m3`);
  // never past the node cap
  assert.ok(fine.nx * fine.ny <= 100_000);
  assert.equal(slabFactor({ ...r.slabs, nx: 128, ny: 128, cellX: 100, cellY: 100 }, [0, 12800, 0, 12800, 0, 10], [1280, 1280, 1]), 2);
});
