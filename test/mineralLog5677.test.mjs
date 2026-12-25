// TASKS.csv #5677 — a core scanner's mineral table averaged down a hole (docs/ideas/mineral-log.md): the number is the share of the readings, those that
// name no mineral counted, so every length adds up to 100. SYNTHETIC table, holes and minerals' shares.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { looksLikeMineralLog, readMineralTable, mineralOf, isNone, byCount, startKept } from "../src/lib/mineralLog/table.js";
import { averageReadings, intervalsOf, withMineralLog, mineralFields, isMineralLog, fieldFor, UNIT, OTHER, NO_MINERAL } from "../src/lib/mineralLog/average.js";
import { stackFields, stackParts } from "../src/lib/mineralLog/stack.js";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";
import { customView } from "./helpers/customView.mjs";
import { customCodeColour } from "../src/lib/customColour.js";

const M = ["Kaolinite", "Muscovite", "Chlorite", "Epidote", "Calcite"], HEAD = ["Depth (m)", "to depth", ...M.map((m) => `${m} (SWIR test Mineral)`), "Aspectral (SWIR test Mineral)"];
// 100 readings a metre for 4 m. In every 10: 4 kaolinite, 2 half muscovite half chlorite, 1 aspectral, 3 that name nothing
const line = (i, extra = []) => { const d = (i / 100).toFixed(3), k = i % 10, v = [0, 0, 0, 0, 0, 0]; if (k < 4) v[0] = 1; else if (k < 6) { v[1] = 0.5; v[2] = 0.5; } else if (k === 6) v[5] = 1; return [d, d, ...v, ...extra]; };
const table = (n = 400, head = HEAD, row = line) => [head, ...Array.from({ length: n }, (_, i) => row(i))].map((r) => r.join(",")).join("\n");
const collars = [{ hole_id: "DH-23-001", length: 3.5 }, { hole_id: "DH-23-002", length: 50 }, { hole_id: "DH-23-003" }];
const objects = (text) => { const [h, ...r] = text.split("\n").map((l) => l.split(",")); return [h, r.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]])))]; };
const f = fieldFor;

test("#5677 a mineral table is told from assays, a visual estimate, a log and spectra", () => {
  assert.ok(looksLikeMineralLog(...objects(table())));
  assert.ok(looksLikeMineralLog(...objects(table(400, HEAD, (i) => line(i).map((v, c) => (c > 1 ? v * 100 : v))))), "per cent shares too");
  const other = (head, row, n = 60) => looksLikeMineralLog(...objects(table(n, head, row)));
  assert.equal(other(["hole_id", "from", "to", "Au (ppm)", "Ag (ppm)", "Cu (ppm)", "Pb (ppm)", "Zn (ppm)"], (i) => ["DH-23-001", i, i + 1, 0.1 * i, 3, 40, 5, 6]), false, "assays");
  assert.equal(other(["hole_id", "from", "to", "Quartz (%)", "Feldspar (%)", "Biotite (%)", "Pyrite (%)", "Clay (%)"], (i) => ["DH-23-001", i, i + 1, 50, 30, 10, 5, 5]), false, "a geologist's estimate");
  assert.equal(other(["hole_id", "from", "to", "Quartz (visual)", "Feldspar (visual)", "Biotite (visual)", "Pyrite (visual)", "Unknown (visual)"], (i) => ["DH-23-001", i, i + 1, 50, 30, 10, 5, 5]), false, "metre by metre is no scanner");
  assert.equal(other(["depth", "gamma", "density", "neutron", "caliper", "sp"], (i) => [i / 100, 80, 2.7, 0.2, 96, 5]), false, "a log");
  assert.equal(other(["depth", ...Array.from({ length: 20 }, (_, k) => String(400 + 10 * k))], (i) => [i / 100, ...Array(20).fill(0.4)]), false, "spectra");
});

test("#5677 headers and classes: the mineral without its method; what names no mineral; no depths is refused", () => {
  assert.deepEqual(mineralOf("Goethite-2 (VNIR test Mineral)"), { name: "Goethite-2", method: "VNIR test Mineral" });
  assert.deepEqual(mineralOf("Kaolinite PX"), { name: "Kaolinite PX", method: "" });
  for (const n of ["Aspectral", "Not in library", "Noisy", "Dark", "Wood", "Unknown", "NULL", "WhiteMarker", "Marker pen", "IsaWhite", "PlasticChipTray"]) assert.ok(isNone(n), n);
  for (const n of ["Woodhouseite", "Kaolinite", "Muscovite", "Nacrite"]) assert.ok(!isNone(n), n);
  assert.equal(readMineralTable(table(50, ["Sample", ...HEAD.slice(1).map((h) => (h === "to depth" ? "index" : h))])).refused, "depth");
  assert.equal(readMineralTable("depth,a,b,c\n1,5,6,7\n2,8,9,10\n").refused, "minerals");
});

test("#5677 averages: shares of ALL readings, adding up to 100; equal from and to; the hole's end; few readings", () => {
  const t = readMineralTable(table());
  assert.equal(t.mid.length, 400); assert.equal(t.holes, null);
  assert.deepEqual(byCount(t).map((m) => [m.name, +m.share.toFixed(2)]), [["Kaolinite", 0.4], ["Muscovite", 0.2], ["Chlorite", 0.2]]);
  const kept = new Set(["Kaolinite", "Muscovite"]);
  const o = averageReadings(t, { holeId: "DH-23-002", kept, length: 1, collars });
  assert.deepEqual(o.rows.map((r) => [r.from, r.to, r.value, r.readings]), [[0, 1, "Kaolinite", 100], [1, 2, "Kaolinite", 100], [2, 3, "Kaolinite", 100], [3, 4, "Kaolinite", 100]]);
  assert.deepEqual(mineralFields(o.rows[0]).map((k) => o.rows[0][k]), [40, 10, 10, 40]); // Kaolinite, Muscovite, Other (chlorite), No mineral (aspectral + the unnamed)
  assert.equal(o.median, 100); assert.equal(o.below, 0);
  const short = averageReadings(t, { holeId: "dh-23-001", kept, length: 1, collars }); // ends at 3.5 m; the id in another case
  assert.equal(short.below, 44); // 3.56 m on: a reading within 5 cm of the end is kept
  assert.deepEqual([short.rows.at(-1).hole_id, short.rows.at(-1).to, short.rows.at(-1).readings], ["DH-23-001", 3.5, 56]);
  assert.equal(short.rows.at(-1).few_readings, undefined, "half a metre with its share of readings is not few");
  assert.deepEqual(averageReadings(t, { holeId: "DH-23-003", kept, length: 1, collars }).unchecked, ["DH-23-003"]);
  const whole = averageReadings(t, { holeId: "DH-23-004", kept, length: 1, collars: [{ hole_id: "DH-23-004", length: 3 }] });
  assert.deepEqual([whole.rows.length, whole.rows.at(-1).to, whole.rows.at(-1).readings], [3, 3, 106], "readings just past a hole of whole metres start no length of their own");
  assert.equal(averageReadings(t, { holeId: "nowhere", kept, length: 1, collars }).noHole, 400);
  // the second metre has 20 readings left: marked, and the third is a gap
  const gappy = readMineralTable([HEAD, ...Array.from({ length: 400 }, (_, i) => i).filter((i) => !(i >= 120 && i < 300)).map((i) => line(i))].map((r) => r.join(",")).join("\n"));
  const g = averageReadings(gappy, { holeId: "DH-23-002", kept, length: 1, collars });
  assert.deepEqual(g.rows.map((r) => [r.from, r.few_readings]), [[0, undefined], [1, "yes"], [3, undefined]]);
  const ft = averageReadings(t, { holeId: "DH-23-002", kept, length: 1, feet: true, collars });
  assert.equal(ft.rows.at(-1).to, 2); assert.equal(ft.readings, 400); // 4 ft = 1.22 m
});

test("#5677 the leading mineral: Other minerals when it is one not kept, No mineral under 5 % of the readings", () => {
  const row = (i) => { const v = [0, 0, 0, 0, 0, 0], k = i % 100; if (i < 100) { if (k < 60) v[3] = 1; } else if (k < 4) v[0] = 1; const d = (i / 100).toFixed(3); return [d, d, ...v]; };
  const t = readMineralTable(table(200, HEAD, row));
  const o = averageReadings(t, { holeId: "DH-23-002", kept: new Set(["Kaolinite"]), length: 1, collars });
  assert.deepEqual(o.rows.map((r) => r.value), [OTHER, NO_MINERAL]);
  assert.equal(o.rows[1][f("Kaolinite")], 4);
});

test("#5677 averaged over the assay intervals: outside them counted, one inside another passed over", () => {
  const assays = [{ hole_id: "DH-23-002", from: 0.5, to: 2 }, { hole_id: "DH-23-002", from: 1, to: 1.5 }, { hole_id: "DH-23-002", from: 2, to: 3 }, { hole_id: "DH-23-001", from: 0, to: 1 }];
  assert.deepEqual(intervalsOf(assays, "DH-23-002"), [[0.5, 2], [2, 3]]);
  const o = averageReadings(readMineralTable(table()), { holeId: "DH-23-002", kept: new Set(["Kaolinite"]), length: null, assays, collars });
  assert.deepEqual(o.rows.map((r) => [r.from, r.to, r.readings, r[f("Kaolinite")]]), [[0.5, 2, 150, 40], [2, 3, 100, 40]]);
  assert.equal(o.between, 150);
});

test("#5677 a table with its own hole column gives each hole its rows; decimal commas are read", () => {
  const head = ["Hole ID", ...HEAD], row = (i) => [i < 200 ? "DH-23-001" : "DH-23-002", ...line(i % 200)];
  const semi = [head, ...Array.from({ length: 400 }, (_, i) => row(i))].map((r) => r.map((c) => String(c).replace(".", ",")).join(";")).join("\n");
  const t = readMineralTable(semi);
  assert.deepEqual(t.holes, ["DH-23-001", "DH-23-002"]);
  const o = averageReadings(t, { kept: startKept(t), length: 2, collars });
  assert.deepEqual(o.rows.map((r) => [r.hole_id, r.from, r.to, r.readings, r[f("Muscovite")]]), [["DH-23-001", 0, 2, 200, 10], ["DH-23-002", 0, 2, 200, 10]]);
});

test("#5677 the layer: an ordinary one; another hole joins it, the same hole's rows are replaced, under its id, and the 3D View takes the new rows", () => {
  const rows = (h, v = 1) => [{ hole_id: h, from: 0, to: 1, value: "Kaolinite", [f("Kaolinite")]: v, [f(NO_MINERAL)]: 0 }];
  const one = withMineralLog([{ id: "a", name: "A", rows: [] }], { rows: rows("DH-23-001"), name: "Mineral log: SWIR", id: "m1" });
  assert.deepEqual(one.map((l) => l.id), ["a", "m1"]); assert.ok(isMineralLog(one[1].rows[0])); assert.ok(!isMineralLog({ value: "x", Kaolinite: 3 }));
  const two = withMineralLog(one, { rows: rows("DH-23-002"), name: "ignored", into: "m1" });
  assert.deepEqual([two[1].id, two[1].name, two[1].rows.map((r) => r.hole_id)], ["m1", "Mineral log: SWIR", ["DH-23-001", "DH-23-002"]]);
  const again = withMineralLog(two, { rows: rows("DH-23-001", 9), into: "m1" });
  const view = customView(), v1 = view.sync(one).list, v2 = view.sync(two).list, holes = (l) => l[1].rows.map((r) => r.hole_id); // #5718: the view shows the project's own list
  assert.deepEqual(holes(v2), ["DH-23-001", "DH-23-002"]); assert.notEqual(v2[1], v1[1], "new rows: built again"); assert.equal(v2[0], v1[0], "the other layer is not");
  assert.equal(view.sync(two).list[1], v2[1], "no change: not built again"); assert.deepEqual(holes(view.sync(one).list), ["DH-23-001"], "Undo: the old ones");
  assert.deepEqual(again[1].rows.map((r) => [r.hole_id, r[f("Kaolinite")]]), [["DH-23-002", 1], ["DH-23-001", 9]]);
});

test("#5677 the stacked bar: fills its width; a leading mineral has the 3D View's colour, all colours differ, No mineral is white", () => {
  const o = averageReadings(readMineralTable(table()), { holeId: "DH-23-002", kept: new Set(["Kaolinite", "Muscovite"]), length: 1, collars });
  const layer = { id: "m", name: "m", rows: o.rows }, fields = stackFields(layer), parts = stackParts(o.rows[0], fields, UNIT);
  assert.deepEqual(parts.map((p) => [p.name, p.pct, +p.x.toFixed(2), +p.w.toFixed(2)]), [["Kaolinite", 40, 0, 0.4], ["Muscovite", 10, 0.4, 0.1], [OTHER, 10, 0.5, 0.1], [NO_MINERAL, 40, 0.6, 0.4]]);
  assert.equal(parts[0].color, customCodeColour(layer, "value", "Kaolinite"));
  assert.equal(new Set(fields.map((x) => x.color)).size, fields.length); assert.equal(fields.at(-1).color, "#ffffff");
  const bare = { ...layer, rows: o.rows.map((r) => ({ ...r, [f(OTHER)]: 0 })) };
  assert.deepEqual(stackFields(bare).map((x) => x.name), ["Kaolinite", "Muscovite", NO_MINERAL], "the key names no Other minerals where no length has any");
});

test("#5677 an atlas page or hole sheet draws the stack with its key beside it; the depth scale is as without it", () => {
  const o = averageReadings(readMineralTable(table()), { holeId: "DH-23-002", kept: new Set(["Kaolinite", "Muscovite"]), length: 1, collars });
  const layer = { id: "m", name: "Mineral log: SWIR test", rows: o.rows }, opts = { holeId: "DH-23-002", collars, layers: { litho: [{ hole_id: "DH-23-002", from: 0, to: 50, value: "AND" }] } };
  const plain = buildStripLogSvgMarkup(opts), b = buildStripLogSvgMarkup({ ...opts, customTracks: [{ layer, numeric: false }] });
  assert.equal(b.height, plain.height); assert.equal(b.pxPerMeter, plain.pxPerMeter); assert.ok(b.width > plain.width + 90);
  assert.match(b.svg, /% of readings/);
  for (const w of ["SWIR test", "Kaolinite", "Muscovite", OTHER, NO_MINERAL]) assert.ok(b.svg.includes(`>${w}</text>`), w);
  const c = customCodeColour(layer, "value", "Kaolinite");
  assert.equal(b.svg.split(`fill="${c}"`).length - 1, 4 + 1, "four lengths and the key");
  assert.ok(!plain.svg.includes("% of readings"));
});

test("#5677 wired: the import hands the table to its dialog before the assay check, alone or in a drop; the strip log draws, keys and sends the stack", () => {
  const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  const imp = src("modules/viewer/importPipelineImpl.js");
  assert.equal((imp.match(/requestModuleAction\("mineral-log-open", \{ file \}\)/g) || []).length, 2);
  assert.ok(imp.indexOf("looksLikeMineralLog(headers, data)") < imp.indexOf("(looksLikeAssay(headers, file.name, data)"));
  assert.match(src("components/CorePhotosHost.jsx"), /"mineral-log-open"/);
  assert.match(src("components/CorePhotosHost.jsx"), /<SpectraDialog [^\n]*onMinerals=\{\(file\) => \{ setSpectra\(false\); setMineralFiles\(/); // refused there as mineral results: opened here
  assert.match(src("components/SpectraDialog.jsx"), /if \(table\.refused === "minerals"\) setMinerals\(f\);/);
  assert.equal((src("components/StripLog.jsx").match(/t\.kind === "stack"/g) || []).length, 4); // the export key, the sheet's legend, the key in the window, the bars
});
