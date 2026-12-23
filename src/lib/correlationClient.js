// TASKS.csv #3032 — UI side of the correlation worker. One worker per open dialog; each element's column is sent once per epoch (as a
// Float64Array, NaN for no value, transferred), so a tick sends only the new column. A newer request supersedes an older one (its answer is
// ignored). If no worker can start, or it fails, the same correlationMatrix runs here instead, with the caller's own cache.
import { correlationMatrix, correlationLeft } from "./correlation.js";
import { budgetPause } from "./compactTable.js";

// above this many rows the matrix is always computed in the worker
export const CORRELATION_WORKER_FROM = 20000;
// TASKS.csv #5437 — below it, by what this choice still costs here: 'All' (64 elements) at 20,000 rows froze the window for seconds, half of it
// building the columns, while one more tick costs little. Nanoseconds per row, measured on a busy laptop: a column to build, one to prepare
// (Spearman sorts it), a pair. A choice over CORRELATION_HERE_MS goes to the worker, which keeps what it has computed.
export const CORRELATION_HERE_MS = 50;
export function correlationOffThread(n, symbols, method, { cols, lt, pairs }) {
  if (n > CORRELATION_WORKER_FROM) return true;
  const build = symbols.filter((s) => !cols[s] || !lt[s]).length, left = correlationLeft(symbols, method, pairs), rank = method === "spearman";
  return (n * (build * 900 + left.preps * (rank ? 250 : 60) + left.pairs * (rank ? 45 : 25))) / 1e6 > CORRELATION_HERE_MS;
}
// step(0) ... step(n - 1) with a pause for the window whenever a few ms of work are done -> false when cancelled meanwhile
export async function inSlices(n, step, cancelled = () => false, pause = budgetPause()) {
  for (let i = 0; i < n; i++) { step(i); const p = pause(); if (p) { await p; if (cancelled()) return false; } }
  return !cancelled();
}

// cols: symbol -> array of numbers or null -> Float64Array (NaN for no value), the shape the worker keeps
export function packColumn(arr) {
  const out = new Float64Array(arr.length);
  for (let i = 0; i < arr.length; i++) { const v = arr[i]; out[i] = v == null || !Number.isFinite(v) ? NaN : v; }
  return out;
}

export function createCorrelationClient({ makeWorker } = {}) {
  // TASKS.csv #3232 — the worker is told the epoch by number (epochNo), never the epoch itself: the dialog's epoch is its caches object, every
  // column as a plain array, and posting it cloned them all on the main thread (about 480 ms at 147,000 samples x 12 elements); the clone was
  // also a new object each time, so the worker dropped its columns on every request and a tick computed the earlier pairs without them
  // TASKS.csv #5172 — one request is in the worker at a time and the newest waits behind it: the worker computes a whole matrix before it reads its
  // next message, so every obsolete request posted during a burst of changes used to run in full before the latest. A request the newer one
  // replaces, or that is cancelled, settles by rejecting with { cancelled: true } (a running one still finishes there, which fills the worker's cache)
  let worker = null, failed = false, seq = 0, sentEpoch = null, epochNo = 0, sent = new Set(), inflight = null, queued = null;
  const pending = new Map();
  // TASKS.csv #5158 — a new worker holds none of the columns the old one was sent
  const forget = () => { sentEpoch = null; sent = new Set(); };
  const cancelledError = () => Object.assign(new Error("cancelled"), { cancelled: true });
  const cancelReq = (req) => { if (req.done) return; req.done = true; req.cancelled = true; req.reject(cancelledError()); if (queued === req) queued = null; };
  const answer = (req, f) => { if (req.done) return; req.done = true; f(); };
  const next = () => { if (!queued) return; const q = queued; queued = null; dispatch(q); };
  function dispatch(req) {
    const w = start();
    if (!w) { if (!req.done) req.here(); return; }
    if (req.epoch !== sentEpoch) { sentEpoch = req.epoch; epochNo++; sent = new Set(); }
    const fresh = {}, transfer = [];
    for (const s of req.symbols) if (!sent.has(s) && req.cols[s]) { fresh[s] = packColumn(req.cols[s]); transfer.push(fresh[s].buffer); }
    pending.set(req.id, req); inflight = req.id;
    // TASKS.csv #5158 — a column counts as sent only once the post went through; a send that throws answers from this thread and leaves the marks alone
    try { w.postMessage({ id: req.id, epoch: epochNo, cols: fresh, symbols: req.symbols, method: req.method }, transfer); } catch { pending.delete(req.id); inflight = null; if (!req.done) answer(req, req.here); next(); return; }
    for (const s in fresh) sent.add(s);
  }
  const start = () => {
    if (worker || failed) return worker;
    try { worker = makeWorker ? makeWorker() : new Worker(new URL("./correlation.worker.js", import.meta.url), { type: "module" }); } catch { failed = true; return null; }
    forget(); // a worker that has just started has been sent nothing
    worker.onmessage = (e) => {
      const d = e.data || {}, p = pending.get(d.id);
      if (!p) return;
      if (d.progress) { if (!p.done) p.onProgress?.(d.progress); return; }
      pending.delete(d.id);
      if (inflight === d.id) inflight = null;
      answer(p, () => { if (d.failed) p.reject(new Error(d.failed)); else p.resolve(d.matrix); });
      next();
    };
    worker.onerror = (e) => {
      e?.preventDefault?.(); failed = true;
      const all = [...pending.values(), ...(queued ? [queued] : [])];
      pending.clear(); queued = null; inflight = null;
      worker?.terminate?.(); worker = null; forget();
      all.forEach((p) => answer(p, p.here));
    };
    return worker;
  };
  return {
    // cols: the caller's columns (symbol -> array), cache: the caller's Map for the fallback; epoch: any value that changes when the rows do
    // (compared here by identity; only a number per epoch is posted, #3232). -> { promise, cancel }
    compute({ epoch, cols, symbols, method, cache, onProgress }) {
      const req = { id: ++seq, epoch, cols, symbols, method, onProgress, done: false, cancelled: false };
      req.promise = new Promise((resolve, reject) => { req.resolve = resolve; req.reject = reject; });
      req.promise.catch(() => {}); // a cancellation is an answer, not an unhandled error for a caller that did not look
      req.here = () => { try { req.resolve(correlationMatrix(cols, symbols, method, cache)); } catch (err) { req.reject(err); } };
      if (!start()) req.here();
      else if (inflight != null) { if (queued) cancelReq(queued); queued = req; }
      else dispatch(req);
      return { promise: req.promise, cancel: () => cancelReq(req) };
    },
    terminate() {
      worker?.terminate?.(); worker = null; forget(); inflight = null;
      const all = [...pending.values(), ...(queued ? [queued] : [])];
      pending.clear(); queued = null;
      all.forEach(cancelReq);
    },
  };
}

// TASKS.csv #3125 (split from #3032) — on open, the element columns themselves (valueIn on every row, and the below-detection flags) blocked
// the window about 1 s at 147,000 samples x 12 elements before the worker had anything to do. Above CORRELATION_WORKER_FROM rows they are
// built in slices of about `budget` ms (blocks of `chunk` rows, the clock read between blocks) with a pause between slices, so the window
// keeps drawing; a pause per block of rows instead made 108 timer pauses and tripled the build under load. A column is stored only once it
// is complete, and a cancelled build (the dialog closed, the rows or the elements changed) stops at the next pause. -> true when all built.
// rows: the assays; cols / lt: the caller's caches (symbol -> array / Uint8Array), filled in place; valueOf(row, symbol), ltOf(row, symbol)
export async function buildColumns({ rows, symbols, cols, lt, valueOf, ltOf, detectedOnly = false, chunk = 4096, budget = 12, now = () => performance.now(), pause = () => new Promise((r) => setTimeout(r, 0)), cancelled = () => false }) {
  const n = (rows || []).length;
  let sliceStart = now();
  for (const s of symbols) {
    if (cols[s] && lt[s]) continue;
    const L = new Uint8Array(n), C = new Array(n);
    for (let i0 = 0; i0 < n; i0 += chunk) {
      const i1 = Math.min(n, i0 + chunk);
      for (let i = i0; i < i1; i++) { const r = rows[i]; L[i] = ltOf(r, s) ? 1 : 0; C[i] = detectedOnly && L[i] ? null : valueOf(r, s); }
      if (now() - sliceStart >= budget) { await pause(); if (cancelled()) return false; sliceStart = now(); }
    }
    lt[s] = L; cols[s] = C;
  }
  return !cancelled();
}
