// TASKS.csv #5964 — the project report's "Layers with data" stayed at 1 with a thousand surface samples loaded: it counts the drillhole logs, and now says so. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import * as lib from "../src/lib/analysisExports.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const Report = (await loadWindow("ProjectReportModal.jsx")).default;
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, activeElement: null };
test.afterEach(() => closeWindows());

const iv = (n) => Array.from({ length: n }, (_, i) => ({ hole_id: "A", from: i, to: i + 1, value: "x" }));
const store = { project: { name: "Made up" }, collars: [{ hole_id: "A", x: 0, y: 0, z: 0, azimuth: 0, dip: 90, length: 10 }], survey: [], layers: { litho: iv(5) }, customLayers: [], assays: [], assayElements: [], surfaceSamples: [], surfaceElements: [], rasters: [] };
const words = (n) => (typeof n === "string" ? n : (n?.children || []).map(words).join(""));
const said = async (more) => { const w = await openWindow(React.createElement(Report, { store: { ...store, ...more }, onClose() {} })); const m = w.host((n) => n.type === "div").map(words).filter((t) => /^\d+(Drillhole log|Layers)/.test(t)); closeWindows(); return m.at(-1); };

test("#5964 the window names the count for what it is, one and several", async () => {
  assert.equal(await said({}), "1Drillhole log layer");
  assert.equal(await said({ surfaceSamples: [{ medium: "soil", x: 0, y: 0 }], rasters: [{ id: "r" }], layers: { litho: iv(5), geophys_pts: iv(9) } }), "1Drillhole log layer", "samples, rasters and survey points are no drillhole logs");
  assert.equal(await said({ layers: { litho: iv(5), alt: iv(2), vein: [] } }), "2Drillhole log layers"); assert.equal(await said({ layers: {} }), "0Drillhole log layers");
});

test("#5964 a log loaded as the project's own layer is a drillhole log too, and the CSV lists the same layers", async () => {
  const more = { customLayers: [{ id: "c1", name: "Gamma", rows: iv(3) }, { id: "c2", name: "Empty", rows: [] }] }; assert.equal(await said(more), "2Drillhole log layers");
  const layerCounts = lib.drillLogLayers(store.layers, more.customLayers); assert.deepEqual(layerCounts.map((l) => [l.label, l.count]), [["Lithology", 5], ["Gamma", 3]]); assert.deepEqual(lib.drillLogLayers(undefined, undefined), []);
  const rows = lib.projectReportRows({ project: {}, collars: store.collars, survey: [], surfaceSampleCount: 0, report: { totalMetres: 10, layerCounts, assayStats: [], surfaceStats: [], mediumCounts: {}, qaqcExcluded: 0 }, generated: "x" });
  const at = rows.findIndex((r) => r[0] === "[DRILLHOLE LOG LAYERS]"); assert.deepEqual(rows.slice(at + 1, at + 4), [["Layer", "Rows"], ["Lithology", 5], ["Gamma", 3]]);
});
