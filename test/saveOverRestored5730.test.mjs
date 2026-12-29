// TASKS.csv #5730 — after a restart "Save over it" opened Save As: the original's path was in no list of the paths the person had chosen.
// The main process keeps its own note of them beside the recovery copy and takes them back when it reads that copy. Run on the real
// electron/main.js, started twice over one userData folder.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Module, { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = mkTemp(path.join(os.tmpdir(), "gs5730-"));
let handlers = {}, openPath = null;
const any = () => new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : any()), apply: () => any(), construct: () => any() });
const electron = () => ({
  app: { isPackaged: false, getPath: () => root, getVersion: () => "0", on() {}, whenReady: () => new Promise(() => {}), quit() {}, exit() {}, requestSingleInstanceLock: () => true, setAppUserModelId() {}, commandLine: any(), setName() {}, getName: () => "GeoStrix" },
  ipcMain: { handle: (c, f) => { handlers[c] = f; }, on() {}, removeHandler() {}, removeListener() {} },
  BrowserWindow: Object.assign(function () { return any(); }, { fromWebContents: () => null, getAllWindows: () => [] }),
  dialog: { showMessageBox: async () => ({ response: 0 }), showOpenDialog: async () => ({ canceled: false, filePaths: [openPath] }), showSaveDialog: async () => ({ canceled: true }), showErrorBox() {} },
  protocol: { registerSchemesAsPrivileged() {}, handle() {} }, Menu: any(), session: any(), shell: any(), clipboard: any(), safeStorage: any(), net: any(),
});
delete process.env.GEOSTRIX_AUTOSAVE_DIR;
// a fresh process: nothing chosen yet, the same userData folder
function start() {
  const load = Module._load, stub = electron();
  handlers = {};
  Module._load = function (r, ...a) { if (r === "electron") return stub; if (r === "electron-updater") return { autoUpdater: any() }; return load.call(this, r, ...a); };
  delete require.cache[require.resolve("../electron/main.js")];
  try { require("../electron/main.js"); } finally { Module._load = load; }
}
test.after(() => { fs.rmSync(root, { recursive: true, force: true }); });

const sender = { sender: { id: 1 }, senderFrame: { url: "app://geostrix/index.html" } };
const call = (c, arg) => handlers[c](sender, arg);
const J = (who) => JSON.stringify({ version: 35, collars: [], who });
const who = (f) => JSON.parse(fs.readFileSync(f, "utf8")).who;
const file = (name, text) => { const f = path.join(root, name); fs.writeFileSync(f, text); return f; };
const open = async (f) => { openPath = f; const r = await call("open-file", {}); await call("project-taken", r.version); return r; }; // the tab took it (#6002)
const save = (f, text, more) => call("save-file-to", { filePath: f, content: text, project: true, ...more });
// what the page sends while a tab of `f` is unsaved
const autosave = (f) => call("autosave-write-parts", { reset: true, order: ["activeFilePath", "who"], changed: { activeFilePath: JSON.stringify(f), who: '"recovered"' } });

test("#5730 opened, unsaved, restarted: the recovery copy's file can be saved over, and its old version is kept", async () => {
  start();
  const f = file("Mine.geostrix.json", J("original"));
  await open(f);
  assert.equal((await autosave(f)).ok, true);
  start();
  assert.equal((await save(f, J("recovered"))).notAllowed, true, "nothing is allowed before the recovery copy is read");
  assert.equal((await call("autosave-read", {})).ok, true);
  assert.equal((await save(f, J("recovered"))).ok, true);
  assert.equal(who(f), "recovered");
  assert.equal(who(`${f}.bak`), "original");
});

test("#5730 a file changed since the recovery copy was written still asks first (#5319)", async () => {
  start();
  const f = file("Shared.geostrix.json", J("original"));
  await open(f);
  await autosave(f);
  fs.writeFileSync(f, J("another computer"));
  start();
  await call("autosave-read", {});
  assert.equal((await save(f, J("recovered"))).changed, true);
  assert.equal(who(f), "another computer");
  assert.equal((await save(f, J("recovered"), { overwrite: true })).ok, true);
});

test("#5730 the page cannot add a path: one it only wrote into the recovery copy, or one the copy does not name, is not allowed", async () => {
  start();
  const named = file("Never-opened.geostrix.json", J("theirs"));
  const other = file("Opened-but-not-in-the-copy.geostrix.json", J("other"));
  await open(other);
  await autosave(named);
  start();
  await call("autosave-read", {});
  assert.equal((await save(named, J("page"))).notAllowed, true);
  assert.equal((await save(other, J("page"))).notAllowed, true);
});

test("#5730 the note goes with the recovery copy", async () => {
  start();
  const f = file("Cleared.geostrix.json", J("original"));
  await open(f);
  await autosave(f);
  const note = path.join(root, "recovery-paths.json");
  assert.ok(fs.existsSync(note));
  await call("autosave-clear");
  assert.equal(fs.existsSync(note), false);
});
