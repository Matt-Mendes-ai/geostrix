// TASKS.csv #5771 — a table whose depths look like feet and whose header names no unit: the dialog said so, and its gold Import took them as metres at one click (a log to 656 m in a 200 m
// hole). Import waits for Metres or Feet now, as under a feet CRS (#5400); in a drop the answer holds for the other files that show the same hint. SYNTHETIC holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { importUnitPlan, assayUnitPlan, unitLine } from "../src/lib/headerUnits.js";
import { drop, runImport, said } from "./helpers/importPipeline.mjs";

const collars = [1, 2, 3].map((n) => ({ hole_id: `DH-23-00${n}`, x: 500000 + n * 50, y: 6200000, z: 1000, length: 200, azimuth: 0, dip: -60 }));
const log = (k, from = "from", to = "to", value = "lith") => [`hole_id,${from},${to},${value}`, ...collars.flatMap((c) => [0, 50, 100, 150].map((d) => `${c.hole_id},${(d * k).toFixed(2)},${((d + 50) * k).toFixed(2)},AND`))].join("\n");
const FT = 3.28084, feet = { kind: "feet", ratio: FT, holes: 3, total: 3 };
const deepest = (rows) => Math.max(...rows.map((r) => r.to));
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replaceAll("\r\n", "\n");

test("the hint and a silent header: asked; an answer, or a header with a unit, settles it", () => {
  const data = (extra) => ({ target: "litho", mapping: { hole_id: "hole", from: "from", to: "to", value: "lith" }, depthUnitHint: feet, ...extra });
  const p = importUnitPlan(data(), false);
  assert.equal(p.mode, "ask"); assert.deepEqual(p.ask, ["from", "to"]); assert.equal(unitLine(p).line, "From, To: feet or metres?");
  assert.equal(importUnitPlan(data({ units: "m" }), false).mode, "m");
  assert.equal(importUnitPlan(data({ units: "ft" }), false).mode, "ft");
  assert.equal(importUnitPlan(data({ mapping: { from: "from_m", to: "to" } }), false).mode, "m");
  assert.equal(importUnitPlan(data({ mapping: { from: "from_ft", to: "to" } }), false).mode, "ft");
  assert.equal(importUnitPlan(data({ rowUnits: { from: "m", to: "m" } }), false).mode, "m");
  assert.equal(importUnitPlan(data({ depthUnitHint: { ...feet, kind: "metres" } }), false).mode, "m", "the other hint says nothing of a metre import");
  assert.equal(importUnitPlan(data({ depthUnitHint: undefined }), false).mode, "m");
  assert.deepEqual(importUnitPlan({ target: "survey", mapping: { depth: "depth" }, depthUnitHint: feet }, false).ask, ["depth"]);
});

test("the assay dialog the same", () => {
  const modal = { mapping: { from: "From", to: "To" } };
  assert.equal(assayUnitPlan(modal, false, feet).mode, "ask");
  assert.equal(assayUnitPlan({ ...modal, units: "ft" }, false, feet).mode, "ft");
  assert.equal(assayUnitPlan({ mapping: { from: "From (m)", to: "To (m)" } }, false, feet).mode, "m");
  assert.equal(assayUnitPlan(modal, false, null).mode, "m");
  assert.equal(assayUnitPlan({ ...modal, dropUnits: "ft" }, false, feet).mode, "ft", "answered for an earlier file of the drop");
  assert.equal(assayUnitPlan({ ...modal, dropUnits: "ft" }, false, null).mode, "m", "a file without the hint is not touched by it");
});

test("one file: nothing goes in until the unit is chosen", async () => {
  const rows = log(FT).split("\n").slice(1).map((l) => { const [hole_id, from, to, lith] = l.split(","); return { hole_id, from, to, lith }; });
  const modal = { target: "litho", headers: ["hole_id", "from", "to", "lith"], mapping: { hole_id: "hole_id", from: "from", to: "to", value: "lith" }, allRows: rows, file: new File([""], "litho.csv"), fileName: "litho.csv", depthUnitHint: feet };
  const go = (extra) => runImport({ collars, modal: { ...modal, ...extra } }, async (P) => { await P.commitImport(); await new Promise((r) => setTimeout(r, 200)); });
  const S = await go({});
  assert.equal((S.layers.litho || []).length, 0); assert.match(said(S), /feet or metres\?.*Nothing was imported/);
  assert.ok(Math.abs(deepest((await go({ units: "ft" })).layers.litho) - 200) < 0.01);
  assert.ok(Math.abs(deepest((await go({ units: "m" })).layers.litho) - 656.17) < 0.01);
});

test("a drop: the answer holds for the next file with the hint, not for one in metres", async () => {
  const files = { "litho.csv": log(FT), "alteration.csv": log(FT, "from", "to", "alteration"), "mineralization.csv": log(1, "from", "to", "mineral") };
  const full = (S) => ["litho", "alt", "mnlgy"].every((k) => S.layers[k]?.length);
  const S = await drop(files, { collars }, full, () => ({ units: "ft" }));
  assert.equal(S.asked.length, 1, "asked once");
  for (const k of ["litho", "alt", "mnlgy"]) assert.ok(Math.abs(deepest(S.layers[k]) - 200) < 0.01, k);
  const M = await drop(files, { collars }, full, () => ({ units: "m" }));
  assert.equal(M.asked.length, 1);
  assert.ok(Math.abs(deepest(M.layers.alt) - 656.17) < 0.01); assert.ok(Math.abs(deepest(M.layers.mnlgy) - 200) < 0.01);
});

test("a drop: a header that names its unit is not asked, whatever was answered before", async () => {
  const S = await drop({ "litho.csv": log(FT), "alteration.csv": log(FT, "from_ft", "to_ft", "alteration") }, { collars }, (s) => s.layers.litho?.length && s.layers.alt?.length, () => ({ units: "m" }));
  assert.equal(S.asked.length, 1); assert.ok(Math.abs(deepest(S.layers.alt) - 200) < 0.01);
});

test("wired: the hint follows the columns chosen; the drop's answer goes on to the assay import", () => {
  const map = read("../src/components/ImportMappingModal.jsx");
  assert.match(map, /const setMapping = [^\n]*withHint\(/); assert.match(map, /onChange\(withHint\(\{ \.\.\.modal, \.\.\.kindFields\([^\n]*, target, mapping/);
  assert.match(read("../src/components/AssayImportModal.jsx"), /assayUnitPlan\(modal, inFeet\(\), depthHint\)/);
  const pipe = read("../src/modules/viewer/importPipelineImpl.js"); // only the queue's end passes its answer on: a table dropped alone later is asked again
  assert.match(pipe, /const handOverAssays = \(depthUnits = null\)/); assert.match(pipe, /handOverAssays\(queue\.depthUnits\);/); assert.equal(pipe.match(/handOverAssays\(\);/g).length, 2);
  assert.match(read("../src/modules/GeochemModule.jsx"), /assayUnitPlan\(modal, inFeet\(project\), feetHint\)/);
});
