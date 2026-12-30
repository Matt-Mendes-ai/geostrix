// TASKS.csv #5631 (Codex recovery review R02) — a save that stopped half-way left the project cut short, and trying again copied that over the good
// .bak: the previous version was lost. The real save handlers and backup over real files, with the failures injected.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const { writeFileAtomic, backupBeforeOverwrite, withFileTurn, createSeenFiles } = createRequire(import.meta.url)("../electron/fileSafety.js");
const main = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const code = main.slice(main.indexOf("async function writeChosenFile"), main.indexOf("\n});", main.indexOf('ipcMain.handle("save-file", async')) + 4);

const A = '{"collars":[{"hole_id":"A"}]}', B = A.replace('"A"', '"B"'), C = A.replace('"A"', '"C"');
const real = fs.promises, fail = (c) => Object.assign(new Error(`${c}: injected`), { code: c });
// the target is locked against a rename, and the copy over it stops after five bytes
const cuts = { ...real, rename: async () => { throw fail("EBUSY"); }, copyFile: async (src, dst) => { await real.writeFile(dst, (await real.readFile(src)).subarray(0, 5)); throw fail("ENOSPC"); } };
const read = (f) => fs.readFileSync(f, "utf8");
const asides = (f) => fs.readdirSync(path.dirname(f)).filter((n) => n.startsWith(`${path.basename(f)}.unreadable-`)).map((n) => read(path.join(path.dirname(f), n)));
function project(t, name = "p.geostrix.json") {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5631-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = path.join(dir, name);
  fs.writeFileSync(f, A);
  return f;
}
function app(chosen) {
  const handlers = {}, state = { failing: false }, seenFiles = createSeenFiles(), seenKey = (ev, p) => p;
  const stubs = {
    ipcMain: { handle: (name, fn) => { handlers[name] = fn; } }, BrowserWindow: { fromWebContents: () => null }, mainWindow: null, L: (s) => s,
    pickSavePath: async () => ({ canceled: false, filePath: chosen }), userChosenPaths: new Set([chosen]), pathKey: (p) => p, seenFiles, seenKey,
    writeFileAtomic: (p, d, e, _f, o) => writeFileAtomic(p, d, e, state.failing ? cuts : real, o), backupBeforeOverwrite, withFileTurn, fs, path,
  };
  new Function(...Object.keys(stubs), code)(...Object.values(stubs));
  return {
    state, open: async () => seenFiles.note(chosen, chosen, fs.readFileSync(chosen)),
    save: (content, extra) => handlers["save-file-to"]({ sender: { id: 1 } }, { filePath: chosen, content, project: true, ...extra }),
    saveAs: (content) => handlers["save-file"]({ sender: { id: 1 } }, { suggestedName: "p", content, project: true }),
  };
}

test("a save cut half-way, then saved again: the .bak keeps the good version and the cut file is set aside", async (t) => {
  const f = project(t), a = app(f);
  await a.open();
  a.state.failing = true;
  const r = await a.save(B); assert.deepEqual([r.ok, r.cut, read(r.keptAt)], [false, `${f}.bak`, B]); // #6058: it could not be put back either, and says so
  assert.equal(read(f), B.slice(0, 5), "the case: the project is cut short");
  assert.equal(read(`${f}.bak`), A);
  a.state.failing = false;
  assert.deepEqual(await a.save(C), { ok: false, changed: true, filePath: f }, "it asks before writing over the cut file");
  assert.equal((await a.save(C, { overwrite: true })).ok, true);
  assert.deepEqual([read(f), read(`${f}.bak`)], [C, A]);
  assert.deepEqual(asides(f), [B.slice(0, 5)]);
});

test("failing again and again never touches the .bak; after a restart, Save As over the cut file keeps it too", async (t) => {
  const f = project(t), a = app(f);
  await a.open();
  a.state.failing = true;
  for (let i = 0; i < 3; i++) assert.equal((await a.save(B, { overwrite: true })).ok, false);
  assert.equal(read(`${f}.bak`), A);
  const next = app(f); // nothing remembered of the file
  assert.equal((await next.saveAs(C)).ok, true);
  assert.deepEqual([read(f), read(`${f}.bak`)], [C, A]);
});

test("an ordinary save takes the version before it, without reading it through", async (t) => {
  const f = project(t), a = app(f);
  await a.open();
  assert.equal((await a.save(B)).ok, true);
  assert.equal((await a.save(C)).ok, true);
  assert.deepEqual([read(f), read(`${f}.bak`)], [C, B]);
  const noRead = { ...real, readFile: async () => { throw new Error("read"); } };
  await backupBeforeOverwrite(f, { project: true, whole: true }, noRead);
  assert.equal(read(`${f}.bak`), C);
});

test("a cut project with no .bak yet is still copied; a file that cannot be read or set aside stops the write", async (t) => {
  const f = project(t);
  fs.writeFileSync(f, '{"cut');
  assert.equal(await backupBeforeOverwrite(f, { project: true }), `${f}.bak`);
  assert.equal(read(`${f}.bak`), '{"cut');
  fs.writeFileSync(`${f}.bak`, A);
  await assert.rejects(backupBeforeOverwrite(f, { project: true }, { ...real, readFile: async () => { throw fail("EIO"); } }), /EIO/);
  await assert.rejects(backupBeforeOverwrite(f, { project: true }, { ...real, copyFile: async () => { throw fail("ENOSPC"); } }), /ENOSPC/);
  assert.deepEqual([read(f), read(`${f}.bak`)], ['{"cut', A]);
});

test("a project that starts with a byte-order mark is a whole one", async (t) => {
  const f = project(t);
  fs.writeFileSync(`${f}.bak`, B);
  fs.writeFileSync(f, `﻿${A}`);
  await backupBeforeOverwrite(f, { project: true });
  assert.equal(read(`${f}.bak`), `﻿${A}`);
  assert.deepEqual(asides(f), []);
});

test("a file too large to read as text is not called cut: it is copied to the .bak as before", async (t) => {
  const f = project(t);
  const tooLong = { ...real, readFile: async () => ({ toString() { throw fail("ERR_STRING_TOO_LONG"); } }) };
  const tooLarge = { ...real, readFile: async () => { throw fail("ERR_FS_FILE_TOO_LARGE"); } };
  for (const fsp of [tooLong, tooLarge]) {
    fs.writeFileSync(f, B);
    fs.writeFileSync(`${f}.bak`, A);
    assert.equal(await backupBeforeOverwrite(f, { project: true }, fsp), `${f}.bak`);
    assert.equal(read(`${f}.bak`), B);
    assert.deepEqual(asides(f), []);
  }
});
