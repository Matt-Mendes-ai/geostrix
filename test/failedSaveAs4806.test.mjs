// TASKS.csv #4806 (audit GS-168) — a Save As that could neither rename nor copy its finished temp file into place deleted that file for a
// project named .geox.json or .json, then said the complete copy was there. The real save-file handler, over file operations that fail.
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

function handler(chosen, copyError) {
  const handlers = {}, real = fs.promises;
  const failing = { ...real, rename: async () => { throw Object.assign(new Error("EPERM: locked"), { code: "EPERM" }); }, copyFile: async () => { throw Object.assign(new Error(copyError), { code: copyError }); } };
  const stubs = {
    ipcMain: { handle: (name, fn) => { handlers[name] = fn; } }, BrowserWindow: { fromWebContents: () => null }, mainWindow: null, L: (s) => s,
    pickSavePath: async () => ({ canceled: false, filePath: chosen }), userChosenPaths: new Set(), pathKey: (p) => path.normalize(p).toLowerCase(),
    writeFileAtomic: (p, d, e, _f, o) => writeFileAtomic(p, d, e, failing, o), backupBeforeOverwrite, withFileTurn, fs, path,
    seenFiles: { changed: async () => false, note: async () => {}, wasLeftOut: async () => false /* #6056 */ }, seenKey: () => "", // #5319
  };
  new Function(...Object.keys(stubs), code)(...Object.values(stubs));
  return (payload) => handlers["save-file"]({ sender: null }, payload);
}

for (const name of ["a.geostrix.json", "b.geox.json", "c.json", "d.geostrix"]) {
  for (const copyError of ["ENOSPC", "EPERM"]) {
    test(`${name}, the copy fails with ${copyError}: the complete temp copy is there, where the message says`, async (t) => {
      const dir = mkTemp(path.join(os.tmpdir(), "gs4806-"));
      t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
      const r = await handler(path.join(dir, name), copyError)({ suggestedName: name, content: "{\"all\":1}", project: true });
      assert.equal(r.ok, false);
      const left = fs.readdirSync(dir);
      assert.equal(left.length, 1, "one file: the temp copy");
      assert.equal(fs.readFileSync(path.join(dir, left[0]), "utf8"), "{\"all\":1}");
      assert.equal(r.keptAt, path.join(dir, left[0])); // #6058: beside the error, for the window to say
    });
  }
}
