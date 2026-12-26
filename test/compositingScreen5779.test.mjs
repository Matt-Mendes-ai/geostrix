// TASKS.csv #5779 — Downhole compositing in one window, as Matt approved. Mounted: every setting is on the screen, everything the three steps said or offered still appears when
// the project calls for it, and the table, the file and the layer are the library's. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";
import { compositeDownhole } from "../src/lib/geochem.js";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const { default: CompositingModal } = await loadWindow("CompositingModal.jsx");
test.afterEach(closeWindows);

const HOLES = ["H1", "H2"], el = (...s) => s.map((x) => ({ symbol: x, unit: "ppm" }));
const collars = HOLES.map((h, i) => ({ hole_id: h, easting: 500000 + i * 50, northing: 6000000, elevation: 900, max_depth: 20.5, azimuth: 0, dip: -90, visible: true }));
const drill = () => HOLES.flatMap((h, k) => Array.from({ length: 21 }, (_, i) => ({ hole_id: h, from: i, to: i === 20 ? 20.5 : i + 1, values: { Au: i % 9 === 4 ? 40 + i + k : 0.2 + ((i * 7) % 11) / 5, Cu: 100 + i } })));
const project = (over = {}) => ({ collars, survey: [], assays: drill(), assayElements: el("Au", "Cu"), layers: {}, customLayers: [], desurveyMethod: "minimum", project: { name: "Made up" }, ...over });
const open = async (over) => { const s = project(over); const w = await openWindow(React.createElement(CompositingModal, { onClose() {}, assays: s.assays, assayElements: s.assayElements, layers: s.layers, collars: s.collars }), s); await w.act(() => wait(60)); return w; };
const change = async (w, f) => { await f(); await w.act(() => wait(60)); };
const table = (w) => w.has("data-composites")[0].findAll((n) => n.type === "tr").map((r) => r.findAll((c) => c.type === "td").map((c) => w.words(c))).filter((r) => r.length > 4);

test("one screen: the settings, the counts and the table together, with the library's composites; the commonest length is marked", async () => {
  const w = await open();
  for (const [t, n] of [["select", "Element"], ["input", "Length (m)"], ["select", "Honour domain"], ["input", /^High-grade cap/], ["input", "Min coverage (%)"], ["select", "Short end piece"], ["select", "Weight grades by"], ["input", "Include QC samples"]]) assert.ok(w.named(t, n).length, String(n));
  assert.match(w.text(), /Length \(m\) suggested/);
  const lib = compositeDownhole(drill(), "Au", "ppm", { Au: "ppm" }, { length: 1, minCoverage: 0.5 }), t = table(w);
  assert.match(w.text(), new RegExp(`Composites ${lib.length}Holes 2Assay intervals 42Shorter than 1 m 2`));
  assert.equal(t.length, lib.length); assert.deepEqual(t[4].slice(0, 4), ["H1", "4.00", "5.00", "1.00"]); assert.equal(Number(t[4][4]), lib[4].avgGrade); assert.equal(t[4][5], "100 %");
  await change(w, () => w.set("Length (m)", 2, "input")); assert.doesNotMatch(w.text(), /suggested/); assert.match(w.text(), /Composites 22/); assert.match(w.text(), /Shorter than 2 m 2/);
});

test("another element joins the same table; over 16 of them come from a list", async () => {
  const w = await open(); await change(w, () => w.click("Cu")); assert.match(w.text(), /Cu coverage/); assert.equal(table(w)[0].length, 8);
  const many = Array.from({ length: 20 }, (_, i) => `E${i}`), a = drill().map((r) => ({ ...r, values: { ...r.values, ...Object.fromEntries(many.map((m, i) => [m, i + 1])) } }));
  closeWindows(); const v = await open({ assays: a, assayElements: el("Au", ...many) }); assert.equal(v.named("button", "E3").length, 0);
  await change(v, () => v.set("Add an element", "E3")); assert.equal(v.one("button", "E3").props["aria-pressed"], true); assert.match(v.text(), /E3 coverage/); assert.match(v.text(), /19 more/);
});

test("the cap: both percentile buttons with the metal they remove, the line of what it cut, its warning, the metal at risk", async () => {
  const w = await open(); assert.match(w.text(), /P97\.5 = \S+\s*\(−\d+\.\d % metal\)/); assert.match(w.text(), /P99 = /); assert.match(w.text(), /Metal at risk/);
  await change(w, () => w.set(/^High-grade cap/, 2, "input")); assert.match(w.text(), /Cap 2 \S+: \d+ of 42 samples capped, \d+\.\d % of the metal removed\./); assert.match(w.text(), /More than scattered outliers usually hold/);
  assert.ok(Math.max(...table(w).map((r) => Number(r[4]))) <= 2);
});

test("a mostly barren column says what the percentiles are of", async () => {
  const a = Array.from({ length: 300 }, (_, i) => ({ hole_id: HOLES[i % 2], from: Math.floor(i / 2), to: Math.floor(i / 2) + 1, values: { Au: i % 5 === 0 ? 3 + ((i * 13) % 17) / 4 : 0.004 + ((i * 7) % 9) / 3000 } }));
  const w = await open({ assays: a, assayElements: el("Au"), collars: collars.map((c) => ({ ...c, max_depth: 150 })) });
  const s = w.one("select", "Cap percentiles of"); assert.match(w.words(s), /the 60 mineralized samples \(≥ .*\)all samples/);
  const before = w.words(w.named("button", /^P97\.5/)[0]); await change(w, () => w.set("Cap percentiles of", "all")); assert.notEqual(w.words(w.named("button", /^P97\.5/)[0]), before);
  assert.match(w.text(), /1 changed: Cap percentiles of/);
});

test("short end pieces: the length they are judged by appears, and what was added or dropped is counted", async () => {
  const w = await open(); assert.equal(w.named("input", "when under (m)").length, 0);
  await change(w, () => w.set("Short end piece", "merge")); assert.equal(w.named("input", "when under (m)").length, 1); assert.match(w.text(), /2 short end piece\(s\) were added to the composite above\./);
  await change(w, () => w.set("Short end piece", "drop")); assert.match(w.text(), /2 short end piece\(s\) were dropped\./); assert.match(w.text(), /1 changed: Short end piece/);
});

test("duplicates and conflicts, windows left out, QC, pXRF, density: each said in sight, never in the fold", async () => {
  const a = drill(), density = HOLES.flatMap((h) => [{ hole_id: h, from: 0, to: 5, value: 2.7 }, { hole_id: h, from: 5, to: 9, value: 3.4 }]);
  a.push({ ...a[2] }, { ...a[3], values: { Au: 9, Cu: 1 } }, { hole_id: "STD-1", from: 0, to: 1, sample_type: "standard", values: { Au: 5, Cu: 5 } }, { hole_id: "H1", from: 0, to: 1, source: "pXRF", is_pxrf: true, isPxrf: true, values: { Cu: 7 } });
  a.splice(10, 1, { hole_id: "H1", from: 10, to: 10.3, values: { Au: 1, Cu: 4 } });
  const w = await open({ assays: a, layers: { sg: density } });
  const box = w.words(w.has("data-doubles")[0]); assert.match(box, /1 interval\(s\) imported twice count once/); assert.match(box, /1 interval\(s\) with different results .*conflict_m/);
  for (const r of [/1 window\(s\) that held some Au sample were left out for being under 50 % covered\./, /QC samples left out 1/, /1 pXRF reading\(s\) left out: lab assays only\./, /composite\(s\) have no density reading\./, /Density \(t\/m³\)/]) assert.match(w.text(), r);
  const fold = w.words(w.has("data-fine-tune")[0]); assert.doesNotMatch(fold, /left out for|imported twice|no density reading/);
  await change(w, () => w.set("Weight grades by", "density")); assert.match(w.text(), /Grades weighted by length × density\./);
  await change(w, () => w.tick("Include QC samples")); assert.match(w.text(), /QC samples included 1/); assert.ok(table(w).some((r) => r[0] === "STD-1"));
  await change(w, () => w.set("Min coverage (%)", 10, "input")); assert.ok(table(w).some((r) => r[5] === "30 %")); assert.doesNotMatch(w.text(), /were left out for being/);
});

test("with no density layer the choice is there, greyed, with the reason", async () => {
  const w = await open(), s = w.one("select", "Weight grades by"); assert.equal(s.findAll((n) => n.type === "option" && n.props.value === "density")[0].props.disabled, true); assert.doesNotMatch(w.text(), /Density \(t\/m³\)/);
  assert.ok(readSrc("src/components/CompositingModal.jsx").includes('tr("Length × density needs a Specific gravity layer.")'));
});

test("Keep as a layer says what it made, the file has its header lines and columns, Close closes; nothing assayed says so", async () => {
  const w = await open(); await change(w, () => w.click("Keep as a layer")); assert.match(w.text(), /Added the layer "Composites 1 m: Au": 42 composites\./);
  assert.equal(w.store().customLayers.length, 1); assert.equal(w.store().customLayers[0].rows.length, 42);
  await change(w, () => w.click("Export composites (CSV)")); const f = w.saves().at(-1); assert.equal(f.suggestedName, "composites_Au_1m.csv"); assert.match(f.content, /hole_id,from,to,length_m,avg_Au_ppm,coverage_pct,conflict_m/);
  assert.equal(w.has("data-csv-options").length, 1); assert.equal(w.named("button", "Close").length > 0, true);
  closeWindows(); const none = await open({ assays: [], assayElements: [] }); assert.match(none.text(), /No assay elements loaded/); assert.equal(none.one("button", "Export composites (CSV)").props.disabled, true);
});

test("the ? is three short lines and follows the hole type", async () => {
  const ask = (w) => w.act(() => w.host((n) => n.type === "button" && w.words(n) === "?")[0].props.onClick());
  const w = await open(); await ask(w); assert.match(w.text(), /Takes every hole with lab assays/); assert.match(w.text(), /Unsampled core is left out of the average/); closeWindows();
  const c = await open({ collars: collars.map((x) => ({ ...x, attrs: { "hole type": "Reverse circulation" } })) }); await ask(c); assert.match(c.text(), /Unsampled chips are left out of the average/);
});

test("the list in a closed fold's name goes once it is open", () => {
  assert.match(readSrc("src/styles/app.css"), /details\[open\] > summary > \.gs-fold-holds \{ display: none; \}/); assert.match(readSrc("src/components/AdvancedFold.jsx"), /gs-fold-holds/);
  assert.deepEqual(localeMissing(["Also composite", "Length (m)", "Keep as a layer", "Fine-tune… (coverage, short end piece, weighting, QC samples, metal at risk)", "Cap percentiles of", "Shorter than {len} m"]), []);
});
