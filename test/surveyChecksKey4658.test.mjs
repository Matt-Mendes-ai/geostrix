// TASKS.csv #4658 (audit of 5dd0fc2, GS-36) — the survey checks and the Point-survey defaults were cached under the survey's name, size and two end
// stations, the terrain's name / grid / bbox and the collar count: a survey whose interior stations changed (a 20 x 20 grid at 100 m, every row but the
// first and last divided by ten) came back from the cache with 100 m spacing (fresh: 10 m) and a 25 m grid cell (fresh: 2.5 m). The key now carries a
// fingerprint of everything the checks read. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surveyChecksKey, surveyChecksFor, pointDefaultsFor } from "../src/lib/surveyChecksClient.js";
import { surveyChecks, surveyChecksInput, pointDefaults, packSurvey } from "../src/lib/surveyChecks.js";
import { loadGuard } from "./helpers/loadRobust.mjs"; // TASKS.csv #5291 — fixed millisecond budgets scale with the machine's load

const grid = (step = 100) => { const r = []; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) r.push({ x: i * step, y: j * step, z: 0, value: j * 20 + i }); return r; };
const shrunk = (rows) => rows.map((r, k) => (k === 0 || k === rows.length - 1 ? r : { ...r, x: r.x / 10, y: r.y / 10 }));
const opts = { slice: { lo: -1, hi: 1 } };
const fresh = (rows, terrain = null, collars = []) => { const i = surveyChecksInput(rows, terrain, collars); return surveyChecks(i.packed, i.terrain, i.collars); };
const freshPts = (rows) => pointDefaults(packSurvey(rows, { values: true }), opts);
const ptsKey = (rows) => `${surveyChecksKey("", rows, null, null)}|${JSON.stringify(opts)}`; // as GeophysicsModule's usePointDefaults builds it

test("#4658 the audit's case: interior stations edited, the same name and ends: the checks and the point defaults are worked out afresh", async () => {
  const a = grid(), b = shrunk(a);
  assert.equal((await surveyChecksFor(surveyChecksKey("Mag", a, null, null), a, null, null)).spacing, 100);
  const kb = surveyChecksKey("Mag", b, null, null);
  assert.notEqual(kb, surveyChecksKey("Mag", a, null, null));
  const cb = await surveyChecksFor(kb, b, null, null);
  assert.deepEqual(cb, fresh(b));
  assert.equal(cb.spacing, 10);
  const pa = await pointDefaultsFor(ptsKey(a), a, opts), pb = await pointDefaultsFor(ptsKey(b), b, opts);
  assert.deepEqual(pb, freshPts(b));
  assert.notDeepEqual(pb.grid, pa.grid);
});

test("#4658 one value, one elevation or one line name changed is a new key; so is a second survey with the same ends", () => {
  const a = grid(), k = (r) => surveyChecksKey("", r, null, null);
  const edit = (f) => a.map((r, i) => (i === 205 ? f(r) : r));
  const keys = [k(a), k(edit((r) => ({ ...r, value: r.value + 1 }))), k(edit((r) => ({ ...r, z: 1 }))), k(edit((r) => ({ ...r, line: "L2" }))),
    k(a.map((r, i) => (i === 0 || i === a.length - 1 ? r : { ...r, x: r.x + 3 })))];
  assert.equal(new Set(keys).size, keys.length);
});

test("#4658 a terrain replaced by one of the same name, grid and bbox, a changed no-data mask, or moved collars: a new key and fresh checks", async () => {
  const rows = grid(10).map((r) => ({ ...r, z: -50 }));
  const t1 = { name: "dem", gridW: 3, gridH: 3, bbox: [0, 0, 190, 190], elevations: new Float32Array(9).fill(0) };
  const t2 = { ...t1, elevations: new Float32Array(9).fill(-100) }, t3 = { ...t1, noDataMask: new Uint8Array(9).fill(1) };
  const c1 = [{ x: 5, y: 5, z: 0 }], c2 = [{ x: 150, y: 150, z: 0 }];
  const keys = [surveyChecksKey("IP", rows, t1, c1), surveyChecksKey("IP", rows, t2, c1), surveyChecksKey("IP", rows, t3, c1), surveyChecksKey("IP", rows, t1, c2)];
  assert.equal(new Set(keys).size, 4);
  assert.deepEqual(await surveyChecksFor(keys[1], rows, t2, c1), fresh(rows, t2, c1));
});

test("#4658 the same survey again is a cache hit: the same array, or the same stations in a new array (choosing it again)", () => {
  const a = grid(), k = surveyChecksKey("Res", a, null, null);
  const p = surveyChecksFor(k, a, null, null);
  assert.equal(surveyChecksFor(surveyChecksKey("Res", a, null, null), a, null, null), p, "the same array");
  const again = a.map((r) => ({ ...r }));
  assert.equal(surveyChecksKey("Res", again, null, null), k, "the same stations");
  assert.equal(surveyChecksFor(surveyChecksKey("Res", again, null, null), again, null, null), p);
  assert.equal(pointDefaultsFor(ptsKey(a), a, opts), pointDefaultsFor(ptsKey(again), again, opts));
});

test("#4658 the fingerprint is quick: 250,000 stations well under a second the first time (about 30 ms on a quiet machine), nothing the second", () => {
  const rows = Array.from({ length: 250000 }, (_, i) => ({ x: 500000 + (i % 500) * 2.5, y: 6e6 + Math.floor(i / 500) * 2.5, z: 1200 + (i % 7), value: i * 0.01, line: `L${Math.floor(i / 500)}` }));
  const lg = loadGuard(); // #5291: the budget scales with the machine's load
  let t0 = performance.now(); const k = surveyChecksKey("big", rows, null, null); const first = performance.now() - t0;
  t0 = performance.now(); assert.equal(surveyChecksKey("big", rows, null, null), k); const second = performance.now() - t0;
  assert.ok(first < lg.limit(800), `${first.toFixed(0)} ms`); assert.ok(second < lg.limit(20), `${second.toFixed(1)} ms`); // loose: the full suite runs files in parallel
});

test("#4658 both panes build their keys with surveyChecksKey over the rows (and the terrain and collars where checked)", () => {
  const inv = readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");
  const geo = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(inv, /surveyChecksKey\(planned\.on \? "\(planned grid\)" : activeSurvey, rows, terrain, collars\)/);
  assert.match(geo, /surveyChecksKey\("", rows, null, null\)/);
});
