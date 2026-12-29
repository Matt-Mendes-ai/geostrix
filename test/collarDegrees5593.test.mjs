// TASKS.csv #5593 — a collar file in latitude / longitude: recognized as collars, converted from WGS 84, and degrees under x / y
// headers are never taken as metres unasked. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { guessTargetFor, guessMapping } from "../src/lib/layersImport.js";
import { lonLatColumns, lonLatForCollars } from "../src/lib/projectCrs.js";

const HEAD = ["hole_id", "latitude", "longitude", "z", "azimuth", "dip", "length"];
const holes = (head, pts) => pts.map((p, i) => Object.fromEntries(head.map((h, k) => [h, [`T${i + 1}`, ...p, "900", "0", "-60", "120"][k]])));
const DEG = [["49.652211", "-122.722925"], ["49.653", "-122.721"], ["49.654", "-122.72"]];
const projected = { epsg: 32610 };

test("a hole table in latitude / longitude is a collar table, its columns matched", () => {
  const rows = holes(HEAD, DEG);
  assert.equal(guessTargetFor(HEAD, "places.csv", rows), "collars");
  const ll = lonLatForCollars("collars", guessMapping("collars", HEAD), HEAD, rows);
  assert.deepEqual([ll.mapping.x, ll.mapping.y, ll.sourceEpsg], ["longitude", "latitude", "4326"]);
});

test("the names in the app's languages; a Spanish 'Longitud' alone stays a length", () => {
  for (const [lat, lon] of [["Latitud", "Longitud"], ["خط العرض", "خط الطول"], ["Latitude (deg)", "Longitude (deg)"]]) {
    const head = ["hole_id", lat, lon, "z", "azimuth", "dip", "length"], rows = holes(head, DEG);
    assert.deepEqual([lonLatColumns(head, rows)?.x, lonLatColumns(head, rows)?.y], [lon, lat], lat);
    const m = lonLatForCollars("collars", guessMapping("collars", head), head, rows).mapping;
    assert.ok(m.length !== lon && m.length !== lat, "a coordinate is not also the hole length");
  }
  const head = ["hole_id", "x", "y", "Longitud"];
  assert.equal(lonLatColumns(head, [{ hole_id: "T1", x: "520000", y: "5500000", Longitud: "150.5" }]), null);
});

test("degrees under x / y headers are asked about; an answer or a Source CRS settles it", async () => {
  const { degreesState } = await import("../src/lib/degreeCoords.js");
  const rows = DEG.map(([y, x], i) => ({ hole_id: `T${i}`, x, y })), mapping = { x: "x", y: "y" };
  const state = (o) => degreesState({ project: projected, rows, mapping, ...o });
  assert.equal(state({}), "ask");
  assert.equal(state({ sourceEpsg: "4326" }), "set");
  assert.equal(state({ metres: true }), null);
  assert.equal(state({ sourceEpsg: "32609" }), null);
  for (const project of [{ epsg: 4326 }, { epsg: 32610, crsSet: false }, { epsg: 32610, localGrid: {} }]) assert.equal(state({ project }), null);
});

test("a local grid of 0-100 m is never converted: whole metres pass, decimals are asked; a mixed file passes to Data QC", async () => {
  const { degreesState } = await import("../src/lib/degreeCoords.js");
  const at = (pts) => degreesState({ project: projected, rows: pts.map(([x, y]) => ({ x, y })), mapping: { x: "x", y: "y" } });
  assert.equal(at([["0", "0"], ["50", "25"], ["100", "75"]]), null);
  assert.equal(at([["0", "0"], ["12.5", "25.5"], ["100", "75"]]), "ask");
  const head = ["hole_id", "x", "y"];
  assert.equal(lonLatForCollars("collars", guessMapping("collars", head), head, [{ hole_id: "T1", x: "12.5", y: "25.5" }]), null);
  assert.equal(at([["520000", "5500000"], ["-122.7", "49.6"]]), null);
});

test("the collar dialog holds Import while unanswered, and a queued file is not committed unseen", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(src("components/ImportMappingModal.jsx"), /if \(degreesText\(degrees\)\) importPrimary\.disabled = true;/);
  assert.match(src("components/ImportMappingModal.jsx"), /lonLatForCollars\(target,/);
  assert.match(src("modules/viewer/importPipelineImpl.js"), /const confident = [^;\n]*!degreesUnasked/);
});
