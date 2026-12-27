// TASKS.csv #5290 (B) — the preview job every live preview runs through (250 ms after the last change, the newest wins, a stale one aborted, nothing
// written), and the Grade estimation dialog's Search step: one plan level estimated with the search being set. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makePreviewJob, previewStale, previewBusy } from "../src/lib/previewJob.js";
import { previewLevel, searchOutline, gradeStretch, levelCentre, PREVIEW_MAX_NODES } from "../src/lib/searchPreview.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const tick = () => new Promise((r) => setImmediate(r));
const clock = () => { let t = 0, q = []; return { setTimer: (fn, ms) => { const h = { at: t + ms, fn }; q.push(h); return h; }, clearTimer: (h) => { q = q.filter((x) => x !== h); }, advance: (ms) => { t += ms; const due = q.filter((h) => h.at <= t); q = q.filter((h) => h.at > t); due.forEach((h) => h.fn()); } }; };

test("a preview starts 250 ms after the last change; three fast changes run once, the newest", async () => {
  const c = clock(), runs = [], states = [];
  const job = makePreviewJob(async (a) => { runs.push(a); return a * 10; }, { ...c, onState: (s) => states.push(s) });
  job.request("1", 1); c.advance(100); job.request("2", 2); c.advance(100); job.request("3", 3);
  c.advance(249); await tick();
  assert.deepEqual(runs, []);
  c.advance(1); await tick(); await tick();
  assert.deepEqual(runs, [3]);
  assert.equal(job.state.result, 30); assert.equal(job.state.resultKey, "3"); assert.equal(previewStale(job.state), false);
  job.request("3", 3); c.advance(300); await tick(); // the same inputs: not asked again
  assert.deepEqual(runs, [3]);
});

test("the newest wins: a newer request aborts the running one and its late answer is dropped; the last answer stays, stale, until the new one lands", async () => {
  const c = clock(), signals = [], resolvers = [];
  const job = makePreviewJob((a, signal) => { signals.push(signal); return new Promise((r) => resolvers.push(() => r(a))); }, c);
  job.request("a", "A"); c.advance(250); await tick();
  resolvers[0](); await tick(); await tick();
  assert.equal(job.state.result, "A");
  job.request("b", "B"); c.advance(250); await tick();
  assert.equal(previewStale(job.state), true); assert.equal(previewBusy(job.state), true); assert.equal(job.state.result, "A");
  job.request("c", "C"); // b is running: aborted
  assert.equal(signals[1].aborted, true);
  c.advance(250); await tick();
  resolvers[1](); await tick(); await tick(); // b's late answer
  assert.equal(job.state.result, "A");
  resolvers[2](); await tick(); await tick();
  assert.equal(job.state.result, "C"); assert.equal(previewStale(job.state), false);
});

test("Cancel stops the job and keeps the last answer (stale, not busy); a failure is not a result; null clears", async () => {
  const c = clock(), signals = [];
  const job = makePreviewJob((a, signal) => { signals.push(signal); if (a === "bad") return Promise.reject(new Error("no")); return a === "slow" ? new Promise(() => {}) : Promise.resolve(a); }, c);
  job.request("ok", "ok"); c.advance(250); await tick(); await tick();
  job.request("slow", "slow"); c.advance(250); await tick();
  job.cancel();
  assert.equal(signals[1].aborted, true);
  assert.deepEqual([job.state.status, job.state.result, previewStale(job.state), previewBusy(job.state)], ["cancelled", "ok", true, false]);
  job.request("bad", "bad"); c.advance(250); await tick(); await tick();
  assert.deepEqual([job.state.status, job.state.result], ["failed", "ok"]);
  job.request(null);
  assert.deepEqual([job.state.result, job.state.key], [null, null]);
});

test("B: the level with the most samples, its cell coarsened to the node cap; the search outline is the radius, or the trend's section", () => {
  const pts = [];
  for (let i = 0; i < 300; i++) pts.push({ x: (i * 37) % 500, y: (i * 53) % 400, z: 45 + (i % 3), value: 1 });
  for (let i = 0; i < 40; i++) pts.push({ x: i * 10, y: 10, z: 5, value: 1 });
  const bounds = { xmin: 0, xmax: 500, ymin: 0, ymax: 400, zmin: 0, zmax: 100 };
  const lv = previewLevel(pts, bounds, { dx: 10, dy: 10, dz: 10 });
  assert.deepEqual([lv.bounds.zmin, lv.bounds.zmax, lv.n, lv.cell.dx, lv.nx, lv.ny], [40, 50, 300, 10, 50, 40]);
  const big = previewLevel(pts, { ...bounds, xmax: 5000, ymax: 4000 }, { dx: 5, dy: 5, dz: 10 });
  assert.ok(big.nx * big.ny <= PREVIEW_MAX_NODES * 1.01 && big.cell.dx > 5, `${big.nx} x ${big.ny} at ${big.cell.dx}`);
  assert.deepEqual(levelCentre([{ x: 0, y: 0, z: 45 }, { x: 10, y: 20, z: 46 }, { x: 99, y: 99, z: 5 }], lv.bounds), { x: 5, y: 10 });
  const circle = searchOutline({ x: 100, y: 100 }, 50);
  assert.equal(circle.length, 72);
  assert.ok(circle.every((p) => Math.abs(Math.hypot(p.x - 100, p.y - 100) - 50) < 1e-9));
  assert.equal(searchOutline({ x: 0, y: 0 }, 0), null);
  // a flat trend striking north (dip 0, dip azimuth 90, pitch 0): the major axis north-south, the semi-major east-west at half
  const ell = searchOutline({ x: 0, y: 0 }, 100, { dip: 0, dipAzimuth: 90, pitch: 0, ratios: { max: 2, int: 1, min: 1 } });
  const ys = ell.map((p) => Math.abs(p.y)), xs = ell.map((p) => Math.abs(p.x));
  assert.ok(Math.abs(Math.max(...ys) - 100) < 1e-6 && Math.abs(Math.max(...xs) - 50) < 1e-6, `${Math.max(...ys)} ${Math.max(...xs)}`);
});

test("B: the colour stretch is logarithmic for skewed positive grades, linear otherwise, and ignores blanks", () => {
  const gold = Float64Array.from({ length: 101 }, (_, i) => 0.01 * 1.08 ** i);
  const s = gradeStretch(gold);
  assert.equal(s.log, true); assert.ok(s.lo > 0.01 && s.hi < 0.01 * 1.08 ** 100);
  assert.equal(gradeStretch(Float64Array.from([NaN, 5, 6, 7, NaN])).log, false);
  assert.equal(gradeStretch(Float64Array.from([NaN, NaN])), null);
  assert.equal(gradeStretch(gold, { log: false }).log, false); // log10 values already: linear
});

test("wiring (B): the Search step's preview runs one dense level in the estimation worker and writes nothing; lazy", () => {
  const m = src("components/GradeEstimationModal.jsx");
  assert.match(m, /plan = gradesShown \? searchPreview\.result && \{ raster: searchPreview\.result\.raster, outline: searchPreview\.result\.outline, stale: searchPreview\.stale \}/); // #5779: 'Show the grades' in place of the blocks
  assert.match(m, /onClick=\{searchPreview\.cancel\}/); assert.match(m, /tr\("Grades, one level, approximate"\)/);
  // the search preview's job: the estimation worker's dense grid, and nothing written
  const job = m.slice(m.indexOf("const searchPreview = usePreviewJob("), m.indexOf('}, { enabled: planView === "grades" && !result && !running });'));
  assert.match(job, /runEstimation\("dense", onHeights \? onHeights\.points : pts, \{/);
  assert.doesNotMatch(job, /set[A-Z]\w*\(|storeProject|addVoxelModel|setNotices|update[A-Z]\w*\(/);
  for (const f of ["lib/previewJob.js", "lib/usePreviewJob.js", "lib/searchPreview.js"]) {
    for (const eager of ["App.jsx", "main.jsx", "lib/store.jsx", "modules/viewer/ModellingSidebar.jsx", "modules/viewer/ModellingToolPart.jsx", "modules/viewer/ModellingModelPart.jsx", "modules/ViewerModule.jsx"]) assert.doesNotMatch(src(eager), new RegExp(f.split("/").pop().replace(/\./g, "\\.")), `${eager} imports ${f}`);
  }
});
