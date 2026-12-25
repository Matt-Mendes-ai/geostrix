// TASKS.csv #666 — the add-on installer: a failed write is a plain error (not an uncaught exception blamed on the
// checksum), and a disk without room for the zip + the unpacked add-on is refused before downloading.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { Writable } from "node:stream";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const { createAddonManager } = require("../electron/addons.js");

const realPlatform = process.platform;
function harness({ failWrite = false, freeBytes = 1e13, packaged = true } = {}) {
  const userData = mkTemp(path.join(os.tmpdir(), "gs-addon-"));
  const app = { isPackaged: packaged, getPath: () => userData, getVersion: () => "0.0.0" };
  const net = { request: () => {
    const req = new EventEmitter();
    req.abort = () => {};
    req.end = () => setImmediate(() => {
      const res = new EventEmitter();
      res.statusCode = 200; res.headers = { "content-length": "30" }; res.pause = () => {}; res.resume = () => {};
      req.emit("response", res);
      setImmediate(() => { for (const b of [1, 2, 3]) res.emit("data", Buffer.alloc(10, b)); res.emit("end"); });
    });
    return req;
  } };
  const realCreate = fs.createWriteStream, realStatfs = fs.statfsSync;
  if (failWrite) fs.createWriteStream = () => new Writable({ write(_c, _e, cb) { const e = new Error("ENOSPC: no space left on device, write"); e.code = "ENOSPC"; cb(e); } });
  fs.statfsSync = () => ({ bavail: freeBytes / 4096, bsize: 4096 });
  Object.defineProperty(process, "platform", { value: "linux" }); // skip the Windows MAX_PATH pre-check for the temp path
  const restore = () => { fs.createWriteStream = realCreate; fs.statfsSync = realStatfs; Object.defineProperty(process, "platform", { value: realPlatform }); fs.rmSync(userData, { recursive: true, force: true }); };
  return { mgr: createAddonManager({ platform: "win32", app, net, send: () => {} }), restore };
}

test("a full disk while downloading is reported in plain words, with no uncaught exception", async () => {
  const { mgr, restore } = harness({ failWrite: true });
  let uncaught = null;
  const onUncaught = (e) => { uncaught = e; };
  process.on("uncaughtException", onUncaught);
  try {
    await assert.rejects(mgr.install("geoml"), (e) => /disk is full/i.test(e.message) && !/checksum/i.test(e.message));
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(uncaught, null);
    assert.equal(mgr.status("geoml").installing, false, "a later install can start again");
  } finally { process.off("uncaughtException", onUncaught); restore(); }
});

test("not enough free space is refused before anything is downloaded", async () => {
  const { mgr, restore } = harness({ freeBytes: 1e9 });
  try {
    await assert.rejects(mgr.install("geoml"), (e) => /needs about .* GB free/.test(e.message));
  } finally { restore(); }
});

// TASKS.csv #698 — too little free memory is refused before the add-on is started
test("#698 the add-on does not start when the computer has under 1.5 GB free", async () => {
  const { mgr, restore } = harness({ packaged: false }); // #744: the exe override works in a dev build only
  const realFree = os.freemem;
  const prevExe = process.env.GEOSTRIX_ADDON_GEOML_EXE;
  process.env.GEOSTRIX_ADDON_GEOML_EXE = process.execPath; // any existing file: nothing is spawned in this test
  os.freemem = () => 0.8e9;
  try {
    await assert.rejects(mgr.ensure("geoml"), (e) => /needs about 2 GB of free memory.*0\.8 GB free/.test(e.message));
  } finally {
    os.freemem = realFree;
    if (prevExe === undefined) delete process.env.GEOSTRIX_ADDON_GEOML_EXE; else process.env.GEOSTRIX_ADDON_GEOML_EXE = prevExe;
    restore();
  }
});

// TASKS.csv #744 — an installed (packaged) GeoStrix ignores GEOSTRIX_ADDON_<ID>_EXE: it does not count as installed
test("#744 the add-on exe override is ignored in a packaged build", () => {
  const prevExe = process.env.GEOSTRIX_ADDON_GEOML_EXE;
  process.env.GEOSTRIX_ADDON_GEOML_EXE = process.execPath;
  const packaged = harness(), dev = harness({ packaged: false });
  try {
    assert.equal(packaged.mgr.status("geoml").installed, false);
    assert.equal(packaged.mgr.status("geoml").dev, false);
    assert.equal(dev.mgr.status("geoml").dev, true);
  } finally {
    if (prevExe === undefined) delete process.env.GEOSTRIX_ADDON_GEOML_EXE; else process.env.GEOSTRIX_ADDON_GEOML_EXE = prevExe;
    packaged.restore(); dev.restore();
  }
});
