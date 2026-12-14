// TASKS.csv #4660 (Codex audit 06, GS-38) — the Maps plan's raster pictures (lib/planImageCache.js). Master's cache dropped the oldest
// picture past 64 and the plan asked for every visible raster on each redraw: with 65 visible, four draws made 260 loads, none ready,
// and each load asked for another redraw. A fake decoder here finishes its loads only when the test says (as a decode does between
// redraws); a "frame" is one redraw of the plan.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createPlanImageCache, planRasterFrame, inView } from "../src/lib/planImageCache.js";

const MB = 1024 * 1024;
function fakeDecoder({ bytes = () => 4 * MB, fails = new Set() } = {}) {
  const queue = [];
  let cancelled = 0;
  const load = (url, keyColour, done, fail) => {
    const job = { url, done, fail, off: false };
    queue.push(job);
    return () => { job.off = true; cancelled++; };
  };
  const flush = () => { const jobs = queue.splice(0); for (const j of jobs) if (!j.off) (fails.has(j.url) ? j.fail() : j.done({ url: j.url }, bytes(j.url))); return jobs.length; };
  return { load, flush, queued: () => queue.length, cancelled: () => cancelled };
}
const rasters = (n, prefix = "R") => Array.from({ length: n }, (_, i) => ({ key: `${prefix}${i}`, url: `${prefix}${i}`, keyColour: null }));
// redraw while something asks for one (a finished decode, or `again`), as the plan's tick does; -> the frames and what the last drew
function settle(cache, dec, listOf, { sig = () => "v", maxFrames = 500 } = {}) {
  let asked = 1, frames = 0, stage = null, res = null;
  const off = cache.subscribe(() => { asked++; });
  const painted = [];
  while (asked > 0 && frames < maxFrames) {
    asked = 0; frames++;
    res = planRasterFrame(cache, listOf(frames), { sig: sig(frames), stage, makeStage: () => [], compose: (r, img, target) => { target.push(r.key); painted.push(r.key); } });
    stage = res.stage;
    if (res.again) asked++;
    dec.flush();
  }
  off();
  return { frames, res, painted, settled: asked === 0 };
}

test("master's failure, for the record: 65 visible rasters, four redraws, 260 loads, none drawn", () => {
  // the old cachedImage, as it was (MapsPlanView.jsx 49-62 at 5dd0fc2), against the same fake decoder
  const dec = fakeDecoder(), cache = new Map();
  const old = (url) => { let e = cache.get(url); if (!e) { e = { img: null, ready: false }; cache.set(url, e); dec.load(url, null, (img) => { e.img = img; e.ready = true; }, () => {}); if (cache.size > 64) cache.delete(cache.keys().next().value); } return e.ready ? e.img : null; };
  let loads = 0, drawn = 0;
  for (let d = 0; d < 4; d++) { drawn = rasters(65).map((r) => old(r.url)).filter(Boolean).length; loads += dec.flush(); }
  assert.equal(loads, 260);
  assert.equal(drawn, 0);
});

for (const n of [63, 64, 65, 100]) {
  test(`${n} visible rasters: each decoded once, all drawn, and the redraws stop`, () => {
    const dec = fakeDecoder(), cache = createPlanImageCache({ load: dec.load });
    const list = rasters(n);
    const run = settle(cache, dec, () => list);
    assert.ok(run.settled, "the redraws stop");
    assert.equal(run.res.staged, false);
    assert.equal(run.res.complete, true);
    assert.equal(run.res.images.size, n);
    assert.equal(cache.stats().loads, n);
    assert.ok(run.frames <= Math.ceil(n / 6) + 2, `${run.frames} frames`); // six decodes at a time
    // idle: more redraws load nothing and ask for nothing
    let asked = 0; const off = cache.subscribe(() => { asked++; });
    for (let i = 0; i < 3; i++) { const r = planRasterFrame(cache, list); assert.equal(r.images.size, n); assert.equal(r.again, false); }
    assert.equal(dec.flush(), 0);
    assert.equal(asked, 0);
    assert.equal(cache.stats().loads, n);
    off();
  });
}

test("over the budget: 100 visible pictures of 10 MB with 256 MB are painted in order through the staging canvas, memory kept near the budget", () => {
  const dec = fakeDecoder({ bytes: () => 10 * MB }), cache = createPlanImageCache({ load: dec.load, budget: 256 * MB });
  const list = rasters(100);
  let peak = 0;
  const off = cache.subscribe(() => { peak = Math.max(peak, cache.stats().bytes); });
  const run = settle(cache, dec, () => list);
  off();
  assert.ok(run.settled);
  assert.equal(run.res.staged, true);
  assert.equal(run.res.complete, true);
  assert.deepEqual(run.res.stage.target, list.map((r) => r.key)); // every picture, in the drawing order
  assert.ok(cache.stats().bytes <= 256 * MB, `${cache.stats().bytes / MB} MB kept`);
  assert.ok(peak <= 256 * MB + 6 * 10 * MB, `peak ${peak / MB} MB`); // at most the decodes in flight over it
  assert.ok(cache.stats().loads <= 100 + 30, `${cache.stats().loads} loads`); // the first pass, before the sizes were known, then once each
  // the same view again: the finished staging canvas is kept, nothing more is decoded
  const loads = cache.stats().loads;
  const again = planRasterFrame(cache, list, { sig: "v", stage: run.res.stage });
  assert.equal(again.complete, true);
  assert.equal(dec.flush(), 0);
  assert.equal(cache.stats().loads, loads);
});

test("panning: only the rasters in view are asked for; going back decodes only what the budget evicted", () => {
  // 40 rasters in a row, 100 m wide each; a view 1,000 m wide shows ten
  const all = rasters(40).map((r, i) => ({ ...r, bbox: [i * 100, 0, i * 100 + 90, 90] }));
  const shown = (x0) => all.filter((r) => inView(r.bbox, [x0, 0, x0 + 950, 100]));
  assert.equal(shown(0).length, 10);
  const dec = fakeDecoder({ bytes: () => 10 * MB }), cache = createPlanImageCache({ load: dec.load, budget: 150 * MB });
  let run = settle(cache, dec, () => shown(0));
  assert.equal(run.res.complete, true);
  assert.equal(cache.stats().loads, 10); // not 40
  run = settle(cache, dec, () => shown(1000));
  assert.equal(run.res.complete, true);
  assert.equal(cache.stats().loads, 20);
  assert.ok(cache.stats().bytes <= 150 * MB);
  run = settle(cache, dec, () => shown(0)); // back: 15 of the 20 fit the budget, the 5 oldest were evicted
  assert.equal(run.res.complete, true);
  assert.equal(cache.stats().loads, 25);
});

test("a failed decode: the rest are drawn, it is not retried, and the redraws stop", () => {
  const list = rasters(70);
  const dec = fakeDecoder({ fails: new Set(["R3", "R50"]) }), cache = createPlanImageCache({ load: dec.load });
  const run = settle(cache, dec, () => list);
  assert.ok(run.settled);
  assert.equal(run.res.complete, true);
  assert.equal(run.res.images.size, 68);
  assert.equal(cache.failed("R3"), true);
  planRasterFrame(cache, list);
  assert.equal(dec.flush(), 0);
  assert.equal(cache.stats().loads, 70);
  // staged as well: a failure is passed over, not waited for
  const dec2 = fakeDecoder({ bytes: () => 10 * MB, fails: new Set(["R10"]) }), small = createPlanImageCache({ load: dec2.load, budget: 100 * MB });
  const run2 = settle(small, dec2, () => list);
  assert.equal(run2.res.complete, true);
  assert.equal(run2.res.stage.target.length, 69);
});

test("a project closed: clear() cancels the decodes still running, a late one is ignored, and a removed listener is not called", () => {
  const dec = fakeDecoder(), cache = createPlanImageCache({ load: dec.load });
  let calls = 0;
  const off = cache.subscribe(() => { calls++; });
  planRasterFrame(cache, rasters(20));
  assert.equal(cache.stats().pending, 6);
  cache.clear();
  assert.equal(dec.cancelled(), 6);
  assert.deepEqual([cache.stats().entries, cache.stats().pending, cache.stats().bytes], [0, 0, 0]);
  dec.flush(); // the cancelled decodes report nothing
  assert.equal(calls, 0);
  off();
  assert.equal(cache.stats().listeners, 0);
  planRasterFrame(cache, rasters(2, "N"));
  dec.flush();
  assert.equal(calls, 0);
  assert.equal(cache.stats().entries, 2);
});

test("budget reached with nothing decoding: the frame asks for one more, which stages, instead of leaving pictures out", () => {
  // the sizes are not known before the first decodes: six of 60 MB (360 MB) pass a 200 MB budget in one batch
  const dec = fakeDecoder({ bytes: () => 60 * MB }), cache = createPlanImageCache({ load: dec.load, budget: 200 * MB });
  const list = rasters(8);
  planRasterFrame(cache, list); dec.flush(); // six decoded
  const r = planRasterFrame(cache, list); // all six held, over the budget: the last two refused, nothing decoding
  assert.equal(r.staged, true); // the six sizes are known now: 360 MB > 200 MB
  const run = settle(cache, dec, () => list);
  assert.equal(run.res.complete, true);
  assert.equal(run.res.stage.target.length, 8);
});

test("MapsPlanView culls, frames and composes through the cache, and clears it when the project changes", () => {
  const src = fs.readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /imageCache\.size > 64/);
  assert.match(src, /planRasterFrame\(planImages, /);
  assert.match(src, /inView\(r\.bbox, viewBoxL\)/);
  assert.match(src, /planImages\.subscribe\(/);
  assert.match(src, /planImages\.clear\(\)/);
});
