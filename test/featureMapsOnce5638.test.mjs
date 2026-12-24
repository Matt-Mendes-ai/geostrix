// TASKS.csv #5638 — Hyperspectral: the depth and the wavelength map each read the file and ran the same analysis (featureMap gives both), on
// the page. Now one read and one pass make both, in a worker that closing the tab stops. Here a fake worker runs the worker's own code in
// process. Made-up spectra.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { multibandTiff, stubCanvas } from "./helpers/multibandTiff.mjs";
stubCanvas();
globalThis.ImageData ??= class { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };
const { parseGeoTIFF, buildRasterImport } = await import("../src/lib/raster.js");
const { featureMap, noiseDepth } = await import("../src/lib/hyperspectral.js");
const { featureMaps, featureMapsOffThread } = await import("../src/lib/hyperspectralMaps.js");
const { b64ToF32 } = await import("../src/lib/inversion.js");
const values = (g) => Array.from(typeof g.values === "string" ? b64ToF32(g.values) : g.values);

// 60 x 50 pixels, 9 bands: a feature of varying depth and place, noise, a masked corner and a flat stripe
const W = 60, H = 50, wl = [2120, 2140, 2160, 2180, 2200, 2220, 2240, 2260, 2280];
let seed = 5638;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const bands = wl.map(() => new Float32Array(W * H));
for (let p = 0; p < W * H; p++) {
  const x = p % W, y = (p / W) | 0, at = 2180 + (x / W) * 50, deep = y < 5 ? 0 : (0.3 * y) / H;
  wl.forEach((l, b) => { bands[b][p] = x < 4 && y < 4 ? -9999 : 0.6 * (1 - deep * Math.exp(-(((l - at) / 25) ** 2))) + 0.004 * (rnd() - 0.5); });
}
const file = () => multibandTiff(bands, W, H, { noData: -9999 });
const opts = { samples: wl.map((_, i) => i), wl, minDepth: 0.02, kinds: ["depth", "wavelength"] };
const same = (a, b, what) => { assert.deepEqual(values(a.grid), values(b.grid), `${what}: values and missing pixels`); assert.deepEqual(Array.from(a.pixels.data), Array.from(b.pixels.data), `${what}: the picture`); assert.deepEqual(a.bbox, b.bbox); assert.deepEqual(a.stretch, b.stretch); };

// the two maps as they were made: one reading of the file each
const alone = async (kind) => parseGeoTIFF(file(), { samples: opts.samples, bandFn: (b, isNoData) => featureMap(b, wl, { isNoData, minDepth: 0.02 })[kind] });
const counted = (f) => { let n = 0; const whole = f.arrayBuffer.bind(f), part = f.slice.bind(f); f.arrayBuffer = () => { n++; return whole(); }; f.slice = (...a) => { n++; return part(...a); }; return { f, n: () => n }; };

test("#5638 one read and one pass make both maps, as each was made alone", async () => {
  const one = counted(file());
  await parseGeoTIFF(one.f, { samples: opts.samples, bandFn: (b) => b[0] });
  const two = counted(file());
  const r = await featureMaps(two.f, opts);
  assert.equal(two.n(), one.n(), "the file is read as often as for one map");
  assert.equal(r.parsed.length, 2);
  same(r.parsed[0], await alone("depth"), "depth");
  same(r.parsed[1], await alone("wavelength"), "wavelength");
  assert.ok(values(r.parsed[0].grid).some(Number.isNaN), "the masked corner is missing");
  let whole;
  await parseGeoTIFF(file(), { samples: opts.samples, bandFn: (b, isNoData) => { whole = { r: featureMap(b, wl, { isNoData, minDepth: 0.02 }), noise: noiseDepth(b, wl, { isNoData }) }; return whole.r.depth; } });
  assert.deepEqual(r.stats, { valid: whole.r.valid, noFeature: whole.r.noFeature });
  assert.deepEqual(r.noise, whole.noise);
});

test("#5638 one map asked for is one made; the noise is for the wavelength map", async () => {
  const d = await featureMaps(file(), { ...opts, kinds: ["depth"] });
  assert.equal(d.parsed.length, 1);
  assert.equal(d.noise, null);
  same(d.parsed[0], await alone("depth"), "depth alone");
});

// a worker that runs the real worker file's job in this process
function fakeWorker(log = {}) {
  const w = { onmessage: null, onerror: null, terminate() { log.ended = (log.ended || 0) + 1; w.dead = true; } };
  w.postMessage = (msg) => { log.posted = (log.posted || 0) + 1; setTimeout(async () => {
    if (w.dead || log.hold) return;
    try { const res = await featureMaps(msg.file, msg.opts); if (!w.dead) w.onmessage({ data: { res: structuredClone(res) } }); } catch (e) { if (!w.dead) w.onmessage({ data: { error: e.message } }); }
  }, 0); };
  return w;
}

test("#5638 the work goes to a worker, and stopping it ends the worker", async () => {
  const log = {};
  const r = await featureMapsOffThread(file(), opts, { makeWorker: () => fakeWorker(log) });
  assert.deepEqual([log.posted, log.ended], [1, 1]);
  same(r.parsed[1], await alone("wavelength"), "from the worker");
  const stop = new AbortController(), held = { hold: true };
  const p = featureMapsOffThread(file(), opts, { makeWorker: () => fakeWorker(held), signal: stop.signal });
  stop.abort();
  await assert.rejects(p, { name: "AbortError" });
  assert.equal(held.ended, 1);
  await assert.rejects(featureMapsOffThread(file(), opts, { makeWorker: () => fakeWorker(held), signal: stop.signal }), { name: "AbortError" });
  await assert.rejects(featureMapsOffThread(file(), { ...opts, wl: wl.slice(0, 3), samples: [0, 1, 2] }, { makeWorker: () => fakeWorker() }), /Only 3 band/);
});

test("#5638 a worker that cannot start leaves the page to do it", async () => {
  const r = await featureMapsOffThread(file(), opts, { makeWorker: () => { throw new Error("no Worker"); } });
  assert.equal(r.parsed.length, 2);
});

test("#5638 the import takes what was read, and the tab hands it over", async () => {
  const r = await featureMaps(file(), opts);
  const want = await buildRasterImport(file(), { epsg: 32610, samples: opts.samples, name: "d", bandFn: (b, isNoData) => featureMap(b, wl, { isNoData, minDepth: 0.02 }).depth });
  const got = await buildRasterImport(file(), { epsg: 32610, parsed: r.parsed[0], name: "d" });
  assert.equal(got.msg, want.msg);
  assert.deepEqual(values(got.raster.grid), values(want.raster.grid));
  assert.deepEqual(got.raster.bbox, want.raster.bbox);
  const tab = readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8");
  assert.ok(!/featureMap\(|noiseDepth\(/.test(tab), "no analysis on the page");
  assert.match(tab, /featureMapsOffThread/);
  assert.match(tab, /\.abort\(\)/);
});
