// TASKS.csv #4671 (Codex audit 07, GS-44) — a shared string written <si/> or with an attribute was skipped, so every later index shifted by one
// and grades landed on the wrong holes. One slot per item, and an index with no string stops the import.
import test from "node:test";
import assert from "node:assert/strict";
import { buildZip } from "../src/lib/shapefile.js";
import { readXlsxSheets, xlsxToCsvFiles } from "../src/lib/xlsx.js";

const enc = (s) => new TextEncoder().encode(s);
// strings: 0 hole_id, 1 Au_ppm, 2 the item under test, 3 H01, 4 H02, 5 H03; A2:A4 use 3 to 5 beside grades 20, 30, 40
function workbook(item, { a3 = '<c r="A3" t="s"><v>4</v></c>' } = {}) {
  return buildZip([
    { name: "xl/workbook.xml", data: enc('<workbook xmlns:r="r"><sheets><sheet name="Assays" sheetId="1" r:id="rId1"/></sheets></workbook>') },
    { name: "xl/_rels/workbook.xml.rels", data: enc('<Relationships><Relationship Id="rId1" Type="ws" Target="worksheets/sheet1.xml"/></Relationships>') },
    { name: "xl/sharedStrings.xml", data: enc(`<sst><si><t>hole_id</t></si><si><t>Au_ppm</t></si>${item}<si><t>H01</t></si><si><t>H02</t></si><si><t>H03</t></si></sst>`) },
    { name: "xl/worksheets/sheet1.xml", data: enc(`<worksheet><sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
      <row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>20</v></c></row>
      <row r="3">${a3}<c r="B3"><v>30</v></c></row>
      <row r="4"><c r="A4" t="s"><v>5</v></c><c r="B4"><v>40</v></c></row></sheetData></worksheet>`) },
  ]);
}
const PAIRS = [["H01", "20"], ["H02", "30"], ["H03", "40"]];
const ITEMS = {
  "empty text": "<si><t></t></si>",
  "self-closed": "<si/>",
  "self-closed with a space": "<si />",
  "with an attribute": '<si xml:space="preserve"><t xml:space="preserve"> </t></si>',
  "self-closed with an attribute": '<si xml:space="preserve"/>',
  "rich text": "<si><r><t>a</t></r><r><t>b</t></r></si>",
  "self-closed text": "<si><t/></si>",
  "self-closed text before a run": '<si><r><t xml:space="preserve"/></r><r><t>b</t></r></si>',
};

for (const [name, item] of Object.entries(ITEMS)) {
  test(`#4671 every id keeps its grade: a ${name} item`, async () => {
    const [csv] = await xlsxToCsvFiles(workbook(item), "lab.xlsx");
    assert.deepEqual(csv.text.trim().split(/\r?\n/).slice(1).map((l) => l.split(",")), PAIRS);
    const [sheet] = await readXlsxSheets(workbook(item));
    assert.deepEqual(sheet.rows.slice(1), PAIRS);
  });
}

test("#4671 a self-closed <t/> gives that run no text and takes nothing from the next", async () => {
  const [sheet] = await readXlsxSheets(workbook(ITEMS["self-closed text before a run"], { a3: '<c r="A3" t="s"><v>2</v></c>' }));
  assert.equal(sheet.rows[2][0], "b");
});

test("#4671 an index with no string stops the import, naming the sheet and cell", async () => {
  for (const bad of ["9", "-1", "1.5", "", "x"]) {
    await assert.rejects(xlsxToCsvFiles(workbook("<si/>", { a3: `<c r="A3" t="s"><v>${bad}</v></c>` }), "lab.xlsx"), (e) => /Assays/.test(e.message) && /A3/.test(e.message), `index "${bad}"`);
  }
  // a cell that gives no address is still named
  await assert.rejects(readXlsxSheets(workbook("<si/>", { a3: '<c t="s"><v>9</v></c>' })), /A3/);
});

test("#4671 a text cell with no value at all is blank, as before", async () => {
  const [sheet] = await readXlsxSheets(workbook("<si/>", { a3: '<c r="A3" t="s"/>' }));
  assert.deepEqual(sheet.rows[2], ["", "30"]);
});
