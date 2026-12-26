// TASKS.csv #5545 — a failed autosave left its complete copy beside a cut autosave.json: recovery reads it, and nothing sweeps it first.
// #5546 — recovered into tabs of their own, the fields this version does not know are kept.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { rmSync, readdirSync, writeFileSync, readFileSync, utimesSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const { recoveryCopies, writeReplacing, sweepTemps } = createRequire(import.meta.url)("../electron/fileSafety.js");
const { readRecovery } = await import("../src/lib/recoveryRead.js");
const { recoveredTabs } = await import("../src/lib/recoveryRestore.js");
const { PROJECT_VERSION } = await import("../src/lib/projectFields.js");

const NAME = "autosave.geostrix.json";
const copyOf = (name) => JSON.stringify({ version: PROJECT_VERSION, project: { name }, collars: [], activeDirty: true });
function folder(files) { // [name, text, seconds]
  const dir = mkTemp(path.join(os.tmpdir(), "gs-rec-"));
  for (const [n, text, at] of files) { writeFileSync(path.join(dir, n), text); utimesSync(path.join(dir, n), at, at); }
  return dir;
}
// as main.js answers, over a folder
function desktopOn(dir, asideTo) {
  const main = path.join(dir, NAME), names = () => recoveryCopies(main);
  globalThis.window = { desktop: {
    autosaveRead: async ({ n = 0 } = {}) => {
      const all = await names(), p = all[n];
      if (!p) return { ok: false };
      return { ok: true, content: readFileSync(p, "utf8"), mtime: statSync(p).mtimeMs, ...(p.endsWith(".tmp") ? { from: path.basename(p) } : {}), more: n + 1 < all.length };
    },
    autosaveQuarantine: async (o) => { asideTo.push(o?.from || NAME); return { ok: true, unreadable: "aside" }; },
  } };
}
const offered = async (files) => {
  const dir = folder(files), aside = [];
  desktopOn(dir, aside);
  try { const r = await readRecovery(); return { name: r?.projectName, r, aside, left: readdirSync(dir).length }; }
  finally { rmSync(dir, { recursive: true, force: true }); delete globalThis.window; }
};
const TMP = `${NAME}.7.200.1.tmp`, cut = copyOf("x").slice(0, 25);

test("the newest complete copy is offered: autosave missing, cut or older", async () => {
  for (const files of [[[TMP, copyOf("B"), 200]], [[TMP, copyOf("B"), 200], [NAME, cut, 300]], [[NAME, copyOf("A"), 100], [TMP, copyOf("B"), 200]]]) {
    const got = await offered(files);
    assert.equal(got.name, "B");
    assert.equal(got.left, files.length, "nothing is removed before the answer");
  }
  assert.deepEqual((await offered([[TMP, copyOf("B"), 200], [NAME, cut, 300]])).aside, [NAME], "the cut autosave is moved aside before it is written over");
});

test("a cut temp or an older one leaves the autosave; nothing usable is set aside as before", async () => {
  assert.equal((await offered([[NAME, copyOf("A"), 100], [TMP, cut, 200]])).name, "A");
  assert.equal((await offered([[NAME, copyOf("A"), 300], [TMP, copyOf("B"), 200]])).name, "A");
  const none = await offered([[NAME, cut, 300], [TMP, cut, 200]]);
  assert.equal(none.r.unreadable, "aside");
});

test("an autosave that cannot be replaced is left whole, with the new copy beside it", async () => {
  const dir = folder([[NAME, "old", 100]]), file = path.join(dir, NAME);
  try {
    const locked = { ...(await import("node:fs/promises")), rename: async () => { throw Object.assign(new Error("locked"), { code: "EPERM" }); }, copyFile: async () => assert.fail("copied over") };
    await writeReplacing(file, "one", locked);
    await writeReplacing(file, "two", locked);
    assert.equal(readFileSync(file, "utf8"), "old");
    assert.equal(readdirSync(dir).length, 2, "one temp copy");
    assert.equal(readFileSync((await recoveryCopies(file))[0], "utf8"), "two");
    await sweepTemps(file);
    assert.deepEqual(await recoveryCopies(file), [file]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a recovered tab keeps the version, so unknown fields survive, and activeDirty is not one", () => {
  const data = { version: PROJECT_VERSION, project: { name: "A" }, futureMap: { a: 1 }, activeDirty: true, backgroundTabs: [{ name: "B", payload: { project: { name: "B" }, futureMap: 2 } }] };
  const [first, bg] = recoveredTabs(data, 0, new Map(), []);
  assert.equal(first.payload.version, PROJECT_VERSION);
  assert.equal(bg.payload.version, PROJECT_VERSION);
  assert.equal("activeDirty" in first.payload, false);
});
