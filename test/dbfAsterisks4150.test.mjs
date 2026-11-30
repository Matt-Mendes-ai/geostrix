// TASKS.csv #4150 — dBase asterisk fields (a number the file could not hold, or never measured) were NaN: 5 rocks never analysed got 240 'below detection' results,
// MagSusc / QV became the text 'NaN', and the table's own z field (measured elevations) was replaced by the point geometry. Synthetic points only.
import test from "node:test";
import assert from "node:assert/strict";
import { shapefileZipFiles, parseShapefileParts, shapefileFeaturesToRows } from "../src/lib/shapefile.js";

const pt = (x, y, attributes) => ({ geometry: [[x, y]], parts: [[[x, y]]], attributes });
function build(features, starOut = {}) {
  const files = Object.fromEntries(shapefileZipFiles({ features, geomType: "point", epsg: 26909, baseName: "t", keepFieldCase: true }).map((f) => [f.name.split(".").pop(), f.data]));
  const dbf = Uint8Array.from(files.dbf);
  const dv = new DataView(dbf.buffer);
  const headerLen = dv.getUint16(8, true), recLen = dv.getUint16(10, true);
  const fields = []; let off = 32, rel = 1;
  while (dbf[off] !== 0x0d && off < headerLen) { let name = ""; for (let i = 0; i < 11 && dbf[off + i]; i++) name += String.fromCharCode(dbf[off + i]); const len = dbf[off + 16]; fields.push({ name, rel, len }); rel += len; off += 32; }
  for (const [rec, names] of Object.entries(starOut)) for (const n of names) { const f = fields.find((x) => x.name.toLowerCase() === n.toLowerCase()); dbf.fill(0x2a, headerLen + Number(rec) * recLen + f.rel, headerLen + Number(rec) * recLen + f.rel + f.len); }
  return { shp: files.shp, dbf, cpg: files.cpg };
}

test("#4150 an asterisk-filled number is a blank (null), never NaN", () => {
  const feats = [pt(1, 2, { Sample_ID: "A", z: 541.8, Ag_ppm: 0.5, MagSusc: 3 }), pt(3, 4, { Sample_ID: "B", z: 600, Ag_ppm: 0.7, MagSusc: 4 }), pt(5, 6, { Sample_ID: "C", z: 610, Ag_ppm: 0.9, MagSusc: 5 })];
  const parsed = parseShapefileParts(build(feats, { 1: ["Ag_ppm", "MagSusc", "z"] }));
  const [a, b, c] = parsed.features.map((f) => f.attributes);
  assert.equal(a.Ag_ppm, 0.5);
  assert.equal(b.Ag_ppm, null);
  assert.equal(b.MagSusc, null);
  assert.equal(b.z, null);
  assert.equal(c.MagSusc, 5);
  for (const f of parsed.features) for (const v of Object.values(f.attributes)) assert.ok(!(typeof v === "number" && Number.isNaN(v)), "no NaN left");
});

test("#4150 a flat point keeps the table's own z field; a point with a z of its own still gives it", () => {
  const flat = shapefileFeaturesToRows({ features: [pt(1, 2, { id: "A", z: 541.8 }), pt(3, 4, { id: "B", z: null })], geomType: "point" });
  assert.deepEqual(flat.rows.map((r) => r.z), [541.8, null]);
  assert.ok(flat.headers.includes("z"));
  const noz = shapefileFeaturesToRows({ features: [pt(1, 2, { id: "A" })], geomType: "point" });
  assert.ok(noz.headers.includes("z") && noz.rows[0].z === undefined, "no z anywhere: the column is still there, empty, as before");
  const withZ = shapefileFeaturesToRows({ features: [{ geometry: [[1, 2, 99]], parts: [[[1, 2, 99]]], attributes: { id: "A", z: 5 } }], geomType: "point" });
  assert.equal(withZ.rows[0].z, 99, "a 3D point's own z is the geometry's");
});

test("#4150 a PointZ whose z is 0 (found live on the real rock file) does not replace the table's own z field", () => {
  const rows = shapefileFeaturesToRows({ features: [{ geometry: [[1, 2, 0]], parts: [[[1, 2, 0]]], attributes: { id: "A", z: 541.8 } }, { geometry: [[3, 4, 0]], parts: [[[3, 4, 0]]], attributes: { id: "B", z: null } }, { geometry: [[5, 6, 0]], parts: [[[5, 6, 0]]], attributes: { id: "C" } }], geomType: "point" }).rows;
  assert.deepEqual(rows.map((r) => r.z), [541.8, null, 0], "the table's z (even blank) wins over a 0; with no z field the geometry's 0 is as it was");
});
