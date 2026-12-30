import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const { writeFileAtomic, backupBeforeOverwrite, withFileTurn } = createRequire(import.meta.url)("../electron/fileSafety.js");
const main = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const code = main.slice(main.indexOf("async function writeChosenFile"), main.indexOf("\n});", main.indexOf('ipcMain.handle("save-file", async')) + 4);
const LIMIT = "const MAX_OPEN_BYTES = 512 * 1024 * 1024;";

// the real save handlers with the limit made 10 bytes (no half-gigabyte file in a test)
function handlers(chosen) {
  const out = {};
  const stubs = {
    ipcMain: { handle: (name, fn) => { out[name] = fn; } }, BrowserWindow: { fromWebContents: () => null }, mainWindow: null, L: (s) => s,
    pickSavePath: async () => ({ canceled: false, filePath: chosen }), userChosenPaths: new Set([path.normalize(chosen).toLowerCase()]), pathKey: (p) => path.normalize(p).toLowerCase(),
    writeFileAtomic, backupBeforeOverwrite, withFileTurn, fs, path,
    seenFiles: { changed: async () => false, note: async () => {}, known: () => false /* #5631 */, wasLeftOut: async () => false /* #6056 */ }, seenKey: () => "", // #5319
  };
  new Function(...Object.keys(stubs), code.replace(LIMIT, "const MAX_OPEN_BYTES = 10;"))(...Object.values(stubs));
  return out;
}
const scratch = (t) => { const dir = mkTemp(path.join(os.tmpdir(), "gs4812-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return path.join(dir, "a.geostrix.json"); };
const exact = "é".repeat(5), over = `${exact}a`; // 10 and 11 bytes; 5 and 6 characters

test("one limit for saving and for both ways of opening", () => {
  assert.ok(code.includes(LIMIT));
  assert.equal(main.split("512 * 1024 * 1024").length, 2, "written once");
  assert.ok((main.match(/> MAX_OPEN_BYTES/g) || []).length >= 3, "save, Open and a file GeoStrix was opened with");
});

for (const via of ["save-file", "save-file-to"]) {
  test(`${via}: the largest file GeoStrix opens is saved; one byte more is refused and the file stays`, async (t) => {
    const file = scratch(t);
    fs.writeFileSync(file, "old");
    const save = handlers(file)[via];
    const refused = await save({ sender: null }, { filePath: file, content: over, project: true });
    assert.deepEqual([refused.ok, refused.tooLarge], [false, true]);
    assert.match(refused.error, /was not saved/);
    assert.equal(fs.readFileSync(file, "utf8"), "old");
    assert.deepEqual(fs.readdirSync(path.dirname(file)), ["a.geostrix.json"], "no backup, no temp copy");
    assert.equal((await save({ sender: null }, { filePath: file, content: exact, project: true })).ok, true);
    assert.equal(fs.readFileSync(file, "utf8"), exact);
  });
}

test("an export has no such limit", async (t) => {
  const file = scratch(t);
  assert.equal((await handlers(file)["save-file"]({ sender: null }, { content: over })).ok, true);
});

test("the refusal is said as it is, not as a disk or antivirus problem", () => {
  assert.match(fs.readFileSync(new URL("../src/lib/SaveRecoveredText.js", import.meta.url), "utf8"), /if \(res\.tooLarge\) return askAlert\(res\.error\);/);
});
