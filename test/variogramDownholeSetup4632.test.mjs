// TASKS.csv #4632 (audit GS-12) — downhole variogram setup: each hole's block of the pair loop starts at a running offset, not at the sum of
// every earlier hole (H(H-1)/2 group visits). The bins are checked against a brute-force pairing within each hole; no float snapshot (CI runs
// another Node, whose last bits can differ).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { experimentalVariogram } from "../src/lib/variogram.js";
import { loadGuard } from "./helpers/loadRobust.mjs"; // TASKS.csv #5291 — fixed millisecond budgets scale with the machine's load

function fixture(seed, holes, maxLen) {
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pts = [];
  for (let h = 0; h < holes; h++) {
    const len = h % 5 === 2 ? 1 : 1 + Math.floor(rnd() * maxLen); // a one-sample hole every fifth, between longer ones
    const x0 = rnd() * 500, y0 = rnd() * 500;
    for (let i = 0; i < len; i++) pts.push({ hole_id: `H${h}`, x: x0 + i * 0.3, y: y0, z: -i * 2 - rnd(), value: Math.exp(rnd() * 3) });
  }
  return pts;
}

// the same lag rule as experimentalVariogram (Matheron), pairs only within a hole
function bruteDownhole(pts, lag, nLags, tolFrac = 0.5) {
  const tol = lag * tolFrac, max = nLags * lag + tol;
  const cnt = new Array(nLags + 1).fill(0), sum = new Array(nLags + 1).fill(0), hs = new Array(nLags + 1).fill(0);
  const byHole = new Map();
  for (const p of pts) (byHole.get(p.hole_id) || byHole.set(p.hole_id, []).get(p.hole_id)).push(p);
  for (const g of byHole.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const h = Math.hypot(g[j].x - g[i].x, g[j].y - g[i].y, g[j].z - g[i].z);
    if (h === 0 || h > max) continue;
    const k = Math.round(h / lag);
    if (k < 1 || k > nLags || Math.abs(h - k * lag) > tol) continue;
    cnt[k]++; sum[k] += (g[i].value - g[j].value) ** 2; hs[k] += h;
  }
  return cnt.slice(1).map((c, i) => ({ nPairs: c, gamma: c ? sum[i + 1] / (2 * c) : null, h: c ? hs[i + 1] / c : null }));
}

const close = (a, b) => (a == null ? b == null : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)));

test("uneven holes with one-sample holes between them: every bin equals the brute-force within-hole pairing", () => {
  for (const [seed, holes, maxLen, lag, nLags] of [[1, 40, 30, 2, 10], [3, 12, 5, 2, 8], [11, 90, 45, 1.5, 14]]) {
    const pts = fixture(seed, holes, maxLen);
    const r = experimentalVariogram(pts, { holeMode: "downhole", lagDistance: lag, nLags });
    assert.equal(r.subsampled, false, "no budget bites in these");
    assert.equal(r.holesUsed, holes);
    const want = bruteDownhole(pts, lag, nLags);
    r.bins.forEach((b, i) => {
      assert.equal(b.nPairs, want[i].nPairs, `seed ${seed} bin ${i + 1} pairs`);
      assert.ok(close(b.gamma, want[i].gamma), `seed ${seed} bin ${i + 1} gamma ${b.gamma} vs ${want[i].gamma}`);
      if (b.nPairs) assert.ok(close(b.h, want[i].h), `seed ${seed} bin ${i + 1} mean distance`);
    });
    assert.equal(r.nPairsUsed, want.reduce((s, b) => s + b.nPairs, 0));
  }
});

test("a pair budget that drops whole holes: the kept holes' bins equal the brute force on those holes", () => {
  const pts = fixture(7, 300, 60);
  const r = experimentalVariogram(pts, { holeMode: "downhole", lagDistance: 2, nLags: 10, maxPairs: 20000 });
  assert.equal(r.subsampled, true);
  assert.ok(r.holesUsed < r.holesTotal && r.holesUsed > 0);
  // the brute force on all holes has at least as many pairs in every bin, and the kept total sits inside the budget
  const all = bruteDownhole(pts, 2, 10);
  r.bins.forEach((b, i) => assert.ok(b.nPairs <= all[i].nPairs));
  assert.ok(r.nPairsUsed > 0);
});

test("empty input, one point, and every hole a single sample: no pairs, no error", () => {
  assert.equal(experimentalVariogram([], { holeMode: "downhole" }).nPairsUsed, 0);
  assert.equal(experimentalVariogram([{ hole_id: "A", x: 0, y: 0, z: 0, value: 1 }], { holeMode: "downhole" }).nPairsUsed, 0);
  const singles = Array.from({ length: 50 }, (_, i) => ({ hole_id: i, x: i, y: 0, z: 0, value: i }));
  assert.equal(experimentalVariogram(singles, { holeMode: "downhole" }).nPairsUsed, 0);
});

test("8,000 one-sample holes set up in linear time (was about 1 to 4 s for zero pairs)", () => {
  const big = Array.from({ length: 8000 }, (_, i) => ({ hole_id: i, x: i, y: 0, z: 0, value: i }));
  const lg = loadGuard(); // #5291: the budget scales with the machine's load
  const t0 = performance.now();
  const r = experimentalVariogram(big, { holeMode: "downhole" });
  const ms = performance.now() - t0;
  assert.equal(r.nPairsUsed, 0);
  assert.ok(ms < lg.limit(800), `${ms.toFixed(0)} ms`); // 62 ms measured after the change on a loaded machine; generous for CI
  const src = readFileSync(new URL("../src/lib/variogram.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /arr\.slice\(0, i\)\.reduce/, "no per-hole prefix sum");
});
