// TASKS.csv #6120 (Codex, v0.2.49: metal, finding 2) — "by share inside" tested eight points of a block: a 1 m slab between them counted nothing, one through four of them half the block.
import test from "node:test";
import assert from "node:assert/strict";
import { blocksInsideSolid, gradeTonnageTable, gradeTonnageByBench } from "../src/lib/gradeTonnage.js";
import { computeMeshVolume } from "../src/lib/volumetrics.js";

const mesh = (v, f, move = [0, 0, 0]) => ({ positions: Float64Array.from(v.flatMap((p) => p.map((x, i) => x + move[i]))), indices: Uint32Array.from(f.flat()) });
const FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const box = (x0, y0, z0, x1, y1, z1, inward) => mesh([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], inward ? FACES.map(([a, b, c]) => [a, c, b]) : FACES);
const join = (...ms) => { const p = [], i = []; for (const m of ms) { const n = p.length / 3; p.push(...m.positions); i.push(...Array.from(m.indices, (k) => k + n)); } return { positions: Float64Array.from(p), indices: Uint32Array.from(i) }; };
const cube = { x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 2 };
const share = (cells, m) => blocksInsideSolid(cells, m.positions, m.indices, { mode: "share" });
const volume = (cells, m) => gradeTonnageTable(share(cells, m).cells, { cutoffs: [0], density: 3, unit: "%" })[0].volumeM3;
const near = (a, b, tol = 1e-6, m = "") => assert.ok(Math.abs(a - b) <= tol, `${m} ${a}, by hand ${b}`);
const grid = (n, d, at = [0, 0, 0]) => { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) out.push({ x: at[0] + (i + 0.5) * d, y: at[1] + (j + 0.5) * d, z: at[2] + (k + 0.5) * d, dx: d, dy: d, dz: d, value: 1 }); return out; };
const viewer = (m) => computeMeshVolume({ attributes: { position: { count: m.positions.length / 3, getX: (i) => m.positions[3 * i], getY: (i) => m.positions[3 * i + 1], getZ: (i) => m.positions[3 * i + 2] } }, index: { count: m.indices.length, getX: (i) => m.indices[i] } }).volumeM3;

test("#6120 a slab across a 10 m block counts its own volume, wherever it lies", () => {
  for (const [a, b] of [[4.5, 5.5], [2, 3], [5, 10], [0, 10], [7.4, 7.6], [9.999, 10]]) near(volume([cube], box(0, 0, a, 10, 10, b)), 100 * (b - a), 1e-6, `${a} to ${b} m:`);
  for (let s = 0; s <= 9; s += 0.25) { near(volume([cube], box(0, 0, s, 10, 10, s + 1)), 100, 1e-6, `flat at ${s}:`); near(volume([cube], box(s, -3, -3, s + 1, 13, 13)), 100, 1e-6, `upright at ${s}:`); }
  // 100 m3 x 3 t/m3 x 2 % = 6 t of metal
  near(gradeTonnageTable(share([cube], box(0, 0, 4.5, 10, 10, 5.5)).cells, { cutoffs: [0], density: 3, unit: "%" })[0].metal, 6);
});

test("#6120 the shares of a model add up to the solid's volume, at UTM coordinates too", () => {
  const ico = (() => { const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => p.map((x) => x * 13.7));
    return (at) => mesh(v, [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]], at); })();
  for (const at of [[30, 30, 30], [31.3, 28.9, 33.1]]) near(volume(grid(6, 10), ico(at)), viewer(ico(at)), 1e-6, "ball");
  const o = [433000, 7004000, 1200];
  near(volume(grid(6, 10, o), ico(o.map((x, i) => x + [31.3, 28.9, 33.1][i]))), viewer(ico([31.3, 28.9, 33.1])), 1e-3, "ball at UTM");
});

test("#6120 a cavity is left out and the way the faces turn does not matter", () => {
  for (const [a, b] of [[false, false], [false, true], [true, false], [true, true]]) near(volume(grid(2, 10), join(box(1, 1, 1, 19, 19, 19, a), box(5, 5, 5, 12, 12, 12, b))), 18 ** 3 - 7 ** 3);
});

test("#6120 blocks wholly inside or outside stay as they were, and a merged block keeps its own share", () => {
  const cells = grid(3, 10), m = box(-5, -5, -5, 20, 20, 20), r = share(cells, m);
  assert.deepEqual([r.inside, r.partial, r.outside], [8, 0, 19]);
  assert.ok(r.cells.every((c) => cells.includes(c)));
  near(volume([{ ...cube, coverage: 0.5 }], box(0, 0, 0, 10, 10, 4)), 200);
});

test("#6120 benches: a clipped block's volume lies where the solid is", () => {
  const rows = gradeTonnageByBench(share([cube], box(0, 0, 4.5, 10, 10, 5.5)).cells, { cutoff: 0, benchH: 5, density: 3 });
  assert.deepEqual(rows.map((r) => r.floorRL), [5, 0]);
  for (const r of rows) near(r.volumeM3, 50);
  near(gradeTonnageByBench(share([cube], box(0, 0, 2, 10, 10, 3)).cells, { cutoff: 0, benchH: 5, density: 3 })[0].volumeM3, 100);
});

test("#6120 faces that repeat their corners (a CAD soup) are read as the solid they make; an open mesh is still sampled", () => {
  const m = box(0, 0, 4.5, 10, 10, 5.5), soup = { positions: Float64Array.from(Array.from(m.indices).flatMap((i) => Array.from(m.positions.slice(3 * i, 3 * i + 3)))), indices: Uint32Array.from(m.indices.keys()) };
  near(volume([cube], soup), 100);
  assert.equal(share([cube], soup).exact, true);
  assert.equal(share([cube], { positions: m.positions, indices: m.indices.slice(0, 33) }).exact, false);
});
