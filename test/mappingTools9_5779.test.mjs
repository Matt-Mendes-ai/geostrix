// TASKS.csv #5779, group 9 — the six Geological Mapping tools on one screen each, mounted: what they show, what they write, and what an older project's layers get.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";
import { INCROP_TOOL } from "../src/lib/incropLines.js";

const load = async (f) => (await loadWindow(f)).default;
const Net = await load("StereonetModal.jsx"), Hole = await load("DownholeStructurePlot.jsx"), Lines = await load("InterpretPane.jsx"), Polys = await load("UnitPolygonPane.jsx"), Maps = await load("SurfaceMappingPanel.jsx");
const h = React.createElement;
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, activeElement: null };
test.afterEach(() => closeWindows());

// a store that keeps the map layers and the sets, as the real one does
const project = (more = {}) => {
  const s = { mapLayers: [], surfaceStructures: [], collars: [], layers: {}, project: {}, rasters: [], ...more }, put = (k, f) => { const g = globalThis.__toolStore; g.s = { ...g.s, [k]: f(g.s[k]) }; g.l.forEach((x) => x()); };
  let n = 0;
  return { ...s, addMapLayer: (l) => { const id = `m${++n}`; put("mapLayers", (p) => [...p, { ...l, id }]); return id; }, updateMapLayer: (id, u) => put("mapLayers", (p) => p.map((l) => (l.id === id ? { ...l, ...(typeof u === "function" ? u(l) : u) } : l))),
    updateSurfaceStructureSet: (id, u) => put("surfaceStructures", (p) => p.map((l) => (l.id === id ? { ...l, ...u } : l))), startBatch: () => () => {} };
};
const pts = [[0, 0], [300, 0], [300, 400]].map(([x, y]) => ({ x: 500000 + x, y: 6000000 + y, z: 900 }));
const idle = { on: false, points: [], finishSeq: 0 }, props = { drawing: idle, onStart() {}, onUndo() {}, onCancel() {}, onDone() {}, onClose() {} };
const drawn = async (w, C) => { await w.act(() => { w.setDrawing({ on: true, points: pts, finishSeq: 0 }); }); await w.click("Finish"); await w.act(() => w.setDrawing(idle)); return C; };
const pane = async (C, store) => { let set; const Host = () => { const [d, s] = React.useState(idle); set = s; return h(C, { ...props, drawing: d }); }; const w = await openWindow(h(Host), store); w.setDrawing = (d) => set(d); return w; };
const pressed = (w, name) => w.named("button", name)[0].props["aria-pressed"];
const golds = (w) => w.host((x) => /gs-btn--primary/.test(x.props.className || "")).length;

test("Interpretation lines: the confidence is a row of buttons, the lines stay in view with their lengths, one gold button", async () => {
  const w = await pane(Lines, project());
  assert.equal(golds(w), 1); assert.equal(pressed(w, "probable"), true);
  await w.click("certain"); await w.set("New layer name", "Faults", "input");
  await drawn(w);
  const l = w.store().mapLayers[0];
  assert.deepEqual([l.name, l.features.length, l.features[0].attributes.confidence, l.features[0].attributes.length_m], ["Faults", 1, "certain", 700]);
  assert.match(w.text(), /700\s*m/); assert.equal(golds(w), 1);
});

test("Unit polygons: Finish waits for the unit; the area is listed", async () => {
  const w = await pane(Polys, project());
  await w.act(() => w.setDrawing({ on: true, points: pts, finishSeq: 0 }));
  assert.equal(w.one("button", "Finish").props.disabled, true); assert.match(w.text(), /Name the unit before finishing the polygon\./);
  await w.act(() => w.setDrawing(idle)); await w.set("Unit", "Andesite", "input"); await drawn(w);
  const f = w.store().mapLayers[0].features[0];
  assert.deepEqual([f.attributes.unit, f.attributes.area_m2], ["Andesite", 60000]); assert.match(w.text(), /6\.00 ha/);
});

const ring = (x) => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 0]];
const layer = (id, more = {}) => ({ id, name: id, geomType: "polygon", fields: ["UNIT"], styleField: "UNIT", bbox: [0, 0, 40, 10], opacity: 0.35, drapeMode: "flat", elevation: 812, visible: true, showOutlines: false,
  categories: [{ value: "Kva", color: "#aa3355", visible: true, count: 1 }, { value: "Kvb", color: "#3355aa", visible: false, count: 1 }], features: ["Kva", "Kvb"].map((UNIT, i) => ({ parts: [ring(i * 20)], attributes: { UNIT } })), ...more });
const mapsPane = (store, part = "maps") => openWindow(h(Maps, { part, pBtn: {}, numInput: {} }), store);

test("Geology map: the first card is open and the others one line; a saved layer keeps its opacity, elevation, outlines and unit ticks", async () => {
  const saved = [layer("first"), layer("second")], before = structuredClone(saved);
  const w = await mapsPane(project({ mapLayers: saved }));
  assert.equal(w.named("input", "Opacity").length, 1, "one card open");
  assert.match(w.text(), /35\s*%/); assert.equal(pressed(w, "Outlines"), false); assert.equal(w.named("input", "Elevation (m)")[0].props.value, "812");
  assert.deepEqual(w.store().mapLayers, before, "looking at it changes nothing");
  await w.click("Outlines"); assert.equal(w.store().mapLayers[0].showOutlines, true); assert.equal(w.store().mapLayers[1].showOutlines, false);
  assert.equal(golds(w), 1);
});

// style A: what the "..." menu held is in view, and a layer lies on one of the pictures
const lies = (w) => w.host((x) => x.type === "div" && x.props["aria-label"] === "Lies on")[0].findAll((x) => x.type === "button").map((b) => `${w.words(b)}${b.props["aria-pressed"] ? "*" : ""}${b.props.disabled ? " (off)" : ""}`);
const hill = { id: "t", bbox: [0, 0, 40, 10], gridW: 2, gridH: 2, elevations: [700, 700, 700, 900.4], visible: true }, holes = [[0, 0], [40, 0], [20, 10]].map(([x, y], i) => ({ hole_id: `H${i}`, x, y, z: 500 + i * 10 }));
test("Geology map: Lies on writes the drape; the elevation box is only there when flat; a first Flat starts over the ground, a set elevation stays", async () => {
  const w = await mapsPane(project({ terrain: hill, mapLayers: [layer("a", { drapeMode: "terrain", elevation: 0 }), layer("b", { drapeMode: "terrain" })] })), box = () => w.named("input", "Elevation (m)");
  assert.deepEqual([lies(w), box().length], [["Terrain*", "Flat"], 0]);
  await w.click("Flat"); assert.deepEqual([lies(w), box()[0].props.value], [["Terrain", "Flat*"], "901"]); assert.deepEqual([w.store().mapLayers[0].drapeMode, w.store().mapLayers[0].elevation], ["flat", 901]);
  await w.click("Elevation (m) −"); assert.equal(w.store().mapLayers[0].elevation, 900);
  await w.click("Terrain"); assert.deepEqual([w.store().mapLayers[0].drapeMode, box().length], ["terrain", 0]);
  await w.click("Flat"); assert.equal(w.store().mapLayers[0].elevation, 900, "set once, it is kept");
  await w.act(() => w.host((x) => /sp-row-name/.test(x.props.className || "") && /^b/.test(w.words(x)))[0].props.onClick()); await w.click("Flat"); assert.equal(w.store().mapLayers[1].elevation, 812);
});
test("Geology map: with no terrain, Collars when there is a surface through them, else Terrain waits; File's own only for a file with elevations", async () => {
  let w = await mapsPane(project({ collars: holes, mapLayers: [layer("a", { drapeMode: "terrain" })] }));
  assert.deepEqual(lies(w), ["Collars*", "Flat"]); assert.match(w.text(), /No terrain: draped on the surface through the collar elevations/); assert.equal(w.named("input", "Elevation (m)").length, 0);
  w = await mapsPane(project({ mapLayers: [layer("a", { drapeMode: "terrain" })] })); assert.deepEqual(lies(w), ["Terrain (off)", "Flat*"]); assert.equal(w.named("input", "Elevation (m)").length, 1);
  w = await mapsPane(project({ terrain: hill, mapLayers: [layer("a", { drapeMode: "file", hasZ: true, geomType: "polyline" })] })); assert.deepEqual(lies(w), ["Terrain", "Flat", "File's own*"]); assert.equal(w.named("input", "Elevation (m)").length, 0);
});
test("Geology map: Outlines for areas, a width for lines, Export for what GeoStrix made (incrop lines, a subcrop); no menu", async () => {
  const squares = (w) => w.host((x) => x.props["data-square"]).map((x) => x.props["data-square"]);
  let w = await mapsPane(project({ mapLayers: [layer("a")] })); assert.deepEqual(squares(w), ["outlines", "zoom", "remove"]); assert.equal(w.host((x) => x.type === "summary" && w.words(x) === "⋯").length, 0);
  w = await mapsPane(project({ mapLayers: [layer("a", { geomType: "polyline", provenance: { tool: INCROP_TOOL } })] })); assert.deepEqual(squares(w), ["zoom", "export", "remove"]);
  assert.deepEqual(squares(await mapsPane(project({ mapLayers: [layer("a", { geomType: "point", subcropFromCollars: true })] }))), ["zoom", "export", "remove"]);
  w = await mapsPane(project({ mapLayers: [layer("a", { geomType: "polyline", provenance: { tool: INCROP_TOOL } })] }));
  await w.click("Thick"); assert.equal(w.store().mapLayers[0].lineWidth, 3);
  assert.equal(w.named("button", "GeoPackage (.gpkg)").length, 0); await w.click("Export"); assert.equal(w.named("button", "GeoPackage (.gpkg)").length, 1);
});

test("Geology map: a layer of an older project, without the later fields, opens and shows the values they stand for", async () => {
  const { opacity, drapeMode, elevation, showOutlines, visible, categories, ...old } = layer("old one");
  const w = await mapsPane(project({ mapLayers: [old] }));
  assert.match(w.text(), /60\s*%/); assert.equal(pressed(w, "Outlines"), true);
  assert.ok(![opacity, drapeMode, elevation, showOutlines, visible, categories].includes(undefined) && !("opacity" in w.store().mapLayers[0]), "nothing is written by looking");
});

test("Outcrop structures: a symbol a type, the size, the labels; an older set without them opens", async () => {
  const rows = [["Bedding", "bedding"], ["Vein", "vein"], ["Vein", "vein"]].map(([type, cls], i) => ({ x: i * 50, y: 0, z: 900, dip: 30, dipDir: 90, type, cls }));
  const w = await mapsPane(project({ surfaceStructures: [{ id: "s1", name: "creek", rows }] }), "structures");
  assert.ok(w.one("select", "Symbol for Bedding") && w.one("select", "Symbol for Vein"));
  assert.equal(w.one("input", "Symbol size").props.value, 25); assert.equal(pressed(w, "Dip labels"), false);
  await w.click("Dip labels"); assert.equal(w.store().surfaceStructures[0].labels, "dip");
  assert.equal(golds(w), 1);
});

const picks = [["Vein", 60, 120], ["Fault", 35, 250]].flatMap(([value, dip, az]) => Array.from({ length: 12 }, (_, i) => ({ hole_id: "DH-01", depth: i * 4, dip: dip + (i % 5) * 2, azimuth: az + (i % 7) * 3, value })));
test("Stereonet: two types pooled are held back from the trend; one type gives its mean plane; Fine-tune names what was changed", async () => {
  let trend = null; const w = await openWindow(h(Net, { picks, onClose() {}, onUseAsTrend: (t) => { trend = t; } }), { project: {} });
  assert.match(w.text(), /2 types pooled/); assert.equal(w.one("button", "Add as trend").props.disabled, true);
  await w.set(/^Structure type/, "vein").catch(() => {}); const sel = w.named("select", /^Structure type/)[0], key = sel.findAll((x) => x.type === "option").find((o) => w.words(o).startsWith("Vein")).props.value;
  await w.act(() => sel.props.onChange({ target: { value: key } }));
  assert.doesNotMatch(w.text(), /types pooled/); await w.click("Add as trend"); assert.ok(Math.abs(trend.dip - 64) < 2 && Math.abs(trend.azimuth - 128) < 3, JSON.stringify(trend));
  await w.set(/^Projection/, "equalAngle"); assert.match(w.text(), /1 changed: Projection/);
});

test("Stereonet: the poles take their colours before the key asks for them (a type's first colour is the one it is drawn with)", async () => {
  const w = await openWindow(h(Net, { picks: [...picks.filter((p) => p.value === "Vein"), ...Array.from({ length: 6 }, (_, i) => ({ hole_id: "DH-01", depth: i, dip: 40 + i, azimuth: 10, value: "Banding" }))], onClose() {} }), { project: {} });
  const fill = (re) => w.host((x) => x.type === "circle" && re.test(w.words(x)))[0].props.fill;
  assert.equal(fill(/^Vein/), "#E69F00", "the first pole on the net has the palette's first colour, not the first name of the alphabet");
  assert.notEqual(fill(/^Banding/), fill(/^Vein/));
});

test("Downhole structure: the picks and the most in one length as figures; Off takes the frequency track away", async () => {
  const w = await openWindow(h(Hole, { picks, holes: [{ hole_id: "DH-01", maxDepth: 60 }], onClose() {} }), { project: {} });
  assert.match(w.text(), /Picks 24/); assert.match(w.text(), /Most in 10 m \d/);
  await w.set("Frequency per", ""); assert.doesNotMatch(w.text(), /Most in/);
});

test("the tab before a tool is picked shows both parts with one gold button; each tool on its own keeps its gold one", async () => {
  const golds = async (part) => { const w = await openWindow(h(Maps, { part, pBtn: {}, numInput: {} }), project()); return w.root.findAll((n) => n.type === "button" && /gs-btn--primary/.test(n.props.className || "")).map((b) => String(b.props.children)); };
  assert.deepEqual(await golds(null), ["Add map layer…"]);
  assert.deepEqual(await golds("maps"), ["Add map layer…"]);
  assert.deepEqual(await golds("structures"), ["Add measurements…"]);
});
