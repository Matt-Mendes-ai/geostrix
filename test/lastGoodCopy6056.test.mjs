// TASKS.csv #6056 and #6057 (Codex lifecycle review of v0.2.49) — the last good copy of a project. A file opened with a part left out, or work recovered with a part left out, could be saved over its
// original: the damaged file took the good .bak's place, and the next save removed both. The real store over the real handlers of electron/main.js, on real files in a throwaway folder.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { mount, activeTab, fake, reset, collar } from "./helpers/saveHarness.mjs";
import { emptyFields, projectJson } from "../src/lib/projectFields.js";

const req = createRequire(import.meta.url), safety = req("../electron/fileSafety.js"), { createRecoveryIndex } = req("../electron/recoveryIndex.js");
const main = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const part = (from, to) => { const a = main.indexOf(from); assert.ok(a > 0, from); return main.slice(a, main.indexOf(to, a)); };
const code = part("const userChosenPaths = new Set();", "// ---------- survey folder watch") + part("const MAX_BACKUP_BYTES", "// #914 — the window asks once it is ready");
const dir = mkTemp(path.join(os.tmpdir(), "gs6056-")); process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));

const cells = (n) => Array.from({ length: 40 }, (_, i) => ({ x: i * 10, y: n * 10, z: 0, dx: 10, dy: 10, dz: 10, value: i / 7 + n }));
const model = (name, n) => ({ id: `m${n}`, name, cells: cells(n), property: "Au", unit: "g/t", visible: true });
const project = (name, n = 3, hole = "A") => projectJson({ ...emptyFields(), project: { ...emptyFields().project, name }, collars: collar(hole), voxelModels: ["Cu", "Zn", "Au"].slice(0, n).map((m, i) => model(m, i)) });
// valid JSON with one model's column cut by four characters
const cut = (text) => { const d = JSON.parse(text), v = d.voxelModels.at(-1).compactCells.cols.value; v.b64 = v.b64.slice(0, -4); return JSON.stringify(d); };
const models = (text) => JSON.parse(text).voxelModels.length;
const whole = (text) => { const v = JSON.parse(text).voxelModels.at(-1).compactCells.cols.value; return v.b64.length % 4 === 0 && Buffer.from(v.b64, "base64").length; };

// one running GeoStrix: the main process's part. A window is an ev.sender.id
function mainProcess(userData) {
  const h = {}, state = { pick: null, saveAs: null, suggested: [] };
  const deps = { ...safety, createRecoveryIndex, fs, path, app: { getPath: () => userData }, L: (s) => s, mainWindow: null, BrowserWindow: { fromWebContents: () => ({}) }, ipcMain: { handle: (k, f) => { h[k] = f; } },
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [state.pick] }) }, pickSavePath: async (_w, o) => { state.suggested.push(o.defaultPath); return state.saveAs ? { canceled: false, filePath: state.saveAs } : { canceled: true }; } };
  new Function(...Object.keys(deps), code)(...Object.values(deps));
  return { state, call: (win, name, payload, more) => h[name]({ sender: { id: win } }, payload, more) };
}
const real = { ...globalThis.window.desktop };
beforeEach(() => { said.length = 0; });
afterEach(() => { for (const k of Object.keys(globalThis.window.desktop)) delete globalThis.window.desktop[k]; Object.assign(globalThis.window.desktop, real); });
const connect = (m, win = 1) => Object.assign(globalThis.window.desktop, { openFile: (o) => m.call(win, "open-file", o || {}), saveFileTo: (o) => m.call(win, "save-file-to", o), saveFile: (o) => m.call(win, "save-file", o), projectTaken: (v, l) => m.call(win, "project-taken", v, l), readProjectBackup: (p, kept) => m.call(win, "read-project-backup", { filePath: p, kept }) });
let n = 0;
const folder = () => { const d = path.join(dir, `f${++n}`); fs.mkdirSync(path.join(d, "userData"), { recursive: true }); return d; };
// everything in the folder, by name -> how many models it holds
const holds = (d) => Object.fromEntries(fs.readdirSync(d).filter((f) => f !== "userData").map((f) => [f, models(fs.readFileSync(path.join(d, f), "utf8"))]));
const texts = (d) => fs.readdirSync(d).filter((f) => f !== "userData").map((f) => fs.readFileSync(path.join(d, f), "utf8"));
const open = async (w, f, m) => { m.state.pick = f; let r; await w.run(async () => { r = await w.s.openProject(); }, 80); return r; };
const edit = (w) => w.run(() => w.s.setCollars([...w.s.collars, { ...collar(`E${++n}`)[0] }]));
const said = []; globalThis.window.dispatchEvent = (e) => { if (e?.detail?.message) said.push(e.detail.message); return true; };
// the file the last "Original kept" names (it is looked at first, so the message can follow the save) -> its text
const told = async (w) => { for (let i = 0; i < 100 && !said.length; i++) await w.run(() => {}, 30); assert.equal(said.length, 1, "said once"); const where = said.pop().replace(/^Original kept: /, ""); assert.match(where, /\.json$/, "a name Open shows"); return fs.readFileSync(where, "utf8"); };
const save = async (w, o, answer = "over") => { let r, asked = null, done = false; await w.run(() => { w.s.saveProject(o).then((x) => { r = x; done = true; }); }, 100);
  for (let i = 0; i < 200 && !done; i++) { if (w.s.saveChoice) { asked = w.s.saveChoice; await w.run(() => w.s.answerSaveChoice(answer), 60); } else await w.run(() => {}, 30); } assert.ok(done, "the save ended"); return { r, asked }; };

for (const name of ["P.geostrix.json", "P.geox.json", "P.json"]) test(`#6056 ${name}, one model cut: a new name is suggested; the original chosen all the same, the good .bak and the damaged file stay through ten saves and a reopening`, { timeout: 120000 }, async (t) => {
  const d = folder(), f = path.join(d, name), good = project("P"), damaged = cut(good), m = mainProcess(path.join(d, "userData")); fs.writeFileSync(f, damaged); fs.writeFileSync(`${f}.bak`, good); connect(m);
  const w = await mount(); t.after(() => w.unmount());
  const r = await open(w, f, m); assert.equal(r.ok, true); assert.equal(r.dropped.length, 1); assert.equal(w.s.voxelModels.length, 2); assert.equal(activeTab(w).filePath, null);
  await edit(w); assert.equal((await save(w)).r.ok, false, "cancelled"); assert.deepEqual(m.state.suggested, ["P (2).geostrix.json"]);
  m.state.saveAs = f; assert.equal((await save(w)).r.ok, true);
  const kept = () => { const all = texts(d); assert.ok(all.includes(good), "the good copy, byte for byte"); assert.ok(all.includes(damaged), "the damaged file, byte for byte"); };
  kept(); assert.equal(models(fs.readFileSync(f, "utf8")), 2); assert.equal(await told(w), good, "the window says where the good one is");
  for (let i = 0; i < 9; i++) { await edit(w); assert.equal((await save(w)).r.ok, true); kept(); }
  assert.equal(models(fs.readFileSync(`${f}.bak`, "utf8")), 2, "the .bak goes on as before"); assert.equal(fs.readdirSync(d).length, 5, "two copies, not two for each save");
  // closed and opened again, in a GeoStrix started again
  const m2 = mainProcess(path.join(d, "userData")); connect(m2); const w2 = await mount(); t.after(() => w2.unmount());
  assert.equal((await open(w2, f, m2)).dropped.length, 0); for (let i = 0; i < 3; i++) { await edit(w2); assert.equal((await save(w2)).r.ok, true); kept(); }
});

test("#6056 the reduced project saved under the new name first, then over the original, also after a restart", { timeout: 60000 }, async (t) => {
  for (const restart of [false, true]) {
    const d = folder(), f = path.join(d, "P.geostrix.json"), f2 = path.join(d, "P (2).geostrix.json"), good = project("P"), damaged = cut(good); let m = mainProcess(path.join(d, "userData")); fs.writeFileSync(f, damaged); fs.writeFileSync(`${f}.bak`, good); connect(m);
    let w = await mount(); t.after(() => w.unmount()); await open(w, f, m); m.state.saveAs = f2; assert.equal((await save(w)).r.ok, true); assert.deepEqual([fs.readFileSync(f, "utf8"), fs.readFileSync(`${f}.bak`, "utf8")], [damaged, good], "nothing touched");
    if (restart) { m = mainProcess(path.join(d, "userData")); connect(m); w = await mount(); await open(w, f2, m); }
    m.state.saveAs = f; for (const o of [{ saveAs: true }, {}, {}]) { await edit(w); assert.equal((await save(w, o)).r.ok, true); }
    const all = texts(d); assert.ok(all.includes(good) && all.includes(damaged), `restart ${restart}: ${JSON.stringify(holds(d))}`);
  }
});

test("#6056 two windows: another window's project saved over the damaged file keeps both too; no .bak there: the damaged file alone is kept", { timeout: 60000 }, async (t) => {
  const d = folder(), f = path.join(d, "P.geostrix.json"), good = project("P"), damaged = cut(good), m = mainProcess(path.join(d, "userData")); fs.writeFileSync(f, good); connect(m, 2);
  const w2 = await mount(); t.after(() => w2.unmount()); await open(w2, f, m); await edit(w2); // window 2 has it from before the damage
  fs.writeFileSync(f, damaged); connect(m, 1); const w1 = await mount(); t.after(() => w1.unmount()); assert.equal((await open(w1, f, m)).dropped.length, 1);
  connect(m, 2); const s = await save(w2, {}, "over"); assert.ok(s.asked?.changed && s.r.ok); await edit(w2); assert.ok((await save(w2)).r.ok); assert.ok(texts(d).includes(damaged)); assert.equal(await told(w2), damaged, "no good one: the damaged file, as before"); assert.equal(models(fs.readFileSync(f, "utf8")), 3);
});

test("#6056 the control: a whole project saved over itself, or over another one, leaves one .bak and nothing else", { timeout: 60000 }, async (t) => {
  const d = folder(), f = path.join(d, "P.geostrix.json"), g = path.join(d, "Q.geostrix.json"), m = mainProcess(path.join(d, "userData")); fs.writeFileSync(f, project("P")); fs.writeFileSync(g, project("Q", 1)); connect(m);
  const w = await mount(); t.after(() => w.unmount()); assert.equal((await open(w, f, m)).dropped.length, 0); await edit(w); assert.ok((await save(w)).r.ok); m.state.saveAs = g; assert.ok((await save(w, { saveAs: true })).r.ok); assert.equal(m.state.suggested[0], "P.geostrix.json");
  assert.deepEqual(holds(d), { "P.geostrix.json": 3, "P.geostrix.json.bak": 3, "Q.geostrix.json": 3, "Q.geostrix.json.bak": 1 });
});

// ---- #6057
const offered = async (w) => { let r; await w.run(async () => { r = await w.s.checkAutosave(); }, 300); return r; };
const copy = (d, { bad }) => { const a = project("A"), b = project("B", 2, "B"), A = JSON.parse(bad === "shown" ? cut(a) : a), B = JSON.parse(bad === "background" ? cut(b) : b), fa = path.join(d, "A.geostrix.json"), fb = path.join(d, "B.geostrix.json"); fs.writeFileSync(fa, a); fs.writeFileSync(fb, b);
  return { a, b, fa, fb, text: JSON.stringify({ ...A, activeDirty: false, activeFilePath: fa, autosavedAt: Date.now() + 5000, backgroundTabs: [{ name: "B", filePath: fb, payload: B }] }) }; };
for (const bad of ["shown", "background"]) for (const way of ["into the open tab", "as new tabs"]) test(`#6057 a recovery with the ${bad} tab damaged, ${way}: that tab alone is unsaved and asks for a new file; its original stays`, { timeout: 60000 }, async (t) => {
  reset(); const d = folder(), c = copy(d, { bad }), m = mainProcess(path.join(d, "userData")); connect(m); fake.autosave = c.text;
  let w = await mount(); t.after(() => w.unmount()); const rec = await offered(w), file = bad === "shown" ? c.fa : c.fb, other = bad === "shown" ? c.fb : c.fa;
  assert.ok(rec.note.includes(file), `the original's place is in the text: ${rec.note}`); assert.ok(!rec.note.includes(other), rec.note);
  if (way === "as new tabs") await edit(w);
  await w.run(() => w.s.restoreAutosave(rec.data), 300);
  const tabs = w.s.workspaceTabs.slice(way === "as new tabs" ? 1 : 0), [A, B] = tabs, dirty = (x) => (x.id === w.s.activeTabId ? w.s.activeTabDirty : x.dirty); assert.equal(tabs.length, 2);
  assert.deepEqual([A, B].map((x) => x.filePath || null), bad === "shown" ? [null, c.fb] : [c.fa, null]); assert.deepEqual([dirty(A), dirty(B)], bad === "shown" ? [true, true] : [false, true]);
  // written to the next recovery copy and read back: still so
  await w.tick(300); const again = JSON.parse(fake.autosave); assert.ok(JSON.stringify(again).includes(JSON.stringify(file)), "the next copy knows it too");
  const w2 = await mount(); t.after(() => w2.unmount()); const rec2 = await offered(w2); assert.equal(rec2.damaged, undefined); await w2.run(() => w2.s.restoreAutosave(rec2.data), 300);
  // its first save asks where, with a new name; the original chosen all the same is kept
  const name = bad === "shown" ? "A" : "B", mine = w2.s.workspaceTabs.find((x) => x.reducedFrom === file); assert.ok(mine && !mine.filePath, JSON.stringify(w2.s.workspaceTabs));
  if (mine.id !== w2.s.activeTabId) await w2.run(() => w2.s.switchToTab(mine.id), 300);
  const s = await save(w2); assert.equal(s.asked, null); assert.equal(s.r.ok, false); assert.match(m.state.suggested.join(), new RegExp(`^(${name} \\(2\\)|Recovered ${name})\\.geostrix\\.json$`), "a name of its own");
  m.state.saveAs = file; for (let i = 0; i < 3; i++) { await edit(w2); const x = await save(w2); assert.ok(x.r.ok, JSON.stringify(x)); }
  await edit(w2); await w2.tick(300); const w3 = await mount(); t.after(() => w3.unmount()); await w3.run(async () => { const x = await w3.s.checkAutosave(); w3.s.restoreAutosave(x.data); }, 500); // saved since: the next recovery gives it its file back
  assert.equal(w3.s.workspaceTabs.find((x) => x.reducedFrom === file)?.filePath, file);
  assert.ok(texts(d).includes(bad === "shown" ? c.a : c.b), `the good original, byte for byte: ${JSON.stringify(holds(d))}`);
});
test("#6056 a changed copy (Work on the mine grid) of a project recovered with parts left out, saved over the good original: that one is kept", async (t) => {
  reset(); const d = folder(), c = copy(d, { bad: "shown" }), m = mainProcess(path.join(d, "userData")); connect(m); fake.autosave = c.text;
  const w = await mount(); t.after(() => w.unmount()); const rec = await offered(w); await w.run(() => w.s.restoreAutosave(rec.data), 300); m.state.saveAs = c.fa;
  let r; await w.run(async () => { r = await w.s.saveCopy(async () => ({ fields: {}, name: "A grid" })); }, 500); assert.ok(r.ok, JSON.stringify(r)); await edit(w); await save(w);
  assert.ok(texts(d).includes(c.a), JSON.stringify(holds(d)));
});

// ---- what "Original kept" names
const bads = { "damaged the same way": (g) => cut(g), "cut short": (g) => g.slice(0, 900), "no project": () => '{"name":"x"}', "whole, but from before the damaged model was made": () => project("P", 2), "from a newer GeoStrix": (g) => JSON.stringify({ ...JSON.parse(g), version: 9999 }) };
for (const [how, make] of Object.entries(bads)) test(`#6056 the .bak is ${how}: the damaged file is named, as before, and both are kept`, { timeout: 60000 }, async (t) => {
  said.length = 0; const d = folder(), f = path.join(d, "P.geostrix.json"), good = project("P"), damaged = cut(good), bak = make(good), m = mainProcess(path.join(d, "userData")); fs.writeFileSync(f, damaged); fs.writeFileSync(`${f}.bak`, bak); connect(m);
  const w = await mount(); t.after(() => w.unmount()); await open(w, f, m); m.state.saveAs = f; assert.ok((await save(w)).r.ok); assert.equal(await told(w), damaged); const all = fs.readdirSync(d).filter((x) => x !== "userData").map((x) => fs.readFileSync(path.join(d, x), "utf8")); assert.ok(all.includes(bak) && all.includes(damaged));
});
test("#6056 the damaged file is cut short as text, and another project is saved over it by a recovery that came from it: the good .bak is named", { timeout: 60000 }, async (t) => {
  said.length = 0; reset(); const d = folder(), c = copy(d, { bad: "shown" }), m = mainProcess(path.join(d, "userData")), good = project("A"); connect(m); fake.autosave = c.text; fs.writeFileSync(c.fa, good.slice(0, 900)); fs.writeFileSync(`${c.fa}.bak`, good);
  const w = await mount(); t.after(() => w.unmount()); const rec = await offered(w); await w.run(() => w.s.restoreAutosave(rec.data), 300); m.state.saveAs = c.fa; assert.ok((await save(w)).r.ok); assert.equal(await told(w), good);
});
test("#6057 a partial recovery saved over its original: a whole original is named, not the older .bak; a damaged original: its good .bak", { timeout: 60000 }, async (t) => {
  for (const hurt of [false, true]) {
    said.length = 0; reset(); const d = folder(), c = copy(d, { bad: "shown" }), m = mainProcess(path.join(d, "userData")), older = project("A", 3, "OLD"); connect(m); fake.autosave = c.text; if (hurt) fs.writeFileSync(c.fa, cut(c.a)); fs.writeFileSync(`${c.fa}.bak`, older);
    const w = await mount(); t.after(() => w.unmount()); const rec = await offered(w); await w.run(() => w.s.restoreAutosave(rec.data), 300); m.state.saveAs = c.fa; assert.ok((await save(w)).r.ok); assert.equal(await told(w), hurt ? older : c.a, `original damaged: ${hurt}`);
  }
});
test("#6056 Work on the mine grid, a damaged project's copy saved over the original: its good .bak is named", { timeout: 60000 }, async (t) => {
  said.length = 0; const d = folder(), f = path.join(d, "P.geostrix.json"), good = project("P"), damaged = cut(good), m = mainProcess(path.join(d, "userData")); fs.writeFileSync(f, damaged); fs.writeFileSync(`${f}.bak`, good); connect(m);
  const w = await mount(); t.after(() => w.unmount()); await open(w, f, m); m.state.saveAs = f; let r; await w.run(async () => { r = await w.s.saveCopy(async () => ({ fields: {}, name: "P grid" })); }, 500); assert.ok(r.ok, JSON.stringify(r)); assert.equal(await told(w), good);
});
test("#6056 the main process reads a kept copy only when it made it, and none over 128 MB", async () => {
  const d = folder(), m = mainProcess(path.join(d, "userData")), f = path.join(d, "secret.json"); fs.writeFileSync(f, "{}"); assert.deepEqual(await m.call(1, "read-project-backup", { filePath: f, kept: true }), { ok: false }); assert.match(main, /size > MAX_BACKUP_BYTES\) return \{ ok: false \}/);
});
