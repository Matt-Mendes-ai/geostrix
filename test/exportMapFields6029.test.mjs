// TASKS.csv #6029 (what was left) — File > Export Project as OMF / Geoscience ANALYST: a map line or polygon outline keeps the attributes of its feature, on every segment of it. SYNTHETIC lines,
// and the bundled Mount Raymond faults and map units (Utah Geological Survey; see the sample's README).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readOmf, readGeoh5 } from "./helpers/secondReaders.mjs";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { omfToProjectObjects } from "../src/lib/omfImport.js";
import { parseShapefileParts } from "../src/lib/shapefile.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const none = (v) => (v == null || v === "" || Number.isNaN(v) ? null : v);
async function files(store) {
  const omf = await writeOMF({ name: "t", elements: omfElementsFromProject(store).elements }), geo = (await writeGeoh5(projectGeoh5Elements(store).elements)).bytes;
  const ours = (r) => Object.fromEntries(r.omfObjects.map((o) => [o.name, { vertices: o.vertices, cells: o.segments, data: Object.fromEntries(o.attributes.map((a) => [a.name, { location: a.location, values: Array.from(a.values, none) }])) }]));
  const second = (r) => Object.fromEntries(Object.entries(r).map(([k, o]) => [k, { vertices: o.vertices, cells: o.segments || o.cells, data: Object.fromEntries(Object.entries(o.data).map(([n, d]) => [n, { ...d, location: d.location === "Cell" ? "segments" : d.location }])) }]));
  return { "OMF, ours": ours(await omfToProjectObjects(buf(omf), 1e6)), "OMF, second": second(readOmf(omf)), "geoh5, ours": ours(await geoh5ToProjectObjects(buf(geo), 1e6)), "geoh5, second": second(await readGeoh5(geo)) };
}
const vals = (o) => Object.fromEntries(Object.entries(o.data).map(([k, d]) => { assert.equal(d.location, "segments", k); return [k, d.values]; }));

const LAYER = { name: "Faults", geomType: "polyline", features: [
  { parts: [[[0, 0, 5], [1, 0, 5], [2, 0, 5]], [[0, 5, 5], [1, 5, 5]]], attributes: { Type: "thrust", Code: "0012", Throw_m: 0, Seen: true, Mapped: new Date(Date.UTC(2024, 4, 9)), Refs: ["a", 1], Empty: "" } },
  { parts: [[[9, 9, 1], [9, 8, 1]]], attributes: {} },
  { parts: [[[7, 7], [7, 8]]], attributes: { Type: "no height" } }, // no elevation and no terrain: this line is left out, and no other line takes its attributes
  { parts: [[[4, 4, 1], [5, 4, 1]]], attributes: { Type: "normal", Code: "7", Throw_m: "12.5" } },
] };

test("#6029 each segment has the attributes of its own feature, whatever its parts and the lines left out", async () => {
  for (const [what, o] of Object.entries(await files({ project: {}, mapLayers: [LAYER] }))) {
    assert.equal(o.Faults.cells.length, 10, what);
    assert.deepEqual(vals(o.Faults), { Type: ["thrust", "thrust", "thrust", null, "normal"], Code: ["0012", "0012", "0012", null, "7"], Throw_m: [0, 0, 0, null, 12.5], Seen: ["true", "true", "true", null, null], Mapped: ["2024-05-09", "2024-05-09", "2024-05-09", null, null], Refs: ["[\"a\",1]", "[\"a\",1]", "[\"a\",1]", null, null] }, what);
  }
});

test("#6029 a boundary's lines: the attributes of the feature each came from, a contour's level, a claim's own fields", async () => {
  const pl = (y, z) => [{ x: 0, y, z }, { x: 1, y, z }];
  const boundaries = [{ name: "Claims", kind: "claim", tenureNumber: "0104", status: "Good", expiryDate: "2027-01-31", polylines: [pl(0, 1), pl(1, 1), pl(2, 1)], featureOf: [1, 0, 1], attributes: [{ Owner: "A" }, { Owner: "B", Area: 2 }] },
    { name: "Contours", polylines: [pl(0, 10), pl(1, 20)], contourLevels: [10, 20] }, { name: "Plain", polylines: [pl(0, 1)] }];
  for (const [what, o] of Object.entries(await files({ project: {}, boundaries }))) {
    assert.deepEqual(vals(o.Claims), { Owner: ["B", "A", "B"], Area: [2, null, 2], tenure_number: ["0104", "0104", "0104"], status: ["Good", "Good", "Good"], expiry_date: ["2027-01-31", "2027-01-31", "2027-01-31"] }, what);
    assert.deepEqual([vals(o.Contours), vals(o.Plain)], [{ level: [10, 20] }, {}], what);
  }
});

test("#6029 more text than a geoh5 should hold: the field is not written and is named; the numbers and the other layers' text stay", async () => {
  const n = 40, big = { name: "Geology", geomType: "polygon", features: Array.from({ length: n }, (_, i) => ({ parts: [[[i, 0, 1], [i, 1, 1]]], attributes: { Unit: `U${i}`, Area: i } })) };
  const { elements } = projectGeoh5Elements({ project: {}, mapLayers: [big, LAYER] });
  const { bytes, skipped } = await writeGeoh5(elements, { maxLineText: 1200 });
  assert.deepEqual(skipped.map((s) => [s.name, s.megabytes > 0]), [["Geology / Unit", true]]);
  const o = await readGeoh5(bytes);
  assert.deepEqual([Object.keys(o.Geology.data), Object.keys(o.Faults.data).length], [["Area"], 6]);
});

for (const name of ["faults", "map_units"]) test(`#6029 Mount Raymond's ${name}: every attribute of every line in both formats`, async () => {
  const rd = (e) => new Uint8Array(fs.readFileSync(new URL(`../sample_data/mount_raymond/${name}.${e}`, import.meta.url)));
  const layer = parseShapefileParts({ shp: rd("shp"), dbf: rd("dbf"), cpg: "UTF-8" });
  const feats = layer.features.slice(0, 60).map((f) => ({ parts: (f.parts || [f.geometry]).map((p) => p.map(([x, y]) => [x, y, 1])), attributes: f.attributes }));
  assert.ok(feats.length > 5);
  const want = feats.flatMap((f) => f.parts.flatMap((p) => Array(p.length - 1).fill(f.attributes))), keys = [...new Set(want.flatMap((a) => Object.keys(a)))].filter((k) => want.some((a) => none(typeof a[k] === "string" ? a[k].trim() : a[k]) != null));
  for (const [what, o] of Object.entries(await files({ project: {}, mapLayers: [{ name, geomType: "polyline", features: feats }] }))) {
    const got = vals(o[name]);
    assert.deepEqual(Object.keys(got).sort(), [...keys].sort(), what);
    // a geoh5 number is a 32-bit float: 7 digits
    const say = (v) => (none(v) == null || String(v).trim() === "" ? "" : typeof v === "number" ? (what.startsWith("geoh5") && !Number.isInteger(v) ? String(+v.toPrecision(6)) : String(v)) : String(v));
    for (const k of keys) assert.deepEqual(got[k].map(say), want.map((a) => say(a[k])), `${what}: ${k}`);
  }
});
