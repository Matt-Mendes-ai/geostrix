// TASKS.csv #4712 — the Python engine's JOBS, moved out of desktop.js (unchanged) so they load with the tabs that run them (Geophysics, Raster,
// the inversions, the modelling runs) instead of at startup: the startup JavaScript was at its budget. The connection itself (the port, the
// per-launch token and the identity check, sidecarJson, ensureSidecarUp, pythonHealth) stays in desktop.js, which the status bar uses at startup.
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { b64ToBytes } from "./base64.js"; // TASKS.csv #1114
import { sidecarJson, sidecarBase, sidecarHeaders, ensureSidecarUp, formatSidecarErrorDetail, SIDECAR_UNREACHABLE, DEV_PIP_HINT } from "./desktop.js";

// TASKS.csv #321 — SimPEG potential-field jobs. plan() never allocates anything heavy; a job runs in its
// own sidecar process, so cancel really frees its memory.
export const sidecarPlanPotential = (request) => sidecarJson("/v1/geophys/plan", { method: "POST", body: request, timeoutMs: 60000 });
export const sidecarStartPotentialJob = (request) => startSidecarJob("potential", request);
// TASKS.csv #322 — 2D DC resistivity / IP inversion job
export const sidecarStartDcipJob = (request) => startSidecarJob("dcip2d", request);
// TASKS.csv #643 — true 3D DC/IP of several lines: the estimate (mesh, memory, time) and the job
export const sidecarPlanDcip3d = (request) => sidecarJson("/v1/geophys/dcip3d/plan", { method: "POST", body: request, timeoutMs: 120000 });
export const sidecarStartDcip3dJob = (request) => startSidecarJob("dcip3d", request);
// TASKS.csv #4820 — a reply that isn't a job's status or result counts as a failed request, not as a run still going
const unreadable = (r) => ({ ok: false, status: r.status, error: tr("Engine: unreadable reply.") });
const JOB_STATES = new Set(["queued", "running", "done", "failed", "cancelled"]);
export const sidecarJobStatus = (id) => sidecarJson(`/v1/jobs/${encodeURIComponent(id)}`, { timeoutMs: 10000 })
  .then((r) => (!r.ok || JOB_STATES.has(r.data?.state) ? r : unreadable(r)));
// TASKS.csv #4818 — a result's per-cell columns must match each other before a model is built from them.
const badCell = (column, row) => tr("Invalid result: column {column}, row {row}.", { column, row });
const CELL_COLUMNS = { inversion: ["x", "y", "z", "dx", "dy", "dz", "value", "support"], dcip2d: ["s", "z", "ds", "dz", "resistivity", "support"], dcip3d: ["x", "y", "z", "dx", "dy", "dz", "resistivity", "support"] };
const SIZE_COLUMNS = new Set(["dx", "dy", "dz", "ds"]), MAY_BE_BLANK = new Set(["chargeability", "doi", "inc", "dec"]);
// -> the message naming the first column and row that don't fit, or null
// TASKS.csv #5420 (Codex review 2, A2-025) — an inversion with no cells is refused too (it was added as a finished, empty result); a blank in an
// optional column is null or NaN, never text
export function badResultCells(data) {
  const cells = data?.cells, needed = CELL_COLUMNS[data?.kind];
  if (!cells || typeof cells !== "object" || Array.isArray(cells)) return needed ? tr("Invalid result: no cells.") : null;
  if (needed && ![...needed, ...Object.keys(cells)].some((k) => cells[k]?.length > 0)) return tr("Invalid result: no cells.");
  for (const k of MAY_BE_BLANK) if (cells[k] != null && !Array.isArray(cells[k])) return badCell(k, 1);
  const names = [...new Set([...(CELL_COLUMNS[data.kind] || []), ...Object.keys(cells).filter((k) => Array.isArray(cells[k]))])];
  const length = (k) => (Array.isArray(cells[k]) ? cells[k].length : 0), seen = names.map(length);
  const n = seen.reduce((best, l) => (seen.filter((x) => x === l).length > seen.filter((x) => x === best).length ? l : best), seen[0] || 0);
  for (const k of names) {
    if (length(k) !== n) return badCell(k, Math.min(length(k), n) + 1);
    if (!n) return badCell(k, 1); // #5420 — most columns are empty
    const blank = MAY_BE_BLANK.has(k);
    const i = cells[k].findIndex((v) => (blank ? !(v == null || Number.isNaN(v) || Number.isFinite(v)) : !Number.isFinite(v) || (SIZE_COLUMNS.has(k) && v <= 0)));
    if (i >= 0) return badCell(k, i + 1);
  }
  return null;
}
// TASKS.csv #325 — asks for the per-cell columns as base64 binary (main.py binary_cells) and turns them back
// into plain number arrays here, so every caller sees exactly the shape it always did. An older sidecar that
// ignores ?binary=1 returns plain lists, which pass through untouched.
export function decodeBinaryCells(data) {
  const cells = data?.cells;
  if (!cells || typeof cells !== "object" || Array.isArray(cells)) return data;
  const out = {};
  for (const [k, v] of Object.entries(cells)) {
    if (v && typeof v === "object" && typeof v.b64 === "string" && (v.dtype === "f4" || v.dtype === "f8")) {
      const bytes = b64ToBytes(v.b64), size = v.dtype === "f8" ? 8 : 4;
      if (bytes.length % size || (Number.isInteger(v.n) && bytes.length !== v.n * size)) throw new Error(badCell(k, Math.floor(bytes.length / size) + 1)); // #4818
      if (v.dtype === "f8") { out[k] = Array.from(new Float64Array(bytes.buffer)); continue; }
      // float32 offsets from `base`, rounded back to the column's decimals (exact: the sidecar checked it)
      const f = new Float32Array(bytes.buffer), base = Number(v.base) || 0, arr = new Array(f.length);
      const p = Number.isInteger(v.decimals) ? 10 ** v.decimals : null;
      for (let i = 0; i < f.length; i++) { const x = f[i] + base; arr[i] = p ? Math.round(x * p) / p : x; }
      out[k] = arr;
    } else out[k] = v;
  }
  return { ...data, cells: out };
}
export const sidecarJobResult = (id) => sidecarJson(`/v1/jobs/${encodeURIComponent(id)}/result?binary=1`, { timeoutMs: 120000 })
  .then((r) => {
    if (!r.ok) return r;
    if (!r.data || typeof r.data !== "object") return unreadable(r); // #4820
    try {
      const data = decodeBinaryCells(r.data), error = badResultCells(data); // #4818
      return error ? { ok: false, status: r.status, error } : { ...r, data };
    } catch (e) { return { ok: false, status: r.status, error: e.message }; }
  });
export const sidecarCancelJob = (id) => sidecarJson(`/v1/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST", body: {}, timeoutMs: 10000 });

// TASKS.csv #515 — the sidecar runs ONE job at a time. A poll loop that gave up (lost contact, deadline) without
// cancelling used to leave that job holding the slot — still using CPU and RAM — and every later run got 409
// "cancel it first" with no job left in the app to cancel. Now giving up always sends /cancel; if that cannot
// get through either, the id is remembered, and the next start that hits a 409 naming it cancels it and retries.
const abandonedJobs = new Set();
export async function abandonSidecarJob(id) {
  if (!id) return { ok: false };
  abandonedJobs.add(id);
  const r = await sidecarCancelJob(id);
  if (r.ok || r.status === 404) abandonedJobs.delete(id); // #4824 — 404: nothing left to cancel
  return r;
}
// TASKS.csv #4824 — what a cancel's answer means: an answered request is not a cancelled job
export function cancelNote(r) {
  if (r.status === 404) return " — the engine no longer has that job.";
  if (!r.ok) return " — it will be cancelled automatically when you start the next run.";
  if (r.data?.state === "done") return " — the job had already finished.";
  if (r.data?.state === "failed") return " — the job had already failed.";
  return " — the job was cancelled.";
}
export async function startSidecarJob(jobKind, request) {
  const post = () => sidecarJson("/v1/jobs", { method: "POST", body: { jobKind, request }, timeoutMs: 60000 });
  let res = await post();
  const stale = res.status === 409 ? res.data?.running_job : null;
  if (stale && abandonedJobs.has(stale)) {
    await abandonSidecarJob(stale);
    for (let i = 0; i < 20; i++) { // the process is terminated on cancel; give it up to ~10 s to free the slot
      const st = await sidecarJobStatus(stale);
      // TASKS.csv #4822 — forgotten only once the engine says it stopped or is gone: a failed check keeps it for the next start
      if (st.status === 404 || (st.ok && st.data.state !== "running")) { abandonedJobs.delete(stale); break; }
      if (!st.ok) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    res = await post();
  }
  return res;
}
// #4655 — one poll's wait: a second, or until the signal aborts. The listener goes with the wait.
function pollWait(signal) {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(t); signal?.removeEventListener?.("abort", done); resolve(); };
    const t = setTimeout(done, 1000);
    signal?.addEventListener?.("abort", done, { once: true });
  });
}
// Poll misses tolerated before a loop gives up (a busy machine can miss one 10 s status call).
export const JOB_POLL_MAX_MISSES = 5;

// TASKS.csv #1985 — Harmonica's potential-field tools (python-sidecar/app/geophys/pfields.py): { op: "euler" | "eqs", ... }. Started as a
// job (its own process: Cancel frees it), polled once a second; onProgress gets the engine's { stage, message }. -> { ok, data } | { ok: false, error }
export const runPfieldsJob = (request, opts) => runSidecarJobKind("pfields", request, opts);
// TASKS.csv #1986 — the 1D inversion of loop-loop FDEM soundings (python-sidecar/app/geophys/em1d.py), the same way
export const runEm1dJob = (request, opts) => runSidecarJobKind("em1d", request, opts);
export const runTem1dJob = (request, opts) => runSidecarJobKind("tem1d", request, opts); // TASKS.csv #3440
// TASKS.csv #2640 Stage 1 — which contacts of a geology model a gravity / magnetic survey can see (python-sidecar/app/geophys/structfit.py)
export const runStructfitJob = (request, opts) => runSidecarJobKind("structfit", request, opts);
// TASKS.csv #4823 — nothing is submitted for an already-cancelled request, and a job cancelled here that the engine can't be told about
// is remembered (abandonSidecarJob) so the next start can free the slot
async function runSidecarJobKind(kind, request, { signal = null, onProgress = null } = {}) {
  const stopped = () => ({ ok: false, cancelled: true, error: tr("Cancelled.") });
  if (signal?.aborted) return stopped();
  const start = await startSidecarJob(kind, request);
  if (!start.ok) return { ok: false, error: start.status === 400 && /jobKind/i.test(start.error || "") ? tr("This Python engine is older than the app: restart GeoStrix.") : start.error };
  const id = start.data.id;
  let misses = 0;
  for (;;) {
    if (signal?.aborted) { await abandonSidecarJob(id); return stopped(); }
    await pollWait(signal);
    if (signal?.aborted) continue;
    const st = await sidecarJobStatus(id);
    if (signal?.aborted) continue; // #4653 — cancelled while that was in flight: the top of the loop answers
    if (!st.ok) {
      if (++misses < JOB_POLL_MAX_MISSES) continue;
      await abandonSidecarJob(id);
      return { ok: false, error: tr("Lost contact with the Python engine: {v}", { v: st.error }) };
    }
    misses = 0;
    if (st.data.progress) onProgress?.(st.data.progress);
    if (st.data.state === "done") break;
    if (st.data.state === "cancelled") return stopped();
    if (st.data.state === "failed") return { ok: false, error: st.data.error || tr("The job failed.") };
  }
  const r = await sidecarJobResult(id);
  return signal?.aborted ? stopped() : r; // #4653
}

// TASKS.csv #406 — pythonInterpolate (and the sidecar's /interpolate) removed: no caller, unbounded RBF.

// TASKS.csv #29 — implicit surface modelling (GemPy, via the sidecar's /implicit-model endpoint).
// surfaces: [{ name, points: [{x,y,z}], orientations: [{x,y,z,dip,azimuth}] }]
// TASKS.csv #355 — runs as a sidecar JOB (its own process) so Cancel really stops the solve: the job is
// started, polled once a second, and cancelled (process terminated) when opts.signal fires. Same
// signature and return shape as before, so no caller changes. Falls back to the old synchronous endpoint
// when talking to an older sidecar that doesn't know jobKind "implicit".
export async function pythonImplicitModel(extent, surfaces, opts = {}) {
  if (opts.signal?.aborted) return { ok: false, cancelled: true, error: tr("Cancelled.") }; // #4823
  const request = {
    extent, surfaces,
    resolution: opts.resolution || [40, 40, 40],
    relation: opts.relation || "erode",
    ...(opts.rangeMultiplier ? { range_multiplier: opts.rangeMultiplier } : {}),
    ...(opts.returnBlock ? { return_block: true } : {}), // TASKS.csv #356
    ...(opts.faults?.length ? { faults: opts.faults } : {}), // TASKS.csv #360 — faults that offset the stack
    ...(opts.evaluateAt?.length ? { evaluate_at: opts.evaluateAt } : {}), // TASKS.csv #756 — exact units at these points
    ...(opts.surfaceDetail > 4 ? { surface_detail: opts.surfaceDetail } : {}), // TASKS.csv #766 — finer surface triangulation
  };
  const start = await startSidecarJob("implicit", request); // #515
  // #593 — any "this sidecar doesn't know jobKind implicit" refusal (the old wording matched exactly before)
  if (!start.ok && start.status === 400 && /jobKind/i.test(start.error || "") && !/implicit/i.test(start.error || "")) return pythonImplicitModelSync(extent, surfaces, opts);
  if (!start.ok) return { ok: false, error: start.error }; // #563 — the real reason (identity / timeout / unreachable / HTTP), unchanged
  const id = start.data.id;
  const deadline = opts.maxMinutes === 0 ? Infinity : Date.now() + 15 * 60 * 1000; // safety net only; Cancel is the real control now. maxMinutes 0: none (Model from map's full detail, #3198 follow-up)
  const cancelled = () => opts.signal?.aborted;
  let misses = 0; // #515
  for (;;) {
    if (cancelled()) { await abandonSidecarJob(id); return { ok: false, cancelled: true, error: tr("Cancelled.") }; }
    if (Date.now() > deadline) { await abandonSidecarJob(id); return { ok: false, error: "Stopped after 15 minutes. Try a coarser resolution or fewer points/orientations." }; }
    await pollWait(opts.signal);
    if (cancelled()) continue;
    const st = await sidecarJobStatus(id);
    if (cancelled()) continue; // #4653
    if (!st.ok) {
      if (++misses < JOB_POLL_MAX_MISSES) continue;
      const c = await abandonSidecarJob(id); // #515 — never leave it holding the engine
      return { ok: false, error: `Lost contact with the Python engine during the run (${misses} status checks in a row failed: ${st.error})${cancelNote(c)}` };
    }
    misses = 0;
    if (st.data.state === "done") break;
    if (st.data.state === "cancelled") return { ok: false, cancelled: true, error: tr("Cancelled.") };
    if (st.data.state === "failed") return { ok: false, error: st.data.error || "The modelling job failed." };
  }
  const r = await sidecarJobResult(id);
  if (cancelled()) return { ok: false, cancelled: true, error: tr("Cancelled.") }; // #4653
  if (!r.ok) return { ok: false, error: r.error };
  const data = r.data;
  return { ok: true, surfaces: data.surfaces, rangeUsed: data.range_used, rangeDefault: data.range_default, cO: data.c_o, block: data.block || null, orientationsDeduplicated: data.orientations_deduplicated ?? null, precision: data.precision ?? null, evaluated: data.evaluated ?? null, surfaceDetail: data.surface_detail ?? null, faultOffsets: data.fault_offsets ?? null /* #1054 */, remeshed: data.remeshed ?? null /* #5528, #5529 */ }; // #512; precision: #767
}

// The pre-#355 synchronous call, kept only as a fallback for an older sidecar.
async function pythonImplicitModelSync(extent, surfaces, opts = {}) {
  await ensureSidecarUp(); // #440
  try {
    const res = await fetch(`${await sidecarBase()}/implicit-model`, {
      method: "POST",
      headers: await sidecarHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        extent, surfaces,
        resolution: opts.resolution || [40, 40, 40],
        relation: opts.relation || "erode",
        ...(opts.faults?.length ? { faults: opts.faults } : {}), // TASKS.csv #360
        // TASKS.csv #274 — omitted entirely (not sent as 1) when the user leaves it on Auto, so the
        // request the sidecar sees is identical to a pre-#274 one in that case.
        ...(opts.rangeMultiplier ? { range_multiplier: opts.rangeMultiplier } : {}),
        ...(opts.returnBlock ? { return_block: true } : {}), // TASKS.csv #593 — was not forwarded on this path
        ...(opts.evaluateAt?.length ? { evaluate_at: opts.evaluateAt } : {}), // TASKS.csv #756
        ...(opts.surfaceDetail > 4 ? { surface_detail: opts.surfaceDetail } : {}), // TASKS.csv #766
      }),
      // Real bug found here: this used to be 60s, and a fetch that hits an AbortSignal timeout
      // throws the exact same generic error as a genuinely-unreachable sidecar, so a slow-but-
      // working request looked identical to a broken one ("Python sidecar not reachable" — while
      // the Py status-bar indicator sat green the whole time, since /health is a separate, fast
      // request unaffected by how long /implicit-model takes). GemPy's own import is heavy (numba/
      // JIT-backed), and that cost lands entirely on the FIRST call each time the sidecar process
      // starts — a cold first run against a real multi-hole property can genuinely take well over
      // a minute before any compute even begins. 300s gives real (if slow) runs room to finish
      // instead of being cut off and misreported as a connectivity problem.
      // TASKS.csv #231 — a real GemPy run can take 80s+ on a real property; opts.signal lets the
      // caller offer a genuine cancel button (ViewerModule wires an AbortController's signal through
      // and a "Cancel" action in the status bar) rather than making the user wait out the fixed 5-
      // minute timeout below or force-quit the app. AbortSignal.any combines both — whichever fires
      // first (user cancel or the safety-net timeout) aborts the fetch; Electron's Chromium is recent
      // enough to have AbortSignal.any (shipped Chrome 116+).
      signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(300000)]) : AbortSignal.timeout(300000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return { ok: false, error: formatSidecarErrorDetail(body?.detail, res.status) };
    }
    const data = await res.json();
    // TASKS.csv #274 — rangeUsed/rangeDefault/cO are what the run notice and the exported surface's
    // provenance report, so "why did this look different than last time" has an answer. Older sidecars
    // don't send them; undefined then, and every consumer treats that as "unknown".
    return { ok: true, surfaces: data.surfaces, rangeUsed: data.range_used, rangeDefault: data.range_default, cO: data.c_o, block: data.block || null, orientationsDeduplicated: data.orientations_deduplicated ?? null, precision: data.precision ?? null, evaluated: data.evaluated ?? null, surfaceDetail: data.surface_detail ?? null, faultOffsets: data.fault_offsets ?? null /* #1054 */, remeshed: data.remeshed ?? null /* #5528, #5529 */ }; // #512; block: #593; precision: #767
  } catch (err) {
    if (err?.code === "SIDECAR_IDENTITY") return { ok: false, error: err.message }; // #353
    // A user-triggered cancel (opts.signal aborted with this specific reason) gets its own quiet,
    // non-error message — distinct from a genuine timeout/connectivity problem, which the two branches
    // below still handle exactly as before.
    if (opts.signal?.aborted && opts.signal.reason === "user-cancelled") {
      return { ok: false, cancelled: true, error: tr("Cancelled.") };
    }
    // Distinguish "the request timed out" (sidecar is there and presumably still working, just
    // slow) from "the sidecar genuinely isn't reachable" (not started, crashed, or gempy missing)
    // — these used to share one misleading message that always pointed at connectivity/install
    // even when the real cause was just needing more time.
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return { ok: false, error: "Timed out after 5 minutes waiting on the sidecar. GemPy's first run after the sidecar starts is slow (importing its numba-backed dependencies alone can take a while) — if this was the first run this session, try again now that it's warmed up. If it keeps timing out, try a coarser resolution or fewer points/orientations." };
    }
    return { ok: false, error: SIDECAR_UNREACHABLE + DEV_PIP_HINT() }; // #563
  }
}
