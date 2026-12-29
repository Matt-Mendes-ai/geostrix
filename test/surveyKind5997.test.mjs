// TASKS.csv #5997 — a survey table with MAG_AZI and GRID_AZI (no "azimuth" in either name) opened as structure planes; switched to Survey, the dialog kept
// "Negative = down" for dips of +60, so the holes would point up, and read the magnetic azimuth. Made-up stations.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guessTargetFor, guessTarget, guessMapping } from "../src/lib/layersImport.js";
import { detectAzimuthRef } from "../src/lib/azimuthRef.js";
import { azimuthColumn, kindFields, northFields } from "../src/lib/viewer/kindFields.js";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const H = ["HOLE_ID", "DEPTH", "MAG_AZI", "GRID_AZI", "DIP", "METHOD"];
const row = (h, d, m, g, dip, by = "") => ({ HOLE_ID: h, DEPTH: d, MAG_AZI: m, GRID_AZI: g, DIP: dip, METHOD: by });
const blank = Object.fromEntries(H.map((h) => [h, ""]));
const rows = [row("R1", 0, 262, 270, 60), row("R1", 180, 262, 270, 56.5, "MAG"), row("R2", 0, 278, 286, 61.5), row("R2", 160, 278, 286, 60.5, "MAG"), ...Array.from({ length: 40 }, () => ({ ...blank }))];

test("MAG_AZI / GRID_AZI with a depth and a dip: a survey", () => {
  assert.equal(guessTargetFor(H, "23.csv", rows), "survey");
  for (const az of ["Azi_Grid", "AZ_TRUE", "UTM_AZ", "MGA_AZI", "Azi Mag"]) assert.equal(guessTarget(["Hole", "Depth", az, "Dip"]), "survey", az);
  assert.equal(guessTarget(["Hole", "Depth", "GRID_AZI", "DIP", "Structure_Type"]), "structure");
  assert.equal(guessTarget(["Hole", "Depth", "GRID_AZI", "Alpha", "Dip"]), "structure");
});

test("empty lines under the table do not make a full azimuth column a half-filled one", () => {
  assert.deepEqual(detectAzimuthRef(H, rows), { ref: "grid", col: "GRID_AZI", mixed: false, azimuthCol: "GRID_AZI", also: [{ col: "MAG_AZI", ref: "magnetic" }] });
  assert.equal(detectAzimuthRef(H, [...rows, row("R3", 0, 100, "", 60)]).mixed, true, "a station without one still does");
});

test("structure planes changed to Survey: grid azimuth, grid north, positive = down; and back", () => {
  const map = azimuthColumn("survey", H, rows, guessMapping("survey", H, rows));
  assert.equal(map.azimuth, "GRID_AZI");
  const was = { target: "structure", dipConvention: "neg_down", azimuthRef: "magnetic", azimuthRefFrom: "METHOD", azimuthToolsCol: "METHOD" };
  const now = { ...was, ...kindFields("survey", H, rows, map, {}) };
  assert.deepEqual([now.azimuthRef, now.azimuthRefFrom, now.azimuthRefAlso, now.azimuthToolsCol, now.dipConvention, now.dipGuess], ["grid", "GRID_AZI", [{ col: "MAG_AZI", ref: "magnetic" }], undefined, "pos_down", { n: 4 }]);
  assert.deepEqual([rows[0][map.azimuth], rows[0][map.dip]], [270, 60], "270 grid, 60 down (positive = down keeps the sign)");
  const back = { ...now, ...kindFields("litho", H, rows, {}, {}) };
  assert.deepEqual([back.azimuthRef, back.dipConvention, back.dipGuess], [undefined, "neg_down", undefined]);
});

test("a file that names no north takes the project's, as on a first open", () => {
  const project = { azimuthNorth: { survey: { ref: "magnetic", date: "2020-05-01" } } };
  assert.deepEqual(northFields("survey", ["h", "depth", "azimuth", "dip"], [{ azimuth: 10 }], project), { azimuthRef: "magnetic", azimuthDate: "2020-05-01" });
  assert.deepEqual(northFields("litho", ["h"], [], project), {});
});

test("the dialog and the import read the same rules", () => {
  assert.match(read("src/components/ImportMappingModal.jsx"), /\.\.\.kindFields\(target, headers, rows, cols, storeProject\) \/\* #5997 \*\/, .*target, mapping: cols,/);
  const p = read("src/modules/viewer/importPipelineImpl.js");
  assert.match(p, /const azRefFor = \(target, headers, rows\) => northFields\(target, headers, rows, importStateRef\.current\?\.project\);/);
  assert.match(p, /const azColFor = azimuthColumn;/);
});
