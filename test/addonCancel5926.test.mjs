// TASKS.csv #5926 — geoML add-on: after Cancel the download could not be started again until GeoStrix restarted. An aborted Electron request sends
// neither "error" nor "end" (seen in the built app), so the install waited for ever and its part file stayed.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const { createAddonManager } = createRequire(import.meta.url)("../electron/addons.js");

// at: when the user cancels — "connecting" (no answer yet), "middle" (parts written), "redirect" (sent on to another address)
async function cancelled(at) {
  const userData = mkTemp(path.join(os.tmpdir(), "gs-addon-")), sent = [], asked = [], real = process.platform, realStatfs = fs.statfsSync;
  const net = { request: ({ url }) => {
    const req = new EventEmitter(); asked.push(url);
    req.abort = () => { req.aborted = true; }; // silent, as Electron's is
    req.end = () => setImmediate(() => {
      if (at === "redirect" && asked.length === 1) { req.emit("redirect", 302, "GET", "http://127.0.0.1/there.zip"); return; }
      if (at !== "middle") return;
      const res = new EventEmitter(); res.statusCode = 200; res.headers = { "content-length": "30000" }; res.pause = () => {}; res.resume = () => {};
      req.emit("response", res); const t = setInterval(() => { if (req.aborted) clearInterval(t); else res.emit("data", Buffer.alloc(100, 1)); }, 2);
    });
    return req;
  } };
  Object.defineProperty(process, "platform", { value: "linux" }); fs.statfsSync = () => ({ bavail: 1e10, bsize: 4096 }); // no path-length and disk-room checks here
  try {
    const mgr = createAddonManager({ platform: "win32", app: { isPackaged: true, getPath: () => userData, getVersion: () => "0" }, net, send: (e) => sent.push(e) });
    const run = mgr.install("geoml").then(() => "installed", (e) => e), dir = path.join(userData, "addons", "geoml"), parts = () => fs.readdirSync(dir).filter((f) => f.endsWith(".part"));
    await new Promise((r) => setTimeout(r, 40));
    if (at === "middle") assert.equal(parts().length, 1, "a part file while it downloads");
    assert.equal(mgr.status("geoml").installing, true);
    assert.equal(mgr.cancelInstall("geoml"), true);
    const end = await Promise.race([run, new Promise((r) => setTimeout(r, 1500, "still waiting"))]);
    assert.equal(end?.cancelled, true, String(end));
    assert.deepEqual(parts(), []); assert.equal(mgr.status("geoml").installing, false);
    const n = asked.length, again = mgr.install("geoml").catch((e) => e); await new Promise((r) => setTimeout(r, 20));
    assert.ok(asked.length > n, "it can be started again"); mgr.cancelInstall("geoml"); assert.equal((await again).cancelled, true);
  } finally { Object.defineProperty(process, "platform", { value: real }); fs.statfsSync = realStatfs; fs.rmSync(userData, { recursive: true, force: true }); }
}
for (const at of ["connecting", "middle", "redirect"]) test(`#5926 Cancel while ${at}: the wait ends, the part file goes, it can start again`, { timeout: 8000 }, () => cancelled(at));
