// TASKS.csv #5998 — a drill log with rock codes on every interval and magnetic susceptibility on most went in as susceptibility only, and the rock codes were not
// offered. The dialog offers every layer the table fills, each a tick; a second and third line of headings under the first become neither intervals nor codes. Made-up log.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guessMapping, guessTargetFor, namedLayers } from "../src/lib/layersImport.js";
import { companionLayers, companionsOn, companionPreset, companionColumnsOf, autoExtraFields, placedRows } from "../src/lib/viewer/autoExtras.js";
import { isNamedMineral } from "../src/lib/perMineralColumns.js";
import { parseTableText } from "../src/lib/tabular.js";
import { drop, runImport, said } from "./helpers/importPipeline.mjs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const HEAD = ["HOLE ID", "FROM", "TO", "LITH CODE", "ALTN MIN1", "VEIN %", "VEIN TYPE", "Mt%", "PY%", "MagSus", "COMMENT"];
const lines = [HEAD, ["", "SPATIAL", "", "LITHOLOGY", "ALTERATION", "VEINING", "", "MINERALISATION", "", "", "COMMENT"], ["Hole_ID", "From", "To", "Simplified rock type", "dominant alteration mineral", "vein %", "dominant vein form", "Mt %", "Py %", "MagSuss AVG", ""]];
const ROCK = ["ANDS", "RHYL", "GRAN"], collars = ["Q1", "Q2"].map((hole_id, i) => ({ hole_id, x: 500000 + i * 50, y: 6200000, z: 100, length: 60, azimuth: 0, dip: 60 }));
for (const h of ["Q1", "Q2"]) for (let i = 0; i < 6; i++) lines.push([h, i * 10, i * 10 + 10, ROCK[i % 3], i % 2 ? "Chl" : "Ser", i === 1 ? 2 : "", i === 1 ? "Pl" : "", i === 2 ? 5 : "", i > 2 ? 1 : "", i < 4 ? 100 + i : "", ""]);
for (let i = 0; i < 9; i++) lines.push(HEAD.map(() => ""));
const text = lines.map((l) => l.join("\t")).join("\n"), t = parseTableText(text);
const list = (k) => companionLayers(k, t.headers, t.rows, guessMapping(k, t.headers, t.rows));

test("the log still opens as susceptibility, and every other layer it fills is offered with its column", () => {
  assert.equal(guessTargetFor(t.headers, "21.csv", t.rows), "magsusc");
  assert.deepEqual(list("magsusc").map((c) => [c.target, c.column]), [["litho", "LITH CODE"], ["alt", "ALTN MIN1"], ["vein", "VEIN TYPE"], ["mnlgy", "Mt%, PY%"]]);
  assert.deepEqual(list("litho").map((c) => c.target), ["alt", "vein", "magsusc", "mnlgy"]);
  assert.deepEqual(companionColumnsOf(list("litho")), ["ALTN MIN1", "VEIN TYPE", "MagSus", "Mt%", "PY%"]);
});

test("names several layers share, free text, words in a number column, blank columns and tables with no From / To offer nothing", () => {
  const at = { hole_id: "h", from: "from", to: "to", value: "lithology" }, rows = [{ h: "A", from: 0, to: 1, lithology: "BAS", type: "x", unit: "u", rqd: "good", magsus: "", weathering: "a long remark about the weathering of it" }];
  assert.deepEqual(namedLayers(["h", "from", "to", "lithology", "type", "unit", "rqd", "magsus", "weathering"], rows, at), []);
  assert.deepEqual(companionLayers("magsusc", ["h", "depth", "magsus", "lithology"], [{ h: "A", depth: 1, magsus: 3, lithology: "BAS" }], { hole_id: "h", depth: "depth", value: "magsus" }), []);
  assert.deepEqual(companionLayers("survey", t.headers, t.rows, { hole_id: "HOLE ID" }), []);
  assert.deepEqual(["Py%", "MN_CPY_pct", "Mt (%)", "Vein %", "MINZ %", "Core %"].map(isNamedMineral), [true, true, true, false, false, false]);
});

test("a layer that holds another file's rows for these holes starts unticked, and all do on a layer's own button", () => {
  const all = list("magsusc"), layers = { litho: [{ hole_id: "Q1", from: 0, to: 5, value: "BAS", _src: "logging.csv" }] };
  assert.deepEqual(companionPreset(all, { layers, rows: t.rows, fileName: "21.csv" }), { companionsOff: ["litho"] });
  assert.deepEqual(companionPreset(all, { layers: {}, rows: t.rows, fileName: "21.csv" }), { companionsOff: undefined });
  assert.equal(companionPreset(all, { layers: {}, rows: t.rows, forced: true }).companionsOff.length, 4);
  assert.deepEqual(companionsOn(all, ["litho", "vein"]).map((c) => c.target), ["alt", "mnlgy"]);
});

test("the lines of headings are no rows: a column of numbers stays one", () => {
  assert.equal(placedRows(t.rows, { from: "FROM" }).length, 12);
  const kinds = Object.fromEntries(autoExtraFields(t.headers, t.rows, guessMapping("litho", t.headers)).map((f) => [f.column, f.type]));
  assert.equal(kinds["VEIN %"], "number"); assert.equal(kinds["Mt%"], "number"); assert.equal(kinds["ALTN MIN1"], "category");
});

test("dropped with another file: asked, not committed; Import puts every ticked layer in, with no heading among its codes", async () => {
  const S = await drop({ "21.csv": text, "z.csv": "hole_id,from,to,rqd_pct\nQ1,0,10,80\nQ2,0,10,90" }, { collars }, (s) => s.layers.mnlgy?.length && s.layers.geotech?.length, () => ({}));
  assert.equal(S.asked[0].target, "magsusc"); assert.equal(S.asked[0].companionsOff, undefined);
  assert.equal(S.layers.magsusc.length, 8);
  assert.equal(S.layers.litho.length, 12); assert.deepEqual([...new Set(S.layers.litho.map((r) => r.value))].sort(), ["ANDS", "GRAN", "RHYL"]);
  assert.deepEqual([...new Set(S.layers.alt.map((r) => r.value))].sort(), ["Chl", "Ser"]);
  assert.equal(S.layers.vein.length, 2);
  assert.deepEqual([...new Set(S.layers.mnlgy.map((r) => r.value))].sort(), ["MT", "PY"]); assert.equal(S.layers.mnlgy.length, 8);
  assert.match(said(S), /Lithology from LITH CODE \(12 rows\); Alteration from ALTN MIN1 \(12 rows\); /); // one message for the file: #6080
});

test("an unticked layer is left out", async () => {
  const S = await drop({ "21.csv": text }, { collars }, (s) => s.layers.litho?.length, () => ({ companionsOff: ["alt", "vein", "mnlgy"] }));
  assert.deepEqual(Object.keys(S.layers).filter((k) => S.layers[k]?.length).sort(), ["litho", "magsusc"]);
});

test("the dialog lists them, one tick each, in the words it had", () => {
  const m = read("src/components/ImportMappingModal.jsx");
  assert.match(m, /f\.key === "value" && companions\.map\(\(c\) => \(/);
  assert.match(m, /companionLayers\(target, headers, rows, cols\), \{ layers: storeLayers, rows, fileName: modal\.fileName \}/, "worked out again for another kind");
  assert.equal(typeof runImport, "function");
});
