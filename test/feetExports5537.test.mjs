// TASKS.csv #5537 — a project imported in feet exported 5.486400000000001, did not say its lengths were metres, and the start card kept the
// data-check count of the CRS it had before. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { drillholeTableFiles } from "../src/lib/drillholeTables.js";

const FT = 0.3048;
const tables = (x, y, epsg) => Object.fromEntries(drillholeTableFiles({
  collars: [{ hole_id: "T1", x, y, z: 4101 * FT, length: 1003 * FT, azimuth: 90, dip: 60 }],
  survey: [{ hole_id: "T1", depth: 18 * FT, azimuth: 91.5, dip: 59.5 }],
  layers: { litho: [{ hole_id: "T1", from: 18 * FT, to: 33 * FT, value: "AND" }] },
  assays: [{ hole_id: "T1", from: 18 * FT, to: 28 * FT, values: { Cu: 0.123456 } }],
  assayElements: [{ symbol: "Cu", unit: "%" }],
  epsg,
}).map((f) => [f.name, f.text]));

test("#5537 depths, elevations and projected coordinates are written to the millimetre", () => {
  const f = tables(1640419.9475 * FT, 20340121.3911 * FT, 32609);
  for (const [name, text] of Object.entries(f)) if (name !== "provenance.txt") assert.doesNotMatch(text, /\d\.\d{7,}/, name);
  assert.match(f["survey.csv"], /T1,5\.486,91\.5,-59\.5/);
  assert.match(f["lithology.csv"], /T1,5\.486,10\.058,AND/);
  assert.match(f["assays.csv"], /T1,5\.486,8\.534,0\.123456/); // grades are not rounded
  assert.match(f["collars.csv"], /T1,500000,6199669,1249\.985,90,-60,305\.714/);
});

test("#5537 latitude and longitude keep their places", () => {
  const f = tables(-128.123456789, 56.987654321, 4326);
  assert.match(f["collars.csv"], /T1,-128\.12345679,56\.98765432,/);
});

test("#5537 provenance.txt says the units", () => {
  assert.match(tables(500000, 6200000, 32609)["provenance.txt"], /Depths, lengths and elevations: metres\./);
});

test("#5537 the start card checks again when the project's CRS changes", () => {
  const src = fs.readFileSync(new URL("../src/components/StartDialogs.jsx", import.meta.url), "utf8");
  assert.match(src, /checkedCrs\.current !== project\?\.epsg\) check\(\);/);
});
