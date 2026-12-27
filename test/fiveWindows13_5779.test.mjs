// TASKS.csv #5779 (group 13, as Matt approved) — Add photos, the Core orientation calculator, Mineral log, Spectra and Contact picks, each on one screen: mounted for real, with made-up data
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";

const h = React.createElement;
globalThis.Worker = undefined; // the readers run on this thread
const load = async (f) => (await loadWindow(`${f}.jsx`)).default;
const [Photos, Calculator, MineralLog, Spectra, Picks] = [await load("CorePhotosDialog"), await load("CoreOrientationCalculator"), await load("MineralLogDialog"), await load("SpectraDialog"), await load("BoundaryInterceptsModal")];
afterEach(closeWindows);
const file = (name, text) => ({ name, arrayBuffer: async () => new TextEncoder().encode(text).buffer, text: async () => text });
const give = async (w, f, k = 0) => { await w.act(() => w.host((n) => n.type === "input" && n.props.type === "file")[k].props.onChange({ target: { files: [f], value: "" } })); await wait(200); };
const gold = (w) => w.host((n) => /gs-btn--primary/.test(n.props.className || ""))[0];
const oneScreen = (w) => assert.doesNotMatch(w.text(), /Next|Back/);

// ---- Add photos
const photos = async (rels, o = {}) => {
  globalThis.desktop = { photoRead() {}, photoPickFolder: async () => ({ ok: true, abs: "C:/OneDrive/p", rel: "p", name: "p" }), photoScan: async () => ({ ok: true, files: rels.map((rel, i) => ({ rel, size: 100 + i, mtime: 5 })), others: o.others || 0, truncated: !!o.truncated }), photoOpenRoot: async () => ({ ok: true, found: true }) };
  const w = await openWindow(h(Photos, { onClose() {}, onAdded() {} }), { collars: [{ hole_id: "DH-01", length: 100 }, { hole_id: "DH-02", length: 60 }], project: {}, workspaceTabs: [], projectCorePhotos: { roots: [], items: [] } });
  await w.click("Choose folder…"); await wait(60);
  return w;
};
const named = [0, 5, 10, 15].map((d) => `DH-01_${d}-${d + 5}.jpg`);

test("Add photos: folder, checks and the gold button on one screen; the counts are the filters, problems first", async () => {
  const w = await photos([...named, "DH-09_0-5.jpg", "DH-02_70-74.jpg"], { others: 3, truncated: true });
  oneScreen(w);
  const chip = (s) => w.has("data-photo-status", s)[0];
  assert.equal(chip("ok").props["aria-pressed"], false, "problems are shown first");
  assert.equal(chip("unknownHole").props["aria-pressed"], true);
  assert.match(w.text(), /DH-09_0-5\.jpg/);
  assert.doesNotMatch(w.text(), /DH-01_0-5\.jpg/);
  await w.act(() => chip("ok").props.onClick());
  assert.match(w.text(), /DH-01_0-5\.jpg/);
  assert.match(w.text(), /50,000/, "the first 50,000 files are said");
  assert.match(w.text(), /Other files\s*3/);
  assert.equal(gold(w).props.disabled, false);
});

test("Add photos: with no problem the ready ones are shown, and a folder without photos says so", async () => {
  const w = await photos(named);
  assert.match(w.text(), /DH-01_0-5\.jpg/);
  closeWindows();
  const none = await photos([]);
  assert.match(none.text(), /No photos/);
  assert.equal(gold(none).props.disabled, true);
});

test("Add photos: depths from a table, on the same screen; its rows that no file answers are counted", async () => {
  const w = await photos(["a.jpg", "b.jpg", "c.jpg"]);
  await w.set("Depths from", "table");
  await give(w, file("t.csv", "Hole,From,To,File\nDH-01,0,5,a.jpg\nDH-01,5,10,b.jpg"));
  assert.match(w.text(), /Not in the table\s*1/);
  await w.act(() => gold(w).props.onClick({})); await wait(120);
  assert.deepEqual(w.store().projectCorePhotos.items.map((i) => [i.hole_id, i.from, i.to]), [["DH-01", 0, 5], ["DH-01", 5, 10]]);
});

// ---- the calculator
const calc = (o = {}) => openWindow(h(Calculator, { collars: o.collars || [{ hole_id: "DH-01", x: 0, y: 0, z: 0, length: 100 }], survey: [{ hole_id: "DH-01", depth: 0, azimuth: 90, dip: 60 }, { hole_id: "DH-01", depth: 100, azimuth: 90, dip: 60 }],
  fieldStructuralRefs: o.refs || [], addFieldRef() {}, removeFieldRef() {}, onSaveStructurePick: o.save || (() => {}), onClose() {} }), { project: { crsSet: true, epsg: 26910 } });
const put = (w, name, v, k = 0) => w.act(() => w.root.findAll((n) => typeof n.type === "function" && n.props["aria-label"] === name && "allowEmpty" in n.props)[k].props.onChange(v));
const holeBox = (w) => w.root.findByProps({ "aria-label": "Hole for the core orientation" });

test("the calculator says what is still needed, then three figures; it saves only with a hole and a depth", async () => {
  let saved = null;
  const w = await calc({ save: (p) => { saved = p; } });
  assert.match(w.text(), /True dip—/);
  assert.match(w.text(), /Needed: .*Known structure: Dip direction \(°\), Dip \(°\), Alpha \(°\), Beta \(°\) · Structure to orient: Alpha \(°\), Beta \(°\)/);
  await put(w, "Hole azimuth (°)", 90); await put(w, "Hole dip (0-90°)", 60);
  for (const [n, v, k] of [["Dip direction (°)", 106], ["Dip (°)", 74], ["Alpha (°)", 44], ["Beta (°)", 20], ["Alpha (°)", 50, 1], ["Beta (°)", 164, 1]]) await put(w, n, v, k);
  assert.match(w.text(), /True dip15\.2°Dip direction32\.1°Alpha check31\.1° off/);
  assert.match(w.text(), /Over 5° off: is this really the same structure\?/);
  assert.equal(gold(w).props.disabled, true, "manual entry is not saved");
  await w.act(() => holeBox(w).props.onChange({ target: { value: "DH-01" } })); await put(w, "Depth (m)", 40);
  assert.match(w.text(), /from the survey/);
  await w.act(() => gold(w).props.onClick({}));
  assert.deepEqual([saved.hole_id, saved.depth, saved.dip, saved.azimuth], ["DH-01", 40, 15.21, 32.08]);
});

test("a long hole list is typed in: a half-typed name picks no hole, an unknown one is said", async () => {
  const collars = Array.from({ length: 40 }, (_, i) => ({ hole_id: `DH-${100 + i}`, x: 0, y: 0, z: 0, azimuth: 45, dip: 60, length: 50 }));
  const w = await calc({ collars });
  await put(w, "Depth (m)", 10); // azimuth and dip are read at a depth
  const type = (value) => w.act(() => holeBox(w).props.onChange({ target: { value } }));
  await type("dh-107");
  assert.equal(holeBox(w).props.value, "DH-107");
  assert.match(w.text(), /from the collar/);
  await type("DH-1");
  assert.equal(holeBox(w).props.value, "DH-1");
  assert.doesNotMatch(w.text(), /Not in the hole list/, "still being typed");
  await type("ZZ");
  assert.match(w.text(), /Not in the hole list: ZZ/);
});

// ---- Mineral log
const M = ["Kaolinite", "Muscovite", "Chlorite", "Epidote", "Calcite"];
const minerals = () => [["Depth (m)", "to depth", ...M.map((m) => `${m} (SWIR test Mineral)`), "Aspectral (SWIR test Mineral)"], ...Array.from({ length: 400 }, (_, i) => { const d = (i / 20).toFixed(3), k = i % 10, v = [0, 0, 0, 0, 0, 0]; if (k < 4) v[0] = 1; else if (k < 6) { v[1] = 0.5; v[2] = 0.5; } else if (k === 6) v[5] = 1; return [d, d, ...v]; })].map((r) => r.join(",")).join("\n");

test("Mineral log: a bar beside each per cent, the numbers as chips, one line for what is left out with its tick", async () => {
  const w = await openWindow(h(MineralLog, { file: file("scan.csv", minerals()), onClose() {} }), { collars: [{ hole_id: "DH-01", length: 12 }], assays: [], customLayers: [] });
  await wait(200);
  assert.ok(w.has("data-ml-bar").length >= 3);
  await w.act(() => w.has("data-ml-hole")[0].props.onChange({ target: { value: "DH-01" } }));
  assert.match(w.text(), /Readings 400/);
  assert.match(w.text(), /Readings per length about 20/);
  assert.match(w.text(), /Left out \d+: past the end of hole/);
  assert.equal(gold(w).props.disabled, true, "asked first: hole and unit");
  await w.act(() => w.has("data-ml-anyway")[0].props.onChange({ target: { checked: true } }));
  assert.equal(gold(w).props.disabled, false);
});

// ---- Spectra
test("Spectra: chips and one line that names the unknown holes; added, the likely minerals as chips and the file in the list", async () => {
  const wl = Array.from({ length: 60 }, (_, i) => 2060 + i * 6), v = (w) => (0.5 - 0.2 * Math.exp(-(((w - 2208) / 25) ** 2))).toFixed(4);
  const text = ["Hole,Depth," + wl.join(","), ...Array.from({ length: 8 }, (_, i) => [i === 3 ? "DH-77" : "DH-01", i === 5 ? 500 : i, ...wl.map(v)].join(","))].join("\n");
  const w = await openWindow(h(Spectra, { onClose() {} }), { collars: [{ hole_id: "DH-01", length: 100 }], project: {}, customLayers: [] });
  await give(w, file("sp.csv", text));
  assert.match(w.text(), /Readings 6/);
  assert.match(w.text(), /Holes 1/);
  assert.match(w.text(), /Left out 2: no such hole 1 \(DH-77\) · past the end of hole 1/);
  await w.act(() => gold(w).props.onClick({})); await wait(700);
  assert.ok(w.has("data-spectra-done").length, "what the readings are likely to be");
  assert.equal(w.store().projectSpectra.sets[0].hole.length, 6);
});

// ---- Contact picks
test("Contact picks: named tick boxes; Soft waits while a pick is left out; the set column and its buttons come with a set", async () => {
  const calls = [], log = (k) => (...a) => { calls.push([k, ...a]); return "B"; };
  const picks = ["a", "b", "c"].map((id, i) => ({ id, layerKey: "litho", layerLabel: "Lithology", hole_id: "DH-01", unit: "AND", from: i, x: 1, y: 2, z: 3 }));
  const w = await openWindow(h(Picks, { getIntercepts: () => picks, excludedIntercepts: ["b"], softIntercepts: ["c"], interceptSets: [{ id: "S", name: "Upper", ids: ["a"] }], onToggle: log("use"), onToggleSoft: log("soft"), onToggleInSet: log("in"), onSetMembership: log("many"), onAddSet: log("add"), onRenameSet() {}, onDeleteSet() {}, onCancel() {} }), { project: {} });
  const heads = () => w.host((n) => n.type === "th").map(w.words);
  assert.deepEqual(heads(), ["Use", "Soft", "Layer", "Hole", "Unit", "From (m)", "X", "Y", "Z"]);
  assert.match(w.text(), /Picks 3.*Left out 1.*Soft 1/);
  assert.equal(w.one("input", "Soft: DH-01 AND 1.0").props.disabled, true);
  await w.tick("Use: DH-01 AND 0.0"); await w.tick("Soft: DH-01 AND 0.0");
  await w.set("Intercept set being edited", "S");
  assert.equal(heads()[2], "In the set");
  await w.tick("In the set: DH-01 AND 2.0"); await w.click("Add the 3 shown"); await w.click("Remove the 3 shown");
  assert.deepEqual(calls, [["use", "a"], ["soft", "a"], ["in", "S", "c"], ["many", "S", ["a", "b", "c"], true], ["many", "S", ["a", "b", "c"], false]]);
});
