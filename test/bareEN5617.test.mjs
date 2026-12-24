// TASKS.csv #5617 — collar and surface-sample files whose coordinate columns are headed only E and N
import test from "node:test";
import assert from "node:assert/strict";
import { guessTargetFor, guessMapping } from "../src/lib/layersImport.js";
import { surfaceXYColumns, isSurfaceSampleTable, looksLikeSurfaceSamples, orderImportFiles } from "../src/lib/viewer/importHelpers.js";

const table = (headers, lines) => ({ headers, rows: lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [headers[i], v]))) });
const collars = (t) => guessMapping("collars", t.headers, t.rows);

test("a collar file with E and N opens as Collars, mapped", () => {
  const t = table(["HOLE_ID", "E", "N", "Elevation", "Azimuth", "Dip", "Depth"], ["A1,500100,5500100,900,90,-60,150", "A2,500200,5500100,905,90,-60,200"]);
  assert.equal(guessTargetFor(t.headers, "holes.csv", t.rows), "collars");
  const m = collars(t);
  assert.deepEqual([m.x, m.y], ["E", "N"]);
});

test("without an elevation column too, and with (m) and blank cells", () => {
  const t = table(["HOLE_ID", "E (m)", "N (m)", "Azimuth", "Dip", "Depth"], ["A1,500100.5,5500100,90,-60,150", "A2,,NA,90,-60,200", "A3,500300,5500100,90,-60,90"]);
  assert.equal(guessTargetFor(t.headers, "holes.csv", t.rows), "collars");
  assert.equal(collars(t).x, "E (m)");
  assert.equal(collars(t).y, "N (m)");
});

test("surface samples with E and N are read", () => {
  const t = table(["sample_id", "E", "N", "Au_ppm", "Cu_ppm"], ["S1,500100,5500100,0.2,30", "S2,500150,5500120,0.4,45"]);
  assert.deepEqual(surfaceXYColumns(t.headers, t.rows), { x: "E", y: "N", z: "" });
  assert.equal(isSurfaceSampleTable(t.headers, t.rows), true);
  assert.equal(looksLikeSurfaceSamples(t.headers, t.rows), true);
});

const none = (t) => {
  const m = collars(t);
  assert.deepEqual([m.x, m.y], ["", ""]);
  assert.deepEqual(surfaceXYColumns(t.headers, t.rows), { x: "", y: "", z: "" });
};

test("an east / west flag, an element column, or only one of the two is not a coordinate", () => {
  none(table(["sample_id", "E", "N", "Au_ppm"], ["S1,E,12,0.2", "S2,W,14,0.4"]));
  none(table(["sample_id", "E (ppm)", "N (ppm)", "Au_ppm"], ["S1,3,12,0.2", "S2,4,14,0.4"]));
  none(table(["sample_id", "N", "C", "S"], ["S1,0.2,1.1,0.4", "S2,0.3,1.2,0.5"]));
  none(table(["sample_id", "E", "Au_ppm"], ["S1,500100,0.2"]));
  none(table(["sample_id", "E", "N", "Au_ppm"], ["S1,,,0.2"]));
});

test("named coordinates, and longitude / latitude, still come first", () => {
  const named = table(["HOLE_ID", "Easting", "Northing", "E", "N"], ["A1,500100,5500100,1,2"]);
  assert.deepEqual([collars(named).x, collars(named).y], ["Easting", "Northing"]);
  const ll = table(["HOLE_ID", "Longitude", "Latitude", "E", "N"], ["A1,-126.1,49.6,1,2", "A2,-126.2,49.7,3,4"]);
  assert.equal(collars(ll).x, "");
});

test("a survey that carries station E, N and Z stays a survey", () => {
  const t = table(["HOLE_ID", "Depth", "Azimuth", "Dip", "E", "N", "Z"], ["A1,0,90,-60,500100,5500100,900", "A1,30,91,-59,500115,5500100,874", "A2,0,90,-60,500200,5500100,905"]);
  assert.equal(guessTargetFor(t.headers, "stations.csv", t.rows), "survey");
});

test("a dropped E / N collar file is imported before the survey", async () => {
  const file = (name, text) => new File([text], name);
  const survey = file("b.csv", "HOLE_ID,Depth,Azimuth,Dip\nA1,0,90,-60\nA1,30,91,-59\n");
  const collar = file("a.csv", "HOLE_ID,E,N,Azimuth,Dip,Depth\nA1,500100,5500100,90,-60,150\nA2,500200,5500100,90,-60,200\n");
  const ordered = await orderImportFiles([survey, collar]);
  assert.deepEqual(ordered.map((f) => f.name), ["a.csv", "b.csv"]);
});
