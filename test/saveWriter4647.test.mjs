// TASKS.csv #4647 (audit GS-27) and the main-process half of #4641 (GS-21) — electron/fileSafety.js: two writes in the same millisecond
// used one temp file name, a failed copy named a 'kept' file that was not there, and two writes of one file could finish out of order.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { writeFileAtomic, withFileTurn } = createRequire(import.meta.url)("../electron/fileSafety.js");
const tmpDir = (t) => { const d = mkTemp(path.join(os.tmpdir(), "gs4647-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("two writes of one file in the same millisecond each use their own temp file", async (t) => {
  const dir = tmpDir(t), target = path.join(dir, "p.geostrix.json");
  const now = Date.now; Date.now = () => 1000; t.after(() => { Date.now = now; });
  const texts = ["a".repeat(1 << 20), "b".repeat(1 << 19)];
  const done = await Promise.allSettled(texts.map((x) => writeFileAtomic(target, x, "utf8")));
  assert.deepEqual(done.map((d) => d.status), ["fulfilled", "fulfilled"], done.map((d) => d.reason?.message).join(" "));
  assert.ok(texts.includes(fs.readFileSync(target, "utf8")), "one whole text, not a mix");
  assert.deepEqual(fs.readdirSync(dir), ["p.geostrix.json"]);
});

test("a kept copy is named only when it is there", async (t) => {
  const dir = tmpDir(t), target = path.join(dir, "p.geostrix.json"), real = fs.promises;
  const gone = { ...real, rename: async () => { throw new Error("EPERM"); }, copyFile: async (src) => { await real.unlink(src); throw Object.assign(new Error("ENOENT: temp removed"), { code: "ENOENT" }); } };
  let err = null;
  await writeFileAtomic(target, "{}", "utf8", gone).catch((e) => { err = e; });
  assert.equal(err.code, "ENOENT"); assert.equal(err.keptAt, undefined); assert.doesNotMatch(err.message, /kept at/);
});

test("writes of one file run in the order asked, whatever the case or slashes of its path", async (t) => {
  const dir = tmpDir(t), target = path.join(dir, "Sub", "p.geostrix.json"), log = [];
  fs.mkdirSync(path.dirname(target));
  const job = (name, ms, p) => withFileTurn(p, async () => { log.push(`+${name}`); await wait(ms); log.push(`-${name}`); return name; });
  const other = process.platform === "win32" ? target.replace(/\\/g, "/").toUpperCase() : target.toUpperCase();
  const r = await Promise.all([job("slow", 40, target), job("fast", 1, other)]);
  assert.deepEqual(r, ["slow", "fast"]);
  assert.deepEqual(log, ["+slow", "-slow", "+fast", "-fast"]);
});

test("a failed write does not block the next; another file does not wait", async (t) => {
  const dir = tmpDir(t), a = path.join(dir, "a.json"), b = path.join(dir, "b.json"), log = [];
  const first = withFileTurn(a, async () => { await wait(40); throw new Error("disk full"); });
  const second = withFileTurn(a, async () => { log.push("a2"); });
  const elsewhere = withFileTurn(b, async () => { log.push("b"); });
  await assert.rejects(first, /disk full/);
  await Promise.all([second, elsewhere]);
  assert.deepEqual(log, ["b", "a2"]);
});

test("the main process takes a turn for project files and the recovery copy", () => {
  const main = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "electron", "main.js"), "utf8").replace(/\r\n/g, "\n");
  const fn = main.slice(main.indexOf("async function writeChosenFile"), main.indexOf('ipcMain.handle("save-file-to"'));
  assert.match(fn, /return withFileTurn\(filePath, async \(\) => \{/);
  // the recovery copy: written, moved aside and cleared one at a time, in the order asked (a clear cannot be overtaken by an older write)
  const auto = main.slice(main.indexOf('ipcMain.handle("autosave-write-parts"'), main.indexOf("// ---------- database connector"));
  assert.equal((auto.match(/autosaveTurn\(/g) || []).length, 4, "write-parts, write, quarantine, clear");
  assert.match(main, /const autosaveTurn = \(fn\) => withFileTurn\(AUTOSAVE_PATH\(\), fn\);/);
});
