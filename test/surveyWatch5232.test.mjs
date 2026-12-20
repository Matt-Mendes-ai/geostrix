// TASKS.csv #5232 phase 5 — the renderer side of the folder watch (lib/surveyWatch.js): a watched file becomes a drop on the 3D view (the survey import's own path), the folder is
// remembered per project name on this computer, and nothing of it is in the startup bundle. The main-process side is test/folderWatch5232.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const dropped = [];
globalThis.window = globalThis;
globalThis.DataTransfer = class { constructor() { this.files = []; this.items = { add: (f) => this.files.push(f) }; } };
globalThis.DragEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
let body = { dispatchEvent: (e) => { dropped.push(e); return true; } };
globalThis.document = { querySelector: (sel) => (sel === ".ge-body canvas" && body ? { closest: (c) => (c === ".ge-body" ? body : null) } : null) };
const W = await import("../src/lib/surveyWatch.js");

test("#5232 phase 5: a watched file is dropped on the 3D view as a csv, and its name is marked for the queue's own path", () => {
  const ok = W.dropOnView("dh.csv", new TextEncoder().encode("hole_id,depth,dip,azimuth\nD1,0,-60,90\n"), 1234);
  assert.equal(ok, true);
  assert.equal(dropped.length, 1);
  assert.equal(dropped[0].type, "drop");
  assert.equal(dropped[0].bubbles, true);
  const f = dropped[0].dataTransfer.files[0];
  assert.equal(f.name, "dh.csv");
  assert.equal(f.lastModified, 1234);
  assert.ok(window.gsWatched.has("dh.csv"));
});

test("#5232 phase 5: with no 3D view open the file is not lost silently", () => {
  const saved = body; body = null;
  assert.equal(W.dropOnView("x.csv", new Uint8Array(1), 1), false);
  body = saved;
});

test("#5232 phase 5: the folder is remembered per project name, and forgotten", () => {
  assert.equal(W.remembered("Alpha"), "");
  W.remember("Alpha", "C:\\rig\\surveys"); W.remember("Beta", "D:\\other");
  assert.equal(W.remembered("Alpha"), "C:\\rig\\surveys");
  assert.equal(W.remembered("Beta"), "D:\\other");
  W.remember("Alpha", "");
  assert.equal(W.remembered("Alpha"), "");
  assert.equal(W.remembered("Beta"), "D:\\other");
});

test("#5232 phase 5: the control is absent outside Electron", () => { assert.equal(W.available(), false); });

test("#5232 phase 5: startup holds only a lazy import of the control; the drop path takes a marked single file", () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  const tgt = read("../src/components/PlannedHoleTargeting.jsx");
  assert.ok(/React\.lazy\(\(\) => import\("\.\/PlannedHoleSurveyWatch\.jsx"\)\)/.test(tgt));
  assert.ok(!/^import .*(PlannedHoleSurveyWatch|surveyWatch)/m.test(tgt), "a static import would put the watch in the startup bundle");
  const pipe = read("../src/modules/viewer/importPipelineImpl.js");
  assert.ok(/files\.length === 1 && !window\.gsWatched\?\.delete\(files\[0\]\.name\)/.test(pipe));
  const main = read("../electron/main.js"), pre = read("../electron/preload.js");
  for (const ch of ["watch-choose", "watch-resume", "watch-stop"]) { assert.ok(main.includes(`ipcMain.handle("${ch}"`), ch); assert.ok(pre.includes(`"${ch}"`), `${ch} in preload`); }
  assert.ok(/watch-choose[\s\S]{0,400}openDirectory/.test(main), "the folder comes from the native chooser");
  assert.ok(/watch-resume[\s\S]{0,700}askRenderer/.test(main), "a remembered folder is confirmed in the window's own question (#3995)");
  assert.ok(/watchRefusal[\s\S]{0,500}inProtectedFolder/.test(main) && /allowNetworkPath\(dir\)/.test(main), "the Browser panel's refusals apply");
});

test("#5232 phase 5: the control looks for the preload's window.desktop, and shows when it has the watch calls", async () => {
  assert.equal(W.available(), false);
  window.desktop = { watchChoose: () => {} };
  assert.equal(W.available(), true);
  delete window.desktop;
});
