// TASKS.csv #6059 — "No code is a domain": the search stopped at the ring where the nearest sample was found to have no code, so such a block was made
// from the no-code samples met so far, not from the nearest ones (268 of 702 blocks, up to 0.64 off on grades of 0 to 5). Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, estimateDenseGrid } from "../src/lib/estimation.js";

let seed = 11;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pts = [];
for (let h = 0; h < 50; h++) { const x = rnd() * 400, y = rnd() * 400; for (let i = 0; i < 40; i++) pts.push({ hole_id: "H" + h, x, y, z: -i * 3 - rnd(), value: rnd() * 5, length: 2, domain: rnd() < 0.15 ? null : rnd() < 0.5 ? "A" : "B" }); }
const opts = { bounds: { xmin: 0, xmax: 400, ymin: 0, ymax: 400, zmin: -120, zmax: 0 }, cellSize: { dx: 25, dy: 25, dz: 20 }, searchRadius: 150, maxSamples: 12, method: "idw2", restrictToDomain: true, noCodeAsDomain: true };

// the plain way: every sample sorted, the block's domain that of the nearest, then its nearest maxSamples, at most cap from a hole
const plain = (c, cap = Infinity, all = pts) => {
  const d = all.map((p) => ({ p, d2: (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2 })).filter((q) => q.d2 <= opts.searchRadius ** 2).sort((a, b) => a.d2 - b.d2), own = d[0].p.domain, per = new Map();
  let w = 0, v = 0, n = 0;
  for (const q of d) { if (q.p.domain !== own || n === opts.maxSamples) continue; const k = per.get(q.p.hole_id) || 0; if (k >= cap) continue; per.set(q.p.hole_id, k + 1); n++; w += q.p.length / q.d2; v += (q.p.length * q.p.value) / q.d2; }
  return { own, value: v / w, n, holes: per.size };
};

test("a block in the no-code domain is made from its nearest no-code samples, as a coded one is from its own", () => {
  for (const maxPerHole of [0, 3]) {
    const r = estimateBlockModel(pts, { ...opts, maxPerHole }), of = { code: 0, none: 0 };
    for (const c of r.cells) { const p = plain(c, maxPerHole || Infinity); of[p.own == null ? "none" : "code"]++; assert.ok(Math.abs(p.value - c.value) < 1e-9, `${p.own} ${c.x},${c.y},${c.z}: ${c.value}, not ${p.value}`); assert.equal(c.nSamples ?? p.n, p.n); }
    assert.ok(of.none > 50 && of.code > 50, JSON.stringify(of));
  }
});

test("with two holes asked for, no block is left empty because the walk stopped at the first one", () => {
  const minHoles = 2, r = estimateBlockModel(pts, { ...opts, minHoles }), got = new Map(r.cells.map((c) => [`${c.x},${c.y},${c.z}`, c]));
  let none = 0;
  for (let x = 12.5; x < 400; x += 25) for (let y = 12.5; y < 400; y += 25) for (let z = -110; z < 0; z += 20) {
    const c = { x, y, z }, p = plain(c, opts.maxSamples / minHoles); if (p.own != null || p.holes < 2) continue;
    const g = got.get(`${x},${y},${z}`); none++; assert.ok(g, `no block at ${x},${y},${z}`); assert.ok(Math.abs(g.value - p.value) < 1e-9);
  }
  assert.ok(none > 50, `${none} blocks`);
});

test("a grade shell's grid follows the same rule", () => {
  const g = estimateDenseGrid(pts, opts); let n = 0;
  for (let iz = 0; iz < g.nz; iz++) for (let iy = 0; iy < g.ny; iy++) for (let ix = 0; ix < g.nx; ix++) {
    const v = g.values[ix + g.nx * (iy + g.ny * iz)]; if (Number.isNaN(v)) continue;
    const p = plain({ x: g.origin.x + ix * 25, y: g.origin.y + iy * 25, z: g.origin.z + iz * 20 }); if (p.own != null) continue;
    n++; assert.ok(Math.abs(p.value - v) < 1e-5, `${v}, not ${p.value}`);
  }
  assert.ok(n > 50, `${n} no-code nodes`);
});

test("without the tick, a block nearest to a sample with no code stays empty and counted", () => {
  const r = estimateBlockModel(pts, { ...opts, noCodeAsDomain: false });
  assert.ok(r.noCodeBlocks > 0 && r.cells.every((c) => plain(c).own != null));
});
