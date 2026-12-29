// TASKS.csv #6003 (Codex data integrity review 2) — a save checked the file, backed it up, then wrote and flushed the whole new text before replacing it: what another program (a sync client,
// another GeoStrix) wrote in that time was in neither file. The new text is staged first, the check and the backup come last. The real handlers over real files; the other program
// writes at one chosen step.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const safety = createRequire(import.meta.url)("../electron/fileSafety.js");
const main = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const code = main.slice(main.indexOf("async function writeChosenFile"), main.indexOf("\n});", main.indexOf('ipcMain.handle("save-file", async')) + 4);
const dir = mkTemp(path.join(os.tmpdir(), "gs6003-")); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const real = fs.promises, text = (who) => JSON.stringify({ collars: [{ hole_id: who }] }), read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")).collars[0].hole_id : null);
const base = (p) => path.basename(String(p));
let n = 0;
// hook(step, count): called before a step on the disk; the steps: stage, flush, copy-to-bak, bak, replace, copy-over
function app(hook = async () => {}) {
  const f = path.join(dir, `p${++n}.geostrix.json`), steps = [], count = {};
  fs.writeFileSync(f, text("A")); const before = new Date(Date.now() - 600000); fs.utimesSync(f, before, before); // saved a while ago: two writes in one tick of Windows' clock (up to 16 ms) carry one time
  const at = async (s) => { steps.push(s); count[s] = (count[s] || 0) + 1; await hook(s, count[s], f); };
  const fsp = { ...real,
    writeFile: async (p, ...a) => { if (/\.tmp$/.test(p)) await at("stage"); return real.writeFile(p, ...a); }, open: async (...a) => { await at("flush"); return real.open(...a); },
    copyFile: async (a, b) => { await at(base(b).includes(".bak") ? "copy-to-bak" : base(b).includes(".unreadable-") ? "aside" : "copy-over"); return real.copyFile(a, b); },
    rename: async (a, b) => { await at(b.endsWith(".bak") ? "bak" : "replace"); return real.rename(a, b); } };
  const h = {}, seenFiles = safety.createSeenFiles(), keep = new Set([f]);
  const deps = { ...safety, fs: { ...fs, promises: fsp }, path, seenFiles, seenKey: () => f, pathKey: (p) => p, userChosenPaths: keep, BrowserWindow: { fromWebContents: () => null }, mainWindow: null, L: (s) => s, ipcMain: { handle: (k, v) => { h[k] = v; } }, pickSavePath: async () => ({ canceled: false, filePath: f }),
    writeFileAtomic: (p, d, e, _f, o) => safety.writeFileAtomic(p, d, e, fsp, o), backupBeforeOverwrite: (p, o) => safety.backupBeforeOverwrite(p, o, fsp) };
  new Function(...Object.keys(deps), code)(...Object.values(deps));
  return { f, steps, count, seenFiles, open: () => seenFiles.take(seenFiles.hold(f, f, fs.readFileSync(f), fs.statSync(f)), ""), save: (who, more) => h["save-file-to"]({ sender: { id: 1 } }, { filePath: f, content: text(who), project: true, ...more }), saveAs: (who) => h["save-file"]({ sender: { id: 1 } }, { content: text(who), project: true }),
    left: () => fs.readdirSync(dir).filter((x) => x.startsWith(base(f)) && /\.tmp$|unreadable/.test(x)) };
}
const other = (step, who = "B", nth = 1) => async (s, k, f) => { if (s === step && k === nth) fs.writeFileSync(f, text(who)); };
const locked = (hook = async () => {}) => async (s, k, f) => { await hook(s, k, f); if (s === "replace") throw Object.assign(new Error("EBUSY"), { code: "EBUSY" }); };

test("the control: the new text is on the disk before anything is checked, and the backup is the last step before the replacement", async () => {
  const a = app(); await a.open(); fs.writeFileSync(`${a.f}.bak`, text("older"));
  assert.equal((await a.save("MINE")).ok, true); assert.deepEqual(a.steps, ["stage", "flush", "copy-to-bak", "bak", "replace"]); assert.deepEqual([read(a.f), read(`${a.f}.bak`), a.left()], ["MINE", "A", []]);
  assert.equal((await a.save("MINE2")).ok, true, "and its own write is not taken for another's"); assert.deepEqual([read(a.f), read(`${a.f}.bak`)], ["MINE2", "MINE"]);
});

for (const step of ["stage", "flush", "copy-to-bak", "bak"]) test(`another program writes at "${step}": the question comes, its version stays, no temp file is left`, async () => {
  const a = app(other(step)); await a.open(); fs.writeFileSync(`${a.f}.bak`, text("older"));
  const r = await a.save("MINE"); assert.deepEqual([r.ok, r.changed], [false, true]); assert.equal(read(a.f), "B"); assert.deepEqual(a.left(), []);
  assert.equal(read(`${a.f}.bak`), step === "bak" ? "A" : "older", "the backup holds a whole version, never a mix");
  const over = await a.save("MINE", { overwrite: true }); assert.equal(over.ok, true); assert.deepEqual([read(a.f), read(`${a.f}.bak`)], ["MINE", "B"], "Overwrite: the other version is the backup");
});

test("the same bytes with a new time (a sync client) are no change", async () => {
  const a = app(other("copy-to-bak", "A")); await a.open(); assert.equal((await a.save("MINE")).ok, true); assert.deepEqual([read(a.f), read(`${a.f}.bak`), a.left()], ["MINE", "A", []]);
});

test("the file is locked, so the new text is copied over it: checked again just before that", async () => {
  const quiet = app(locked()); await quiet.open(); assert.equal((await quiet.save("MINE")).ok, true); assert.deepEqual([read(quiet.f), read(`${quiet.f}.bak`), quiet.count["copy-to-bak"]], ["MINE", "A", 1], "nothing changed: one backup");
  const a = app(locked(other("replace"))); await a.open(); const r = await a.save("MINE"); assert.deepEqual([r.ok, r.changed], [false, true]); assert.deepEqual([read(a.f), read(`${a.f}.bak`), a.left()], ["B", "A", []]);
});

test("saves that ask no question (Overwrite, Save As over a file) keep what another program wrote meanwhile as the backup", async () => {
  for (const step of ["stage", "flush", "copy-to-bak", "bak"]) for (const how of ["overwrite", "saveAs"]) {
    const a = app(other(step, "C")); fs.writeFileSync(`${a.f}.bak`, text("older"));
    const r = how === "overwrite" ? await a.save("MINE", { overwrite: true }) : await a.saveAs("MINE"); assert.equal(r.ok, true, `${step} ${how}`); assert.deepEqual([read(a.f), read(`${a.f}.bak`), a.left()], ["MINE", "C", []], `${step} ${how}`);
  }
  const a = app(locked(other("replace", "C"))); assert.equal((await a.save("MINE", { overwrite: true })).ok, true); assert.deepEqual([read(a.f), read(`${a.f}.bak`)], ["MINE", "C"], "before the copy over it too");
});

test("the same bytes, touched again and again: the save ends without a question", async () => {
  let k = 0; const a = app(async (s, _c, f) => { if (s === "copy-to-bak") { const at = new Date(Date.now() - 500000 + ++k * 1000); fs.utimesSync(f, at, at); } }); await a.open();
  assert.equal((await a.save("MINE")).ok, true); assert.deepEqual([read(a.f), read(`${a.f}.bak`), a.left()], ["MINE", "A", []]); assert.ok(k <= 6);
});

test("a file that keeps changing: the save ends, with the question", async () => {
  let k = 0; const a = app(async (s, _c, f) => { if (s === "copy-to-bak" || s === "bak") fs.writeFileSync(f, text(`B${++k}`)); }); await a.open();
  assert.equal((await a.save("MINE")).changed, true); assert.match(read(a.f), /^B/); assert.deepEqual(a.left(), []);
  let q = 0; const o = app(async (s, _c, f) => { if (s === "copy-to-bak") fs.writeFileSync(f, text(`B${++q}`)); }); assert.equal((await o.save("MINE", { overwrite: true })).ok, true); assert.equal(read(o.f), "MINE"); assert.match(read(`${o.f}.bak`), /^B/);
});

test("deleted meanwhile: written again; made anew by another program: the question", async () => {
  const a = app(async (s, k, f) => { if (s === "flush") fs.unlinkSync(f); }); await a.open(); assert.equal((await a.save("MINE")).ok, true); assert.equal(read(a.f), "MINE");
  const b = app(async (s, k, f) => { if (s === "stage") fs.unlinkSync(f); if (s === "flush") fs.writeFileSync(f, text("B")); }); await b.open(); assert.equal((await b.save("MINE")).changed, true); assert.equal(read(b.f), "B");
});

test("a failure at each step leaves the project and its backup as they were (#4644, #469, #5328)", async () => {
  for (const [step, code] of [["stage", "ENOSPC"], ["flush", "ENOSPC"], ["copy-to-bak", "ENOSPC"]]) {
    const a = app(async (s) => { if (s === step) throw Object.assign(new Error(`${code}: injected`), { code }); }); await a.open(); fs.writeFileSync(`${a.f}.bak`, text("older"));
    const r = await a.save("MINE").catch((e) => e); assert.equal(!!r.backupFailed, step === "copy-to-bak", step); assert.notEqual(r.ok, true); assert.deepEqual([read(a.f), read(`${a.f}.bak`), a.left()], ["A", "older", []], step);
  }
});
