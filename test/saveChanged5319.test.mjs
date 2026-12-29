// TASKS.csv #5319 — a project changed by another computer (OneDrive, a network drive) since it was opened or last saved was written over with no word. The main process now keeps the file's time,
// size and hash, and a save over changed CONTENT is refused until the person chooses: save a copy, or overwrite. A file that was only re-stamped is not a change; our own saves, Save As and the
// autosave are never asked about.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

// the real electron/main.js over a stubbed "electron": no Electron is started
const root = mkTemp(path.join(os.tmpdir(), "gs5319-"));
const handlers = {};
let openPath = null, savePath = null;
const any = () => new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : any()), apply: () => any(), construct: () => any() });
const electron = {
  app: { isPackaged: false, getPath: () => root, getVersion: () => "0", on() {}, whenReady: () => new Promise(() => {}), quit() {}, exit() {}, requestSingleInstanceLock: () => true, setAppUserModelId() {}, commandLine: any(), getName: () => "GeoStrix" },
  ipcMain: { handle: (c, f) => { handlers[c] = f; }, on() {}, removeHandler() {}, removeListener() {} },
  BrowserWindow: Object.assign(function () { return any(); }, { fromWebContents: () => null, getAllWindows: () => [] }),
  dialog: { showMessageBox: async () => ({ response: 0 }), showOpenDialog: async () => ({ canceled: false, filePaths: [openPath] }), showSaveDialog: async () => ({ canceled: false, filePath: savePath }), showErrorBox() {} },
  protocol: { registerSchemesAsPrivileged() {}, handle() {} }, Menu: any(), session: any(), shell: any(), clipboard: any(), safeStorage: any(), net: any(),
};
const load = Module._load;
Module._load = function (r, ...a) { if (r === "electron") return electron; if (r === "electron-updater") return { autoUpdater: any() }; return load.call(this, r, ...a); };
delete process.env.GEOSTRIX_AUTOSAVE_DIR; // it would answer the save dialog itself
require("../electron/main.js");
Module._load = load;
test.after(() => { fs.rmSync(root, { recursive: true, force: true }); });

const sender = { sender: { id: 1 }, senderFrame: { url: "app://geostrix/index.html" } };
const call = (c, arg, ev = sender) => handlers[c](ev, arg);
const J = (who) => JSON.stringify({ version: 35, collars: [], who });
const who = (f) => JSON.parse(fs.readFileSync(f, "utf8")).who;
const file = (name, text) => { const f = path.join(root, name); fs.writeFileSync(f, text); return f; };
const open = async (f) => { openPath = f; const r = await call("open-file", {}); await call("project-taken", r.version); return r; }; // the tab took it (#6002)
const save = (f, text, more) => call("save-file-to", { filePath: f, content: text, project: true, ...more });
const restamp = (f) => { const t = new Date(Date.now() + 60000); fs.utimesSync(f, t, t); };

test("a file changed by another computer since it was opened is not written over; overwrite is the person's choice", async () => {
  const f = file("Shared.geostrix.json", J("original"));
  await open(f);
  fs.writeFileSync(f, J("colleague")); restamp(f);
  const r = await save(f, J("me"));
  assert.deepEqual([r.ok, r.changed], [false, true]);
  assert.equal(who(f), "colleague");
  assert.ok(!fs.existsSync(`${f}.bak`), "nothing written, not even the backup");
  assert.equal((await save(f, J("me"), { overwrite: true })).ok, true);
  assert.equal(who(f), "me");
  assert.equal(JSON.parse(fs.readFileSync(`${f}.bak`, "utf8")).who, "colleague");
  assert.equal((await save(f, J("me again"))).ok, true, "after our own save nothing is asked");
});

test("our own saves, a re-stamped file, a same-size change and Save As", async () => {
  const f = file("p.geostrix.json", J("aaaa"));
  await open(f);
  assert.equal((await save(f, J("bbbb"))).ok, true);
  assert.equal((await save(f, J("cccc"))).ok, true);
  restamp(f); // OneDrive touches the time, the content is ours
  assert.equal((await save(f, J("dddd"))).ok, true);
  fs.writeFileSync(f, J("eeee")); restamp(f); // another computer, same size
  assert.equal((await save(f, J("ffff"))).changed, true);
  // Save As onto it: the system's own dialog already asked
  savePath = f;
  assert.equal((await call("save-file", { suggestedName: "p.geostrix.json", content: J("gggg"), project: true })).ok, true);
  assert.equal((await save(f, J("hhhh"))).ok, true);
});

test("a file that is gone, one never opened here and the autosave are not asked about", async () => {
  const gone = file("gone.geostrix.json", J("x"));
  await open(gone); fs.unlinkSync(gone);
  assert.equal((await save(gone, J("y"))).ok, true);
  savePath = path.join(root, "new.geostrix.json");
  assert.equal((await call("save-file", { suggestedName: "new.geostrix.json", content: J("n"), project: true })).ok, true);
  assert.equal((await call("autosave-write", { content: J("a") })).ok, true);
  assert.equal((await call("autosave-write", { content: J("b") })).ok, true);
});

test("each window compares with what it saw itself", async () => {
  const f = file("two.geostrix.json", J("0"));
  const other = { ...sender, sender: { id: 2 } };
  await open(f); openPath = f; await call("project-taken", (await call("open-file", {}, other)).version, other);
  assert.equal((await save(f, J("one"))).ok, true);
  assert.equal((await call("save-file-to", { filePath: f, content: J("two"), project: true }, other)).changed, true);
});

// ---------- the store: what the person is asked ----------
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const writes = [];
let changedOnDisk = false;
globalThis.window.desktop = {
  saveFile: async ({ suggestedName }) => { writes.push({ via: "saveFile", suggestedName }); return { ok: true, filePath: `C:/p/${suggestedName}` }; },
  saveFileTo: async ({ filePath, overwrite }) => { writes.push({ via: "saveFileTo", filePath, overwrite: !!overwrite }); return changedOnDisk && !overwrite ? { ok: false, changed: true, filePath } : { ok: true, filePath }; },
  autosaveWrite: async () => ({ ok: true }), autosaveRead: async () => ({ ok: false }), autosaveClear: async () => ({ ok: true }), autosaveQuarantine: async () => ({ ok: false }), setDirtyState: () => {},
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("the store asks: save a copy, overwrite, or cancel", { timeout: 30000 }, async (t) => {
  const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs5319-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "store.bundle.mjs");
  fs.writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "lib", "store.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { StoreProvider, useStore } = await import(`file://${out.replace(/\\/g, "/")}`);
  const ref = { s: null };
  function Probe() { ref.s = useStore(); return null; }
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  try {
    const s = () => ref.s;
    const tab = () => s().workspaceTabs.find((x) => x.id === s().activeTabId);
    const run = async (answer) => {
      let p, res;
      await act(async () => { p = s().saveProject(); await wait(40); });
      if (answer) await act(async () => { s().answerSaveChoice(answer); res = await p; await wait(10); });
      else await act(async () => { res = await p; });
      return res;
    };
    await act(async () => { await wait(20); });
    await run(); // first save: the dialog gives the tab its file
    const own = tab().filePath;
    assert.ok(own);
    changedOnDisk = true; writes.length = 0;

    let p; await act(async () => { p = s().saveProject(); await wait(40); });
    assert.deepEqual(s().saveChoice, { file: own.split("/").pop(), changed: true });
    let res; await act(async () => { s().answerSaveChoice("cancel"); res = await p; });
    assert.deepEqual([res.ok, res.cancelled, writes.length, s().saveChoice], [false, true, 1, null]);

    writes.length = 0;
    res = await run("over");
    assert.equal(res.ok, true);
    assert.deepEqual(writes.map((w) => [w.via, w.overwrite]), [["saveFileTo", false], ["saveFileTo", true]]);

    writes.length = 0;
    res = await run("new");
    assert.equal(res.ok, true);
    assert.equal(writes[1].via, "saveFile");
    assert.match(writes[1].suggestedName, /copy\.geostrix\.json$/);
    assert.notEqual(tab().filePath, own, "the tab is now the copy");
  } finally { await act(() => r.unmount()); }
});

test("in 'File changed', Save a copy is the highlighted button and takes the first focus; Overwrite is plain", async () => {
  const { buildSync } = await import("esbuild"), { pathToFileURL, fileURLToPath } = await import("node:url");
  const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  const entry = fileURLToPath(new URL("../src/components/SaveRecoveredModal.jsx", import.meta.url));
  const dir = mkTemp(path.join(path.dirname(entry), "../../test/.tmp5319-"));
  try {
    const out = path.join(dir, "m.mjs");
    fs.writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text);
    const Modal = (await import(pathToFileURL(out).href)).default;
    const buttons = (changed) => Object.fromEntries([...renderToStaticMarkup(React.createElement(Modal, { file: "a", changed, onAnswer: () => {} })).matchAll(/<button([^>]*)>/g)]
      .map((m) => [m[1].match(/data-testid="save-recovered-(\w+)"/)[1], { primary: m[1].includes("gs-btn--primary"), focus: m[1].includes("data-autofocus") }]));
    assert.deepEqual(buttons(true), { cancel: { primary: false, focus: false }, new: { primary: true, focus: true }, over: { primary: false, focus: false } });
    assert.deepEqual(buttons(false), { cancel: { primary: false, focus: false }, new: { primary: false, focus: false }, over: { primary: true, focus: false } });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
