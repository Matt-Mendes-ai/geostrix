// TASKS.csv #5739 — holes that all go up and are steep: re-importing our own tables or GeoH5 pre-selected 'Positive = down' and turned them
// downward. Our own files now say their dip convention in a dip_convention column and the importer reads it; other files keep the guess.
// Made-up holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { guessDipConvention } from "../src/lib/dipSign.js";
import { drillholeTableFiles } from "../src/lib/drillholeTables.js";
import { columnsLeftOut } from "../src/lib/viewer/autoExtras.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";

// GeoStrix keeps dip positive down: -60 is a hole going up
const collars = ["U1", "U2"].map((h, i) => ({ hole_id: h, x: 500000 + i * 5, y: 6000000, z: 100, length: 50, azimuth: 10, dip: -60 }));
const survey = ["U1", "U2"].flatMap((h) => [0, 50].map((d) => ({ hole_id: h, depth: d, azimuth: 10, dip: -60 })));
const rowsOf = (text) => Papa.parse(text.trim(), { header: true }).data;
const tables = () => drillholeTableFiles({ collars, survey, epsg: 32609, version: "x" });

test("#5739 our tables: up-holes are read as negative = down", () => {
  for (const name of ["collars.csv", "survey.csv"]) {
    const rows = rowsOf(tables().find((f) => f.name === name).text);
    assert.equal(rows[0].dip, "60");
    assert.equal(guessDipConvention(rows, "dip").convention, "neg_down", name);
  }
  const dict = rowsOf(tables().find((f) => f.name === "collars_fields.csv").text).find((r) => r.field === "dip_convention");
  assert.equal(dict.type, "text");
  assert.notEqual(dict.meaning, "the hole's own field from the file");
});

test("#5739 with no hole pointing up the tables are as they were", () => {
  const down = drillholeTableFiles({ collars: collars.map((c) => ({ ...c, dip: 60 })), survey: survey.map((s) => ({ ...s, dip: 60 })), epsg: 32609, version: "x" });
  for (const f of down) assert.ok(!f.text.includes("dip_convention"), f.name);
});

test("#5739 our GeoH5: up-holes are read as negative = down", async () => {
  const store = { project: { desurveyMethod: "minimumCurvature" }, collars, survey, layers: {}, customLayers: [], assays: [], assayElements: [] };
  const { bytes } = await writeGeoh5(projectGeoh5Elements(store).elements);
  const res = await geoh5ToProjectObjects(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  for (const re of [/collars/, /surveys/]) {
    const rows = rowsOf(res.drillholeTables.find((f) => re.test(f.name)).text);
    assert.equal(rows[0].dip, "60");
    assert.equal(guessDipConvention(rows, "dip").convention, "neg_down", String(re));
  }
});

test("#5739 another program's file keeps the guess, and so does a row without the mark", () => {
  const theirs = [{ dip: "60" }, { dip: "75" }];
  assert.equal(guessDipConvention(theirs, "dip").convention, "pos_down");
  assert.equal(guessDipConvention([{ dip: "60", dip_convention: "negative_down" }, { dip: "75", dip_convention: "" }], "dip").convention, "pos_down");
});

test("#5739 the mark is not reported as a column left out, nor kept on the collar; the queue does not ask about it", () => {
  assert.deepEqual(columnsLeftOut(["dip", "dip_convention"], [{ dip: "1", dip_convention: "negative_down" }], ["dip"]), []);
  const impl = readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(impl, /const dipsAgree = .*statesNegativeDown\(data, dipCol\)/);
  assert.match(impl, /const collarHdrs = .*filter\(\(h\) => !isDipMark\(h\)\)/);
});
