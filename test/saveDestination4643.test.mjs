// TASKS.csv #4643 / #4644 (audit GS-23, GS-24) — Save As onto a file another tab holds wrote over that project; a project named .geox.json
// or .json had no .bak, and a backup that failed was passed over and the file written anyway.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { mount, fake, reset, answer, collar, activeTab, tabOf } from "./helpers/saveHarness.mjs";

import { saveFailed } from "../src/lib/SaveRecoveredText.js";

const { backupBeforeOverwrite } = createRequire(import.meta.url)("../electron/fileSafety.js");
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const tmpDir = (t) => { const d = mkTemp(path.join(os.tmpdir(), "gs4643-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test("a project save says it is one and which files the other tabs hold; a refused path changes nothing", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    const a = m.s.activeTabId;
    let p = await m.save();
    assert.equal(fake.pending[0].project, true); assert.deepEqual(fake.pending[0].avoid, []);
    await answer(m, { filePath: "C:/p/A.geostrix.json" }); await p.done;
    await m.run(() => m.s.newWorkspaceTab());
    await m.run(() => m.s.setCollars(collar("B")));
    p = await m.save();
    assert.deepEqual(fake.pending[0].avoid, ["C:/p/A.geostrix.json"]);
    // the main process found the chosen file in that list and wrote nothing
    await m.run(() => fake.pending.shift().resolve({ ok: false, inUse: true, filePath: "C:\\p\\a.geostrix.json" }), 80);
    const refused = await p.done;
    assert.equal(refused.inUse, true);
    const said = [], host = globalThis.__geostrixConfirm.host;
    globalThis.__geostrixConfirm.host = (req) => { said.push(req.message); req.resolve(true); };
    let again = 0;
    await saveFailed(refused); await saveFailed({ backupFailed: true, filePath: "C:/p/x.geostrix.json", error: "ENOSPC" }, () => again++);
    globalThis.__geostrixConfirm.host = host;
    assert.match(said[0], /^a\.geostrix\.json is open in another tab/); assert.match(said[1], /^No backup of x\.geostrix\.json[\s\S]*ENOSPC/); assert.equal(again, 1, "yes runs Save As");
    assert.deepEqual([m.s.activeTabDirty, activeTab(m).filePath, m.s.project.name], [true, undefined, "Untitled project"]);
    assert.equal(tabOf(m, a).filePath, "C:/p/A.geostrix.json"); assert.equal(fake.clears, 1, "only A's own save");
    // the next save to its own file: marked as a project too
    p = await m.save(); await answer(m, { filePath: "C:/p/B.geostrix.json" }); await p.done;
    await m.run(() => m.s.setCollars(collar("B2")));
    p = await m.save();
    assert.deepEqual([fake.pending[0].via, fake.pending[0].project], ["saveFileTo", true]);
    await answer(m); await p.done;
  } finally { await m.unmount(); }
});

test("a project write keeps a .bak whatever the file is called; an export is left alone", async (t) => {
  const dir = tmpDir(t);
  for (const name of ["old.geox.json", "plain.json", "new.geostrix.json"]) {
    const f = path.join(dir, name);
    assert.equal(await backupBeforeOverwrite(f, { project: true }), null, "nothing there yet");
    fs.writeFileSync(f, "v1");
    assert.equal(await backupBeforeOverwrite(f, { project: true }), `${f}.bak`);
    assert.equal(fs.readFileSync(`${f}.bak`, "utf8"), "v1");
  }
  const exp = path.join(dir, "export.json");
  fs.writeFileSync(exp, "{}");
  assert.equal(await backupBeforeOverwrite(exp), null);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith(".tmp") || f === "export.json.bak"), []);
});

test("a backup that cannot be made throws, and the previous .bak stays whole", async (t) => {
  const dir = tmpDir(t), f = path.join(dir, "p.geostrix.json"), real = fs.promises;
  fs.writeFileSync(f, '"v2"'); fs.writeFileSync(`${f}.bak`, "v1");
  const full = { ...real, copyFile: async (src, dst) => { await real.writeFile(dst, "v"); throw Object.assign(new Error("ENOSPC: no space left"), { code: "ENOSPC" }); } };
  await assert.rejects(backupBeforeOverwrite(f, { project: true }, full), /ENOSPC/);
  assert.equal(fs.readFileSync(`${f}.bak`, "utf8"), "v1");
  const denied = { ...real, stat: async () => { throw Object.assign(new Error("EACCES: denied"), { code: "EACCES" }); } };
  await assert.rejects(backupBeforeOverwrite(f, { project: true }, denied), /EACCES/, "not being able to look is not 'no file'");
  assert.deepEqual(fs.readdirSync(dir).sort(), ["p.geostrix.json", "p.geostrix.json.bak"]);
});

test("the main process refuses a path another tab holds before writing, and writes nothing when a project's backup fails", () => {
  const main = read("electron/main.js");
  const save = main.slice(main.indexOf('ipcMain.handle("save-file", async'), main.indexOf("// ---------- ", main.indexOf('ipcMain.handle("save-file", async')));
  assert.match(save, /if \(avoid\?\.some\(\(p\) => pathKey\(p\) === pathKey\(filePath\)\)\) return \{ ok: false, inUse: true, filePath \};/);
  assert.ok(save.indexOf("inUse") < save.indexOf("userChosenPaths.add") && save.indexOf("inUse") < save.indexOf("writeChosenFile("), "before the path is allowed or written");
  const fn = main.slice(main.indexOf("async function writeChosenFile"), main.indexOf('ipcMain.handle("save-file-to"'));
  assert.match(fn, /backupBeforeOverwrite\(filePath, \{ project.*\}\); \} catch \(err\) \{ throw Object\.assign\(err, \{ backupFailed: true \}\); \}/);
  assert.equal((main.match(/backupFailed: true, filePath, error: /g) || []).length, 2, "both save handlers report it");
  assert.match(save, /const isProject = !!project \|\| /, "a locked project of any name keeps its complete copy");
});

test("the app and the error screen hand a refused save to the same words", () => {
  assert.match(read("src/App.jsx"), /res\.error \|\| res\.inUse\) \(await saveLazy\(\)\)\.saveFailed\(res, \(\) => doSave\(\{ saveAs: true \}\)\);/);
  assert.match(read("src/components/ErrorBoundary.jsx"), /r\?\.inUse \|\| r\?\.keptAt\) \(await saveLazy\(\)\)\.saveFailed\(r\)/);
});
