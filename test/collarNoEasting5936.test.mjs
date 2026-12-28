// TASKS.csv #5936 (usability review of v0.2.47) — a collar file that has lost its easting column opened on "Custom layer" and asked for a value. A strong partial match is collars, where the
// dialog names the column that is missing. Synthetic headers and rows only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { guessTargetFor, guessMapping, TARGET_SCHEMAS } from "../src/lib/layersImport.js";
import { orderImportFiles } from "../src/lib/viewer/importHelpers.js";

const rowsOf = (headers, list) => list.map((v) => Object.fromEntries(headers.map((h, i) => [h, v[i] ?? ""])));
const guess = (headers, list, name = "table.csv") => guessTargetFor(headers, name, rowsOf(headers, list));
const missing = (headers) => { const m = guessMapping("collars", headers); return TARGET_SCHEMAS.collars.fields.filter((f) => f.required && !m[f.key]).map((f) => f.key); };

const NO_X = ["hole_id", "y", "z", "length", "hole_type", "epsg"];
const HOLES = [["DH-1", "7000010.5", "312.1", "174", "RC", "32610"], ["DH-2", "7000110.5", "311.8", "141", "RC", "32610"], ["DH-3", "7000210.5", "309.4", "280", "DD", "32610"]];

test("#5936 a collar table without its easting is collars, and only the easting is missing", () => {
  assert.equal(guess(NO_X, HOLES), "collars");
  assert.deepEqual(missing(NO_X), ["x"]);
});

test("#5936 the same for a northing that is missing, other names for the columns, and a hole's own azimuth and dip in place of a length", () => {
  const noY = ["HoleID", "Easting", "RL", "EOH"];
  assert.equal(guess(noY, [["A1", "500010", "120", "90"], ["A2", "500060", "121", "75"]]), "collars");
  assert.deepEqual(missing(noY), ["y"]);
  // with an azimuth and a depth it was a downhole survey, which a drop of several files adds unasked
  const straight = ["BHID", "Northing", "Elevation", "Azimuth", "Dip", "Total_Depth"];
  assert.equal(guess(straight, [["B1", "7000000", "300", "90", "-60", "150"], ["B2", "7000050", "302", "90", "-60", "160"]]), "collars");
  assert.equal(guess(["BHID", "Northing", "RL", "Azi", "Dip"], [["B1", "7000000", "300", "90", "-60"], ["B2", "7000050", "302", "90", "-60"]]), "collars");
});

test("#5936 a -999 for no elevation is not a word", () => {
  assert.equal(guess(NO_X, [HOLES[0], ["DH-2", "7000110.5", "-999", "141", "RC", "32610"]]), "collars");
});

test("#5936 what stays as it was: custom layers, surveys, assays, point layers and logs", () => {
  const same = (headers, list, want, name) => assert.equal(guess(headers, list, name), want, headers.join(","));
  same(["hole_id", "depth", "reading"], [["A", "1", "5"], ["B", "2", "6"]], "structure");
  same(["hole_id", "from", "to", "y", "z", "length", "reading"], [["A", "0", "1", "7000000", "300", "1", "5"], ["B", "0", "1", "7000000", "300", "1", "6"]], "litho");
  same(["hole_id", "y", "z", "length", "value"], [["A", "7000000", "300", "50", "5"], ["B", "7000000", "300", "60", "6"]], "custom"); // it has a value to draw
  same(["hole_id", "y", "z"], [["A", "7000000", "300"], ["B", "7000000", "301"]], "custom"); // nothing that says it is a hole's own row
  same(["hole_id", "z", "length", "water"], [["A", "300", "50", "5"], ["B", "300", "60", "6"]], "custom"); // both coordinates gone
  same(NO_X, [...HOLES, ["DH-1", "7000011", "250", "10", "RC", "32610"]], "custom"); // a hole more than once: points down a hole
  same(NO_X, [["A", "north pad", "high", "50", "RC", ""], ["B", "south pad", "low", "60", "RC", ""]], "custom"); // words, not coordinates
  same(["y", "z", "length", "hole_type"], [["7000000", "300", "50", "RC"], ["7000100", "300", "60", "RC"]], "custom"); // no hole
  same(["hole_id", "depth", "azimuth", "dip"], [["A", "0", "90", "-60"], ["A", "30", "91", "-59"]], "survey");
  same(["HoleID", "Northing", "RL", "Depth", "Azimuth", "Dip"], [["A", "7000000", "300", "0", "90", "-60"], ["A", "7000001", "290", "30", "90", "-60"]], "survey");
  same(["hole_id", "from", "to", "lith"], [["A", "0", "5", "BA"], ["B", "0", "5", "GR"]], "litho");
  same(NO_X, HOLES, "custom", "Point Load.csv"); // a log named for what it holds
});

test("#5936 in a drop of several files such a table is asked about first, as other collars are", async () => {
  const file = (name, headers, list) => { const f = new Blob([[headers, ...list].map((r) => r.join(",")).join("\n")]); return Object.assign(f, { name }); };
  const logs = file("a_lith.csv", ["hole_id", "from", "to", "lith"], [["DH-1", "0", "5", "BA"]]), holes = file("b_table.csv", NO_X, HOLES);
  assert.deepEqual((await orderImportFiles([logs, holes])).map((f) => f.name), ["b_table.csv", "a_lith.csv"]);
});
