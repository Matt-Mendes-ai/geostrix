// TASKS.csv #6002 (Codex data integrity review 1) — opening a project that is already open in a tab silenced the "changed elsewhere" question: the version was noted
// as the file was READ, the tab kept its own contents, and the next save compared the other person's file with itself. The version noted is the one the tab took.
// The real store over the real handlers of electron/main.js, on real files.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { mount, wait, activeTab, collar } from "./helpers/saveHarness.mjs";
import { PROJECT_VERSION } from "../src/lib/projectFields.js";

const req = createRequire(import.meta.url), safety = req("../electron/fileSafety.js"), { createRecoveryIndex } = req("../electron/recoveryIndex.js");
const main = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const part = (from, to) => { const a = main.indexOf(from); assert.ok(a > 0, from); return main.slice(a, main.indexOf(to, a)); };
const code = part("const userChosenPaths = new Set();", "// ---------- survey folder watch") + part('ipcMain.handle("read-project-backup"', "// TASKS.csv #1487");
const dir = mkTemp(path.join(os.tmpdir(), "gs6002-")); process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
const text = (hole, more = {}) => JSON.stringify({ version: PROJECT_VERSION, project: { name: "P" }, collars: collar(hole), ...more });
const hole = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")).collars[0]?.hole_id : null);

// one running GeoStrix: the main process's part. A window is an ev.sender.id
function mainProcess(userData = dir) {
  const h = {}, state = { pick: null, launch: [] };
  const deps = { ...safety, createRecoveryIndex, fs, path, app: { getPath: () => userData }, L: (s) => s, mainWindow: null, BrowserWindow: { fromWebContents: () => ({}) }, ipcMain: { handle: (k, f) => { h[k] = f; } },
    dialog: { showOpenDialog: async () => (state.pick ? { canceled: false, filePaths: [state.pick] } : { canceled: true, filePaths: [] }) }, pickSavePath: async () => ({ canceled: false, filePath: state.saveAs }), pendingLaunchFiles: state.launch };
  const own = new Function(...Object.keys(deps), `${code}\nreturn { seenFiles, recoveryIndex, userChosenPaths };`)(...Object.values(deps));
  return { ...own, state, call: (win, name, payload) => h[name]({ sender: { id: win } }, payload) };
}
const real = { ...globalThis.window.desktop };
afterEach(() => { for (const k of Object.keys(globalThis.window.desktop)) delete globalThis.window.desktop[k]; Object.assign(globalThis.window.desktop, real); });
function connect(m, win = 1) {
  Object.assign(globalThis.window.desktop, { openFile: (o) => m.call(win, "open-file", o || {}), saveFileTo: (o) => m.call(win, "save-file-to", o), saveFile: (o) => m.call(win, "save-file", o), takeLaunchFile: () => m.call(win, "take-launch-file"),
    projectTaken: (v) => m.call(win, "project-taken", v), readProjectBackup: (o) => m.call(win, "read-project-backup", o) });
}
let n = 0;
async function start(t) {
  const f = path.join(dir, `p${++n}.geostrix.json`), m = mainProcess(); fs.writeFileSync(f, text("A")); m.state.pick = f; connect(m);
  const w = await mount(); t.after(() => w.unmount());
  return { f, m, w, open: async (pre) => { let r; await w.run(async () => { r = await w.s.openProject(pre); }, 60); return r; }, launch: async () => { const r = await globalThis.window.desktop.takeLaunchFile(); let o; await w.run(async () => { o = await w.s.openProject(r); }, 60); return o; },
    edit: () => w.run(() => w.s.setCollars([...w.s.collars, { ...collar("MINE")[0] }])),
    // Ctrl+S, answering the "changed elsewhere" question if it comes -> { asked, r }
    save: async (answer = "cancel") => { let r, asked = null, done = false; await w.run(() => { w.s.saveProject().then((x) => { r = x; done = true; }); }, 100);
      for (let i = 0; i < 200 && !done; i++) { if (w.s.saveChoice) { asked = w.s.saveChoice; await w.run(() => w.s.answerSaveChoice(answer), 60); } else await w.run(() => {}, 30); } assert.ok(done, "the save ended"); return { asked: !!asked?.changed, r }; } };
}

for (const way of ["the file picker", "double-click in Explorer"]) test(`${way}: a second Open of a project already open keeps the question, and nothing is lost`, { timeout: 60000 }, async (t) => {
  const x = await start(t), again = way === "the file picker" ? x.open : async () => { x.m.state.launch.push(x.f); return x.launch(); };
  assert.equal((await x.open()).ok, true);
  fs.writeFileSync(x.f, text("B")); // a colleague's version
  const r = await again(); assert.equal(r.alreadyOpen, true); assert.equal(x.w.s.workspaceTabs.length, 1); assert.equal(x.w.s.collars[0].hole_id, "A", "the tab keeps its own");
  await x.edit(); const s = await x.save("cancel"); assert.ok(s.asked, "asked"); assert.equal(hole(x.f), "B", "the other version is still there");
  const over = await x.save("over"); assert.ok(over.asked && over.r.ok); assert.deepEqual([hole(x.f), hole(`${x.f}.bak`)], ["A", "B"]);
});

test("the control: nothing changed on disk, or the file opened again unchanged: the save does not ask", { timeout: 60000 }, async (t) => {
  const x = await start(t); await x.open(); await x.open(); await x.edit(); const s = await x.save(); assert.deepEqual([s.asked, s.r.ok], [false, true]);
  await x.edit(); const s2 = await x.save(); assert.deepEqual([s2.asked, s2.r.ok], [false, true], "nor the save after it");
});

test("closed and opened again: the tab holds the new version, and its save goes through", { timeout: 60000 }, async (t) => {
  const x = await start(t); await x.open(); const id = x.w.s.activeTabId; fs.writeFileSync(x.f, text("B")); await x.w.run(() => x.w.s.closeWorkspaceTab(id), 80);
  const r = await x.open(); assert.ok(r.ok && !r.alreadyOpen); assert.equal(x.w.s.collars[0].hole_id, "B"); assert.equal(activeTab(x.w).filePath, x.f);
  await x.edit(); const s = await x.save(); assert.deepEqual([s.asked, s.r.ok, hole(`${x.f}.bak`)], [false, true, "B"]);
});

test("an open that is cancelled, or that fails, notes nothing", { timeout: 60000 }, async (t) => {
  const x = await start(t); await x.open();
  x.m.state.pick = null; assert.equal((await x.open()).ok, false); x.m.state.pick = x.f;
  const other = path.join(dir, "bad.geostrix.json"); fs.writeFileSync(other, "{not json"); x.m.state.pick = other; assert.equal((await x.open()).ok, false); assert.equal(x.m.seenFiles.known(`1|${path.normalize(other).toLowerCase()}`), false);
  const newer = path.join(dir, "newer.geostrix.json"), host = globalThis.__geostrixConfirm.host; fs.writeFileSync(newer, text("N", { version: PROJECT_VERSION + 5 })); x.m.state.pick = newer;
  globalThis.__geostrixConfirm.host = (q) => q.resolve(false); try { assert.equal((await x.open()).ok, false, "the newer-version question: no"); } finally { globalThis.__geostrixConfirm.host = host; }
  assert.equal(x.m.seenFiles.known(`1|${path.normalize(newer).toLowerCase()}`), false); assert.equal(x.w.s.workspaceTabs.length, 1);
  await x.edit(); assert.equal((await x.save()).asked, false);
});

test("two quick opens of one file: one tab, with the version it took", { timeout: 60000 }, async (t) => {
  const x = await start(t); let a, b;
  await x.w.run(async () => { const p = x.w.s.openProject(); await wait(5); fs.writeFileSync(x.f, text("B")); [a, b] = await Promise.all([p, x.w.s.openProject()]); }, 100);
  assert.deepEqual([a, b].map((r) => !!r.alreadyOpen).sort(), [false, true]); const took = x.w.s.collars[0].hole_id;
  await x.edit(); assert.equal((await x.save()).asked, took !== "B");
});

test("two windows: what one opens says nothing of the other's tab", { timeout: 60000 }, async (t) => {
  const x = await start(t); await x.open(); fs.writeFileSync(x.f, text("B"));
  const r = await x.m.call(2, "open-file", {}); await x.m.call(2, "project-taken", r.version); // window 2 opens it afresh
  await x.edit(); assert.ok((await x.save()).asked, "window 1 still holds A");
  assert.deepEqual(await x.m.call(2, "save-file-to", { filePath: x.f, content: text("W2"), project: true }).then((q) => [q.ok, !!q.changed]), [true, false], "window 2 read B");
});

test("a window cannot take a version another one read, nor one twice", async () => {
  const f = path.join(dir, `w${++n}.geostrix.json`), m = mainProcess(), key = (w) => `${w}|${path.normalize(f).toLowerCase()}`; fs.writeFileSync(f, text("A")); m.state.pick = f;
  const r = await m.call(1, "open-file", {}); await m.call(2, "project-taken", r.version); assert.deepEqual([m.seenFiles.known(key(1)), m.seenFiles.known(key(2))], [false, false]);
  await m.call(1, "project-taken", r.version); assert.ok(m.seenFiles.known(key(1)));
  await m.call(1, "project-taken", 999); await m.call(1, "project-taken"); // nothing to take: no error
});

test("after a restart (#5730): the restored tab keeps the version it was working on, also when the file is opened again before the save", { timeout: 60000 }, async (t) => {
  const f = path.join(dir, `r${++n}.geostrix.json`), first = mainProcess(), key = `1|${path.normalize(f).toLowerCase()}`; fs.writeFileSync(f, text("A")); first.state.pick = f;
  const r = await first.call(1, "open-file", {}); await first.call(1, "project-taken", r.version); await first.recoveryIndex.record(1);
  fs.writeFileSync(f, text("B"));
  const next = mainProcess(); await next.recoveryIndex.restore(1, JSON.stringify({ activeFilePath: f })); next.state.pick = f; assert.ok(next.seenFiles.known(key));
  await next.call(1, "open-file", {}); // already in the restored tab: never taken
  assert.equal((await next.call(1, "save-file-to", { filePath: f, content: text("MINE"), project: true })).changed, true); assert.equal(hole(f), "B");
});

test("importers use the same picker: the file they read is not a project a save compares with", async () => {
  const f = path.join(dir, "assays.csv"), m = mainProcess(); fs.writeFileSync(f, "a,b\n1,2"); m.state.pick = f;
  const r = await m.call(1, "open-file", { filters: [] }); assert.equal(r.content, "a,b\n1,2"); assert.equal(m.seenFiles.known(`1|${path.normalize(f).toLowerCase()}`), false);
});
