// TASKS.csv #5524 — a GemPy model's unit volumes: between its surfaces, not in whole cells; the youngest unit up to the ground
import test from "node:test";
import assert from "node:assert/strict";
import { slabsFromSurfaces } from "../src/lib/surfaceSlabs.js";
import { slabShell, unitShell, meshVolume } from "../src/lib/unitVolumes.js";

const X = 690, Y = 580;
// tops: [(x, y) => z] youngest first, as solved (each cut by the ones over it); meshes end `short` m inside the box, as GemPy's do
const model = ({ tops, z, res = 12, short = 22, names, cutMesh = false, hole = null }) => {
  const [nx, ny, nz] = [res, res, res], ext = [0, X, 0, Y, z[0], z[1]], ids = new Int32Array(nx * ny * nz), at = (k, x, y) => Math.min(...tops.slice(0, k + 1).map((f) => f(x, y)));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) { const x = ((i + 0.5) * X) / nx, y = ((j + 0.5) * Y) / ny, h = z[0] + ((k + 0.5) * (z[1] - z[0])) / nz; let id = 1; for (let t = 0; t < tops.length && h < at(t, x, y); t++) id++; ids[i * ny * nz + j * nz + k] = id; }
  const surfaces = tops.map((f, t) => { const n = 24, vertices = [], faces = [], id = (i, j) => i * (n + 1) + j, g = cutMesh ? (x, y) => at(t, x, y) : f;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = short + ((X - 2 * short) * i) / n, y = short + ((Y - 2 * short) * j) / n; vertices.push([x, y, g(x, y)]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (hole && hole(vertices[id(i, j)])) continue; faces.push([id(i, j), id(i + 1, j), id(i + 1, j + 1)], [id(i, j), id(i + 1, j + 1), id(i, j + 1)]); }
    return { name: names[t], vertices, faces }; });
  return { block: { extent: ext, resolution: [nx, ny, nz], ids, labels: [null, ...names] }, surfaces };
};
const closed = (s) => { const e = new Map(), P = s.positions, key = (i) => `${P[3 * i].toFixed(4)},${P[3 * i + 1].toFixed(4)},${P[3 * i + 2].toFixed(4)}`; for (let t = 0; t < s.indices.length; t += 3) for (let a = 0; a < 3; a++) { const u = key(s.indices[t + a]), v = key(s.indices[t + ((a + 1) % 3)]); if (u === v) continue; e.set(`${u}|${v}`, (e.get(`${u}|${v}`) || 0) + 1); } for (const [k, n] of e) { const [u, v] = k.split("|"); if ((e.get(`${v}|${u}`) || 0) !== n) return false; } return true; };
const integral = (f) => { let v = 0; for (let x = 1; x < X; x += 2) for (let y = 1; y < Y; y += 2) v += 4 * f(x, y); return v; };
const same = (sl, k) => { const s = slabShell(sl, k), a = s ? meshVolume(s.positions, s.indices) : 0, b = slabShell(sl, k, undefined, undefined, true); assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, a), `${a} ${b}`); }; // the volume alone is the solid's own
const vol = (s) => (s ? meshVolume(s.positions, s.indices) : 0), near = (a, b, share, msg) => assert.ok(Math.abs(a / b - 1) < share, `${msg || ""} ${(a / 1e6).toFixed(3)} against ${(b / 1e6).toFixed(3)} Mm3`);
const G = (x, y) => 200 + 25 * Math.sin(x / 160) * Math.cos(y / 190), TH = (x, y) => 13.5 + 11.5 * Math.sin(x / 90 + 1) * Math.sin(y / 70);

test("a 2-25 m cover in 25 m cells: one slab from the ground to its base, everywhere", () => {
  const m = model({ tops: [(x, y) => G(x, y) - TH(x, y)], z: [0, 300], names: ["COV"] }), r = slabsFromSurfaces({ ...m, ground: G }); assert.ok(r.slabs, r.why);
  const s = slabShell(r.slabs, -1), truth = integral(TH);
  near(vol(s), truth, 0.01, "slab"); same(r.slabs, -1); same(r.slabs, 0); assert.ok(closed(s)); assert.equal(s.nodes, (r.slabs.nx + 2) * (r.slabs.ny + 2)); // no node without cover
});

test("dipping beds with a 2 m seam: each unit between its tops, and the seam is whole", () => {
  const d = (x) => 180 - 0.12 * x, tops = [(x) => d(x), (x) => d(x) - 45, (x) => d(x) - 47], m = model({ tops, z: [-60, 200], names: ["SST", "S1", "SHL"] }), r = slabsFromSurfaces({ ...m, ground: null });
  const v = [0, 1, 2].map((k) => vol(slabShell(r.slabs, k))); near(v[0], 45 * X * Y, 0.003, "SST"); near(v[1], 2 * X * Y, 0.01, "S1"); near(v[2], integral((x) => d(x) - 47 + 60), 0.003, "SHL");
  assert.equal(slabShell(r.slabs, 1).nodes, (r.slabs.nx + 2) * (r.slabs.ny + 2)); assert.ok(closed(slabShell(r.slabs, 1)));
  const cells = unitShell(m.block, "S1"); assert.ok(!cells || Math.abs(cells.blockVolume / (2 * X * Y) - 1) > 0.2, "the cells got the seam wrong");
});

test("an unconformity: the beds under it end at it, whether or not their meshes were cut", () => {
  const u = (x) => 150 - 0.02 * x, b = (x) => 60 + 0.25 * x, truth = integral((x) => Math.max(0, Math.min(u(x), b(x)) - Math.min(u(x), b(x) - 40)));
  for (const cutMesh of [false, true]) { const m = model({ tops: [u, b, (x) => b(x) - 40], z: [-80, 220], names: ["YNG", "BED", "OLD"], cutMesh }), r = slabsFromSurfaces({ ...m }); assert.ok(r.slabs, r.why); near(vol(slabShell(r.slabs, 1)), truth, 0.02, `BED cut ${cutMesh}`); for (const k of [0, 1, 2]) same(r.slabs, k); same({ ...r.slabs, ground: Float32Array.from(r.slabs.tops[0], (z, q) => z - 30 + 0.7 * (q % 40)) }, 1); assert.ok(closed(slabShell(r.slabs, 1))); }
});

test("a gap in a mesh is carried on from around it", () => {
  const f = (x, y) => 120 + 20 * Math.sin(x / 120) + 10 * Math.cos(y / 140), m = model({ tops: [f, (x, y) => f(x, y) - 30], z: [0, 200], names: ["A", "B"], hole: ([x, y]) => x > 150 && x < 470 && y > 100 && y < 420 }), r = slabsFromSurfaces({ ...m });
  near(vol(slabShell(r.slabs, 0)), 30 * X * Y, 0.02, "A");
});

test("an overturned fold is not slabs, and says why", () => {
  const m = model({ tops: [() => 100, () => 60], z: [0, 200], names: ["A", "B"] }), [nx, ny, nz] = m.block.resolution;
  for (let i = 0; i < 3; i++) for (let j = 0; j < ny; j++) m.block.ids[i * ny * nz + j * nz + nz - 2] = 3; // B again, over A
  assert.deepEqual(slabsFromSurfaces({ ...m }), { why: "folded" });
});

test("the youngest unit stops where the ground is not known, closed there; a layer-cake's units are as before", () => {
  const m = model({ tops: [(x, y) => G(x, y) - TH(x, y)], z: [0, 300], names: ["COV"] }), r = slabsFromSurfaces({ ...m, ground: (x, y) => (x > 345 ? NaN : G(x, y)) }), s = slabShell(r.slabs, -1);
  assert.ok(closed(s)); near(vol(s), integral((x, y) => (x < 345 ? TH(x, y) : 0)), 0.05); for (const v of s.positions) assert.ok(Number.isFinite(v));
  same(r.slabs, -1);
  assert.equal(slabShell({ ...r.slabs, ground: undefined }, -1), null);
});
