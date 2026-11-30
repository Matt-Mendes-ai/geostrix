// TASKS.csv #4162 — workbook sheets reach the import as '<workbook> - <sheet>.csv' (a KEY the import guesses from); what the user reads is 'Workbook.xlsx › Sheet'. Synthetic workbook.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildZip } from "../src/lib/shapefile.js";
import { xlsxToCsvFiles } from "../src/lib/xlsx.js";
import { sheetDisplayName, fileShown, modalShown } from "../src/lib/shownName.js";

const enc = (s) => new TextEncoder().encode(s);
const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const sheet = (rows) => `<?xml version="1.0"?><worksheet xmlns="x"><sheetData>${rows}</sheetData></worksheet>`;
const wb = () => buildZip([
  { name: "xl/workbook.xml", data: enc(`<workbook xmlns:r="r"><sheets><sheet name="Collars" sheetId="1" r:id="rId1"/><sheet name="Pad" sheetId="2" r:id="rId2"/></sheets></workbook>`) },
  { name: "xl/_rels/workbook.xml.rels", data: enc(`<Relationships><Relationship Id="rId1" Type="ws" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="ws" Target="worksheets/sheet2.xml"/></Relationships>`) },
  { name: "xl/worksheets/sheet1.xml", data: enc(sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>Hole_ID</t></is></c><c r="B1" t="inlineStr"><is><t>Easting</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>H1</t></is></c><c r="B2"><v>5</v></c></row>`)) },
  { name: "xl/worksheets/sheet2.xml", data: enc(sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>Hole_ID</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c></row>`)) },
]);

test("each sheet keeps its guessing key and gains a display name: the workbook, then the sheet", async () => {
  const out = await xlsxToCsvFiles(wb(), "Kendal_Light.xlsx");
  assert.deepEqual(out.map((o) => o.name), ["Kendal_Light - Collars.csv", "Kendal_Light - Pad.csv"], "the key is unchanged: the import guesses the layer from the sheet name in it");
  assert.deepEqual(out.map((o) => o.display), ["Kendal_Light.xlsx › Collars", "Kendal_Light.xlsx › Pad"]);
});

test("a sheet named like the workbook shows the workbook once; a File shows its display name, a plain one its name", () => {
  assert.equal(sheetDisplayName("Data.xlsx", "Data"), "Data.xlsx");
  assert.equal(fileShown({ name: "a - b.csv", shownName: "a.xlsx › b" }), "a.xlsx › b");
  assert.equal(fileShown({ name: "plain.csv" }), "plain.csv");
  assert.equal(modalShown({ fileName: "k.csv" }), "k.csv");
  assert.equal(modalShown({ fileName: "k - s.csv", file: { shownName: "k.xlsx › s" } }), "k.xlsx › s");
  assert.equal(modalShown({ fileName: "k - s.csv (2 more queued)", shownName: "k.xlsx › s (2 more queued)" }), "k.xlsx › s (2 more queued)");
});

test("wiring: the drop makes each sheet's File with its display name; the notices, the queue summary and the dialog headings read it", () => {
  const p = rd("../src/modules/viewer/importPipelineImpl.js");
  assert.match(p, /sheets\.forEach\(\(s\) => expanded\.push\(sheetFile\(s\)\)\)/);
  assert.match(p, /logQueue\(fileShown\(file\), "imported"\)/);
  assert.match(p, /\$\{fileShown\(file\)\}: \$\{said\.join/);
  assert.match(p, /\.\.\.\(file\.shownName \? \{ shownName:/);
  for (const c of ["AssayImportModal", "ImportMappingModal", "SurfaceImportModal"]) assert.match(rd(`../src/components/${c}.jsx`), /fileName: modalShown\(modal\) \}\)/);
});
