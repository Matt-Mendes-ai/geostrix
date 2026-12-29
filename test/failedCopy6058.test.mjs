// TASKS.csv #6058 (Codex lifecycle review of v0.2.49) — a project held by another program is written by a copy over it. A copy that stopped half-way left the project cut short. The real save handlers
// of electron/main.js on real files in a throwaway folder; the lock, the full disk and the interrupted copy are simulated.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const safety = createRequire(import.meta.url)("../electron/fileSafety.js"), real = fs.promises, fail = (code) => Object.assign(new Error(`${code}: made up`), { code });
const main = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const code = main.slice(main.indexOf("const userChosenPaths = new Set();"), main.indexOf("// ---------- open file (for importers"));
const NEW = JSON.stringify({ save: "new", filler: "x".repeat(4000) }), OLD = JSON.stringify({ save: "old" }), OLDER = JSON.stringify({ save: "older" });
// stops: how many copies onto the project itself stop half-way
function setup(t, name, { stops = 1, held = true, old = OLD, bak = OLDER, blinks = 0 } = {}) {
  const dir = mkTemp(path.join(os.tmpdir(), "gs6058-")), f = path.join(dir, name), h = {}, log = []; t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  if (old != null) fs.writeFileSync(f, old); if (bak != null) fs.writeFileSync(`${f}.bak`, bak);
  const fsp = { ...real, rename: async (a, b) => { if (held && b === f) throw fail("EPERM"); return real.rename(a, b); },
    copyFile: async (a, b, m) => { if (b !== f) return real.copyFile(a, b, m); log.push(a); if (log.length > stops) return real.copyFile(a, b); await real.writeFile(f, (await real.readFile(a)).subarray(0, 9)); throw fail("EIO"); } };
  let looks = 0; const stat = async (p, ...r) => { if (p === f && ++looks <= blinks) throw fail("EBUSY"); return real.stat(p, ...r); }; // the first looks at the file's times fail, though it is there
  const deps = { ...safety, fs: { ...fs, promises: { ...real, stat } }, path, app: { getPath: () => dir }, L: (s) => s, mainWindow: null, BrowserWindow: { fromWebContents: () => ({}) }, ipcMain: { handle: (k, fn) => { h[k] = fn; } }, pickSavePath: async () => ({ canceled: false, filePath: f }), createRecoveryIndex: () => ({}),
    writeFileAtomic: (p, d, e, _f, o) => safety.writeFileAtomic(p, d, e, fsp, o), backupBeforeOverwrite: (p, o) => safety.backupBeforeOverwrite(p, o, fsp) };
  const own = new Function(...Object.keys(deps), `${code}\nreturn { userChosenPaths, pathKey };`)(...Object.values(deps)); own.userChosenPaths.add(own.pathKey(f));
  const call = async (k, o) => { try { return await h[k]({ sender: { id: 1 } }, { filePath: f, suggestedName: name, content: NEW, project: true, ...o }); } catch (err) { return { ok: false, thrown: err.message }; } };
  return { dir, f, log, call, read: (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null), names: () => fs.readdirSync(dir).sort() };
}
for (const name of ["P.geostrix.json", "P.geox.json", "P.json", "P.geostrix"]) for (const [how, k] of [["Save", "save-file-to"], ["Save As", "save-file"]]) test(`${how} over ${name}: the copy stops half-way: the file is as it was, and the complete copy has a name Open shows`, async (t) => {
  const x = setup(t, name), r = await x.call(k); assert.equal(r.ok, false); assert.equal(x.read(x.f), OLD); assert.equal(r.cut, undefined); assert.equal(r.keptAt, path.join(x.dir, "P (2).geostrix.json")); assert.equal(x.read(r.keptAt), NEW); assert.match(r.error, k === "save-file-to" ? /EIO/ : /./);
  assert.deepEqual(x.names(), [name, `${name}.bak`, "P (2).geostrix.json"].sort(), "nothing else left");
  const again = await x.call(k); assert.equal(again.ok, true, "the next save goes through"); assert.deepEqual([x.read(x.f), x.read(`${x.f}.bak`)], [NEW, OLD]);
});
test("put back only at the second try; never: it says so, and where the last version is", async (t) => {
  const two = setup(t, "P.geostrix.json", { stops: 2 }), r = await two.call("save-file-to"); assert.deepEqual([r.ok, r.cut, two.read(two.f)], [false, undefined, OLD]);
  const x = setup(t, "P.geostrix.json", { stops: 99 }), s = await x.call("save-file-to"); assert.equal(s.ok, false); assert.notEqual(x.read(x.f), OLD); assert.equal(x.read(s.cut), OLD); assert.equal(x.read(s.keptAt), NEW);
});
test("what the window says: where the complete copy is, and where the last version is when the file could not be put back; in five languages", async () => {
  globalThis.window = globalThis; const said = []; globalThis.__geostrixConfirm = { host: (q) => { said.push(q.message); q.resolve(true); }, waiting: [], started: false, expired: false };
  const { saveFailed } = await import("../src/lib/SaveRecoveredText.js"), { useDictionary } = await import("../src/lib/i18n.js"), res = { ok: false, filePath: "C:\\w\\P.geostrix.json", error: "EIO", keptAt: "C:\\w\\P (2).geostrix.json" };
  for (const l of ["en", "es", "pt", "fr", "ar"]) try { useDictionary(l, l === "en" ? null : JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))); await saveFailed(res); await saveFailed({ ...res, cut: "C:\\w\\P.geostrix.json.bak" }); } finally { useDictionary("en", null); }
  assert.equal(said.length, 10); said.forEach((x, i) => { assert.ok(x.includes(res.keptAt), x); assert.equal(x.includes("P.geostrix.json.bak"), i % 2 === 1, x); }); assert.match(said[1], /P\.geostrix\.json is cut short\. Its last version: C:/); assert.equal(new Set(said).size, 10);
});
test("the project was already cut short, or was opened with parts left out: put back from its own copy, and the good .bak stays", async (t) => {
  const x = setup(t, "P.geostrix.json", { old: '{"cut":' }), r = await x.call("save-file"); assert.equal(r.ok, false); assert.equal(x.read(x.f), '{"cut":'); assert.equal(x.read(`${x.f}.bak`), OLDER);
  const y = setup(t, "P.geostrix.json"), s = await y.call("save-file", { reduced: true }); assert.equal(s.ok, false); assert.equal(y.read(y.f), OLD); assert.equal(y.read(`${y.f}.bak`), OLDER);
});
test("there was no file: none is left half-written; a name already taken is not used", async (t) => {
  const x = setup(t, "P.geostrix.json", { old: null, bak: null }); fs.writeFileSync(path.join(x.dir, "P (2).geostrix.json"), "mine"); const r = await x.call("save-file");
  assert.equal(r.ok, false); assert.equal(x.read(x.f), null); assert.equal(path.basename(r.keptAt), "P (3).geostrix.json"); assert.equal(x.read(path.join(x.dir, "P (2).geostrix.json")), "mine");
});
test("the file's times cannot be read: it is never taken for one that was not there", async (t) => {
  for (const reduced of [false, true]) for (const blinks of [1, 99]) { const x = setup(t, "P.geostrix.json", { blinks }), r = await x.call("save-file", { reduced }); assert.equal(r.ok, false); assert.equal(x.read(x.f), OLD); assert.equal(x.read(`${x.f}.bak`), reduced ? OLDER : OLD); }
});
test("the controls: held, and the copy goes through: saved as today; not held: no copy at all", async (t) => {
  const x = setup(t, "P.geostrix.json", { stops: 0 }); assert.equal((await x.call("save-file-to")).ok, true); assert.deepEqual([x.read(x.f), x.read(`${x.f}.bak`), x.log.length, x.names().length], [NEW, OLD, 1, 2]);
  const y = setup(t, "P.geostrix.json", { held: false }); assert.equal((await y.call("save-file-to")).ok, true); assert.deepEqual([y.read(y.f), y.log.length], [NEW, 0]);
});
