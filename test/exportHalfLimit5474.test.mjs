// TASKS.csv #5474 — a below-detection result is stored at half the lab's limit. 'Export all drillhole tables' wrote '<' in front of that stored half
// ('<0.01' left as '<0.005'), and importing the file halved it again. Every export that writes a '<' cell must write the limit. Made-up assays.
import test from "node:test";
import assert from "node:assert/strict";
import { drillholeTableFiles, assayTableRows } from "../src/lib/drillholeTables.js";
import { assayExportRows, readAssayCell, inferUnit } from "../src/lib/geochem.js";
import { buildTable, cellText } from "../src/lib/dataTable.js";
import { samplesTableRows } from "../src/lib/samplesTable.js";
import { parseTableText } from "../src/lib/tabular.js";

const els = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }, { symbol: "Zn", unit: "%" }];
const assays = [
  { hole_id: "H1", from: 0, to: 1, values: { Au: 0.005, Cu: 6.1725, Zn: 0.5 }, qualifiers: { Au: "<", Cu: "<" } }, // '<0.01'; a 5-figure limit ('<12.345')
  { hole_id: "H1", from: 1, to: 2, values: { Au: 1.25, Cu: 10000, Zn: 0.005 }, qualifiers: { Cu: ">", Zn: "<" } },
  { hole_id: "H1", from: 2, to: 3, values: { Au: 0.0025, Cu: 40, Zn: 2 }, bdl: ["Au"] }, // an older project: flagged in the bdl list, no qualifier
];

// the file read the way the Geochem import reads a wide assay table: the unit from the header, the value and qualifier from the cell
function readAssays(text) {
  const t = parseTableText(text);
  const cols = els.map((e) => ({ ...e, header: t.headers.find((h) => h.startsWith(`${e.symbol}_`)) }));
  return t.rows.map((r) => {
    const values = {}, qualifiers = {};
    for (const c of cols) {
      assert.equal(inferUnit(c.header, c.symbol), c.unit);
      const { value, qualifier } = readAssayCell(r[c.header]);
      values[c.symbol] = value;
      if (qualifier) qualifiers[c.symbol] = qualifier;
    }
    return { hole_id: String(r.hole_id), from: Number(r.from), to: Number(r.to), values, ...(Object.keys(qualifiers).length ? { qualifiers } : {}) };
  });
}
const exported = (rows) => drillholeTableFiles({ assays: rows, assayElements: els, epsg: 26910, version: "t" });
const csvOf = (rows) => exported(rows).find((f) => f.name === "assays.csv").text;

test("#5474 the drillhole tables write the limit the lab reported, not the stored half", () => {
  const rows = assayTableRows(assays, els);
  assert.deepEqual(rows.map((r) => [r.Au_ppm, r.Cu_ppm, r.Zn_pct]), [["<0.01", "<12.345", 0.5], [1.25, ">10000", "<0.01"], ["<0.005", 40, 2]]);
});

test("#5474 round trip: export, import, export gives the same values, qualifiers and file", () => {
  const first = csvOf(assays), back = readAssays(first);
  assert.deepEqual(back.map((r) => r.values), assays.map((r) => r.values));
  assert.deepEqual(back.map((r) => r.qualifiers), [{ Au: "<", Cu: "<" }, { Cu: ">", Zn: "<" }, { Au: "<" }]);
  assert.equal(csvOf(back), first);
});

test("#5474 provenance.txt says the '<' value is the lab's limit", () => {
  const prov = exported(assays).find((f) => f.name === "provenance.txt").text;
  assert.match(prov, /'<' value is the detection limit/);
  assert.doesNotMatch(prov, /half the limit when read/);
});

test("#5474 the Geochem assay CSV, the Data table and a sheet's samples table write the limit too, a bdl list included", () => {
  assert.deepEqual(assayExportRows(assays, els).map((r) => r.Au_ppm), ["<0.01", 1.25, "<0.005"]);
  const table = buildTable("assays", { assays, assayElements: els });
  const au = table.columns.findIndex((c) => c.key === "el:Au");
  const cu = table.columns.findIndex((c) => c.key === "el:Cu");
  assert.equal(cellText(table, 2, au, table.rows[2][au]), "<0.005");
  assert.equal(cellText(table, 0, cu, table.rows[0][cu]), "<12.345");
  const s = samplesTableRows([{ sample_id: "R1", x: 1, y: 2, medium: "rock", values: { Au: 0.005 }, bdl: ["Au"] }], { symbol: "Au", units: { Au: "ppm" } });
  assert.equal(s.rows[0][4], "<0.01");
});
