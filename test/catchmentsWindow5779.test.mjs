// TASKS.csv #5779 (group 15) — Stream catchments on one screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { analyseCatchments, catchmentBands, followUpGpx } from "../src/lib/catchments.js";
import { analyseCatchmentsAsync } from "../src/lib/catchmentsClient.js";
import { routeTerrain } from "../src/lib/hydrology.js";
import { catchmentRows } from "../src/lib/tableExports.js";

const read = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const n = 80, elevations = new Float32Array(n * n);
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) elevations[j * n + i] = 400 + 60 * Math.sin(i / 9) * Math.cos(j / 13) - j * 0.8;
const terrain = { bbox: [0, 0, (n - 1) * 20, (n - 1) * 20], gridW: n, gridH: n, elevations, noDataMask: null };
const route = routeTerrain(terrain);
const samples = Array.from({ length: 30 }, (_, k) => ({ sample_id: `S${k}`, medium: k % 3 ? "stream sediment" : "soil", x: (k * 337) % 1500, y: (k * 911) % 1500, values: { Cu: 10 + ((k * 37) % 90), Zn: 200 - k } }));
const opts = { medium: "stream sediment", symbol: "Cu", snapM: 40, minAreaKm2: 0.01, anomalyFrom: "percentile", percentile: 70 };
const ctx = { units: { Cu: "ppm", Zn: "ppm" }, thresholds: [], mapLayers: [{ id: 7, name: "Geology", geomType: "polygon", features: [{ parts: [[[0, 0], [800, 0], [800, 1600], [0, 1600]]], attrs: { U: "a" } }] }, { id: 8, geomType: "polygon", features: [] }] };

// a worker that runs the real worker code when the test lets it, on a copy of what it was sent (as a browser does)
function fakeWorkers() {
  const made = [];
  const makeWorker = () => {
    const w = { terminated: false, terminate() { this.terminated = true; }, postMessage(m) { const d = structuredClone(m); this.sent = d; this.answer = () => { const { g, ...result } = analyseCatchments(d.samples, d.route, d.terrain, d.opts, d.ctx); this.onmessage({ data: structuredClone({ result }) }); }; } };
    made.push(w); return w;
  };
  return { made, makeWorker };
}
const plain = (a) => ({ ...a, g: undefined });

test("#5779 the ranking made in the worker is the one made here: the table, the GPX and the GeoTIFF bands", async () => {
  for (const o of [opts, { ...opts, symbol: "Zn", background: "value", backgroundValue: 180 }, { ...opts, medium: "soil" }, { ...opts, lithoLayer: "7", lithoField: "U" }]) {
    const { made, makeWorker } = fakeWorkers(), j = analyseCatchmentsAsync(samples, route, terrain, o, ctx, { makeWorker });
    made[0].answer();
    const a = await j.promise, b = analyseCatchments(samples, route, terrain, o, ctx);
    assert.ok(b.results.some((r) => r.placed) && b.results.some((r) => r.anomalous));
    assert.deepEqual(plain(a), plain(b));
    assert.deepEqual(catchmentRows(a, { symbol: o.symbol, unit: "ppm", crs: "x" }), catchmentRows(b, { symbol: o.symbol, unit: "ppm", crs: "x" }));
    assert.equal(followUpGpx(a, (x, y) => [x / 1e5, y / 1e5]), followUpGpx(b, (x, y) => [x / 1e5, y / 1e5]));
    assert.deepEqual(catchmentBands(a, n * n), catchmentBands(b, n * n));
    assert.ok(made[0].terminated, "one worker per answer, gone after it");
  }
});

test("#5779 only what the ranking reads is sent: one element, the chosen geology layer, nothing of the other sample types", () => {
  const { made, makeWorker } = fakeWorkers();
  analyseCatchmentsAsync(samples, route, terrain, { ...opts, lithoLayer: "7", lithoField: "U" }, ctx, { makeWorker });
  const m = made[0].sent;
  assert.equal(m.samples.length, samples.length, "each sample keeps its place in the list");
  assert.deepEqual(m.samples[1], { medium: "stream sediment", sample_id: "S1", x: 337, y: 911, values: { Cu: 47 } });
  assert.deepEqual(m.samples[0], { medium: "soil" });
  assert.deepEqual(m.ctx.mapLayers.map((l) => l.id), [7]);
});

test("#5779 a cancelled ranking stops its worker and never answers", async () => {
  const { made, makeWorker } = fakeWorkers(), said = [];
  const old = analyseCatchmentsAsync(samples, route, terrain, opts, ctx, { makeWorker });
  old.promise.then(() => said.push("old"));
  old.cancel(); // the window's effect does this when a choice changes
  const now = analyseCatchmentsAsync(samples, route, terrain, { ...opts, symbol: "Zn" }, ctx, { makeWorker });
  now.promise.then(() => said.push("new"));
  made[1].answer();
  made[0].answer(); // late
  await now.promise; await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(said, ["new"]);
  assert.ok(made[0].terminated);
});

test("#5779 no worker can start, or it breaks: the same ranking is made here; a failure is passed on", async () => {
  const none = analyseCatchmentsAsync(samples, route, terrain, opts, ctx, { makeWorker: () => { throw new Error("no"); } });
  assert.deepEqual(plain(await none.promise), plain(analyseCatchments(samples, route, terrain, opts, ctx)));
  let w; const broken = analyseCatchmentsAsync(samples, route, terrain, opts, ctx, { makeWorker: () => (w = { terminate() {}, postMessage() {} }) });
  w.onerror({ preventDefault() {} });
  assert.equal((await broken.promise).results.length, 20);
  const bad = analyseCatchmentsAsync(samples, route, terrain, opts, ctx, { makeWorker: () => (w = { terminate() {}, postMessage() {} }) });
  w.onmessage({ data: { failed: "out of memory" } });
  await assert.rejects(bad.promise, /out of memory/);
});

test("#5779 Catchments: every way out of the window needs the ranking that answers the choices on screen", () => {
  const s = read("CatchmentsPanel");
  assert.match(s, /const a = work && work\.of === asked && !failed \? work\.a : null;/);
  assert.match(s, /return j\.cancel;/, "a newer choice stops the older one's work");
  for (const k of ["onClick: showCatchments, disabled: !a }", "onClick={showStreams} disabled={!a}", "onClick={showReaches} disabled={!reaches}", "const reaches = !!a &&", 'file("GPX", exportGpx, !a ||', 'file("CSV", exportCsv, !a)', 'file("GeoTIFF", exportTif, !a,']) assert.ok(s.includes(k), k);
  assert.ok(s.includes('data-out-of-date={a ? undefined : ""}') && s.includes("opacity: a ? 1 : 0.45"), "dimmed meanwhile");
  assert.match(s, /catchmentRows\(a, \{ symbol: opts\.symbol, unit, crs: crsCell\(project\) \}\)/, "the CSV is written as before");
});

test("#5779 Catchments: a value is shown without the zeros added to it, and never loses a digit", () => {
  const s = read("CatchmentsPanel");
  const fn = (name) => s.match(new RegExp(`const ${name} = ([^\\n]*?);(?: //[^\\n]*)?\\n`))[1];
  const asGiven = new Function(`const fmt = ${fn("fmt")}; return ${fn("asGiven")};`)();
  for (const [v, want] of [[96, "96"], [94.5, "94.5"], [12.34, "12.34"], [10, "10"], [0, "0"], [0.5, "0.5"], [0.00123, "0.00123"], [null, "—"]]) assert.equal(asGiven(v), want, String(v));
  assert.equal(asGiven(2000), (2000).toLocaleString(), "a thousands mark, whatever the computer's own, is left alone");
});
