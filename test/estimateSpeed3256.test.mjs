// TASKS.csv #3256 (Galore Creek review) — the Estimation dialog's defaults (500 m search, Min distinct holes 2) did not finish in five
// minutes on 14 holes: the neighbour walk made an object for every composite in reach and sorted them, and with the per-hole cap the stopping
// test filtered and sorted the whole candidate list on every ring. Now buffers, running figures and only the usable candidates sorted: the
// SAME estimate (pinned below: the hashes the code before the change produced on this set, for twelve configurations) about 4x faster.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { estimateBlockModel, estimateDenseGrid } from "../src/lib/estimation.js";

let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pts = [];
for (let h = 0; h < 10; h++) {
  const x0 = (h % 4) * 120 + rnd() * 30, y0 = Math.floor(h / 4) * 130 + rnd() * 30, dip = 55 + rnd() * 30, az = rnd() * 360;
  for (let k = 0; k < 60; k++) { const md = k * 2 + 1, r = md * Math.cos((dip * Math.PI) / 180); pts.push({ x: x0 + r * Math.sin((az * Math.PI) / 180), y: y0 + r * Math.cos((az * Math.PI) / 180), z: 500 - md * Math.sin((dip * Math.PI) / 180), value: Math.exp(rnd() * 2 - 1), hole_id: `H${h}`, len: 2, length: 2, domain: k % 9 < 3 ? "OX" : k % 9 < 7 ? "FR" : null }); }
}
const b = { xmin: -60, xmax: 560, ymin: -60, ymax: 420, zmin: 350, zmax: 520 };
const base = { bounds: b, cellSize: { dx: 30, dy: 30, dz: 15 }, method: "idw2", minSamples: 1, maxSamples: 16, maxBlocks: 400000 };
const cfgs = {
  holes1_r200: { searchRadius: 200, minHoles: 1 },
  holes2_material_r300: { searchRadius: 300, minHoles: 2, materialHoles: true },
  holes2_r300_support: { searchRadius: 300, minHoles: 2, support: true },
  holes3_perHole4_r250: { searchRadius: 250, minHoles: 3, maxPerHole: 4 },
  domain_r200: { searchRadius: 200, restrictToDomain: true },
  domain_nocode_holes2: { searchRadius: 250, restrictToDomain: true, noCodeAsDomain: true, minHoles: 2 },
  ok_r250: { searchRadius: 250, method: "ok", variogram: { model: "spherical", nugget: 0.1, sill: 1, range: 150 } },
  nn_r150: { searchRadius: 150, method: "nn" },
  minSamples5_r120: { searchRadius: 120, minSamples: 5 },
  trend_holes2: { searchRadius: 300, minHoles: 2, trend: { basis: { major: { x: 0.8, y: 0.6, z: 0 }, semiMajor: { x: -0.6, y: 0.8, z: 0 }, minor: { x: 0, y: 0, z: 1 } }, scales: { major: 1, semiMajor: 1.6, minor: 3 } } },
  unlimited_support: { searchRadius: null, support: true, maxBlocks: 400000 },
};
// produced by the estimator before #3256 (commit 839d7057) on this set
// TASKS.csv #3275 — rehashed WITHOUT each block's support class and the support tally: #3275 redefined 'interpolated' (between holes, from the
// traces in the search), so the class is pinned in test/betweenHoles3275.test.mjs instead. These hashes were produced by the code of commit 839d7057
// and match the current code on all eleven (values, holes, the support index, flags and the other counts unchanged).
// v0.1.116 CI: the raw-float hashes are platform-dependent (ok_r250's kriging solve differed in its last bits on CI's Node 22 / V8, not on
// this machine's Node 24). Rehashed with every non-integer rounded to 10 significant figures (r10), from the current code, which on this
// machine still matched all twelve raw hashes of commit 839d7057 above; the rounding keeps any real change in an estimate visible.
// TASKS.csv #6059 — domain_nocode_holes2 only: the walk stopped before the no-code blocks had their nearest samples. All 3,285 blocks now equal a plain
// sort of every sample; before, 113 blocks had been left empty (one hole met so far) and others were off.
const BEFORE = { holes1_r200: { hash: "4f9da3ad0e0a51e9", blocks: 3444 }, holes2_material_r300: { hash: "b4281bb7b5d91ae7", blocks: 3475 }, holes2_r300_support: { hash: "5057bc8a74fc40a2", blocks: 3488 }, holes3_perHole4_r250: { hash: "cd630a02ea7f6661", blocks: 2817 }, domain_r200: { hash: "a2799784b6254030", blocks: 2956 }, domain_nocode_holes2: { hash: "4760f9697d5f9e00", blocks: 3285 }, ok_r250: { hash: "85b7dcce14d05289" /* #4110: okCounts.clampedNegative renamed clampedLow (with the old name: e36633cfa0cf9960, the blocks unchanged) */, blocks: 3635 } /* TASKS.csv #4108: okCounts gained clampedHigh (0 here); without it the hash is still ba5828e3628723d5 */, nn_r150: { hash: "4bc018efe5d109d7", blocks: 3032 }, minSamples5_r120: { hash: "5b297754b3c7e3ae", blocks: 2690 }, trend_holes2: { hash: "11073fdfda6eec18", blocks: 3218 }, unlimited_support: { hash: "9d10b9ba77476927", blocks: 3696 }, dense: { hash: "eedb636a55d6488c", blocks: 2860 } };

const r10 = (k, v) => (typeof v === "number" && !Number.isInteger(v) ? Number(v.toPrecision(10)) : v); // platform-stable: 10 significant figures

test("every block of twelve configurations is the same as before the rewrite (values, holes, support index, flags, counts)", () => {
  for (const [k, o] of Object.entries(cfgs)) {
    const r = estimateBlockModel(pts, { ...base, ...o });
    const h = createHash("sha256");
    for (const c of r.cells) { const { support, oneSided, ...rest } = c; h.update(JSON.stringify(rest, r10)); } // support: #3275, pinned apart; oneSided (#4231) is part of it
    h.update(JSON.stringify({ e: r.blocksEstimated, s: r.blocksSkipped, sh: r.singleHoleCells, d: r.dominatedCells, bc: r.beyondCounts, pb: r.piercedBlocks, ok: r.okCounts }, r10));
    assert.deepEqual({ hash: h.digest("hex").slice(0, 16), blocks: r.blocksEstimated }, BEFORE[k], k);
  }
  const dg = estimateDenseGrid(pts, { ...base, searchRadius: 200, minHoles: 2 });
  assert.deepEqual({ hash: createHash("sha256").update(Buffer.from(new Float64Array(Array.from(dg.values, (v) => (Number.isFinite(v) ? Number(v.toPrecision(10)) : -1))).buffer)).digest("hex").slice(0, 16), blocks: dg.estimated }, BEFORE.dense, "dense");
});

test("the walk keeps no per-candidate objects and sorts only the usable ones; the budget menu gives memory, the run its time left", () => {
  const e = readFileSync(new URL("../src/lib/estimation.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(e, /let D2 = new Float64Array\(1024\), P = new Array\(1024\), n = 0/);
  assert.match(e, /const st = inc \? settledRunning\(inc, safeD2, maxSamples, need\) : settled\(D2, P, n, safeD2,/);
  assert.match(e, /if \(st\) \{ if \(st === SETTLED\) \{ keepD2 = safeD2; gather\.cut = true; \} break; \}/);
  const settledBody = e.slice(e.indexOf("function settled(D2, P, n,"), e.indexOf("// TASKS.csv #142"));
  assert.doesNotMatch(settledBody, /\.sort\(/, "no sort in the stopping test");
  const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(m, /const timeLeft = \(p\) => \{/);
  assert.match(m, /Math\.round\(progress \* 100\) \+ "%" \+ timeLeft\(progress\)/);
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    for (const k of [" (about {s} s left)", " (about {m} min left)", "≈ 0.1 GB of memory", "≈ 0.4 GB of memory", "≈ 0.9 GB of memory" /* #4104 */]) assert.ok(d[k], `${l}: ${k}`);
  }
});
