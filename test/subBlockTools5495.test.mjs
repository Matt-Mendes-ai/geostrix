// TASKS.csv #5495 — a block model with sub-blocks in the tools that look blocks up: the equal-block check, values along holes, the slice's picture, the
// deciding hole. SYNTHETIC models only.
import test from "node:test";
import assert from "node:assert/strict";
import { blockModelLattice } from "../src/lib/estimationMeta.js";
import { joinRefusal } from "../src/lib/blockCalc.js";
import { buildVoxelLookup, sampleModelOnHoles } from "../src/lib/voxelSample.js";
import { sliceImage } from "../src/lib/viewer/sliceMap.js";
import { cellsSampler } from "../src/lib/drillPlanner/decidingHole.js";

let seed = 5495;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const grid = (nx, ny, nz, s = 20) => { const out = []; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ x: (i + 0.5) * s, y: (j + 0.5) * s, z: (k + 0.5) * s, dx: s, dy: s, dz: s, value: 1 + ((i + j + k) % 7) }); return out; };
// a 1 m layer (value 50) in one bench of five of 20 m blocks
function layered(n = 12) {
  const out = [];
  for (const c of grid(n, n, n)) {
    if (c.z % 100 !== 50) { out.push(c); continue; }
    out.push({ ...c, z: c.z - 5.5, dz: 9 }, { ...c, z: c.z - 0.5, dz: 1, value: 50 }, { ...c, z: c.z + 5, dz: 10 });
  }
  return out;
}
// the metres of a straight hole in each cell, tried against every cell: the truth
function metres(h, cells) {
  const r = Math.PI / 180, u = [Math.cos(h.dip * r) * Math.sin(h.azimuth * r), Math.cos(h.dip * r) * Math.cos(h.azimuth * r), -Math.sin(h.dip * r)], out = [];
  for (const c of cells) {
    let a = 0, b = h.length;
    [["x", "dx"], ["y", "dy"], ["z", "dz"]].forEach(([k, s], i) => {
      const lo = c[k] - c[s] / 2 - h[k], hi = c[k] + c[s] / 2 - h[k];
      if (Math.abs(u[i]) < 1e-12) { if (lo > 0 || hi <= 0) b = -1; return; }
      a = Math.max(a, Math.min(lo / u[i], hi / u[i])); b = Math.min(b, Math.max(lo / u[i], hi / u[i]));
    });
    if (b - a > 0.02) out.push({ from: a, to: b, value: c.value });
  }
  return out.sort((p, q) => p.from - q.from);
}

test("a few sub-blocks anywhere in a large model: not taken as equal blocks", () => {
  const equal = grid(40, 40, 20); // 32,000 blocks: the check looked at one in 16
  assert.deepEqual(blockModelLattice({ cells: equal }), { dx: 20, dy: 20, dz: 20, ox: 0, oy: 0, oz: 0 });
  for (let r = 0; r < 25; r++) {
    const q = Math.floor(rnd() * equal.length), p = equal[q], cells = equal.slice(0, q);
    for (const a of [-5, 5]) for (const b of [-5, 5]) for (const c of [-5, 5]) cells.push({ x: p.x + a, y: p.y + b, z: p.z + c, dx: 10, dy: 10, dz: 10, value: 9 });
    cells.push(...equal.slice(q + 1));
    assert.equal(blockModelLattice({ cells }), null, `parent ${q} split`);
    assert.match(joinRefusal(blockModelLattice({ cells: equal }), { cells }), /not one regular grid/);
  }
  const off = equal.map((c, i) => (i === 12345 ? { ...c, x: c.x + 3 } : c));
  assert.equal(blockModelLattice({ cells: off }), null, "one block off the grid");
});

test("the answer is kept per cells array: a model asked again is not read again", () => {
  let reads = 0;
  const cells = grid(10, 10, 10); const first = cells[0];
  cells[0] = { ...first, get dx() { reads++; return 20; } };
  const a = blockModelLattice({ cells }), n = reads;
  assert.equal(blockModelLattice({ name: "another record of it", cells }), a);
  assert.equal(reads, n);
});

test("values along a hole: every block crossed, from face to face, thin ones too", () => {
  for (const cells of [layered(), grid(12, 12, 12)]) {
    const collars = Array.from({ length: 24 }, (_, i) => ({ hole_id: `H${i}`, x: 60 + rnd() * 110, y: 60 + rnd() * 110, z: 236 - rnd() * 8, azimuth: rnd() * 360, dip: 90 - (i % 4) * 12, length: 180 }));
    const { rows, holes } = sampleModelOnHoles({ model: { cells }, collars, survey: [] });
    assert.equal(holes, 24);
    for (const h of collars) {
      const got = rows.filter((r) => r.hole_id === h.hole_id), want = metres(h, cells);
      const long = got.filter((r) => r.to - r.from > 0.035), wantLong = want.filter((r) => r.to - r.from > 0.035);
      assert.equal(long.length, wantLong.length, h.hole_id);
      long.forEach((r, i) => { const w = wantLong[i]; assert.ok(Math.abs(r.from - w.from) < 0.011 && Math.abs(r.to - w.to) < 0.011 && r.value === w.value, `${h.hole_id} ${JSON.stringify(r)} for ${JSON.stringify(w)}`); });
      for (let i = 1; i < got.length; i++) assert.ok(got[i].from === got[i - 1].to && got[i].to > got[i].from, "no gap, no overlap, no empty interval inside the model");
    }
  }
});

test("values along a hole: a gap in the model stays a gap, and a block without a value is one", () => {
  const cells = [[95, 1], [75, NaN], [55, 3]].map(([z, value]) => ({ x: 5, y: 5, z, dx: 10, dy: 10, dz: 10, value }));
  const { rows } = sampleModelOnHoles({ model: { cells }, collars: [{ hole_id: "V", x: 5, y: 5, z: 103.3, azimuth: 0, dip: 90, length: 90 }], survey: [] });
  assert.deepEqual(rows.map((r) => [r.from, r.to, r.value]), [[3.3, 13.3, 1], [43.3, 53.3, 3]]);
});

test("the slice's picture shows a thin sub-block layer with its true share", () => {
  const cells = layered(), slab = { n: { x: 1, y: 0, z: 0 }, nc: 105, t: 2 };
  const img = sliceImage({ cells, lookup: buildVoxelLookup(cells), slab, origin: { x: 0, y: 0, z: 0 }, rgb: (v) => (v === 50 ? [255, 0, 0] : [0, 0, 255]) });
  let red = 0, all = 0;
  for (let q = 0; q < img.rgba.length; q += 4) if (img.rgba[q + 3]) { all++; if (img.rgba[q]) red++; }
  const share = cells.reduce((t, c) => t + (c.value === 50 ? c.dx * c.dy * c.dz : 0), 0) / 240 ** 3;
  assert.equal(img.step, 1);
  assert.ok(Math.abs(red / all - share) < 0.002, `${red / all} for ${share}`);
  const plain = grid(12, 12, 12);
  assert.equal(sliceImage({ cells: plain, lookup: buildVoxelLookup(plain), slab, rgb: () => [1, 1, 1] }).step, 20, "equal blocks: a texel a block, as before");
});

test("the deciding hole reads the block that holds the point, whatever block comes first", () => {
  const cells = layered(), { find } = buildVoxelLookup(cells);
  const thinFirst = [...cells].sort((a, b) => a.dz - b.dz);
  for (const list of [cells, thinFirst]) {
    const s = cellsSampler(list, null);
    for (let i = 0; i < 3000; i++) { const p = [rnd() * 260 - 10, rnd() * 260 - 10, rnd() * 260 - 10]; assert.equal(s.value(...p), find(...p)?.value ?? 0); }
    assert.equal(s.cell, 20);
  }
  const moved = cellsSampler(cells.map((c) => ({ ...c, x: c.x - 1000 })), { x: 1000, y: 0, z: 0 });
  assert.equal(moved.value(50, 50, 49.5), 50);
});
