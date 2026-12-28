// TASKS.csv #5277 (Matt: the window crashed while he made many imported DXF surfaces visible; GeoStrix kept no record) — the memory the surfaces cost and the log a dead renderer leaves.
// Synthetic only. The numbers behind each change were measured in a test Electron on synthetic DXF solids (the row's notes).
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { releaseHiddenGpu, GPU_RELEASE_MIN_TRIANGLES, RESIDENT_BUDGET } from "../src/lib/viewer/gpuRelease.js";
import { surfaceTriangles, budgetStep, SHOWN_TRIANGLE_WARN } from "../src/lib/surfaceBudget.js";

const require = createRequire(import.meta.url);
const { goneRecord, cleanContext } = require("../electron/crashRecord.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const mesh = (tris, visible = true, lod = false) => {
  const log = { disposed: 0, lodDisposed: 0 };
  return { log, visible, userData: lod ? { lod: { child: { geometry: { dispose: () => log.lodDisposed++ } } } } : {}, geometry: { index: { count: tris * 3 }, attributes: { position: { count: tris } }, dispose: () => log.disposed++ } };
};

test("under the budget nothing is released: a few big meshes toggled by hand never pay the re-upload", () => {
  const a = mesh(2000000, false), b = mesh(1500000, false), c = mesh(1000000, true);
  assert.equal(releaseHiddenGpu({ a, b, c }), 0);
  assert.deepEqual([a.log.disposed, b.log.disposed], [0, 0]);
});

test("over the budget the biggest hidden meshes are released, once, until the resident triangles are under it", () => {
  const big = mesh(4000000, false), mid = mesh(2000000, false), small = mesh(1000, false), shown = mesh(1500000, true), meshes = { mid, big, small, shown };
  assert.equal(releaseHiddenGpu(meshes, 6000000), 1, "7.5M resident: the 4M one alone brings it to 3.5M");
  assert.deepEqual([big.log.disposed, mid.log.disposed, small.log.disposed, shown.log.disposed], [1, 0, 0, 0]);
  assert.equal(releaseHiddenGpu(meshes, 6000000), 0, "under it now, and nothing is released twice");
  assert.equal(releaseHiddenGpu(meshes, 1000000), 1, "a tighter budget releases the next one");
  assert.deepEqual([mid.log.disposed, small.log.disposed], [1, 0], "a small mesh is never worth the re-upload");
});

test("shown again, a mesh counts as resident and is released again the next time it is hidden over the budget; its drawing copy goes with it", () => {
  const m = mesh(400000, false, true), meshes = { m };
  releaseHiddenGpu(meshes, 100000);
  m.visible = true; releaseHiddenGpu(meshes, 100000);
  assert.equal(m.userData.gpuReleased, undefined);
  m.visible = false; releaseHiddenGpu(meshes, 100000);
  assert.deepEqual([m.log.disposed, m.log.lodDisposed], [2, 2]);
  assert.ok(GPU_RELEASE_MIN_TRIANGLES >= 10000 && GPU_RELEASE_MIN_TRIANGLES <= 150000, "under the drawing copy's 150,000 and over a trivial mesh");
  assert.ok(RESIDENT_BUDGET >= 4000000 && RESIDENT_BUDGET <= 10000000);
});

test("an object without a geometry is skipped", () => {
  assert.equal(releaseHiddenGpu({ x: null, y: { visible: false }, z: { visible: false, geometry: {} } }), 0);
});

test("surfaceTriangles counts what is shown and what is held", () => {
  const t = surfaceTriangles([{ faceCount: 5, visible: true }, { faceCount: 7, visible: false }, { faceCount: 3 }, { visible: true }]);
  assert.deepEqual(t, { shown: 8, held: 15, surfaces: 4 });
  assert.deepEqual(surfaceTriangles(null), { shown: 0, held: 0, surfaces: 0 });
});

test("the budget warns when the shown triangles cross it, once, and again only after they have been under it", () => {
  let armed = true, warned = 0;
  for (const shown of [1e6, 15e6, SHOWN_TRIANGLE_WARN + 1, 25e6, 30e6, 5e6, SHOWN_TRIANGLE_WARN + 5]) { const s = budgetStep(shown, armed); armed = s.armed; if (s.warn) warned++; }
  assert.equal(warned, 2);
});

test("goneRecord keeps why the renderer died, every process's memory and what the window held", () => {
  const now = Date.UTC(2026, 11, 19, 12, 0, 0);
  const r = goneRecord({
    details: { reason: "crashed", exitCode: -1073741819 }, version: "1.2.3", now, sys: { freeBytes: 2 * 1073741824, totalBytes: 16 * 1073741824 },
    ctx: { tabs: 4, shownTriangles: 21500000, heldTriangles: 30000000, surfaces: 41, heapMB: 3900.4, heapLimitMB: 4192, at: now - 17000 },
    metrics: [{ type: "Browser", memory: { workingSetSize: 200 * 1024, peakWorkingSetSize: 210 * 1024, privateBytes: 150 * 1024 } }, { type: "Tab", memory: { workingSetSize: 4096 * 1024, peakWorkingSetSize: 4200 * 1024, privateBytes: 4100 * 1024 } }],
  });
  assert.equal(r.scope, "renderer-gone");
  assert.equal(r.reason, "crashed"); assert.equal(r.exitCode, -1073741819); assert.equal(r.app, "1.2.3");
  assert.match(r.message, /crashed, exit code -1073741819/);
  assert.deepEqual([r.tabs, r.shownTriangles, r.heldTriangles, r.surfaces, r.heapMB, r.heapLimitMB, r.reportedSecondsAgo], [4, 21500000, 30000000, 41, 3900, 4192, 17]);
  assert.deepEqual(r.processes[1], { type: "Tab", workingSetMB: 4096, peakMB: 4200, privateMB: 4100 });
  assert.equal(r.systemFreeMB, 2048); assert.equal(r.systemTotalMB, 16384);
  assert.equal(r.at, "2026-12-19T12:00:00.000Z");
  assert.ok(JSON.stringify(r).length < 2000, "one short line in the log");
});

test("goneRecord with nothing reported still says why, and a hostile report is cut to numbers", () => {
  const r = goneRecord({ details: { reason: "oom", exitCode: 0 }, version: "1", now: 0, ctx: null, metrics: null });
  assert.equal(r.reason, "oom"); assert.equal(r.tabs, undefined); assert.equal(r.reportedSecondsAgo, null); assert.deepEqual(r.processes, []);
  assert.deepEqual(cleanContext({ tabs: "4", shownTriangles: "x", heapMB: { a: 1 }, secret: "C:/Users/x/project.json", surfaces: null }), { tabs: 4 });
  const long = goneRecord({ details: { reason: "x".repeat(500) }, version: "v".repeat(500), now: 0, ctx: {}, metrics: Array.from({ length: 40 }, () => ({ type: "t".repeat(90), memory: {} })) });
  assert.ok(long.reason.length <= 40 && long.app.length <= 20 && long.processes.length === 12 && long.processes[0].type.length <= 20);
});

test("wiring: the main process logs a dead renderer before it asks, takes the window's numbers only from the main window, and the window reports them", () => {
  const main = read("electron/main.js"), pre = read("electron/preload.js"), view = viewerWithSidebar(), store = read("src/lib/store.jsx");
  const gone = main.indexOf('"render-process-gone"');
  assert.ok(gone > 0);
  const body = main.slice(gone, main.indexOf("buildMenu();", gone));
  assert.ok(body.indexOf("appendCrashLine(goneRecord(") > 0 && body.indexOf("appendCrashLine(goneRecord(") < body.indexOf("dialog.showMessageBoxSync"), "logged before the dialog (which blocks)");
  assert.match(body, /app\.getAppMetrics\(\)/);
  assert.match(main, /ipcMain\.on\("crash-context", \(e, c\) => \{ if \(mainWindow && e\.sender === mainWindow\.webContents\)/);
  assert.match(main, /ipcMain\.on\("record-crash"[\s\S]*appendCrashLine\(/, "the React-error path writes through the same function");
  assert.match(pre, /crashContext: \(ctx\) => ipcRenderer\.send\("crash-context", ctx\)/);
  assert.match(view, /import\("\.\.\/lib\/viewer\/surfaceWatch\.js"\)\.then\(\(m\) => \{\s*const r = m\.watchSurfaces\(implicitMeshesRef\.current, implicitSurfaces, budgetArmed\.current\)/);
  assert.doesNotMatch(view, /^import .*(gpuRelease|surfaceBudget|crashContext)/m, "off the startup chunk (ViewerModule is in it)");
  assert.match(read("src/lib/viewer/surfaceWatch.js"), /releaseHiddenGpu\(meshes\);[\s\S]*setCrashContext\(/);
  assert.match(store, /import\("\.\/crashContext\.js"\)\.then\(\(m\) => m\.setCrashContext\(\{ tabs: workspaceTabs\.length \}\)\)/);
  assert.doesNotMatch(store, /^import .*crashContext/m, "off the startup chunk");
  assert.match(store, /typeof window !== "undefined" && window\.desktop\?\.crashContext\) import\(/, "the store renders in Node tests: no bare window");
});

test("wiring: the pierce-point copy of every visible surface (36 bytes of heap per triangle) is built only while the Planned drillholes pane is open, and let go when it closes", () => {
  const view = viewerWithSidebar();
  assert.match(view, /const pierceSurfaces = useMemo\(\(\) => toolPane !== "plan" \? NO_SURFACES : implicitSurfaces/);
  assert.match(view, /\[implicitSurfaces, toolPane, bodiesPlaced\]\);/); // bodiesPlaced: #5928
  assert.match(view, /if \(toolPane !== "plan"\) worldMeshCache\.current = new WeakMap\(\)/);
});

test("watchSurfaces releases under pressure, reports the triangles to the crash context and warns once past the budget", async () => {
  const { watchSurfaces } = await import("../src/lib/viewer/surfaceWatch.js");
  const sent = [];
  globalThis.window = { desktop: { crashContext: (c) => sent.push(c) } };
  try {
    const big = mesh(4000000, false), shown = mesh(3000000, true);
    const surfaces = [{ id: "a", faceCount: 4000000, visible: false }, { id: "b", faceCount: 25000000, visible: true }];
    let r = watchSurfaces({ a: big, b: shown }, surfaces, true);
    assert.equal(big.log.disposed, 1, "7M resident is over the 6M budget");
    assert.equal(r.warnShown, 25); assert.equal(r.armed, false);
    r = watchSurfaces({ a: big, b: shown }, surfaces, r.armed);
    assert.equal(r.warnShown, null, "once");
  } finally { delete globalThis.window; }
});
