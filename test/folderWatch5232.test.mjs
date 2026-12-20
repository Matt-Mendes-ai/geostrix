// TASKS.csv #5232 phase 5 — the folder watch (electron/folderWatch.js): a folder the user chose is watched for NEW survey files; a file is handed on once it has stopped changing,
// the folder is never written to, and a file that is partial, locked, too big or gone is said, not crashed on. Real temp folders, short intervals, synthetic text.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createFolderWatch, WATCH_EXT } = require("../electron/folderWatch.js");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "gs-watch-"));
const snapshot = (dir) => fs.readdirSync(dir).sort().map((n) => { const s = fs.statSync(path.join(dir, n)); return `${n}|${s.size}|${s.mtimeMs}`; }).join("\n");
const mk = (dir, extra = {}) => {
  const events = [];
  const w = createFolderWatch({ dir, pollMs: 15, stableMs: 40, onFile: (f) => events.push({ type: "file", ...f }), onState: (s) => events.push({ type: "state", ...s }), ...extra });
  return { w, events, files: () => events.filter((e) => e.type === "file"), states: () => events.filter((e) => e.type === "state") };
};
const until = async (fn, ms = 2000) => { const t0 = Date.now(); while (!fn() && Date.now() - t0 < ms) await sleep(10); return fn(); };

test("#5232 phase 5: files already in the folder when the watch starts are not handed on", async () => {
  const dir = tmp(); fs.writeFileSync(path.join(dir, "old.csv"), "hole_id,depth,dip,azimuth\nD1,0,-60,90\n");
  const { w, files } = mk(dir); await w.start(); await sleep(200);
  assert.equal(files().length, 0); w.stop();
});

test("#5232 phase 5: a new csv is handed on once, with its bytes, after it has stopped changing", async () => {
  const dir = tmp(); const { w, files } = mk(dir); await w.start();
  const text = "hole_id,depth,dip,azimuth\nD1,0,-60,90\nD1,30,-61,91\n";
  fs.writeFileSync(path.join(dir, "new.csv"), text);
  assert.ok(await until(() => files().length >= 1), "no file event");
  await sleep(150);
  assert.equal(files().length, 1);
  assert.equal(files()[0].name, "new.csv");
  assert.equal(Buffer.from(files()[0].data).toString("utf8"), text);
  w.stop();
});

test("#5232 phase 5: a file that is still growing waits; it is handed on once, whole", async () => {
  const dir = tmp(); const { w, files } = mk(dir); await w.start();
  const f = path.join(dir, "grow.csv"); fs.writeFileSync(f, "hole_id,depth,dip,azimuth\n");
  for (let i = 0; i < 4; i++) { await sleep(20); fs.appendFileSync(f, `D1,${i * 30},-60,90\n`); }
  assert.equal(files().length, 0, "handed on while growing");
  assert.ok(await until(() => files().length >= 1));
  await sleep(150);
  assert.equal(files().length, 1);
  assert.equal(Buffer.from(files()[0].data).toString("utf8").trim().split("\n").length, 5);
  w.stop();
});

test("#5232 phase 5: a file rewritten later (a rig's cumulative survey) is handed on again", async () => {
  const dir = tmp(); const { w, files } = mk(dir); await w.start();
  const f = path.join(dir, "cum.csv");
  fs.writeFileSync(f, "hole_id,depth,dip,azimuth\nD1,0,-60,90\n");
  assert.ok(await until(() => files().length >= 1)); await sleep(100);
  fs.writeFileSync(f, "hole_id,depth,dip,azimuth\nD1,0,-60,90\nD1,30,-61,91\n");
  assert.ok(await until(() => files().length >= 2));
  assert.match(Buffer.from(files()[1].data).toString("utf8"), /30,-61/);
  w.stop();
});

test("#5232 phase 5: other file types and temporary names are ignored", async () => {
  const dir = tmp(); const { w, files } = mk(dir); await w.start();
  for (const n of ["x.png", "x.csv.tmp", "~$x.csv", ".hidden.csv", "x.csv.part", "x.crdownload", "Thumbs.db"]) fs.writeFileSync(path.join(dir, n), "hole_id,depth,dip,azimuth\nD1,0,-60,90\n");
  await sleep(250); assert.equal(files().length, 0);
  assert.ok(WATCH_EXT.has(".csv") && WATCH_EXT.has(".txt") && !WATCH_EXT.has(".exe"));
  w.stop();
});

test("#5232 phase 5: the folder is never written to", async () => {
  const dir = tmp(); fs.writeFileSync(path.join(dir, "a.csv"), "x\n"); const before = snapshot(dir);
  const { w, files } = mk(dir); await w.start(); await sleep(200); w.stop();
  assert.equal(snapshot(dir), before);
  const src = fs.readFileSync(new URL("../electron/folderWatch.js", import.meta.url), "utf8");
  for (const bad of ["writeFile", "appendFile", "unlink", "rename", "rm(", "rmdir", "mkdir", "copyFile", "truncate", "createWriteStream"]) assert.ok(!src.includes(bad), `folderWatch.js mentions ${bad}`);
  void files;
});

test("#5232 phase 5: a locked file is retried, then handed on", async () => {
  const dir = tmp(); let fails = 2;
  const real = fs.promises.readFile;
  const fsx = { ...fs, promises: { ...fs.promises, readFile: async (...a) => { if (fails-- > 0) { const e = new Error("busy"); e.code = "EBUSY"; throw e; } return real(...a); } } };
  const { w, files } = mk(dir, { fs: fsx }); await w.start();
  fs.writeFileSync(path.join(dir, "busy.csv"), "hole_id,depth,dip,azimuth\nD1,0,-60,90\n");
  assert.ok(await until(() => files().length >= 1, 3000)); assert.equal(files().length, 1); w.stop();
});

test("#5232 phase 5: a file over the size cap is said, not read", async () => {
  const dir = tmp(); const { w, events } = mk(dir, { maxBytes: 100 }); await w.start();
  fs.writeFileSync(path.join(dir, "big.csv"), "a,b\n" + "1,2\n".repeat(100));
  assert.ok(await until(() => events.some((e) => e.type === "state" && e.problem === "big")));
  assert.equal(events.filter((e) => e.type === "file").length, 0); w.stop();
});

test("#5232 phase 5: a folder that goes away is said, and stop() is safe twice", async () => {
  const dir = tmp(); const { w, states } = mk(dir); await w.start();
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(await until(() => states().some((s) => s.problem === "gone")));
  w.stop(); w.stop();
});

test("#5232 phase 5: a folder that is missing at start is refused", async () => {
  const { w } = mk(path.join(os.tmpdir(), "gs-watch-no-such-folder-xyz"));
  const r = await w.start(); assert.equal(r.ok, false);
});

test("#5232 phase 5: after stop() nothing more is handed on", async () => {
  const dir = tmp(); const { w, files } = mk(dir); await w.start(); w.stop();
  fs.writeFileSync(path.join(dir, "late.csv"), "hole_id,depth,dip,azimuth\nD1,0,-60,90\n"); await sleep(250);
  assert.equal(files().length, 0);
});
