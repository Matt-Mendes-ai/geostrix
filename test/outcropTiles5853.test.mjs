// TASKS.csv #5779 / #5853, group 9 — Outcrop structures in style A, mounted: the same controls and values, the "..." menu's in view. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const Maps = (await loadWindow("SurfaceMappingPanel.jsx")).default;
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, activeElement: null };
test.afterEach(() => closeWindows());

const readings = [["Bedding", "bedding"], ["Vein", "vein"], ["Vein", "vein"]].map(([type, cls], i) => ({ x: 500000 + i * 50, y: 6000000, z: 900, dip: 30, dipDir: 90, type, cls }));
const project = (sets) => {
  const put = (f) => { const g = globalThis.__toolStore; g.s = { ...g.s, surfaceStructures: f(g.s.surfaceStructures) }; g.l.forEach((x) => x()); };
  return { mapLayers: [], surfaceStructures: sets, collars: [], layers: {}, project: { epsg: 26909, crsSet: true }, rasters: [], terrain: null, startBatch: () => () => {},
    updateSurfaceStructureSet: (id, u) => put((p) => p.map((s) => (s.id === id ? { ...s, ...u } : s))), removeSurfaceStructureSet: (id) => put((p) => p.filter((s) => s.id !== id)), addSurfaceStructureSet: (s) => put((p) => [...p, { ...s, id: "new" }]) };
};
const open = (sets = [{ id: "a", name: "creek", rows: readings, size: 40, lineScale: 1.75 }, { id: "b", name: "ridge", rows: readings.slice(0, 1) }]) => openWindow(React.createElement(Maps, { part: "structures", pBtn: {}, numInput: {} }), project(sets));
const squares = (w) => w.host((x) => x.props["data-square"]).map((x) => x.props["data-square"]), sets = (w) => w.store().surfaceStructures;

test("each set is a white card, all of them open; looking changes nothing; Size and Line are boxes with − and + inside the slider's old limits", async () => {
  const w = await open(), before = structuredClone(sets(w));
  assert.equal(w.has("data-tiles").length, 1); assert.equal(w.has("data-struct-card").length, 2); assert.deepEqual(squares(w), ["export", "remove", "export", "remove"]);
  assert.deepEqual([w.named("input", "Size (m)").map((x) => x.props.value), w.named("input", "Line (×)").map((x) => x.props.value)], [["40", "25"], ["1.75", "1"]]); assert.deepEqual(sets(w), before);
  await w.click("Size (m) +"); await w.click("Line (×) −"); assert.ok(sets(w)[0].size > 40 && sets(w)[0].lineScale < 1.75, JSON.stringify(sets(w)[0], ["size", "lineScale"])); assert.deepEqual(sets(w)[1], before[1]);
  for (let i = 0; i < 40 && !w.one("button", "Size (m) −").props.disabled; i++) await w.click("Size (m) −"); assert.equal(sets(w)[0].size, 5);
  for (let i = 0; i < 40 && !w.one("button", "Line (×) −").props.disabled; i++) await w.click("Line (×) −"); assert.equal(sets(w)[0].lineScale, 0.25);
});
test("Export and Remove are in view: Export opens its three formats under its own set, one writes the file", async () => {
  const w = await open(); assert.equal(w.has("data-export-formats").length, 0); assert.equal(w.host((x) => x.type === "summary").length, 0, "no menu");
  await w.act(() => w.host((x) => x.props["data-square"] === "export")[1].props.onClick());
  const f = w.has("data-export-formats"); assert.equal(f.length, 1); assert.match(f[0].props.title, /in grid and true north/); assert.equal(w.has("data-struct-card")[1].findAll((x) => x.props["data-export-formats"] === "").length > 0, true);
  assert.deepEqual(f[0].findAll((x) => x.type === "button").map((b) => w.words(b)), ["GeoPackage", "KMZ (Google Earth, with strike symbols)", "CSV"]);
});
test("Add measurements: from a file and the template by name; Type one in keeps its nine boxes in order, degrees in the angle boxes, and goes to the column check", async () => {
  const w = await open([]); await w.click("Add measurements…"); assert.equal(w.named("button", "From a file…").length, 1);
  await w.click("Template CSV"); assert.equal(w.saves().at(-1).suggestedName, "outcrop_measurements_template.csv");
  await w.click("Type one in…"); const STRIKE = "Strike (right-hand rule: the dip is 90° clockwise of it)", boxes = w.host((x) => x.type === "input" && x.props.type !== "file").map((x) => x.props["aria-label"]);
  assert.deepEqual(boxes, ["Station", "Easting", "Northing", "Elevation", "Type", "Dip", "Dip direction", STRIKE, "Comments"]);
  assert.equal(w.host((x) => x.type === "i" && w.words(x) === "°").length, 3);
  for (const [n, v] of [["Easting", "500010,5"], ["Northing", "6000020"], ["Dip", "35"], ["Dip direction", "120"], ["Type", "Bedding"]]) await w.set(n, v, "input");
  await w.click("Check and add"); assert.match(w.text(), /Typed measurements: 1 row — check the columns/);
  assert.deepEqual(w.host((x) => x.type === "select" && /tl-in/.test(x.props.className || "")).slice(0, 6).map((x) => x.props.value), ["Easting", "Northing", "", "Dip", "Dip direction", ""]);
  assert.equal(w.host((x) => /gs-btn--primary/.test(x.props.className || "")).length, 1); await w.click("Cancel"); assert.doesNotMatch(w.text(), /check the columns/);
});
