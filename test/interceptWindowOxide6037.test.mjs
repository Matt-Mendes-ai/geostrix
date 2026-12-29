// TASKS.csv #6037 — the two files of the Best intercepts window for an element kept as its oxide: the columns are named for the oxide, and the notes at the
// top name the column that is there ("avg_Si_% SiO2", and "avg_Si__SiO2" with the per cent lost in the totals per hole).
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";

const { default: BestIntercepts } = await loadWindow("BestIntercepts.jsx");
test.afterEach(closeWindows);
globalThis.localStorage.getItem = (k) => (k === "geostrix.export.csvStamp" ? "1" : null); // with the notes above the header

const collars = [{ hole_id: "H1", easting: 500000, northing: 6000000, elevation: 900, x: 500000, y: 6000000, z: 900, length: 20, max_depth: 20, azimuth: 0, dip: -90, visible: true }];
const files = async (symbol, unit) => {
  const assays = Array.from({ length: 20 }, (_, i) => ({ hole_id: "H1", from: i, to: i + 1, values: { [symbol]: i % 7 === 3 ? 60 + i : 5 + (i % 3) } }));
  const s = { collars, survey: [], assays, assayElements: [{ symbol, unit }], layers: {}, customLayers: [], desurveyMethod: "minimum", project: { name: "Made up" } };
  const w = await openWindow(React.createElement(BestIntercepts, { onClose() {}, assays, assayElements: s.assayElements, layers: {}, collars, survey: [] }), s), go = async (f) => { await f(); await wait(80); };
  await wait(80);
  await go(() => w.set(/^Top cut/, 65, "input")); await go(() => w.click(/^Export report \(CSV\)$/)); const one = w.saves().at(-1);
  await w.tick(/^Total per hole/); await go(() => w.click(/^Export totals per hole \(CSV\)$/));
  const head = (f) => f.content.split(/\r?\n/).find((l) => l.startsWith("hole_id"));
  return { one, all: w.saves().at(-1), head };
};

test("SiO2 in both files", async () => {
  const { one, all, head } = await files("Si", "% SiO2");
  assert.match(head(one), /,SiO2_avg_%,/); assert.match(head(all), /,grade_x_length_SiO2_%_m,SiO2_avg_%/);
  assert.match(one.content, /; SiO2_avg_% is UNCUT, SiO2_avg_%_cut is the cut grade/); assert.match(head(one), /,SiO2_avg_%_cut,/); for (const f of [one, all]) assert.doesNotMatch(f.content, /avg_Si|Si__SiO2/);
});

test("copper's columns are as they were", async () => {
  const { one, all, head } = await files("Cu", "%");
  assert.match(head(one), /,avg_Cu_%,/); assert.match(head(all), /,grade_x_length_pct_m,avg_Cu_pct/);
});
