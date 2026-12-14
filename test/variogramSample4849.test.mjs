// TASKS.csv #4849 (Codex audit 23, GS-202) — the variogram's subsample over its point cap took every n-th record in file order. 12,000 points a metre
// apart along x with grades alternating 0 and 10 (mean 5, variance 25) kept only the zeros: mean 0, variance 0, every lag 0. The sample is now
// chosen by a stable hash of each point (the same points whatever the file order), and the reference mean and variance are the whole population's.
// Synthetic points.
import test from "node:test";
import assert from "node:assert/strict";
import { experimentalVariogram } from "../src/lib/variogram.js";

const line = (n) => Array.from({ length: n }, (_, i) => ({ x: i, y: 0, z: 0, value: i % 2 ? 10 : 0, hole_id: "DH-1" }));
function shuffled(a, seed = 7) {
  const out = a.slice();
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const j = s % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const opts = { lagDistance: 1, nLags: 3, maxPoints: 6000 };

test("alternating grades over the point cap keep their variation", () => {
  const ev = experimentalVariogram(line(12000), opts);
  assert.equal(ev.subsampled, true);
  assert.ok(Math.abs(ev.mean - 5) < 1e-9, `mean ${ev.mean}`);
  assert.ok(Math.abs(ev.variance - 25) < 1e-9, `variance ${ev.variance}`);
  const g = ev.bins.map((b) => b.gamma);
  assert.ok(Math.abs(g[0] - 50) < 1e-9 && g[0] > 0, `lag 1 ${g[0]}`); // neighbours always differ by 10
  assert.ok(Math.abs(g[2] - 50) < 1e-9, `lag 3 ${g[2]}`);
  assert.ok(g[1] < 1e-9, `lag 2 ${g[1]}`); // two apart: the same grade
  assert.ok(ev.bins[0].nPairs > 500, `lag 1 pairs ${ev.bins[0].nPairs}`);
});

test("the sample does not depend on the file's order", () => {
  const a = experimentalVariogram(line(12000), opts);
  for (const pts of [line(12000).reverse(), shuffled(line(12000)), shuffled(line(12000), 99)]) {
    const b = experimentalVariogram(pts, opts);
    assert.equal(b.nPoints, a.nPoints);
    assert.deepEqual(b.bins.map((x) => x.nPairs), a.bins.map((x) => x.nPairs));
    b.bins.forEach((x, i) => assert.ok(Math.abs(x.gamma - a.bins[i].gamma) < 1e-9));
  }
});

test("under the cap nothing changes: every point, not subsampled", () => {
  const ev = experimentalVariogram(line(2000), opts);
  assert.equal(ev.subsampled, false);
  assert.equal(ev.nPoints, 2000);
  assert.equal(ev.bins[0].nPairs, 1999);
});
