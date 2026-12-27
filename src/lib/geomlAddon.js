// TASKS.csv #638 — the renderer's side of the predictive-modelling add-on (addons/geoml, geoML, GPL-3.0): install /
// status through the desktop bridge (electron/addons.js), then jobs over the add-on's local API (127.0.0.1:8766) with the
// per-launch token. Without the desktop app (browser preview) a developer can run the add-on by hand on 8766 with no
// token, and this talks to it directly.
import { sidecarProof, cancelledError, isCancelledError } from "./desktop.js"; // TASKS.csv #667 — the same HMAC check as the engine
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { errorNotice, infoNotice } from "./notices.js";
const d = typeof window !== "undefined" ? window.desktop : null;
const ID = "geoml";
const DEFAULT_PORT = 8766;

export async function addonStatus() {
  if (d?.addonStatus) return d.addonStatus(ID);
  try { const r = await fetch(`http://127.0.0.1:${DEFAULT_PORT}/health`, { signal: AbortSignal.timeout(1500) }); return { id: ID, available: true, installed: r.ok, running: r.ok, dev: true }; }
  catch { return { id: ID, available: true, installed: false, running: false, browser: true }; }
}
export const addonInstall = () => (d?.addonInstall ? d.addonInstall(ID) : Promise.resolve({ ok: false, error: "Installing add-ons needs the desktop app." }));
export const addonCpuCheck = () => (d?.addonCpuCheck ? d.addonCpuCheck().catch(() => ({ avx: null })) : Promise.resolve({ avx: null })); // TASKS.csv #689
export const addonCancelInstall = () => d?.addonCancelInstall?.(ID);
export const addonUninstall = () => d?.addonUninstall?.(ID);
export const onAddonEvent = (cb) => (d?.onAddonEvent ? d.onAddonEvent((ev) => { if (ev.id === ID) cb(ev); }) : () => {});

let conn = null;
async function connection() {
  if (!d?.addonEnsure) return { port: DEFAULT_PORT, token: null };
  const e = await d.addonEnsure(ID);
  if (!e.ok) throw new Error(e.error || tr("The predictive-modelling add-on could not start."));
  conn = await d.addonConnection(ID);
  return conn;
}

// TASKS.csv #645 — the cached port + token go stale when the add-on stops (crash, Remove, cancel restarts it):
// a refused connection or a 401 drops them and the call is tried once more on a fresh connection.
async function call(path, { method = "GET", body, timeoutMs = 30000 } = {}, retried = false) {
  const c = conn || (await connection());
  let res;
  try {
    res = await fetch(`http://127.0.0.1:${c.port}${path}`, {
      method, headers: { "Content-Type": "application/json", ...(c.token ? { "X-GeoStrix-Token": c.token } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    if (!retried && e.name !== "TimeoutError" && d?.addonEnsure) { conn = null; return call(path, { method, body, timeoutMs }, true); }
    throw e;
  }
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && !retried && d?.addonEnsure) { conn = null; return call(path, { method, body, timeoutMs }, true); }
  if (!res.ok) throw Object.assign(new Error(json.detail || tr("The add-on answered HTTP {status}.", { status: res.status })), { status: res.status, body: json });
  return json;
}

// Starts the add-on if needed and waits until it answers (first start: Windows may scan the new files for a while).
// TASKS.csv #667 — identity first: /health is asked with a fresh nonce and must return HMAC-SHA256(token, nonce), as
// GeoStrix's own engine does (#353), before the token or any project data is sent. An add-on from 0.1.2 on always
// answers with the proof, so for those a missing proof is refused (no downgrade to the weaker check); 0.1.0 / 0.1.1
// keep the earlier token-checked probe.
const versionAtLeast = (v, min) => { const a = String(v || "0").split(".").map(Number), b = min.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; } return true; };
export async function addonReady(onWait, maxMs = 120000) {
  conn = null;
  const c = await connection();
  const installed = d?.addonStatus ? await d.addonStatus(ID).catch(() => null) : null;
  const expectProof = !!c.token && versionAtLeast(installed?.version, "0.1.2");
  const t0 = Date.now();
  for (;;) {
    let health = null;
    const nonce = c.token ? hex(crypto.getRandomValues(new Uint8Array(24))) : null;
    try {
      const r = await fetch(`http://127.0.0.1:${c.port}/health${nonce ? `?nonce=${nonce}` : ""}`, { signal: AbortSignal.timeout(2000) });
      if (r.ok) health = await r.json();
    } catch { /* not up yet */ }
    if (health) {
      const stranger = () => new Error(tr("Another program answered on port {port}, not GeoStrix's predictive-modelling add-on; no data was sent. Close other copies of GeoStrix and retry.", { port: c.port }));
      if (c.token && (health.proof || expectProof)) {
        if (health.proof !== (await sidecarProof(c.token, nonce))) throw stranger();
      } else if (c.token) {
        // #645 — add-on 0.1.0 / 0.1.1: a token-checked request tells ours ("no such job", 404) from a stranger (401)
        const p = await fetch(`http://127.0.0.1:${c.port}/v1/jobs/identity-probe`, { headers: { "X-GeoStrix-Token": c.token }, signal: AbortSignal.timeout(2000) });
        if (p.status === 401) throw stranger();
      }
      return health;
    }
    if (Date.now() - t0 > maxMs) throw new Error(tr("The predictive-modelling add-on didn't start within two minutes. Log: GeoStrix's settings folder, addons/geoml/addon.log."));
    onWait?.(Math.round((Date.now() - t0) / 1000));
    await new Promise((r) => setTimeout(r, 1000));
  }
}
// #692 — what the running add-on can do (0.1.2 lists it; older ones are known by version)
export const addonHas = (health, feature) => (Array.isArray(health?.features) ? health.features.includes(feature) : feature === "trend" && versionAtLeast(health?.version, "0.1.1"));

// TASKS.csv #5344 — can the installed add-on make the P10 - P90 range? By its version, before it runs (the run asks its features)
export const addonCanRange = (st) => !!st?.dev || versionAtLeast(st?.version, "0.1.9");

// TASKS.csv #4055 — the panel opened on a project it can model: start the add-on and have it load TensorFlow and geoML now (15-30 s), so
// the first model of the session does not wait for them. Its identity is checked first (addonReady), and no project data is sent. An
// add-on without "warm" (0.1.5 and older) is only started. Quietly does nothing when it cannot (not installed, too little free memory).
let warming = null;
export function addonWarm() {
  if (!d?.addonEnsure) return Promise.resolve(false);
  if (!warming) {
    warming = (async () => {
      const health = await addonReady(null, 60000);
      if (!addonHas(health, "warm")) return false;
      await call("/v1/warm", { method: "POST", body: {} });
      return true;
    })().catch(() => false).finally(() => { setTimeout(() => { warming = null; }, 60000); });
  }
  return warming;
}
// TASKS.csv #4055 (Matt, 2026-11-24: "free on leaving the tab") — the worker (TensorFlow: about 0.6 GB warm, 1.6-1.9 GB after a run, with its kept
// models) stays while the geoML panel is open and is freed RELEASE_AFTER_MS after the panel goes (closed, another pane, another tab): the add-on is
// stopped, which ends its worker and drops the kept models. Coming back within that time cancels it. A model still running is never stopped: the
// stop waits for it. The worker's own 10-minute idle exit (server.py IDLE_EXIT_S) stays the backstop.
export const RELEASE_AFTER_MS = 180000;
let releaseTimer = null, ranSinceRelease = false, freedAfterRun = false;
export function addonHold() { if (releaseTimer) { clearTimeout(releaseTimer); releaseTimer = null; } }
export function addonRelease(ms = RELEASE_AFTER_MS) {
  if (!d?.addonStop) return;
  addonHold();
  releaseTimer = setTimeout(async () => {
    releaseTimer = null;
    const st = await Promise.resolve(d.addonStatus?.(ID)).catch(() => null);
    if (!st?.running) return;
    const c = conn;
    if (c) {
      try { const r = await fetch(`http://127.0.0.1:${c.port}/health`, { signal: AbortSignal.timeout(2000) }); if ((await r.json())?.busy) { addonRelease(60000); return; } }
      catch { /* not answering: stopped all the same */ }
    }
    await d.addonStop(ID);
    conn = null; warming = null;
    if (ranSinceRelease) freedAfterRun = true;
    ranSinceRelease = false;
  }, ms);
}
// after a run: true once when the add-on was freed since the run before it (its kept model gone, so this one trained again)
export function takeFreedNote() { const f = freedAfterRun; freedAfterRun = false; return f; }
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

export const startJob = (kind, params) => call("/v1/jobs", { method: "POST", body: { kind, params }, timeoutMs: 60000 });
export const jobStatus = (id) => call(`/v1/jobs/${encodeURIComponent(id)}`, { timeoutMs: 10000 });
export const jobResult = (id) => call(`/v1/jobs/${encodeURIComponent(id)}/result`, { timeoutMs: 120000 });
export const cancelJob = (id) => call(`/v1/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST", body: {}, timeoutMs: 10000 });

// Runs a job to the end: onProgress({ progress, message, elapsed }) every second; resolves with the result.
// TASKS.csv #691 — as robust as the engine's job client (#321 / #515): a status poll that times out while TensorFlow
// saturates the CPU is retried (up to MAX_MISSES in a row) instead of abandoning a running 1-2 GB job; whenever the
// client gives up, the job is cancelled so it is not left running with nothing able to cancel it; a "no such job"
// after a lost connection (the add-on was restarted) says what happened instead of a bare 404; and a 409 from a
// model already running carries that job's id (err.busyJobId) so the panel can offer to cancel it.
export const MAX_MISSES = 5;
// TASKS.csv #5866 — what a cancelled run says, null for any other error. Told by a mark on the error, never by its words (they are in the interface
// language): isCancelledError, it stopped; mayRun, the add-on did not answer the cancel, so the model may still be running, which is said.
export const cancelNotice = (e) => (e?.mayRun ? errorNotice(`${tr("Cancelled.")} ${e.message}`) : isCancelledError(e) ? infoNotice(e.message) : null);
export async function runJob(kind, params, onProgress, signal, { pollMs = 1000 } = {}) {
  // TASKS.csv #5066 — the signal is checked before the start, after every awaited call and before returning: checked only at the top of each
  // poll, a Cancel during the last status call or the result download still returned the result, and a cancelled signal started a job
  if (signal?.aborted) throw cancelledError();
  let job;
  try { job = await startJob(kind, params); }
  catch (e) {
    if (e.status === 409 && e.body?.job?.state === "cancelled") throw new Error(tr("Still cancelling.")); // #4844
    if (e.status === 409 && e.body?.job?.id) throw Object.assign(new Error(tr("An earlier model is running: cancel it first.")), { busyJobId: e.body.job.id });
    throw e;
  }
  // TASKS.csv #4844 — what the add-on answered to the cancel: true stopped it, false it had already ended, null no answer
  const stop = () => cancelJob(job.id).then((r) => r?.cancelled !== false, () => null);
  const giveUp = async (err) => { await stop(); throw err; };
  let misses = 0, lastErr = null;
  const cancelled = async () => ((await stop()) === null ? Object.assign(new Error(tr("Model may still be running.")), { mayRun: true }) : cancelledError());
  for (;;) {
    if (signal?.aborted) throw await cancelled();
    await new Promise((r) => setTimeout(r, pollMs));
    if (signal?.aborted) throw await cancelled();
    let s;
    try { s = await jobStatus(job.id); misses = 0; }
    catch (e) {
      if (e.status === 404) return giveUp(new Error(tr("The add-on stopped during the run; the model is lost. Log: GeoStrix's settings folder, addons/geoml/addon.log.")));
      misses++; lastErr = e;
      if (misses >= MAX_MISSES) {
        const stopped = await stop(), v = { message: lastErr.message };
        throw new Error(stopped ? tr("Lost the add-on ({message}): model cancelled.", v)
          : stopped === false ? tr("Lost the add-on ({message}): model ended.", v)
            : tr("Lost the add-on ({message}): model may be running.", v));
      }
      continue;
    }
    if (signal?.aborted) throw await cancelled(); // #5066
    onProgress?.(s);
    if (s.state === "done") {
      const r = await jobResult(job.id); ranSinceRelease = true; // #4055: a model to say was dropped if the add-on is freed
      if (signal?.aborted) throw cancelledError(); // #5066 — the model had ended: nothing to stop, nothing to publish
      return r;
    }
    if (s.state === "error" || s.state === "failed") throw new Error(s.error || tr("The model failed."));
    if (s.state === "cancelled") throw cancelledError();
  }
}
