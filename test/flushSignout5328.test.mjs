// TASKS.csv #5328 — a save's temporary file was renamed over the old file before anything had reached the disk (a power cut could leave it empty), and Windows sign-out with unsaved work was
// not handled. The temporary file is now flushed before the rename, and a sign-out with unsaved work writes the recovery copy at once and is held, so the person can save.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const { writeFileAtomic, holdSessionEnd } = createRequire(import.meta.url)("../electron/fileSafety.js");
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const tmpDir = (t) => { const d = mkTemp(path.join(os.tmpdir(), "gs5328-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const recording = (log, sync) => new Proxy(fs.promises, { get: (p, k) => {
  if (k === "open") return async (...a) => { const h = await p.open(...a); return { sync: async () => { log.push("sync"); if (sync) await sync(); else await h.sync(); }, close: () => h.close() }; };
  return typeof p[k] === "function" ? (...a) => { log.push(k); return p[k](...a); } : p[k];
} });

test("the temporary file is flushed before it replaces the old one", async (t) => {
  const f = path.join(tmpDir(t), "a.geostrix.json"), log = [];
  await writeFileAtomic(f, "new", "utf8", recording(log));
  assert.ok(log.indexOf("writeFile") < log.indexOf("sync") && log.indexOf("sync") < log.indexOf("rename"), log.join(" > "));
  assert.equal(fs.readFileSync(f, "utf8"), "new");
});

test("a flush the drive cannot do is passed over; a flush that fails leaves the old file and no stray copy", async (t) => {
  const dir = tmpDir(t), f = path.join(dir, "a.geostrix.json"), err = (code) => () => { throw Object.assign(new Error(code), { code }); };
  fs.writeFileSync(f, "old");
  for (const code of ["ENOTSUP", "EPERM", "EINVAL", "ENOSYS"]) { await writeFileAtomic(f, code, "utf8", recording([], err(code))); assert.equal(fs.readFileSync(f, "utf8"), code); }
  fs.writeFileSync(f, "old");
  await assert.rejects(writeFileAtomic(f, "new", "utf8", recording([], err("ENOSPC"))), /ENOSPC/);
  assert.equal(fs.readFileSync(f, "utf8"), "old");
  assert.deepEqual(fs.readdirSync(dir), ["a.geostrix.json"]);
});

test("Windows sign-out: held only with unsaved work, after asking for a recovery copy", () => {
  const run = (unsaved) => { const log = []; holdSessionEnd({ preventDefault: () => log.push("hold") }, unsaved, () => log.push("autosave")); return log; };
  assert.deepEqual(run(false), []);
  assert.deepEqual(run(true), ["autosave", "hold"]);
  assert.match(read("electron/main.js"), /on\("query-session-end", \(e\) => holdSessionEnd\(e, rendererDirty \|\| !!unfinished \/\* #5922 \*\/ \|\| sectionUnsaved\.size > 0,/);
  assert.match(read("electron/preload.js"), /onSessionEnding: \(cb\) =>/);
  assert.match(read("src/lib/store.jsx"), /onSessionEnding\?\.\(\(\) => autosaveTickRef\.current\?\.\(\)\)/);
});
