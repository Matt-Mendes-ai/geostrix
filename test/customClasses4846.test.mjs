// TASKS.csv #4846 — a user wanted to classify soil Cu by their own values ("i want to edit the legend according to me"): surface samples had
// only a saved threshold or fixed percentiles. Custom classes: breaks typed in the element's unit (prefilled from the percentile cuts), a
// colour per class, the legend with the typed values, all samples together or per population; and a raster's typed classes.
import test from "node:test";
import assert from "node:assert/strict";
import { anomalyClasses, anomalyLegendGroup, ALL_SAMPLES, customDefaultColours } from "../src/lib/anomalyMap.js";
import fs from "node:fs";
import { startBreaks, classOfValue, breakLabels, niceBreak, classColours } from "../src/lib/classBreaks.js";
import { rasterRGBA, rasterStops, DEFAULT_RASTER_STYLE } from "../src/lib/rasterColour.js";
import { rasterLegendGroups } from "../src/lib/legendGroups.js";
import { colourFromStops } from "../src/lib/sampleGrid.js";

// 200 synthetic soils (Cu 10-400 ppm) and 50 stream sediments (Cu 5-60 ppm)
const S = [];
for (let i = 0; i < 200; i++) S.push({ x: i * 25, y: 0, medium: "soil", values: { Cu: 10 + ((i * 37) % 391) } });
for (let i = 0; i < 50; i++) S.push({ x: i * 25, y: 500, medium: "stream sediment", values: { Cu: 5 + ((i * 13) % 56) } });
const units = { Cu: "ppm" };

test("the helpers: rounded starting breaks, a break goes to the class above, labels with the unit", () => {
  assert.deepEqual([37.4, 1234, 0.0456, -12.6].map(niceBreak), [37, 1200, 0.046, -13]);
  const b = startBreaks(Array.from({ length: 101 }, (_, i) => i * 10));
  assert.deepEqual(b, [500, 750, 900, 950, 980]);
  assert.deepEqual([49.9, 50, 99, 100, 500].map((v) => classOfValue(v, [50, 100, 200])), [0, 1, 1, 2, 3]);
  assert.deepEqual(breakLabels([50, 100, 200], "ppm"), ["< 50 ppm", "50–100 ppm", "100–200 ppm", "≥ 200 ppm"]);
  assert.deepEqual(classColours(3, ["#112233", "red", null], (n) => Array(n).fill("#999999")), ["#112233", "#999999", "#999999"]);
});

test("Custom with nothing typed: all samples together, classes from the rounded percentile cuts, said as a start", () => {
  const a = anomalyClasses(S, { mode: "element", symbol: "Cu", scheme: "custom" }, { units });
  assert.deepEqual(a.custom.keys, [ALL_SAMPLES]);
  assert.deepEqual(a.custom.started, [ALL_SAMPLES]);
  const b = a.custom.breaks[ALL_SAMPLES];
  assert.ok(b.length >= 3 && b.every((v, i) => i === 0 || v > b[i - 1]), JSON.stringify(b));
  assert.equal(a.classes.length, b.length + 1);
  assert.match(a.classes[0].label, /^< [\d,.]+ ppm \(\d+\)$/);
  assert.match(a.label, /Cu \(ppm\): typed classes$/);
});

test("Custom with typed breaks: the classes, counts and legend follow the typed values; a picked colour is kept", () => {
  const cfg = { mode: "element", symbol: "Cu", scheme: "custom", custom: { Cu: { breaks: { [ALL_SAMPLES]: [200, 50, 100] }, colours: [null, "#00ff00"] } } };
  const a = anomalyClasses(S, cfg, { units });
  assert.deepEqual(a.custom.breaks[ALL_SAMPLES], [50, 100, 200]);
  assert.deepEqual(a.custom.started, []);
  assert.deepEqual(a.classes.map((c) => c.label.replace(/ \(\d+\)$/, "")), ["< 50 ppm", "50–100 ppm", "100–200 ppm", "≥ 200 ppm"]);
  const want = [0, 0, 0, 0];
  S.forEach((s) => { want[classOfValue(s.values.Cu, [50, 100, 200])]++; });
  assert.deepEqual(a.classes.map((c) => Number(c.label.match(/\((\d+)\)$/)[1])), want);
  S.forEach((s, i) => assert.equal(a.classOf[i], classOfValue(s.values.Cu, [50, 100, 200])));
  assert.equal(a.classes[1].color, "#00ff00");
  assert.equal(a.classes[0].color, customDefaultColours(4)[0]);
  assert.equal(a.anomalousFrom, 3);
});

test("Custom per population: soils on their typed breaks, streams from their own percentiles until typed", () => {
  const cfg = { mode: "element", symbol: "Cu", scheme: "custom", groupBy: "medium", custom: { Cu: { breaks: { soil: [100, 300] } } } };
  const a = anomalyClasses(S, cfg, { units });
  assert.deepEqual(a.custom.keys.sort(), ["soil", "stream sediment"]);
  assert.deepEqual(a.custom.started, ["stream sediment"]);
  assert.deepEqual(a.custom.breaks.soil, [100, 300]);
  const st = a.custom.breaks["stream sediment"];
  assert.ok(st.length >= 2 && st[st.length - 1] <= 60, JSON.stringify(st));
  assert.match(a.classes[0].label, /< 100 ppm soil/);
  assert.match(a.classes[0].label, /stream sediment/);
  S.forEach((s, i) => { if (s.medium === "soil") assert.equal(a.classOf[i], classOfValue(s.values.Cu, [100, 300])); });
});

test("a raster's typed classes: each cell in its class colour, stepped stops, and a legend of the typed values", () => {
  const values = Float32Array.from([5, 49, 50, 99, 100, 500, NaN]);
  const style = { ...DEFAULT_RASTER_STYLE, stretch: "classes", breaks: [50, 100], classColours: ["#000000", null, "#ffffff"] };
  const { rgba } = rasterRGBA(values, style);
  const px = (k) => `#${[0, 1, 2].map((c) => rgba[k * 4 + c].toString(16).padStart(2, "0")).join("")}`;
  assert.equal(px(0), "#000000"); assert.equal(px(1), "#000000");
  assert.equal(px(2), px(3)); assert.notEqual(px(2), "#000000"); assert.notEqual(px(2), "#ffffff");
  assert.equal(px(4), "#ffffff"); assert.equal(px(5), "#ffffff");
  assert.equal(rgba[6 * 4 + 3], 0);
  const stops = rasterStops(style, 5, 500);
  assert.deepEqual(stops.map((s) => s.value), [5, 50, 50, 100, 100, 500]);
  const g = rasterLegendGroups([{ id: "r1", name: "Cu IDW", grid: { nx: 7, ny: 1 }, unit: "ppm", colourStyle: style, colourRange: [5, 500], colourStops: stops }]);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].items.map((it) => it[0].replace(" ppm", "")), ["< 50", "50–100", "≥ 100"]);
  assert.deepEqual(g[0].items.map((it) => it[1]), ["#000000", px(2), "#ffffff"]);
});

test("the typed classes reach the legend and survive a save (the settings are JSON in layerStyles)", () => {
  const cfg = { mode: "element", symbol: "Cu", scheme: "custom", custom: { Cu: { breaks: { [ALL_SAMPLES]: [50, 100, 200] }, colours: ["#123456"] } } };
  const a = anomalyClasses(S, cfg, { units }), b = anomalyClasses(S, JSON.parse(JSON.stringify(cfg)), { units });
  assert.deepEqual(b.classes, a.classes);
  const g = anomalyLegendGroup(a);
  assert.deepEqual(g.items.slice(0, 4).map((it) => it[0].replace(/ \(\d+\)$/, "")), ["< 50 ppm", "50–100 ppm", "100–200 ppm", "≥ 200 ppm"]);
  assert.equal(g.items[0][1], "#123456");
});

test("the panels offer them: Custom in the samples' Classes, Typed classes in a raster's Stretch", () => {
  const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
  assert.match(read("../src/components/SurfaceAnomalyControls.jsx"), /<option value="custom">\{tr\("Custom"\)\}<\/option>/);
  assert.match(read("../src/components/RasterColourControls.jsx"), /<option value="classes">\{tr\("Typed classes"\)\}<\/option>/);
  assert.match(read("../src/components/RasterColourControls.jsx"), /decades > 1 && style\.stretch !== "log" && style\.stretch !== "classes"/); // no log-scale hint under typed classes
});

test("a sample on a raster's typed classes takes its class colour, a break value the class above (as the grid cell does)", () => {
  const style = { ...DEFAULT_RASTER_STYLE, stretch: "classes", breaks: [50, 100], classColours: ["#000000", "#808080", "#ffffff"] };
  const stops = rasterStops(style, 5, 500);
  for (const log of [false, true]) assert.deepEqual([5, 49, 50, 99, 100, 500].map((v) => colourFromStops(stops, v, log)), ["#000000", "#000000", "#808080", "#808080", "#ffffff", "#ffffff"]);
});

test("Custom with 'All samples (one population)' chosen is the same as no choice; the panel does not list it twice", () => {
  const a = anomalyClasses(S, { mode: "element", symbol: "Cu", scheme: "custom", groupBy: "none" }, { units });
  assert.deepEqual(a.custom.keys, [ALL_SAMPLES]);
  assert.match(a.label, /typed classes$/);
  assert.match(fs.readFileSync(new URL("../src/components/SurfaceAnomalyControls.jsx", import.meta.url), "utf8"), /\.filter\(\(o\) => !\(cfg\.scheme === "custom" && o\.value === "none"\)/);
});

test("the Maps figure lists a classed grid's classes", () => {
  const s = fs.readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8");
  assert.match(s, /f\.r\.colourStyle\?\.stretch === "classes"/);
  assert.match(s, /breakLabels\(breaks, unit\)/);
});
