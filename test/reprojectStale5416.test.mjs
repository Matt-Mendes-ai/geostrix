// TASKS.csv #5416 (Codex review 2) — Change project CRS: (1) a list that was empty when the move started was not looked at again, so a first
// sample (planned hole, boundary ...) added while the pictures were being moved stayed in the old CRS, saved, with no Undo; (2) the project was
// noted after the section-windows question, so the answer could move another project; (3) a point with no place in the new CRS was saved as
// null and counted as moved. Through the real store, as test/reprojectStale4687. Synthetic data only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { payloadFromFields, emptyFields } from "../src/lib/projectFields.js";
import { reprojectProject, assertFreshRun } from "../src/lib/projectReproject.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.__geostrixConfirm = { host: (q) => q.resolve(q.kind === "confirm" ? true : q.kind === "choice" ? null : undefined), waiting: [], started: true, expired: false };
let fileContent = null, saved = null;
globalThis.window.desktop = {
  saveFile: async ({ content }) => { saved = content; return { ok: true, filePath: "C:/tmp/b.geostrix.json" }; },
  openFile: async () => ({ ok: true, content: fileContent.text, filePath: fileContent.path, name: path.basename(fileContent.path) }),
  autosaveWrite: async () => ({ ok: true }), autosaveRead: async () => ({ ok: false }), autosaveClear: async () => ({ ok: true }), autosaveQuarantine: async () => ({ ok: false }), setDirtyState: () => {},
  sectionWindowsMayClose: async () => { const q = globalThis.__question; globalThis.__question = null; if (q) await q; return true; }, // the first caller only: a tab switch asks too
};
// the warp: waits until the test opens the gate, then marks each raster as moved
let gate = null;
const pauseWarp = () => { let open; gate = new Promise((r) => { open = r; }); return () => { open(); }; };
const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-stale5416-"));
const out = path.join(dir, "store.bundle.mjs");
const stubWarp = { name: "stub-warp", setup(b) {
  b.onResolve({ filter: /rasterImagesReproject\.js$/ }, () => ({ path: "warp-stub", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export async function reprojectRasterImages(rs) { if (globalThis.__warpGate) await globalThis.__warpGate(); return rs.map((r) => ({ ...r, warped: true })); }", loader: "js" }));
} };
globalThis.__warpGate = () => gate;
writeFileSync(out, (await build({ entryPoints: [path.join(here, "..", "src", "lib", "store.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform",
  external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent", plugins: [stubWarp] })).outputFiles[0].text);
const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function mount() {
  const ref = { s: null };
  function Probe() { ref.s = useStore(); return null; }
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  await act(async () => { await wait(20); });
  return { get s() { return ref.s; }, unmount: () => act(async () => { r.unmount(); }) };
}
const step = (fn, ms = 40) => act(async () => { await fn(); await wait(ms); });
const raster = (id) => ({ id, name: id, dataUrl: "data:image/png;base64,AAAA", bbox: [499900, 6099900, 500100, 6100100], width: 2, height: 2 });
// project A: one collar at the audit's common point, a raster, EPSG `epsg`; an edit so Undo has a step
async function projectA(m, epsg = 32610) {
  await step(() => { m.s.setEpsg(epsg); m.s.setCollars([{ hole_id: "A-1", x: 500000, y: 6100000, z: 320 }]); m.s.addRaster(raster("R-A")); }, 950);
  await step(() => m.s.setCollars([{ hole_id: "A-1", x: 500000, y: 6100000, z: 320 }, { hole_id: "A-2", x: 500010, y: 6100010, z: 321 }]), 950);
  assert.ok(m.s.canUndo, "an undo step to keep");
}
const STALE = /^Not moved: the project changed meanwhile\. Nothing was lost\.$/;
const at = { x: 500005, y: 6100005 };
// each list is empty when the move starts; the first item arrives while the pictures are being moved
const ADDS = {
  surfaceSamples: (s) => s.setSurfaceSamples([{ ...at, sample_id: "S-1" }]),
  plannedHoles: (s) => s.addPlannedHole({ name: "P-1", ...at, z: 300, azimuth: 90, dip: 60, length: 100 }),
  boundaries: (s) => s.addBoundary({ name: "Claim", polylines: [[at, { x: 500100, y: 6100100 }]] }),
  surfaceStructures: (s) => s.addSurfaceStructureSet({ name: "Set", rows: [{ ...at, dip: 30, dipDir: 90 }] }),
  mapLayers: (s) => s.addMapLayer({ name: "Geology", features: [{ parts: [[[500000, 6100000], [500100, 6100100]]] }] }),
  designLines: (s) => s.setDesignLines([{ id: "d1", name: "Drive", start: { ...at, z: 300 }, segments: [] }]),
  sections: (s) => s.setSections([{ id: "c1", name: "A", ax: 500000, ay: 6100000, bx: 500100, by: 6100000, contacts: [] }]),
};
for (const [key, add] of Object.entries(ADDS)) {
  test(`(1) a first item in ${key} during the move: nothing moves, the item and Undo are kept`, { timeout: 60000 }, async () => {
    const m = await mount();
    try {
      await projectA(m);
      const open = pauseWarp();
      let error;
      const p = m.s.reprojectProjectTo(32611).catch((e) => { error = e; });
      await act(async () => { await wait(30); });
      await step(() => add(m.s), 950);
      await act(async () => { open(); await p; await wait(60); }); gate = null;
      assert.match(String(error?.message), STALE);
      assert.equal(m.s.project.epsg, 32610);
      assert.equal(m.s[key].length, 1);
      assert.equal(m.s.collars[0].x, 500000);
      assert.equal(m.s.canUndo, true);
    } finally { await m.unmount(); }
  });
}

test("(2) another tab shown while the section-windows question is open: that project is not moved", { timeout: 60000 }, async () => {
  const m = await mount();
  try {
    await projectA(m);
    let answer;
    globalThis.__question = new Promise((r) => { answer = r; });
    let error;
    const p = m.s.reprojectProjectTo(32611).catch((e) => { error = e; });
    await act(async () => { await wait(30); });
    await step(() => m.s.newWorkspaceTab(), 200);
    await step(() => { m.s.setEpsg(3156); m.s.setCollars([{ hole_id: "B-1", x: 500000, y: 6100000, z: 3 }]); }, 950);
    await act(async () => { answer(); await p; await wait(60); });
    globalThis.__question = null;
    assert.match(String(error?.message), STALE);
    assert.equal(m.s.project.epsg, 3156);
    assert.equal(m.s.collars[0].x, 500000);
  } finally { await m.unmount(); }
});

test("(2) the question answered in the same project: the move lands", { timeout: 60000 }, async () => {
  const m = await mount();
  try {
    await projectA(m);
    globalThis.__question = wait(20);
    await step(() => m.s.reprojectProjectTo(32611), 200);
    globalThis.__question = null;
    assert.equal(m.s.project.epsg, 32611);
  } finally { await m.unmount(); }
});

test("(3) a point with no place in the new CRS stops the move and names the object", () => {
  const ll = { epsg: 4326, crsSet: true };
  const ok = { hole_id: "OK-1", x: 10, y: 45, z: 0 }, pole = { x: 10, y: 90 };
  const cases = {
    "POLE-1": { collars: [ok, { hole_id: "POLE-1", ...pole, z: 0 }] },
    "S-9": { collars: [ok], surfaceSamples: [{ sample_id: "S-9", ...pole }] },
    "North claim": { collars: [ok], boundaries: [{ name: "North claim", polylines: [[{ x: 10, y: 45 }, pole]] }] },
    "Faults map": { collars: [ok], mapLayers: [{ name: "Faults map", features: [{ parts: [[[10, 45], [10, 90]]] }] }] },
    "Cap": { collars: [ok], generatedSurfaces: [{ name: "Cap", vertices: [10, 45, 0, 11, 45, 0, 10, 90, 0], indices: [0, 1, 2] }] },
  };
  for (const [name, fields] of Object.entries(cases)) {
    assert.throws(() => reprojectProject({ project: ll, ...fields }, 4326, 3857), (e) => e.message.startsWith("Not moved:") && e.message.includes(name), name);
  }
  // a missing coordinate is not a point that failed: it stays missing, as before
  const r = reprojectProject({ project: ll, collars: [ok, { hole_id: "BLANK", x: null, y: null, z: 0 }] }, 4326, 3857);
  assert.equal(r.fields.collars[1].x, null);
});

test("(1) the camera written during a move is still no edit of what it replaces (#5311)", () => {
  const before = { project: { epsg: 1 }, viewerUiState: { camera: 1, fenceArea: null } };
  const now = { ...before, viewerUiState: { camera: 2, fenceArea: null } };
  assertFreshRun(true, before, now, { project: {} });
});

test("(1) every field the move can write is one it checks, filled or not", async () => {
  const { MOVED_KEYS } = await import("../src/lib/projectReproject.js");
  const p = { x: 500000, y: 6100000 }, live = {
    project: { epsg: 32610, crsSet: true }, collars: [{ hole_id: "H", ...p, z: 0, azimuth: 10 }], survey: [{ hole_id: "H", depth: 0, azimuth: 10, dip: 60 }],
    layers: { geophys_pts: [p], structure: [{ hole_id: "H", azimuth: 5, dip: 10 }] }, plannedHoles: [{ ...p, azimuth: 1 }], surfaceSamples: [p],
    surfaceStructures: [{ rows: [{ ...p, dipDir: 1 }] }], boundaries: [{ polylines: [[p]] }], mapLayers: [{ features: [{ parts: [[[p.x, p.y]]] }] }],
    sectionImages: [{ corners: [] }], omfObjects: [{ origin: [p.x, p.y, 0] }], sections: [{ ax: p.x, ay: p.y, bx: p.x + 100, by: p.y, contacts: [] }],
    generatedSurfaces: [{ vertices: [p.x, p.y, 0] }], voxelModels: [{ cells: [{ ...p, z: 0, dx: 5, dy: 5 }] }],
    designLines: [{ start: p, segments: [] }], designStrings: [{ vertices: [[p.x, p.y, 0]] }], explicitSurfaces: [{ picks: [p] }],
    interpretations: { list: [{ name: "I", settings: {} }] }, structuralTrends: { trends: [{ dipAzimuth: 3 }] }, fieldStructuralRefs: [{ dipDirDeg: 3 }],
    dcipLines: [{ line: { x0: p.x, y0: p.y } }], layoutPages: [{ elements: [{ type: "viewport", targetWorld: p }] }], layoutTemplates: [{ elements: [] }],
    viewerUiState: { fenceArea: { kind: "box", box: { cx: p.x, cy: p.y, len: 10, wid: 10 } } }, evidenceOverlay: { grid: { box: [p.x, p.y, p.x + 1, p.y + 1] } },
  };
  const wrote = Object.keys(reprojectProject(live, 32610, 32611).fields).filter((k) => k !== "project");
  assert.ok(wrote.length >= 24, wrote.join(","));
  assert.deepEqual(wrote.filter((k) => !MOVED_KEYS.includes(k)), []);
});
