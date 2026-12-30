// TASKS.csv #5945 — StrixViewer's layer list, 3D slice, Section by coordinates and Fence series in the look of 3D Modelling: nothing the old list had is gone, and each button does what it did. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { viewerSource } from "./helpers/viewerSource.mjs";

const B = await buildStore(`export { default as Layers } from "./src/modules/viewer/LayersPanel.jsx"; export { SliceTool, CoordsTool, FenceTool } from "./src/modules/viewer/SectionTools.jsx"; export { LAYER_META } from "./src/lib/layers.js";`);
const events = new EventTarget();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
globalThis.document ??= { activeElement: null, body: {}, documentElement: {}, createElement: () => ({}), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };

const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
const LISTS = { assayElements: [], assayDisplayElements: [], assays: [], bentSections: [], boundaries: [], collars: [], customLayers: [], emptyLayerKeys: ["alt", "vein", "geophys_pts"], implicitSurfaces: [], layerGroups: [], mapLayers: [], omfObjects: [], rasters: [], sectionGroups: [], sectionImages: [], sections: [], stripsOver: [], surfaceElements: [], surfaceSamples: [], survey: [], voxelModels: [] };
const OBJECTS = { assayStyle: {}, assayChipCounts: new Map(), categoryFilter: {}, customVisible: {}, expandedLayers: {}, figureOverlay: {}, filteredShown: {}, layers: {}, layerStyles: {}, layerVisible: {}, numericSymbology: {}, project: { name: "Made up" } };
// p as ViewerModule hands it over: the values given, empty ones for the rest, and every function a recorder
async function panel(given = {}) {
  const calls = [], v = await mount(B), files = new Proxy({}, { get: (_, key) => ({ click: () => calls.push(["file", key]) }) });
  const p = { ...LISTS, ...OBJECTS, ALL_LAYER_KEYS: Object.keys(B.LAYER_META), assayVisible: true, assaySource: "lab", basicTools: false, overlayExportItems: () => [], chipQ: "", holeLabelMode: "none", northText: "", transparentLimit: 200000, terrain: null, surfaceAnomaly: null, anomalyControls: null, hasPxrf: false, selectByLocationBoundaryId: "", selectByLocationPart: "", selectedSectionIds: new Set(), placementCounts: null, surfaceFlatZ: null, lodTiles: { prefs: {} },
    fileInputs: { current: files }, hasLayerData: (k) => (given.layers?.[k] || []).length > 0, effectiveColor: () => "#888888", effectiveLabel: (_, x) => x, styleKindFor: () => "interval", customPicks: { pickedIds: [], picked: new Set(), names: new Map(), hasSiblings: () => false, clickRow: () => false }, voxelLegend: Object.assign((m) => calls.push(["voxelLegend", m.id]), { title: () => "Edit legend" }), surfaceLabels: new Map(), ...given };
  const all = new Proxy(p, { get: (o, k) => (k in o ? o[k] : /Ref$/.test(String(k)) ? { current: {} } : (...a) => { calls.push([k, ...a]); }) });
  v.put(() => React.createElement(B.Layers, { p: all }));
  const host = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props, n));
  await until(() => host((q) => q["data-layers-panel"] != null)[0], "the list"); await wait();
  const row = (id) => host((q) => q["data-row"] === id)[0], inRow = (id, f) => row(id).findAll((n) => typeof n.type === "string" && f(n.props, n));
  const open = async (id) => { const r = inRow(id, (q) => q.className === "sp-row-more" || (q.className === "sp-row-icon" && q["aria-expanded"] != null))[0]; r.props.onClick({}); await wait(); };
  const squares = (id) => inRow(id, (q) => q["data-square"]).map((n) => n.props["data-square"]);
  const press = async (id, sq) => { inRow(id, (q) => q["data-square"] === sq)[0].props.onClick({}); await wait(); };
  const menu = (id) => { row(id).props.onContextMenu({ preventDefault() {}, clientX: 1, clientY: 1 }); return calls.at(-1); };
  return { v, host, row, inRow, open, squares, press, menu, calls, text: () => words(v.root) };
}

const COLLARS = [{ hole_id: "A1", x: 0, y: 0, z: 100 }, { hole_id: "A2", x: 50, y: 0, z: 100 }], LITHO = [{ hole_id: "A1", from: 0, to: 10, value: "Dacite" }, { hole_id: "A1", from: 10, to: 20, value: "Shale" }];

test("an empty project: each thing that can be added has its button, and the layer list takes the layers with no data; Basic tools keeps the first ones only", async () => {
  const p = await panel(), sq = p.host((q) => q["data-square"]).map((n) => n.props["data-square"]);
  assert.deepEqual(sq, ["collars", "survey", "layer", "csv", "map", "image", "group"]);
  for (const [id, key] of [["collars", "collar"], ["survey", "survey"], ["csv", "customCsv"], ["map", "mapLayer"]]) { p.host((q) => q["data-square"] === id)[0].props.onClick(); assert.deepEqual(p.calls.at(-1), ["file", key]); }
  assert.equal(p.host((q) => q["data-square"] === "csv")[0].props["data-drop-as"], "custom", "a table dropped on it is a custom layer, as before");
  const list = p.host((q, n) => n.type === "select" && q["aria-label"] === "+ Add layer…")[0];
  list.props.onChange({ target: { value: "alt" } }); assert.deepEqual(p.calls.at(-1), ["file", "alt"]);
  list.props.onChange({ target: { value: "geophys_pts" } }); assert.deepEqual(p.calls.at(-1), ["goToModule", "geophysics"]);
  // #6064 — a log with no built-in layer of its own: the list's last entry opens the CSV button's import, with Basic tools too (no CSV button there), and
  // when every built-in layer has its data
  for (const given of [{}, { basicTools: true }, { emptyLayerKeys: [] }]) {
    const q0 = await panel(given), l = q0.host((q, n) => n.type === "select" && q["aria-label"] === "+ Add layer…")[0], opts = l.findAll((n) => n.type === "option").map((n) => [n.props.value, words(n)]);
    assert.deepEqual(opts.at(-1), ["customCsv", "Custom layer (CSV)…"], JSON.stringify(given));
    l.props.onChange({ target: { value: "customCsv" } }); assert.deepEqual(q0.calls.at(-1), ["file", "customCsv"]);
  }
  const basic = await panel({ basicTools: true });
  assert.deepEqual(basic.host((q) => q["data-square"]).map((n) => n.props["data-square"]), ["collars", "survey", "layer", "group"]);
});

test("collars, survey and a layer: every button and list of the old rows is in the row's card, and the right-click menus stay", async () => {
  const p = await panel({ collars: COLLARS, survey: [{}], layers: { litho: LITHO }, layerVisible: { litho: true }, expandedLayers: { litho: true }, filteredShown: { litho: 1 } });
  await p.open("collars"); await p.open("survey");
  assert.deepEqual(p.squares("collars"), ["import", "remove"]); assert.deepEqual(p.squares("survey"), ["import", "remove"]);
  for (const name of ["Hole labels", "Collar markers", "Drawing"]) assert.ok(p.inRow("collars", (q, n) => n.type === "select" && q["aria-label"] === name).length, name);
  await p.press("collars", "remove"); assert.equal(p.calls.at(-1)[0], "clearCollars"); await p.press("survey", "remove"); assert.equal(p.calls.at(-1)[0], "clearSurvey");
  assert.deepEqual(p.squares("litho"), ["zoom", "style", "import", "remove"]);
  for (const [sq, call] of [["zoom", ["zoomToLayer", "litho"]], ["style", ["setInspectLayer", "litho"]], ["import", ["file", "litho"]], ["remove", ["clearLayer", "litho"]]]) { await p.press("litho", sq); assert.deepEqual(p.calls.at(-1), call); }
  assert.match(words(p.row("litho")), /1 of 2/, "#3295: what the code filter leaves is said on the row");
  for (const [id, key] of [["collars", "__collars__"], ["survey", "__survey__"], ["litho", "litho"]]) assert.deepEqual([p.menu(id)[0], p.calls.at(-1)[1].key], ["setLayerContextMenu", key]);
  p.inRow("litho", (q) => q["aria-pressed"] != null)[0].props.onClick(); assert.deepEqual(p.calls.at(-1), ["toggleLayer", "litho"]);
});

test("assays: open until an element is chosen, the tiles toggle, the gear styles, Clear and the source stay", async () => {
  const els = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }], p = await panel({ assays: [{}, {}], assayElements: els, hasPxrf: true });
  const tile = (q, s) => q.inRow("assays", (x, n) => n.type === "button" && words(n) === s)[0];
  tile(p, "Cu").props.onClick(); assert.deepEqual(p.calls.at(-1), ["toggleAssayElement", "Cu"]);
  assert.ok(p.inRow("assays", (q) => q["aria-label"] === "Assay source").length);
  const on = await panel({ assays: [{}, {}], assayElements: els, assayDisplayElements: ["Au"] });
  assert.equal(tile(on, "Cu"), undefined, "folded once one is shown"); assert.match(words(on.row("assays")), /AssaysAu2/);
  await on.open("assays"); assert.ok(tile(on, "Au"));
  on.inRow("assays", (q) => q["aria-label"] === "Style Au")[0].props.onClick({ stopPropagation() {} }); assert.deepEqual(on.calls.at(-1), ["setAssayStyleModalSymbol", "Au"]);
  tile(on, "Clear").props.onClick(); assert.deepEqual(on.calls.at(-1), ["setAssayDisplayElements", []]);
});

test("boundaries, models, maps, images, samples and sections: the same actions, one row each", async () => {
  const given = { boundaries: [{ id: "b", name: "Claim", kind: "claim" }], omfObjects: [{ id: "o", name: "Fault", kind: "surface" }], voxelModels: [{ id: "v", name: "Grid", cells: [] }], mapLayers: [{ id: "m", name: "Geology", geomType: "polygon", features: [{}] }], sectionImages: [{ id: "i", name: "Old section" }], surfaceSamples: [{ medium: "rock" }], layerVisible: {},
    sections: [{ id: "s", name: "Section A", contacts: [{}] }, { id: "f1", name: "Fence 1", groupId: "g" }], sectionGroups: [{ id: "g", name: "Fence" }], rasters: [{ id: "r", name: "Magnetics" }], terrain: { name: "Ground" }, customLayers: [{ id: "c", name: "Chlorite", rows: [] }] };
  const p = await panel(given), want = { "raster:r": ["zoom", "maps", "remove"], terrain: ["zoom", "maps"], "custom:c": ["zoom", "style", "remove"], "boundary:b": ["zoom", "maps", "remove"], "omf:o": ["zoom", "remove"], "voxel:v": ["zoom", "legend", "remove"], surface_samples: ["zoom", "style", "geochem"], "map:m": ["zoom", "style", "remove"], "image:i": ["zoom", "move", "remove"], "section:s": ["edit", "rename", "remove"], "series:g": ["remove"] };
  await until(() => p.row("raster:r") && p.row("section:s"), "the rows");
  for (const [id, squares] of Object.entries(want)) { await p.open(id); assert.deepEqual(p.squares(id), squares, id); }
  for (const id of ["raster:r", "terrain", "voxel:v", "image:i"]) assert.equal(p.inRow(id, (q) => q.type === "range").length, 1, `${id}: its opacity`);
  p.inRow("voxel:v", (q) => q.type === "range")[0].props.onChange({ target: { value: "0.5" } }); assert.deepEqual(p.calls.at(-1), ["updateVoxelModel", "v", { opacity: 0.5 }]);
  p.inRow("section:s", (q) => q.className === "sp-row-name")[0].props.onClick(); assert.deepEqual(p.calls.at(-1), ["reopenSection", given.sections[0]], "a press on a section opens its window");
  assert.ok(p.row("section:f1"), "an open series lists its sections");
  assert.deepEqual(p.host((q) => ["lines", "strings", "csv", "dxf"].includes(q["data-square"]) && q["data-drop-as"] == null).map((n) => n.props["data-square"]), ["lines", "strings", "csv", "dxf"]);
  assert.match(words(p.row("image:i")), /Match to terrain/);
  for (const id of ["raster:r", "terrain", "custom:c", "boundary:b", "omf:o", "voxel:v", "surface_samples", "map:m", "image:i"]) { const [fn, , , items] = p.menu(id); assert.equal(fn, "openRowMenu", id); assert.ok(items.length >= 4, id); }
});

test("a layer group: fold, rename, its eye and delete, and its layers under it", async () => {
  const p = await panel({ layers: { litho: LITHO, vein: LITHO }, layerGroups: [{ id: "g", name: "Logs", keys: ["litho", "vein"] }], layerVisible: { litho: true } });
  const head = p.host((q) => q["data-layer-group"] === "g")[0], b = head.findAll((n) => n.type === "button");
  assert.equal(b.length, 4); b[0].props.onClick(); assert.deepEqual(p.calls.at(-1), ["toggleLayerGroupCollapsed", "g"]);
  b[2].props.onClick(); assert.deepEqual(p.calls.at(-1), ["toggleLayer", "litho"], "one is shown, so the eye hides what is shown and leaves the hidden one");
  assert.ok(p.row("litho") && p.row("vein"));
});

test("the hidden file inputs stay in ViewerModule, one of each: the menus and the empty state press them whatever the panel shows", () => {
  const v = viewerSource(), one = v.slice(v.indexOf('[["collar", "collars"]'), v.indexOf('setInputRef("mapLayer")') + 30);
  for (const k of ['["survey", "survey"]', '["customCsv", "custom"]', 'k !== "geophys_pts"', 'setInputRef("mapLayer")']) assert.ok(one.includes(k), k);
  assert.equal(v.split("ref={setInputRef(").length, 3);
});
