// TASKS.csv #4751 — an autosave write that keeps failing left a full-size temp file beside the autosave at every retry, never removed.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, rmSync, readdirSync, writeFileSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const { writeReplacing, sweepTemps } = createRequire(import.meta.url)("../electron/fileSafety.js");
const temps = (dir) => readdirSync(dir).filter((n) => n.endsWith(".tmp"));

test("a write that keeps failing leaves one temp copy, the latest; a success leaves none", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-temps-")), file = path.join(dir, "autosave.geostrix.json");
  try {
    mkdirSync(file); // a folder in the file's place: the rename fails, and the autosave is not copied over (#5545)
    for (const n of [1, 2, 3]) await writeReplacing(file, `copy ${n}`);
    assert.equal(temps(dir).length, 1);
    assert.equal(readFileSync(path.join(dir, temps(dir)[0]), "utf8"), "copy 3");
    rmSync(file, { recursive: true });
    await writeReplacing(file, "copy 4");
    assert.deepEqual(readdirSync(dir), ["autosave.geostrix.json"]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the sweep takes only this file's own temps, newest kept when asked", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-temps-")), file = path.join(dir, "autosave.geostrix.json");
  const spare = ["autosave.geostrix.json", "autosave.geostrix.json.bak", "autosave.geostrix.unreadable-2026.json", "autosave.geostrix.json.bak.1.2.3.tmp", "other.geostrix.json.1.2.tmp", "autosave.geostrix.json.notes.tmp"];
  try {
    for (const n of [...spare, "autosave.geostrix.json.9.100.tmp" /* an older version's name */, "autosave.geostrix.json.9.200.1.tmp", "autosave.geostrix.json.9.200.2.tmp"]) writeFileSync(path.join(dir, n), n);
    await sweepTemps(file, 1);
    assert.deepEqual(readdirSync(dir).sort(), [...spare, "autosave.geostrix.json.9.200.2.tmp"].sort());
    await sweepTemps(file);
    assert.deepEqual(readdirSync(dir).sort(), [...spare].sort());
    await sweepTemps(path.join(dir, "none", "x.json")); // no folder: nothing to do
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("main.js writes the autosave through it, and sweeps on a clear", () => {
  const s = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  assert.equal((s.match(/autosaveTurn\(\(\) => writeReplacing\(AUTOSAVE_PATH\(\), /g) || []).length, 2);
  assert.doesNotMatch(s, /writeFileAtomic\(AUTOSAVE_PATH/);
  assert.equal((s.match(/sweepTemps\(AUTOSAVE_PATH\(\)/g) || []).length, 1); // the clear only: at startup an unanswered copy may be a temp (#5545)
});
