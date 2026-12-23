// TASKS.csv #5487 — the file readers that have no gone() of their own, run for real against the real store, the file's read held open while
// another project is shown, its own is closed, or a second job starts in another project: what they read lands in the project they started in.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

globalThis.document = { addEventListener() {}, removeEventListener() {}, documentElement: {}, body: {}, querySelector: () => null, getElementById: () => null }; // enough for a pane that listens on it
const B = await buildStore(`export { makeImportPipeline } from "./src/modules/viewer/importPipelineImpl.js";
export { createProjectBinder } from "./src/lib/projectBinder.js";
export { default as MtPane } from "./src/components/MtSoundingsPane.jsx";
export { default as DcipPanel } from "./src/components/DcipPanel.jsx";
export { default as MappingPanel } from "./src/components/SurfaceMappingPanel.jsx";
export { default as GeoPanel } from "./src/modules/GeophysicsModule.jsx";
export { inspectPly, readPly } from "./src/lib/ply.js";
export { fileSource } from "./src/lib/lidar.js";`);

// the point cloud worker: the real reader, its answer held until the file is released
const plyGates = new Map();
globalThis.Worker = class {
  postMessage({ file, opts }) {
    (async () => {
      await plyGates.get(file.name);
      const src = B.fileSource(file), r = await B.readPly(src, await B.inspectPly(src), { target: opts.target }, { onProgress: () => {} });
      this.onmessage({ data: { res: r } });
    })().catch((e) => this.onmessage({ data: { error: e.message } }));
  }
  terminate() {}
};
const textOf = (n) => n.children.map((c) => (typeof c === "string" ? c : textOf(c))).join("");
const shownText = (v) => textOf(v.root);
const geo = (v, tag, ext, forcePane) => pane(v, () => React.createElement(B.GeoPanel, { key: tag, forcePane }), ext);
const inPoints = (p, tag) => JSON.stringify(p.layers?.geophys_pts || []).includes(tag) || JSON.stringify(p.geophysSurveys || {}).includes(tag);
const csv = () => ["x,y,z,mag", "500000,6200000,100,55000", "500010,6200000,100,55010", "500020,6200000,100,55020"].join("\n");
const xyz = (k) => ["/ X Y Z mag", "Line 10", `500000 ${6200000 + k} 100 55000`, `500010 ${6200000 + k} 100 55001`, `500020 ${6200000 + k} 100 55002`].join("\n");
const ply = () => ["ply", "format ascii 1.0", "element vertex 3", "property float x", "property float y", "property float z", "end_header", "0 0 0", "1 1 1", "2 2 2", ""].join("\n");

// a file whose bytes arrive only when release() is called
function heldFile(content, name) {
  let release;
  const gate = new Promise((r) => { release = r; });
  const of = (blob) => {
    for (const m of ["text", "arrayBuffer"]) { const read = blob[m].bind(blob); Object.defineProperty(blob, m, { value: () => gate.then(read) }); }
    const slice = blob.slice.bind(blob); Object.defineProperty(blob, "slice", { value: (...a) => of(slice(...a)) });
    return blob;
  };
  return { file: of(new File([content], name)), release };
}

const refs = (v) => ({ current: v });
function pipeline(v) { // the 3D view's import pipeline, with the writers it would take at this moment
  const s = v.s;
  const ctx = { addBoundary: s.addBoundary, startBatch: s.startBatch, collars: s.collars, project: s.project, setNotices: (u) => { v.said = typeof u === "function" ? u(v.said || []) : u; }, importStateRef: refs({ collars: [], survey: [], voxelModels: [], surfaceSamples: [], layers: {} }) };
  const h = { importQueueRef: refs([]), importActiveRef: refs(false), assayHandoffRef: refs([]), surfaceHandoffRef: refs(new Set()), queueLogRef: refs(null), batchRowsRef: refs(null), commitBusyRef: refs(false), importQueueTotalRef: refs(0) };
  return B.makeImportPipeline(ctx, h);
}
const fileInput = (v, ext) => v.root.findAll((n) => n.type === "input" && n.props.type === "file" && String(n.props.accept).includes(ext))[0];
async function pane(v, make, ext) { // a panel under the store, its file input's onChange
  v.put(make); await wait(); // the new panel, not the one before it
  const input = await until(() => fileInput(v, ext), `the ${ext} input`);
  return (files) => input.props.onChange({ target: { files, value: "" } });
}

const dxf = (tag) => ["0", "SECTION", "2", "ENTITIES", "0", "LWPOLYLINE", "8", `layer_${tag}`, "90", "3", "70", "0", "10", "500000", "20", "6200000", "10", "500100", "20", "6200000", "10", "500100", "20", "6200100", "0", "ENDSEC", "0", "EOF"].join("\n");
const str = (tag) => [`${tag}, 01-Jan-26,,`, "0, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000", "1, 6200000.000, 500000.000, 100.000, a", "1, 6200000.000, 500100.000, 100.000, a", "1, 6200100.000, 500100.000, 100.000, a", "0, 0.000, 0.000, 0.000,", "0, 0.000, 0.000, 0.000, END"].join("\n");
const pl = (tag) => ["GOCAD PLine 1", "HEADER {", `name:line_${tag}`, "}", "ILINE", "VRTX 1 500000 6200000 100", "VRTX 2 500100 6200000 100", "SEG 1 2", "END"].join("\n");
const edi = (tag) => [">HEAD", `DATAID=${tag}01`, "LAT=55:00:00", "LONG=-127:00:00", "ELEV=500", "UNITS=M", ">=MTSECT", "NFREQ=3", ">FREQ //3", "100 10 1", ">ZXYR //3", "10 5 2", ">ZXYI //3", "10 5 2", ">ZYXR //3", "-10 -5 -2", ">ZYXI //3", "-10 -5 -2", ">END"].join("\n");
const dcip = () => ["a,b,m,n,app_res,chargeability", "0,25,50,75,120,5", "25,50,75,100,140,6", "50,75,100,125,160,7", "0,25,75,100,130,5"].join("\n");
const geojson = (tag) => JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: { unit: tag }, geometry: { type: "LineString", coordinates: [[-127, 55], [-126.99, 55.01]] } }] });

const boundaryReader = (ext, make) => ({
  start: (v, tag) => { const f = heldFile(make(tag), `${tag}.${ext}`); pipeline(v).importBrowserFile(f.file); return f.release; },
  found: (p, tag) => (p.boundaries || []).some((b) => `${b.name}`.includes(tag)),
});
const READERS = {
  ".pl boundaries": boundaryReader("pl", pl),
  ".str boundaries": boundaryReader("str", str),
  ".dxf boundaries": boundaryReader("dxf", dxf),
  "EDI soundings": {
    start: async (v, tag) => {
      const choose = await pane(v, (s) => React.createElement(B.MtPane, { key: tag, layers: s.layers, setLayers: s.setLayers, geophysSurveys: s.geophysSurveys, updateGeophysSurvey: s.updateGeophysSurvey, project: s.project, setEpsg: s.setEpsg, projectIsEmpty: s.projectIsEmpty }), ".edi");
      const f = heldFile(edi(tag), `${tag}.edi`); choose([f.file]); await wait(); return f.release;
    },
    found: (p, tag) => JSON.stringify(p.geophysSurveys || {}).includes(`${tag}01`),
  },
  "DC / IP lines": {
    start: async (v, tag) => {
      const choose = await pane(v, () => React.createElement(B.DcipPanel, { key: tag, numInput: () => null }), ".ipg");
      const f = heldFile(dcip(), `${tag}.csv`); choose([f.file]); await wait(); return f.release;
    },
    found: (p, tag) => (p.dcipLines || []).some((l) => `${l.name}`.includes(tag)),
  },
  "point CSV, automatic": {
    start: async (v, tag) => {
      const choose = await geo(v, tag, ".csv,.dat,.txt", "points");
      const f = heldFile(csv(), `${tag}.csv`); choose([f.file]); await wait(); return f.release;
    },
    found: inPoints,
  },
  "batch .xyz": {
    start: async (v, tag) => {
      const choose = await geo(v, tag, ".xyz,.fld", "points");
      let hold = null;
      const held = (k) => { const file = new File([xyz(k)], `${tag}_${k}.xyz`), read = file.text.bind(file); Object.defineProperty(file, "text", { value: () => Promise.resolve(hold).then(read) }); return file; };
      choose([held(1), held(2)]);
      const button = await until(() => v.root.findAll((n) => n.type === "button" && textOf(n).trim() === "Import" && !n.props.disabled)[0], "the picker's Import");
      let release; hold = new Promise((r) => { release = r; }); // the picker has read what it needs; the import's own reads wait
      button.props.onClick(); await wait(); return release;
    },
    found: inPoints,
  },
  "PLY point cloud": {
    start: async (v, tag) => {
      const choose = await geo(v, tag, ".ply", "terrain");
      let release; plyGates.set(`${tag}.ply`, new Promise((r) => { release = r; }));
      choose([new File([ply()], `${tag}.ply`)]);
      const box = await until(() => v.root.findAll((n) => typeof n.props.onImport === "function")[0], "the point cloud box");
      box.props.onImport({ ply: true, target: 1000, placement: "as-is", colourBy: "elevation", centre: { x: 500000, y: 6200000, z: 100 }, headingDeg: 0 }); await wait(); return release;
    },
    found: inPoints,
    closed: /Reading alpha\.ply/, // a job: the store stops it at the close, in its own words
    waits: true, // and lands only when its project is shown
  },
  "Surface mapping map import": {
    start: async (v, tag) => {
      const choose = await pane(v, () => React.createElement(B.MappingPanel, { key: tag, pBtn: {}, numInput: {}, part: "maps" }), ".gpkg");
      const f = heldFile(geojson(tag), `${tag}.geojson`); choose([f.file]); await wait(); return f.release;
    },
    found: (p, tag) => (p.mapLayers || []).some((l) => `${l.name}`.includes(tag)),
  },
};

async function project(v) { v.s.setEpsg(32609); await wait(); return v.tab(); } // a CRS of its own: no question while reading
const stateOf = (v, id) => (id === v.tab() ? v.s : v.payload(id).payload);
const done = (v, id, reader, tag) => until(() => reader.found(stateOf(v, id), tag), `${tag} in its project`);

for (const [name, reader] of Object.entries(READERS)) {
  test(`${name}: another project shown during the read`, async () => {
    const v = await mount(B);
    const A = await project(v), release = await reader.start(v, "alpha");
    await v.newTab(); await project(v);
    release();
    if (reader.waits) await wait(500); else await done(v, A, reader, "alpha");
    await wait(200);
    assert.equal(reader.found(v.s, "alpha"), false, "not in the shown project");
    if (!reader.waits) assert.ok(v.notes().some((t) => t.startsWith("Finished for")), v.notes().join(" | "));
    assert.equal(/Imported/.test(JSON.stringify(v.said || [])), false, "the reader says nothing of it in the other project");
    assert.equal(/Imported|Point cloud "/.test(shownText(v)), false, "nor its panel");
    if (name === "Surface mapping map import") assert.equal(JSON.stringify(v.root.findAll((n) => typeof n.type === "string").flatMap((n) => n.children.filter((c) => typeof c === "string"))).includes("Imported"), false, "nor in its panel");
    await v.show(A);
    if (reader.waits) await done(v, A, reader, "alpha");
    assert.equal(reader.found(v.s, "alpha"), true, "there when its project is shown");
  });

  test(`${name}: its project closed during the read`, async () => {
    const v = await mount(B);
    const A = await project(v), release = await reader.start(v, "alpha");
    await v.newTab(); await project(v);
    await v.s.closeWorkspaceTab(A); await wait(200);
    release();
    await wait(700);
    assert.equal(reader.found(v.s, "alpha"), false, "not in the shown project");
    if (reader.closed) assert.ok(v.notes().some((t) => reader.closed.test(t)), v.notes().join(" | "));
    else assert.ok(v.notes().includes("Not added: the project it was for is no longer open."), v.notes().join(" | "));
  });

  test(`${name}: two at once from two projects`, async () => {
    const v = await mount(B);
    const A = await project(v), releaseA = await reader.start(v, "alpha");
    const Bt = await v.newTab(); await project(v);
    const releaseB = await reader.start(v, "bravo");
    await v.newTab(); await project(v);
    releaseB(); releaseA();
    const third = v.tab();
    if (reader.waits) { await wait(500); await v.show(A); await done(v, A, reader, "alpha"); await v.show(Bt); await done(v, Bt, reader, "bravo"); await v.show(third); }
    else { await done(v, A, reader, "alpha"); await done(v, Bt, reader, "bravo"); }
    await wait(200);
    assert.deepEqual([reader.found(stateOf(v, A), "bravo"), reader.found(stateOf(v, Bt), "alpha"), reader.found(v.s, "alpha"), reader.found(v.s, "bravo")], [false, false, false, false]);
  });
}

// the sample loader's parts wait in its binder until its project is shown again (#4656): unchanged, checked with the real store
const sample = (v) => {
  const binder = B.createProjectBinder((t) => v.s.isSameProject(t), (t) => v.s.tabIdOfProjectKey(t?.key) != null);
  return { binder, bound: binder.bindStore(v.s.getProjectToken(), v.s) };
};
const has = (p, name) => (p.boundaries || []).some((b) => b.name === name);
test("sample load: parts arriving while another project is shown, and after its own is closed", async () => {
  const v = await mount(B);
  const A = await project(v), a = sample(v);
  const Bt = await v.newTab(); await project(v);
  const b = sample(v);
  await v.newTab(); await project(v);
  a.bound.addBoundary({ name: "part A", polylines: [] }); b.bound.addBoundary({ name: "part B", polylines: [] });
  await wait(200);
  assert.equal(has(v.s, "part A") || has(v.s, "part B"), false);
  await v.show(A); a.binder.flush(); b.binder.flush(); await wait(200);
  assert.deepEqual([has(v.s, "part A"), has(v.s, "part B")], [true, false]);
  await v.s.closeWorkspaceTab(Bt); await wait(200);
  b.binder.flush(); await wait(200);
  assert.equal(has(v.s, "part B"), false);
  assert.equal(b.binder.pending(), 0);
});
