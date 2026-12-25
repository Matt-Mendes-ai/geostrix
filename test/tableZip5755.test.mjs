// TASKS.csv #5755 — GeoStrix's own drillhole tables .zip could not be read back. Made-up holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildZip } from "../src/lib/shapefile.js";
import { drillholeTableFiles } from "../src/lib/drillholeTables.js";
import { tableZipFiles, expandTableZips } from "../src/lib/tableZip.js";

const enc = new TextEncoder();
const zip = (entries, name = "syn_tables.zip") => new File([buildZip(entries.map(([n, text]) => ({ name: n, data: enc.encode(text) })))], name);

test("#5755 the app's own tables .zip gives back its CSVs, without provenance.txt", async () => {
  const made = drillholeTableFiles({ collars: [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, azimuth: 90, dip: 60, length: 100 }],
    survey: [{ hole_id: "SYN-1", depth: 0, azimuth: 90, dip: 60 }], layers: {}, epsg: 26910, version: "0.0.0" });
  assert.ok(made.some((f) => !/\.csv$/i.test(f.name)), "the export carries a note beside its tables");
  const got = await tableZipFiles(zip(made.map((f) => [f.name, `﻿${f.text}`])));
  assert.ok(made.some((f) => f.name === "collars_fields.csv"), "and a list of its collar columns");
  assert.deepEqual(got.map((f) => f.name), made.filter((f) => /\.csv$/i.test(f.name) && f.name !== "collars_fields.csv").map((f) => f.name), "which is not data to import");
  assert.match(await got.find((f) => f.name === "collars.csv").text(), /^hole_id,x,y,z,.*\r?\nSYN-1,500000,6200000,1000,/);
});

test("#5755 folders and a Mac's extra entries are passed over; any other .zip is left as it was", async () => {
  const got = await tableZipFiles(zip([["out/", ""], ["out/collars.csv", "hole_id\nA"], ["__MACOSX/out/._collars.csv", "x"]]));
  assert.deepEqual(got.map((f) => f.name), ["collars.csv"]);
  const shp = zip([["holes.shp", "x"], ["holes.dbf", "x"], ["notes.csv", "a\n1"]]);
  assert.equal(await tableZipFiles(shp), null, "a shapefile bundle");
  assert.equal(await tableZipFiles(zip([["readme.txt", "x"]])), null, "no table in it");
  assert.equal(await tableZipFiles(zip([["collars.csv", "a"], ["core.jpg", "x"]])), null, "something else inside");
  assert.equal(await tableZipFiles(new File(["not a zip"], "broken.zip")), null, "the usual reader says what is wrong");
  const other = new File(["a\n1"], "assays.csv");
  const { files, errors } = await expandTableZips([other, shp, zip([["collars.csv", "hole_id\nA"]])]);
  assert.deepEqual(files.map((f) => f.name), ["assays.csv", "syn_tables.zip", "collars.csv"]);
  assert.deepEqual(errors, []);
});

test("#5755 a drop and a picked .zip both go through it", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(src, /await expandTableZips\(/, "the drop");
  assert.match(src, /tableZipFiles\(file\)\.then\(/, "a picked file");
});
