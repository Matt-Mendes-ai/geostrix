// TASKS.csv #5676 (Matt's yes, 2026-12-24) — "Shell at this range" sits on its blocks: it was drawn half a block too far west, south and down, and
// half a block outside the model where it met its edge. SYNTHETIC models.
//
// The volumes by hand. The shell of a box of a x b x c blocks runs along the blocks' outer faces, with its edges and corners cut by marching cubes:
//   an edge loses a triangle with legs of half a block, 1/8 of a block for each block along it but one; there are 4 edges along each axis;
//   a corner keeps a tetrahedron, 1/48 of a block, of its eighth of a block, so the 8 corners lose 8 x 5/48 = 5/6.
//   blocks lost = (a - 1 + b - 1 + c - 1) / 2 + 5/6
import test from "node:test";
import assert from "node:assert/strict";
import { voxelShell } from "../src/lib/voxelShell.js";
import { buildMeshQuery, isPointInsideMesh, isMeshClosed } from "../src/lib/meshQuery.js";

const byHand = (a, b, c) => a * b * c - (a + b + c - 3) / 2 - 5 / 6;
const near = (x, y, tol, m) => assert.ok(Math.abs(x - y) <= tol, `${m || ""} ${x}, not ${y}`);
// blocks from the widths along each axis, the south-west bottom corner at `at`
const blocks = (wx, wy, wz, value, at = [0, 0, 0]) => {
  const out = []; let x = at[0];
  wx.forEach((dx, i) => { let y = at[1]; wy.forEach((dy, j) => { let z = at[2]; wz.forEach((dz, k) => { const v = value(i, j, k); if (v !== null) out.push({ x: x + dx / 2, y: y + dy / 2, z: z + dz / 2, dx, dy, dz, value: v }); z += dz; }); y += dy; }); x += dx; });
  return out;
};
const even = (n, d) => Array(n).fill(d);
const box = ([a, b, c], value, at, [dx, dy, dz] = [10, 10, 10]) => blocks(even(a, dx), even(b, dy), even(c, dz), value, at);
const span = (r) => [0, 1, 2].map((t) => { let lo = Infinity, hi = -Infinity; for (let i = t; i < r.positions.length; i += 3) { lo = Math.min(lo, r.positions[i]); hi = Math.max(hi, r.positions[i]); } return [lo, hi]; });
const closed = (r) => assert.equal(isMeshClosed(r.positions, r.indices).closed, true, "closed");
// blocks in the range whose centre the shell misses, and other blocks whose centre it holds
const wrong = (cells, r, lo) => { const q = buildMeshQuery(r.positions, r.indices); let missed = 0, taken = 0; for (const c of cells) { const at = isPointInsideMesh(q, c); if (c.value >= lo && !at) missed++; if (c.value < lo && at) taken++; } return [missed, taken]; };

test("#5676 a body well inside: the shell is round its own blocks, to the metre, and its volume is the one by hand", () => {
  // 4 x 4 x 4 blocks of 10 m from 40 to 80 m, 5 inside and 1 outside: the crossing of 3 is halfway between the centres, on the blocks' faces
  const cells = box([12, 12, 12], (i, j, k) => ([i, j, k].every((v) => v >= 4 && v < 8) ? 5 : 1)), r = voxelShell({ cells }, { lo: 3 });
  assert.deepEqual(span(r), [[40, 80], [40, 80], [40, 80]], "it was 35 to 75");
  near(r.volumeM3, byHand(4, 4, 4) * 1000, 0.01, "58.667 blocks:");
  assert.equal(r.closingVertices, 0); closed(r);
});

test("#5676 a Max at the model's highest block (what the pane sends when it is not moved) and a Min at its lowest do not bound the shell", () => {
  const cells = box([12, 12, 12], (i, j, k) => ([i, j, k].every((v) => v >= 4 && v < 8) ? 5 : 1)), at = [[40, 80], [40, 80], [40, 80]];
  assert.deepEqual(span(voxelShell({ cells }, { lo: 3, hi: 5 })), at, "it was cut through the centres of the blocks at the Max: 45 to 75");
  assert.deepEqual(span(voxelShell({ cells: cells.map((c) => ({ ...c, value: 6 - c.value })) }, { lo: 1, hi: 3 })), at, "a low, the Min not moved");
  assert.deepEqual(span(voxelShell({ cells }, { lo: 1, hi: 5 })), [[0, 120], [0, 120], [0, 120]], "both: the whole model");
  // one value alone (a unit's code): Min and Max the same
  const codes = cells.map((c) => ({ ...c, value: c.value === 5 ? 2 : c.x < 60 ? 1 : 3 }));
  assert.deepEqual(span(voxelShell({ cells: codes }, { lo: 2, hi: 2 })), at);
});

test("#5676 the whole model in the range: the shell ends on the model's outer faces", () => {
  const r = voxelShell({ cells: box([6, 6, 6], () => 5) }, { lo: 3 });
  assert.deepEqual(r.nodes, [6, 6, 6], "a node a block");
  assert.deepEqual(span(r), [[0, 60], [0, 60], [0, 60]], "it was -5 to 65");
  near(r.volumeM3, 207667, 1, "216 blocks less 8.333:"); assert.ok(r.closingVertices > 0); closed(r);
});

test("#5676 a body cut by one face of the model ends on that face, and between its blocks elsewhere", () => {
  const r = voxelShell({ cells: box([20, 20, 20], (i, j, k) => (k >= 15 && i >= 6 && i < 14 && j >= 6 && j < 14 ? 5 : 1)) }, { lo: 3 });
  assert.deepEqual(span(r), [[60, 140], [60, 140], [150, 200]]);
  near(r.volumeM3, byHand(8, 8, 5) * 1000, 0.1, "320 blocks less 9.833:"); closed(r);
});

test("#5676 a body one block thick keeps its place and thickness; flat blocks too", () => {
  const cells = box([20, 20, 20], (i, j, k) => (k === 10 && i >= 5 && i < 15 && j >= 5 && j < 15 ? 5 : 1), [0, 0, 0], [25, 25, 5]), r = voxelShell({ cells }, { lo: 3 });
  assert.deepEqual(span(r), [[125, 375], [125, 375], [50, 55]]);
  near(r.volumeM3, byHand(10, 10, 1) * 25 * 25 * 5, 1, "100 blocks less 9.833:"); assert.deepEqual(r.spacing, [25, 25, 5]);
});

test("#5676 no block in the range is left out of a smooth high's shell and no other block is in it", () => {
  const value = (c) => (i, j, k) => 10 * Math.exp(-[i, j, k].reduce((s, v, t) => s + ((v + 0.5) * 10 - c[t]) ** 2, 0) / (2 * 40 * 40));
  for (const [name, c] of [["well inside", [102, 97, 101]], ["cut by the west face", [15, 97, 101]]]) {
    const cells = box([20, 20, 20], value(c)), r = voxelShell({ cells }, { lo: 3 });
    assert.ok(r.cellsInside > 300); assert.deepEqual(wrong(cells, r, 3), [0, 0], name); closed(r);
    near(r.volumeM3 / r.cellVolumeM3, 1, 0.03, name);
  }
});

test("#5676 blocks of unequal size: every block has a node, wide ones several, and the shell stays on the blocks' faces", () => {
  // 40, 20, then six of 10, then 20, 40 m: 180 m; the six 10 m blocks run from 60 to 120
  const w = [40, 20, ...even(6, 10), 20, 40], fine = (v) => v >= 2 && v < 8;
  const all = voxelShell({ cells: blocks(w, w, w, () => 5) }, { lo: 3 });
  assert.deepEqual(all.nodes, [18, 18, 18]); assert.deepEqual(span(all), [[0, 180], [0, 180], [0, 180]]);
  near(all.volumeM3, byHand(18, 18, 18) * 1000, 1, "18 x 18 x 18 nodes of 10 m:");
  const cells = blocks(w, w, w, (i, j, k) => (fine(i) && fine(j) && fine(k) ? 5 : 1)), body = voxelShell({ cells }, { lo: 3 });
  assert.deepEqual(span(body), [[60, 120], [60, 120], [60, 120]]); near(body.volumeM3, 207667, 1);
  // one thin layer (4 m, 80 to 84) among 20 m layers is the body: no node of a 20 m lattice need fall in it
  const layers = [...even(4, 20), 4, ...even(5, 20)], sheet = voxelShell({ cells: blocks(even(10, 20), even(10, 20), layers, (i, j, k) => (k === 4 ? 5 : 1)) }, { lo: 3 });
  assert.ok(sheet, "the thin layer is found"); assert.equal(sheet.nodes[2], 3, "its own node and one each side");
  const [, , z] = span(sheet); near(z[0], 80, 1e-6); near(z[1], 84, 1e-6); // its own faces: halfway between the centres (76 to 88) would draw it three times as thick
  near(sheet.volumeM3, byHand(10, 10, 1) * 20 * 20 * 4, 1);
  closed(sheet);
});

test("#5676 a gap in the model: the shell ends on the faces of the blocks beside it, and says it is closed there", () => {
  // 10 x 6 x 6 blocks of 10 m with columns 4 and 5 (40 to 60 m) missing: two bodies of 4 x 6 x 6
  const r = voxelShell({ cells: box([10, 6, 6], (i) => (i === 4 || i === 5 ? null : 5)) }, { lo: 3 });
  assert.equal(r.bodies, 2); near(r.volumeM3, 2 * byHand(4, 6, 6) * 1000, 1); closed(r);
  const xs = new Set(); for (let i = 0; i < r.positions.length; i += 3) xs.add(r.positions[i]);
  assert.ok(xs.has(40) && xs.has(60) && ![...xs].some((x) => x > 40 && x < 60), [...xs].join());
  // a hole left out of the middle, and a gap no block's face divides (one 30 m wide interval)
  const wide = [...box([4, 4, 4], () => 5), ...box([4, 4, 4], () => 5, [70, 0, 0])], two = voxelShell({ cells: wide }, { lo: 3 });
  assert.equal(two.bodies, 2); near(two.volumeM3, 2 * byHand(4, 4, 4) * 1000, 1); assert.deepEqual(span(two)[0], [0, 110]);
});

test("#5676 at map coordinates the shell keeps its place to the millimetre", () => {
  const at = [654321.25, 6123456.75, 812.5], cells = box([12, 12, 12], (i, j, k) => ([i, j, k].every((v) => v >= 4 && v < 8) ? 5 : 1), at), r = voxelShell({ cells }, { lo: 3 });
  span(r).forEach(([lo, hi], t) => { near(lo, at[t] + 40, 1e-3); near(hi, at[t] + 80, 1e-3); }); // a northing as a 32-bit number is only good to 0.5 m
  near(r.volumeM3, byHand(4, 4, 4) * 1000, 5);
});

const cube = (n, a, b) => box([n, n, n], (i, j, k) => ([i, j, k].every((v) => v >= a && v < b) ? 5 : 1));
test("#5676 the lattice is only round the range: a small body in a model over the node limit is not coarsened", () => {
  const cells = cube(30, 10, 20), r = voxelShell({ cells }, { lo: 3 }, { maxNodes: 2000 }); // 27,000 blocks, the body and a block round it 12 x 12 x 12
  assert.deepEqual(r.nodes, [12, 12, 12]); assert.equal(r.coarsened, false); near(r.volumeM3, byHand(10, 10, 10) * 1000, 1);
});

test("#5676 over the node limit: coarse nodes hold the share of blocks in the range, so a body keeps its place and nearly its volume", () => {
  // the first was 0.79 of its blocks at 8,000 nodes, and 1.31 with nodes at the centres that took one block's value
  for (const [n, a, b, max] of [[30, 10, 20, 1000], [30, 9, 20, 1000], [30, 8, 21, 1500], [40, 13, 29, 3000], [30, 0, 30, 8000]]) {
    const r = voxelShell({ cells: cube(n, a, b) }, { lo: 3 }, { maxNodes: max }), name = `${n} ${a}-${b}`;
    assert.ok(r.coarsened && r.nodes[0] * r.nodes[1] * r.nodes[2] <= max, name); closed(r);
    near(r.volumeM3 / r.cellVolumeM3, 1, 0.08, name);
    span(r).forEach(([lo, hi]) => { near(lo, a * 10, 5, name); near(hi, b * 10, 5, name); });
    assert.equal(r.closingVertices > 0, a === 0, `${name}: closed at the model's edge only there`);
  }
});

test("#5676 over the node limit a sheet thinner than a node is kept, near its place and volume", () => {
  for (const max of [3000, 1500, 800]) for (const at of [16, 17, 18]) {
    const r = voxelShell({ cells: box([40, 40, 40], (i) => (i === at ? 5 : 1)) }, { lo: 3 }, { maxNodes: max }), name = `${at} at ${max}`;
    assert.ok(r?.coarsened, name); assert.equal(r.bodies, 1); closed(r);
    const [lo, hi] = span(r)[0]; near((lo + hi) / 2, at * 10 + 5, r.spacing[0] / 2, name); assert.ok(hi - lo < 1.5 * r.spacing[0], `${name}: ${hi - lo} m thick`);
  }
});
