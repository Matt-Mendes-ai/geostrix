// TASKS.csv #3803 — the UI side of surveyChecks.worker.js: one worker for the session, and the answers kept per survey, so choosing IP chargeability,
// then resistivity, then chargeability again computes each once. With no worker (tests, an old runtime) the same function runs after a tick.
import { surveyChecks, surveyChecksInput, packSurvey, pointDefaults } from "./surveyChecks.js"; // packSurvey, pointDefaults: #3883 (#3803)
import { farOffPacked } from "./badStations.js"; // TASKS.csv #5600

let worker = null, nextId = 0;
const pending = new Map();
const cache = new Map(); // key -> Promise of the result; the last CACHE_MAX kept
const CACHE_MAX = 8;
const start = () => {
  if (worker || typeof Worker === "undefined") return worker;
  try { worker = new Worker(new URL("./surveyChecks.worker.js", import.meta.url), { type: "module" }); } catch { worker = null; return null; }
  worker.onmessage = (e) => { const p = pending.get(e.data?.id); if (!p) return; pending.delete(e.data.id); if (e.data.failed) p.reject(new Error(e.data.failed)); else p.resolve(e.data.result); };
  worker.onerror = (e) => { e.preventDefault?.(); const all = [...pending.values()]; pending.clear(); worker?.terminate(); worker = null; all.forEach((p) => { try { p.resolve(runHere(p.input)); } catch (err) { p.reject(err); } }); };
  return worker;
};

// TASKS.csv #4665 (audit of 5dd0fc2, GS-43) — one request: posted to the worker, or run here after a tick. A post that throws (a DataCloneError) takes its
// entry out of pending again: it used to stay there with its packed columns (2.4 MB per 100,000 stations), as no answer would ever remove it.
function request(w, input) {
  if (!w) return new Promise((resolve, reject) => setTimeout(() => { try { resolve(runHere(input)); } catch (err) { reject(err); } }, 0));
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject, input });
    try { w.postMessage({ id, ...input }); } catch (err) { pending.delete(id); reject(err); }
  });
}
const runHere = (input) => (input.kind === "farOff" ? farOffPacked(input.packed) : input.kind === "points" ? pointDefaults(input.packed, input.opts) : surveyChecks(input.packed, input.terrain, input.collars));
// TASKS.csv #4658 (audit of 5dd0fc2, GS-36) — what names a survey's checks: the survey and a fingerprint of everything the checks read (each station's x, y,
// z, value and line; the terrain's bbox, grid, elevations and no-data mask; each collar's x, y, z). The key was the name, the size, the two end stations, the
// terrain's name / grid / bbox and the collar count, so interior stations moved (spacing 100 m -> 10 m) or a terrain replaced at the same size came back from
// the cache. Each fingerprint is worked out once per array (a WeakMap on it): the same array again costs nothing, and the same stations in a new array (the
// survey chosen again) give the same key, so the cache still serves them (#3803). Two 32-bit hashes over the numbers' bits (a typed array through a 32-bit
// view of its buffer; a line name the same as the station before as one word).
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
const prints = new WeakMap();
function hasher() {
  let h1 = 0x811c9dc5, h2 = 0x9747b28c;
  const word = (w) => { h1 = Math.imul(h1 ^ w, 0x01000193); h2 = Math.imul(h2 ^ w, 0x5bd1e995); h2 ^= h2 >>> 13; };
  const num = (v) => { if (typeof v !== "number" || Number.isNaN(v)) { word(0x7ff80000); word(1); return; } f64[0] = v + 0; word(u32[0]); word(u32[1]); };
  const str = (s) => { if (s == null) { word(0xfffffffe); return; } s = String(s); word(s.length); for (let i = 0; i < s.length; i++) word(s.charCodeAt(i)); };
  return { num, str, word, out: () => `${(h1 >>> 0).toString(36)}.${(h2 >>> 0).toString(36)}` };
}
function printOf(obj, fill) {
  if (obj == null) return "-";
  if (typeof obj !== "object") return String(obj);
  let p = prints.get(obj);
  if (p === undefined) { const h = hasher(); fill(h, obj); p = h.out(); prints.set(obj, p); }
  return p;
}
const rowsPrint = (rows) => printOf(rows, (h, rs) => {
  h.word(rs.length);
  let prevLine;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    h.num(r?.x); h.num(r?.y); h.num(Number.isFinite(r?.z) ? r.z : NaN); h.num(typeof r?.value === "number" ? r.value : NaN);
    const line = r?.line;
    if (i && line === prevLine) h.word(0xfffffffd); else { h.str(line); prevLine = line; }
  }
});
const numsPrint = (a) => printOf(a, (h, xs) => {
  h.word(xs.length);
  if (ArrayBuffer.isView(xs) && !(xs instanceof BigInt64Array || xs instanceof BigUint64Array)) {
    h.word(xs.BYTES_PER_ELEMENT);
    if (xs.BYTES_PER_ELEMENT >= 4 && xs.byteOffset % 4 === 0) { const w = new Uint32Array(xs.buffer, xs.byteOffset, xs.byteLength / 4); for (let i = 0; i < w.length; i++) h.word(w[i]); return; }
    for (let i = 0; i < xs.length; i++) h.word(xs[i]); // 8- and 16-bit integers
    return;
  }
  for (let i = 0; i < xs.length; i++) h.num(xs[i]);
});
const terrainPrint = (t) => (t ? [t.gridW || 0, t.gridH || 0, numsPrint(t.bbox), numsPrint(t.elevations), numsPrint(t.noDataMask)].join(":") : "-");
const collarsPrint = (cs) => printOf(cs, (h, xs) => { h.word(xs.length); for (const c of xs) { h.num(c?.x); h.num(c?.y); h.num(c?.z); h.word((c?.zSuspect ? 1 : 0) + (!c?.zAssumed ? 0 : c.zAssumed === "terrain" ? 2 : 4)); /* #6082 */ } });
// TASKS.csv #4665 — for the tests: requests waiting on the worker
export const pendingRequests = () => pending.size;
export function surveyChecksKey(survey, rows, terrain, collars) {
  return [survey || "", rows?.length || 0, rowsPrint(rows), terrainPrint(terrain), collarsPrint(collars)].join("|");
}

// -> Promise<{ spacing, coreHint, downhole, thinSuggestion }>
export function surveyChecksFor(key, rows, terrain, collars) {
  if (cache.has(key)) { const p = cache.get(key); cache.delete(key); cache.set(key, p); return p; }
  const input = surveyChecksInput(rows, terrain, collars);
  const w = start();
  const p = request(w, input); // #4665
  return keep(key, p);
}
function keep(key, p) {
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return p;
}
// TASKS.csv #3883 (#3803) — the Point survey panes' defaults (lib/surveyChecks.js pointDefaults) in the same worker, kept per survey and options the same way.
// key: surveyChecksKey(survey, rows) and the options. -> Promise<{ shape, sliceProp, hole, grid }>
export function pointDefaultsFor(key, rows, opts = {}) {
  const k = `points|${key}|${JSON.stringify(opts)}`;
  if (cache.has(k)) { const p = cache.get(k); cache.delete(k); cache.set(k, p); return p; }
  const input = { kind: "points", packed: packSurvey(rows, { values: true }), opts };
  const w = start();
  const p = request(w, input); // #4665
  return keep(k, p);
}
// TASKS.csv #5600 — a survey's stations far off their neighbours (lib/badStations.js), in the same worker. key: surveyChecksKey(survey, rows).
export function farOffFor(key, rows) {
  const k = `farOff|${key}`;
  if (cache.has(k)) { const p = cache.get(k); cache.delete(k); cache.set(k, p); return p; }
  return keep(k, request(start(), { kind: "farOff", packed: packSurvey(rows, { values: true }) }));
}
