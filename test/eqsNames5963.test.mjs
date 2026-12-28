// TASKS.csv #5963 — two equivalent-source grids of one survey, made with the same settings (say another source depth), had the same name: in the list, a legend and an
// export they could not be told apart. The second now has a number, as the other survey grids have (#2562). Made-up readings; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const answers = []; // a run waits here for its result
globalThis.__eqsRun = () => new Promise((done) => answers.push(() => done({ ok: true, data: grid() })));
const grid = () => ({ values: Buffer.from(new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]).buffer).toString("base64"), nx: 3, ny: 3, x0: 500000, yTop: 6200200, dx: 100, dy: 100, readings: 16, depth: 120, data_std: 2, rms_misfit: 0.1, within_block_rms: 0.1 });
const engine = { name: "engine", setup(b) {
  b.onResolve({ filter: /desktopJobs\.js$/ }, (a) => (/EqsGridBox/.test(a.importer) ? { path: "engine", namespace: "engine" } : null));
  b.onLoad({ filter: /.*/, namespace: "engine" }, () => ({ contents: "export const runPfieldsJob = () => globalThis.__eqsRun();", loader: "js" }));
} };
const B = await buildStore('export { default as SurveyCards } from "./src/modules/geophysics/SurveyCards.jsx"; export { default as MiddleName } from "./src/components/MiddleName.jsx";', { plugins: [engine] });
// a page to draw the grid's picture on, once the code is in (some of it looks for a real page as it loads)
globalThis.document ??= { activeElement: null, body: {} };
globalThis.document.createElement = () => ({ getContext: () => ({ putImageData() {} }), toDataURL: () => "data:image/png;base64,AA==" });
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
const rows = Array.from({ length: 16 }, (_, i) => ({ x: 500000 + (i % 4) * 60, y: 6200000 + Math.floor(i / 4) * 60, z: 340, value: 100 + i, _src: "Ground mag" }));
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));

// the box as the survey card draws it: with what the module hands to the card
const card = async (v) => {
  const { surveyKey } = await import("../src/lib/geophysSurveys.js"), key = surveyKey(rows[0]);
  v.put((s) => React.createElement(B.SurveyCards, { g: { paneSurveys: [{ key, count: 16, withZ: 16, min: 100, max: 115, lines: 0 }], otherSurveys: [], surveyList: [], rows, geophysSurveys: { [key]: { method: "mag", units: "nT" } }, updateGeophysSurvey() {}, setGeophysSurveys() {}, setLayers() {},
    setXyzError() {}, setError() {}, goToModule() {}, addRaster: s.addRaster, rasters: s.rasters, defaultElevation: 0, project: s.project, terrain: null, apparentMethods: new Set() } }));
  await wait();
  const button = (re) => v.root.findAll((n) => n.type === "button" && re.test(words(n)));
  button(/^Grid with equivalent sources…$/)[0].props.onClick();
  await until(() => button(/^Grid with equivalent sources$/)[0], "the box");
  return { run: async () => { const n = answers.length; button(/^Grid with equivalent sources$/)[0].props.onClick(); await until(() => answers.length > n, "the run"); }, shown: () => words(v.root.children) };
};

test("the same settings twice: two names, said as they are, kept in the project file", async () => {
  const v = await mount(B), c = await card(v);
  await c.run(); answers.at(-1)(); await until(() => v.s.rasters.length === 1, "the first grid"); await wait();
  await c.run(); answers.at(-1)(); await until(() => v.s.rasters.length === 2, "the second grid"); await wait();
  const names = v.s.rasters.map((r) => r.name);
  assert.match(names[0], /equivalent sources on the readings' surface \(\d+(\.\d+)? m cells\)$/, "the first as before");
  assert.equal(names[1], `${names[0]} (2)`);
  assert.ok(c.shown().includes(`"${names[1]}"`), "the message names the one just made");
  // saved and opened again
  let text = null; globalThis.desktop.saveFile = async (o) => { text = o.content ?? o.contents ?? o.data ?? o; return { ok: true, filePath: "C:/x/eqs.geostrix.json" }; };
  const saved = await v.s.saveProject(); assert.ok(saved.ok, JSON.stringify(saved)); assert.equal(typeof text, "string");
  await v.newTab(); assert.equal(v.s.rasters.length, 0);
  await v.s.openProject({ ok: true, content: text, filePath: "C:/x/copy.geostrix.json" }); await until(() => v.s.rasters.length === 2, "the project opened");
  assert.deepEqual(v.s.rasters.map((r) => r.name), names);
});

test("the number is seen where the long name is cut: the Maps card, StrixViewer's row and the list on the map", async () => {
  const v = await mount(B), name = "Ground mag.csv — equivalent sources on the readings' surface (25 m cells)";
  const parts = async (n) => { v.put(() => React.createElement(B.MiddleName, { name: n })); await wait(); const all = v.root.findAll((x) => x.type === "span"); assert.equal(words(all[0]), n, "the whole name is there"); return all.slice(1); };
  const two = (await parts(`${name} (2)`)).at(-1); assert.equal(words(two), " (2)"); assert.equal(two.props.style.flexShrink, 0, "never cut");
  assert.notEqual((await parts(name)).at(-1).props.style.flexShrink, 0);
  assert.equal(words((await parts("Survey of the northern block (2019)")).at(-1)).endsWith("(2019)"), true); // a year is part of the name
  assert.match(fs.readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8"), /gs-mapcard-row[^\n]*r\.colourStops[^\n]*<MiddleName name=\{r\.name\} \/>/);
});

test("a grid of that name that came in while the engine worked is seen too", async () => {
  const v = await mount(B), c = await card(v);
  await c.run(); answers.at(-1)(); await until(() => v.s.rasters.length === 1, "the first grid"); await wait();
  const first = v.s.rasters[0].name; v.s.removeRaster(v.s.rasters[0].id); await wait();
  await c.run(); v.s.addRaster({ name: first, bbox: [0, 0, 1, 1], dataUrl: "" }); await wait(); answers.at(-1)();
  await until(() => v.s.rasters.length === 2, "the grid"); assert.deepEqual(v.s.rasters.map((r) => r.name), [first, `${first} (2)`]);
});
