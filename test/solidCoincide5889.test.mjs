// TASKS.csv #5889 — Solid tools on solids whose faces lie on each other: a shell minus itself left 258,111 m3 in an open mesh. Made-up shells, built by
// the app's own surface builder on one grid, checked against vertical rays (a count that shares nothing with the cut) and against
// A = (A minus B) + (A and B).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { marchingCubes } from "../src/lib/marchingCubes.js";
import { solidBoolean, clipSolidBySurface } from "../src/lib/solidBoolean.js";
import { meshVolume } from "../src/lib/unitVolumes.js";
import { savedSolid } from "../src/lib/solidCrossing.js";
import { cutUnits } from "../src/lib/cutUnits.js";

const O = [432200, 6807100, -950], SP = { x: 8, y: 8, z: 9 };
const solid = (points, faces) => ({ positions: Float64Array.from(points.flat()), indices: Uint32Array.from(faces.flat()) });
function grades(n, seed) { // blobs of grade with noise, no data beyond their reach
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), v = new Float64Array(n ** 3);
  const blobs = Array.from({ length: 16 }, () => [2 + rnd() * (n - 4), 2 + rnd() * (n - 4), 2 + rnd() * (n - 4), 2 + rnd() * 4, 0.5 + rnd() * 3]);
  for (let q = 0; q < v.length; q++) {
    const i = q % n, j = Math.floor(q / n) % n, k = Math.floor(q / n / n);
    let g = 0.3 * rnd(), near = Infinity;
    for (const [x, y, z, r, a] of blobs) { const d2 = (i - x) ** 2 + (j - y) ** 2 + (k - z) ** 2; g += a * Math.exp(-d2 / (r * r)); near = Math.min(near, Math.sqrt(d2) / r); }
    v[q] = near > 1.1 ? NaN : g;
  }
  return { v, n };
}
const shell = ({ v, n }, cutoff) => { const m = marchingCubes(v, n, n, n, cutoff, { origin: { x: O[0], y: O[1], z: O[2] }, spacing: SP, noData: "outside" }); return solid(m.vertices, m.faces); };
const moved = (m, d) => ({ positions: Float64Array.from(m.positions, (x, k) => x + d[k % 3]), indices: m.indices });
const vol = (m) => Math.abs(meshVolume(m.positions, m.indices));
const corners = (m, t) => [0, 1, 2].map((e) => [0, 1, 2].map((c) => m.positions[3 * m.indices[t + e] + c]));
const area = (m) => { let s = 0; for (let t = 0; t < m.indices.length; t += 3) { const [a, b, c] = corners(m, t), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); s += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return s; };
// the volume two solids share, from the lengths inside both along vertical lines 1 m apart
function sharedByRays(a, b, step = 1) {
  const columns = [a, b].map((m) => {
    const at = new Map();
    for (let t = 0; t < m.indices.length; t += 3) {
      const [p, q, r] = corners(m, t), det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
      if (!det) continue;
      const range = (c, off) => [Math.ceil((Math.min(p[c], q[c], r[c]) - O[c]) / step - off), Math.floor((Math.max(p[c], q[c], r[c]) - O[c]) / step - off)];
      const [i0, i1] = range(0, 0.5137), [j0, j1] = range(1, 0.4871);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const x = O[0] + (i + 0.5137) * step - p[0], y = O[1] + (j + 0.4871) * step - p[1], u = (x * (r[1] - p[1]) - (r[0] - p[0]) * y) / det, w = ((q[0] - p[0]) * y - x * (q[1] - p[1])) / det;
        if (u >= 0 && w >= 0 && u + w <= 1) { const k = `${i},${j}`; (at.get(k) || at.set(k, []).get(k)).push(p[2] + u * (q[2] - p[2]) + w * (r[2] - p[2])); }
      }
    }
    for (const l of at.values()) l.sort((x, y) => x - y);
    return at;
  });
  let sum = 0;
  for (const [k, p] of columns[0]) { const q = columns[1].get(k) || []; for (let i = 0; i + 1 < p.length; i += 2) for (let j = 0; j + 1 < q.length; j += 2) sum += Math.max(0, Math.min(p[i + 1], q[j + 1]) - Math.max(p[i], q[j])); }
  return sum * step * step;
}
// the three operations: each closed or nothing, and their volumes add up within 2.5 mm over the larger surface
function combine(name, a, b) {
  const out = {}, tol = 1 + 0.0025 * Math.max(area(a), area(b));
  for (const op of ["intersection", "union", "difference"]) {
    const r = solidBoolean(a, b, op);
    assert.equal(r.ok && (r.empty || r.closed), true, `${name}, ${op}: ${r.boundaryEdges} open edges, ${r.volumeM3} m3`);
    out[op] = r.empty ? 0 : r.volumeM3;
  }
  assert.ok(Math.abs(vol(a) - out.difference - out.intersection) <= tol, `${name}: A ${vol(a)}, A minus B ${out.difference}, A and B ${out.intersection}`);
  assert.ok(Math.abs(vol(a) + vol(b) - out.union - out.intersection) <= tol, `${name}: A + B ${vol(a) + vol(b)}, A or B ${out.union}, A and B ${out.intersection}`);
  return { ...out, tol };
}

test("a shell and itself, or itself moved by a hair: nothing is left, all of it is shared", () => {
  for (const seed of [1, 4, 10]) {
    const a = shell(grades(18, seed), 1);
    for (const [name, b] of [["the same", a], ["moved 0.2 mm", moved(a, [2e-4, -1e-4, 1e-4])]]) {
      const r = combine(`${name}, ${seed}`, a, b);
      assert.equal(r.difference, 0, `${name}, ${seed}: ${r.difference} m3 left`);
      assert.ok(Math.abs(r.intersection - vol(a)) <= r.tol);
    }
    const r = combine(`moved 1 cm, ${seed}`, a, moved(a, [0.01, 0.003, -0.006]));
    assert.ok(r.difference < 0.012 * area(a), `moved 1 cm: ${r.difference} m3 left`);
  }
});

test("shells at two cut-offs on one grid, whole or stopped at one level, agree with vertical rays", () => {
  for (const seed of [1, 2, 5]) {
    const g = grades(18, seed), low = { n: g.n, v: g.v.map((x, q) => (Math.floor(q / g.n ** 2) > 10 ? NaN : x)) };
    for (const [name, high, all] of [["whole", shell(g, 2), shell(g, 1)], ["stopped", shell(low, 2), shell(low, 1)]]) {
      const r = combine(`2 in 1, ${name}, ${seed}`, high, all), rays = sharedByRays(high, all);
      assert.ok(Math.abs(r.intersection - rays) < 0.01 * rays + r.tol, `${name}, ${seed}: ${r.intersection} m3, rays ${rays}`);
      combine(`1 less 2, ${name}, ${seed}`, all, high);
    }
  }
});

test("the two halves of a shell cut by flat ground: they share nothing, and joined they are the shell", () => {
  const a = shell(grades(18, 3), 1);
  for (const z of [81, 76.5]) { // through the grid's points, and on the level where the shell's flat ends lie
    const g = [0, 1].flatMap((j) => [0, 1].map((i) => [O[0] - 40 + i * 260, O[1] - 40 + j * 260, O[2] + z])), ground = solid(g, [[0, 1, 3], [0, 3, 2]]);
    const [up, down] = ["positive", "negative"].map((keep) => clipSolidBySurface(a, ground, { keep }));
    assert.deepEqual([up.closed, down.closed], [true, true], `cut at ${z}`);
    const r = combine(`halves at ${z}`, up, down);
    assert.ok(r.intersection <= r.tol && Math.abs(r.union - vol(a)) <= r.tol, `halves at ${z}: share ${r.intersection}, joined ${r.union} of ${vol(a)}`);
  }
});

test("the same solid taken away again and again takes nothing more", () => {
  const a = shell(grades(16, 0), 1), b = shell(grades(16, 1000), 1);
  let r = solidBoolean(a, b, "difference");
  const first = r.volumeM3;
  for (let k = 0; k < 6; k++) { r = solidBoolean(r, b, "difference"); assert.equal(r.closed, true, `time ${k + 2}: ${r.boundaryEdges} open edges`); }
  assert.ok(Math.abs(r.volumeM3 - first) < 0.01 * area(a), `${first} -> ${r.volumeM3}`);
});

test("a thin slab that is really there stays", () => {
  const F = [[0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [2, 6, 7], [2, 7, 3], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5]];
  const box = (z0, z1) => solid([z0, z1].flatMap((z) => [0, 100].flatMap((y) => [0, 100].map((x) => [O[0] + x, O[1] + y, O[2] + z]))), F);
  const r = solidBoolean(box(0, 10), box(-5, 9.99), "difference");
  assert.equal(r.closed, true);
  assert.ok(Math.abs(r.volumeM3 - 100) < 15, `${r.volumeM3} m3 of a 1 cm slab of 100 m3`);
});

test("an open result is saved without a volume, its own or among its parameters", () => {
  const made = { name: "s", closure: "open", volumeM3: 1234.5, params: { tool: "t", volumeM3: 1235, removedM3: 8, closed: false, seamOpenEdges: 12 } };
  assert.deepEqual(savedSolid(made), { name: "s", closure: "open", volumeM3: null, params: { tool: "t", closed: false, seamOpenEdges: 12 } });
  for (const closure of ["closed", "artificial"]) assert.equal(savedSolid({ ...made, closure }).volumeM3, 1234.5);
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(read("components/SolidToolsModal.jsx"), /spec = savedSolid\(made\);/);
  assert.match(read("modules/viewer/exportSurface.js"), /if \(prov\?\.closed === false\) prov = withoutVolume\(prov\);/);
});

test("the volume a pit takes from a unit is not given when a cut stays open", () => {
  const F = [[0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [2, 6, 7], [2, 7, 3], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5]];
  const unit = { id: "u", ...solid([0, 40].flatMap((z) => [0, 100].flatMap((y) => [0, 100].map((x) => [x, y, z]))), F) };
  const flat = (x1) => solid([[-20, -20, 20], [x1, -20, 20], [-20, 120, 20], [x1, 120, 20]], [[0, 1, 3], [0, 3, 2]]), dug = { x0: 0, y0: 0, x1: 100, y1: 100 };
  const [whole] = cutUnits([unit], flat(120), dug, () => 60, 10), [part] = cutUnits([unit], flat(50), dug, () => 60, 10); // the second ground ends inside the unit
  assert.ok(whole.closed && Math.abs(whole.removedM3 - 200000) < 200, String(whole.removedM3));
  assert.deepEqual([part.closed, part.removedM3], [false, null]);
});
