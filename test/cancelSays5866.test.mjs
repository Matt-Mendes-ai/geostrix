// TASKS.csv #5866 (Matt, 2026-12-27) — a run the user cancelled is not a failure: geoML's Cancel said "geoML — Cu grade (fast) failed. Check the
// input and try again.", and so did the New project terrain and the add-on's own download. A cancel is known by a mark on the error, not by its
// English words, and is said in the interface language. A model that may still be running after Cancel, and a real failure, are still said.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { engine, reply } from "./helpers/sidecarMock.mjs";
import { useDictionary } from "../src/lib/i18n.js";
const { isCancelledError } = await import("../src/lib/desktop.js");
const G = await import("../src/lib/geomlAddon.js");
const { pythonImplicitModel } = await import("../src/lib/desktopJobs.js");
const { createAddonManager } = createRequire(import.meta.url)("../electron/addons.js");
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const es = JSON.parse(src("locales/es.json"));
afterEach(() => useDictionary("en", null));

// the add-on's answers; `at`: when the user cancels
function addon(at, ctrl, { cancel = { cancelled: true }, state = "done" } = {}) {
  engine(async (p, o) => {
    if (p.endsWith("/cancel")) { if (cancel instanceof Error) throw cancel; return reply(cancel); }
    if (o.method === "POST") { if (at === "start") ctrl.abort(); return reply({ id: "j" }); }
    if (p.endsWith("/result")) { if (at === "result") ctrl.abort(); return reply({ kind: "grade" }); }
    if (at === "status") ctrl.abort();
    return reply({ state, progress: 1, error: "not enough data" });
  });
}
const run = (ctrl) => G.runJob("grade", {}, null, ctrl.signal, { pollMs: 1 }).then(() => null, (e) => e);

for (const at of ["before", "start", "status", "result"]) test(`geoML cancelled (${at}): marked, and said in Spanish as a plain message`, async () => {
  useDictionary("es", es);
  const ctrl = new AbortController(); addon(at, ctrl); if (at === "before") ctrl.abort();
  const e = await run(ctrl);
  assert.equal(isCancelledError(e), true);
  const n = G.cancelNotice(e);
  assert.equal(n.text, "Cancelado."); assert.equal(n.level, "info"); assert.equal(n.more, undefined);
});

test("geoML stopped by the add-on itself: a cancel too", async () => {
  const ctrl = new AbortController(); addon(null, ctrl, { state: "cancelled" });
  assert.equal(isCancelledError(await run(ctrl)), true);
});

test("a cancel that did not reach the add-on is not a plain cancel: the model may still be running, said in the message itself", async () => {
  const ctrl = new AbortController(); addon("start", ctrl, { cancel: Object.assign(new Error("timeout"), { name: "TimeoutError" }) });
  const e = await run(ctrl);
  assert.equal(isCancelledError(e), false);
  assert.deepEqual(G.cancelNotice(e), { text: "Cancelled. Model may still be running.", level: "error" });
});

test("a real failure is no cancel, whatever its words", async () => {
  const ctrl = new AbortController(); addon(null, ctrl, { state: "failed" });
  const e = await run(ctrl);
  assert.match(e.message, /not enough data/); assert.equal(G.cancelNotice(e), null);
  assert.equal(G.cancelNotice(new Error("Cancelled.")), null);
});

test("the geoML panel: cancel first, then the failure with its advice; no message compared with English words", () => {
  const s = src("components/PredictivePanel.jsx");
  assert.match(s, /cancelNotice\(e\) \|\| failedNotice\(tr\("geoML — \{label\} failed\.", \{ label \}\), e\)/);
  assert.doesNotMatch(s, /message === "Cancelled/);
  assert.match(s, /if \(isCancelledError\(e\)\) rangeNote/);
});

test("GemPy cancelled: said in the interface language", async () => {
  useDictionary("es", es);
  const r = await pythonImplicitModel([0, 1, 0, 1, 0, 1], [], { signal: AbortSignal.abort() });
  assert.equal(r.cancelled, true); assert.equal(r.error, "Cancelado.");
  assert.doesNotMatch(src("lib/desktopJobs.js"), /error: "Cancelled\."/);
});

test("the add-on's download cancelled: marked as cancelled, nothing left, and it can start again", async () => {
  const userData = mkTemp(path.join(os.tmpdir(), "gs-addon-")), statfs = fs.statfsSync, real = process.platform;
  const app = { isPackaged: true, getPath: () => userData, getVersion: () => "0.0.0" };
  let res = null, fail = null;
  const net = { request: () => { const req = new EventEmitter(); req.abort = () => { const e = new Error("net::ERR_ABORTED"); if (res) res.emit("error", e); else req.emit("error", e); };
    req.end = () => setImmediate(() => { if (fail === "early") return; res = new EventEmitter(); Object.assign(res, { statusCode: 200, headers: { "content-length": "30" }, pause() {}, resume() {} }); req.emit("response", res); res.emit("data", Buffer.alloc(10)); });
    return req; } };
  fs.statfsSync = () => ({ bavail: 1e10, bsize: 4096 });
  Object.defineProperty(process, "platform", { value: "linux" });
  try {
    const mgr = createAddonManager({ platform: "win32", app, net, send: () => {} });
    for (fail of ["early", "middle"]) {
      res = null; const p = mgr.install("geoml"); await new Promise((r) => setTimeout(r, 40));
      assert.equal(mgr.cancelInstall("geoml"), true);
      await assert.rejects(p, (e) => e.cancelled === true);
      assert.equal(mgr.status("geoml").installing, false);
      assert.deepEqual(fs.readdirSync(path.join(userData, "addons", "geoml")), []);
    }
  } finally { fs.statfsSync = statfs; Object.defineProperty(process, "platform", { value: real }); fs.rmSync(userData, { recursive: true, force: true }); }
  assert.match(readFileSync(new URL("../electron/main.js", import.meta.url), "utf8"), /addons\.install\(addonId\(id\)\)[^\n]*cancelled: !!err\.cancelled/);
  assert.match(src("modules/viewer/PredictiveAddonCard.jsx"), /r\.cancelled \? \{ said: tr\("Cancelled\."\) \}/, "Install and Update: one card (#5949)");
});

test("the New project terrain, a spectral index and a database table: a cancel is not drawn as a failure", () => {
  const start = src("components/StartDialogs.jsx");
  assert.match(start, /isCancelledError\(e\)\) setStripDone\(\{ text: tr\("Terrain fetch cancelled\."\) \}\)/);
  assert.ok(start.indexOf("isCancelledError(e)) setStripDone") < start.indexOf("The ground did not download"));
  assert.doesNotMatch(src("components/SpectralIndexModal.jsx"), /setError\(isCancelledError/);
  assert.match(src("lib/useTablePull.js"), /setError\(infoNotice\(tr\("Import cancelled/);
  for (const f of ["DatabaseConnectModal", "DbBrowserPanel"]) assert.match(src(`components/${f}.jsx`), /rror\.level === "info" \? "var\(--color-text-secondary\)"/, f);
});

test("an estimation, an implicit surface and a sensitivity run: Cancel is said, and not in red", () => {
  const e = src("components/GradeEstimationModal.jsx"), m = src("modules/viewer/modellingRuns.js");
  assert.match(e, /setError\(e\.cancelled \? infoNotice\(tr\("Estimation cancelled\."\)\)/);
  assert.match(e, /color: error\.level === "info" \? "var\(--color-text-secondary\)"/);
  assert.match(m, /res\.cancelled \? notice\("Cancelled\."\)[^\n]*: isSingularError\(res\.error\)/);
  assert.match(m, /const few = asFailure\(notice\("Sensitivity for[^\n]*\n\s+setNotices\(\(p\) => \[\.\.\.p, cancelled \? infoNotice\(few\.text\)/);
});
