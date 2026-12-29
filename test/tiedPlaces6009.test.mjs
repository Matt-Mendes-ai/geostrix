// TASKS.csv #6009 — only the first 2,000 cells of the list were ranked by their surroundings, so on a wide tied group the best place was left out when it lay further
// down the grid. Made-up scores.
import test from "node:test";
import assert from "node:assert/strict";
import { topCells } from "../src/lib/evidence.js";

const nx = 150, ny = 150, g = { nx, ny, dx: 1, dy: 1, x0: 0, yTop: ny - 1 };
const field = () => { const s = new Float32Array(nx * ny); for (let j = 1; j <= 90; j += 2) for (let i = 1; i < nx - 1; i += 2) s[j * nx + i] = 1; return s; }; // 3,330 lone cells at 1

test("a solid patch after more than 2,000 lone cells of the same score comes first", () => {
  const s = field(); for (let j = 110; j < 115; j++) for (let i = 110; i < 115; i++) s[j * nx + i] = 1;
  const top = topCells(s, g);
  assert.deepEqual([top[0].i, top[0].j], [111, 111], "its first inside cell");
  assert.equal(top[0].around, 1); assert.equal(top[0].tied, true);
  // the same map turned upside down: the same patch
  const back = topCells(s.slice().reverse(), g)[0];
  assert.deepEqual([nx - 1 - back.i, ny - 1 - back.j], [113, 113]);
});

test("equal surroundings: the northernmost, then the westernmost, at least the distance apart", () => {
  const top = topCells(field(), g, { n: 4 });
  assert.deepEqual(top.map((c) => [c.i, c.j]), [[1, 1], [7, 1], [13, 1], [19, 1]]);
});

test("the places are the best cell left, each time: against a plain search", () => {
  let seed = 9; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const levels of [3, 20, 1e6]) {
    const h = { nx: 40, ny: 30, dx: 10, dy: 5, x0: 100, yTop: 900 }, s = Float32Array.from({ length: 1200 }, () => (rnd() < 0.1 ? NaN : Math.round(rnd() * levels) / levels)), left = new Set(s.keys()), want = [];
    const mean = (k) => { let t = 0, c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = k % 40 + a, j = Math.floor(k / 40) + b; if (i < 0 || j < 0 || i >= 40 || j >= 30 || Number.isNaN(s[j * 40 + i])) continue; t += s[j * 40 + i]; c++; } return Math.fround(t / c); };
    while (want.length < 5) {
      const ks = [...left].filter((k) => !Number.isNaN(s[k])), most = Math.max(...ks.map((k) => s[k])), tie = ks.filter((k) => s[k] >= most - 1e-6), m = Math.max(...tie.map(mean)), k = tie.find((q) => mean(q) === m);
      want.push(k); for (const q of left) if (Math.hypot((q % 40 - k % 40) * 10, (Math.floor(q / 40) - Math.floor(k / 40)) * 5) < 50) left.delete(q);
    }
    assert.deepEqual(topCells(s, h).map((c) => c.j * 40 + c.i), want, `${levels} levels`);
  }
});

test("a grid of a million cells, all tied, stays quick", () => {
  const n = 1000, t0 = performance.now(), top = topCells(new Float32Array(n * n).fill(0.4), { nx: n, ny: n, dx: 10, dy: 10, x0: 0, yTop: 0 });
  assert.equal(top.length, 5); assert.ok(performance.now() - t0 < 2000, `${performance.now() - t0} ms`); // about 60 ms alone
});
