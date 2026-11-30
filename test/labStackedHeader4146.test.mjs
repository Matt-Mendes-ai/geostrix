// TASKS.csv #4146 — a lab-style assay workbook: three header rows (method / element / unit), one sheet per hole, plus QAQC and statistics sheets.
// Synthetic holes and values only (the review's real workbook is not in the repository).
import test from "node:test";
import assert from "node:assert/strict";
import { buildZip } from "../src/lib/shapefile.js";
import { xlsxToCsvFiles, parseTableOrWorkbook, mergedNote } from "../src/lib/xlsx.js";
import { stackedHeader, stackTables, isIntervalTable } from "../src/lib/stackedHeader.js";
import { parseTableText } from "../src/lib/tabular.js";
import { looksLikeAssay } from "../src/lib/viewer/importHelpers.js";
import { isElementColumn } from "../src/lib/geochemColumns.js";

const enc = (s) => new TextEncoder().encode(s);
const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const col = (i) => String.fromCharCode(65 + i);
const sheetXml = (rows) => `<?xml version="1.0"?><worksheet xmlns="x"><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => (v === "" ? "" : `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`)).join("")}</row>`).join("")}</sheetData></worksheet>`;
const workbook = (sheets) => buildZip([
  { name: "xl/workbook.xml", data: enc(`<workbook xmlns:r="r"><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`) },
  { name: "xl/_rels/workbook.xml.rels", data: enc(`<Relationships>${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="ws" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`) },
  ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc(sheetXml(s.rows)) })),
]);

// a hole sheet: method row, element row (SAMPLE over the sample id), then field names over the units; `dated` varies a header's spelling between sheets
const holeSheet = (hole, n, dated) => ({ name: hole, rows: [
  ["", "", "", "", "Au-ICP21", "ME-ICP41", "ME-ICP41", "ME-ICP41", "ME-ICP41", "ME-ICP41"],
  ["", "", "", "", "SAMPLE", "Au", "Cu", "Al", "Zn", "Pb"],
  ["Hole_ID", "From_m", "To_m", dated ? "Date Submitted" : "Date_Submitted", "DESCRIPTION", "ppm", "ppm", "%", "ppm", "ppm"],
  ...Array.from({ length: n }, (_, i) => [hole, String(i * 2), String(i * 2 + 2), "45551", `S${hole}${i}`, i === 1 ? "<0.001" : String(0.01 * (i + 1)), String(100 + i), String(2 + i / 10), "50", "7"]),
  ["", "", "", "", "Mean", "0.02", "100", "2", "50", "7"], // the sheet's own statistics row: no hole, no interval
] });
const qaqc = { name: "QAQC", rows: [
  ["", "", "Au-ICP21", "ME-ICP41", "ME-ICP41", "ME-ICP41", "ME-ICP41"],
  ["", "", "Au", "Cu", "Al", "Zn", "Pb"],
  ["", "", "ppm", "ppm", "%", "ppm", "ppm"],
  ["B1", "blank", "0.001", "1", "0.9", "2", "3"], ["B2", "standard", "0.5", "200", "1.1", "4", "5"],
] };
const stats = { name: "Stats", rows: [
  ["", "", "Au-ICP21", "ME-ICP41", "ME-ICP41", "ME-ICP41", "ME-ICP41"],
  ["", "", "Au", "Cu", "Al", "Zn", "Pb"],
  ["", "", "ppm", "ppm", "%", "ppm", "ppm"],
  ["ZZ-01", "", "", "", "", "", ""], ["", "Mean", "0.02", "150", "2.3", "9", "8"],
] };

test("#4146 the element row names the columns, the unit row gives the units, the method row is dropped", () => {
  const rows = holeSheet("ZZ-01", 3).rows;
  const st = stackedHeader(rows);
  assert.deepEqual(st.headers, ["Hole_ID", "From_m", "To_m", "Date_Submitted", "DESCRIPTION", "Au_ppm", "Cu_ppm", "Al_pct", "Zn_ppm", "Pb_ppm"]);
  assert.equal(st.dataStart, 3);
  assert.deepEqual(st.headers.slice(5).map((h) => isElementColumn(h)), ["Au", "Cu", "Al", "Zn", "Pb"]);
  // the same element and unit from two methods: the method tells them apart
  const two = stackedHeader([["", "ME-A", "ME-A", "ME-A", "ME-A", "OG-B"], ["id", "Au", "Cu", "Zn", "Ag", "Cu"], ["", "ppm", "ppm", "ppm", "ppm", "ppm"], ["x", "1", "2", "3", "4", "5"]]);
  assert.deepEqual(two.headers, ["id", "Au_ppm", "Cu_ppm", "Zn_ppm", "Ag_ppm", "Cu_OG-B_ppm"]);
});

test("#4146 an ordinary table is never read as stacked", () => {
  assert.equal(stackedHeader([["Hole_ID", "From", "To", "Au_ppm", "Cu_ppm"], ["A", "0", "1", "0.1", "20"], ["A", "1", "2", "0.2", "30"]]), null);
  assert.equal(stackedHeader([["Au", "Ag", "Cu", "Zn", "Pb"], ["0.1", "2", "30", "40", "5"], ["0.2", "3", "31", "41", "6"]]), null, "an element header over numbers has no unit row");
  assert.equal(stackedHeader([["a", "b", "c"], ["1", "2", "3"]]), null);
  assert.equal(stackedHeader([["name", "Au", "Cu", "Zn", "Ag", "Pb"], ["", "ppm", "ppm", "ppm", "ppm", "ppm"]]), null, "no data under the unit row");
});

test("#4146 a workbook's hole sheets are ONE table; the QAQC and statistics sheets are left out and named", async () => {
  const bytes = workbook([holeSheet("ZZ-01", 4), holeSheet("ZZ-02", 3, true), holeSheet("ZZ-03", 5), qaqc, stats]);
  const out = await xlsxToCsvFiles(bytes, "Lab_Compiled.xlsx");
  assert.equal(out.length, 1, "one table, not five dialogs");
  const [t] = out;
  assert.equal(t.rows, 12);
  assert.match(t.name, /assay/i, "the file name says assays: the import hands it to Geochem");
  assert.deepEqual(t.merged.sheets, ["ZZ-01", "ZZ-02", "ZZ-03"]);
  assert.deepEqual(t.merged.leftOut, ["QAQC", "Stats"]);
  assert.match(mergedNote(t.merged), /3 sheets joined\. Left out, no hole or depths: QAQC, Stats\./);
  const parsed = parseTableText(t.text);
  assert.deepEqual(parsed.headers, ["Hole_ID", "From_m", "To_m", "Date_Submitted", "DESCRIPTION", "Au_ppm", "Cu_ppm", "Al_pct", "Zn_ppm", "Pb_ppm"], "'Date Submitted' and 'Date_Submitted' are one column");
  assert.equal(parsed.rows.length, 12);
  assert.deepEqual([...new Set(parsed.rows.map((r) => r.Hole_ID))], ["ZZ-01", "ZZ-02", "ZZ-03"]);
  assert.ok(looksLikeAssay(parsed.headers, t.name, parsed.rows), "an assay table: the drop goes to Geochem > Assays");
  assert.equal(parsed.rows[1].Au_ppm, "<0.001", "a below-detection cell stays as it was written");
});

test("#4146 Geochem > Assays reads the same workbook as one table, with a line saying so", async () => {
  const bytes = workbook([holeSheet("ZZ-01", 4), holeSheet("ZZ-02", 3), qaqc]);
  const file = { name: "Lab.xlsx", arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  const t = await parseTableOrWorkbook(file, (hs) => hs.filter((h) => isElementColumn(h)).length);
  assert.equal(t.rows.length, 7);
  assert.ok(t.headers.includes("Cu_ppm") && t.headers.includes("Hole_ID"));
  assert.match(t.note, /2 sheets joined\. Left out, no hole or depths: QAQC\./);
  assert.ok(!/only this one is read/.test(t.note));
});

test("#4146 a workbook of other tables (no stacked header) is read as before: one file per sheet", async () => {
  const bytes = workbook([{ name: "Collars", rows: [["Hole_ID", "East", "North"], ["A", "1", "2"]] }, { name: "Notes", rows: [["Hole_ID", "Comment"], ["A", "ok"]] }]);
  const out = await xlsxToCsvFiles(bytes, "Book.xlsx");
  assert.deepEqual(out.map((s) => s.sheet), ["Collars", "Notes"]);
  assert.ok(out.every((s) => !s.merged));
});

test("#4146 a lab certificate CSV: notes, then method / element / unit rows, is one table of Ag_ppm, Al_pct ...", () => {
  const text = ["CERT01 - Finalized", 'CLIENT : "Someone"', "# of SAMPLES : 2", "PROJECT : \"P\"", "", ",ME-MS61,ME-MS61,ME-MS61,ME-MS61,ME-MS61", "SAMPLE,Ag,Al,As,Cu,Mo", "DESCRIPTION,ppm,%,ppm,ppm,ppm", "100 001, 0.14, 7.74, 3.1, 171.0, 2.5", "100 002, 0.32, 8.65,<0.2, 185.5, 3.5"].join("\n");
  const t = parseTableText(text);
  assert.deepEqual(t.headers, ["DESCRIPTION", "Ag_ppm", "Al_pct", "As_ppm", "Cu_ppm", "Mo_ppm"]);
  assert.equal(t.rows.length, 2);
  assert.equal(t.rows[0].DESCRIPTION, "100 001");
  assert.equal(t.rows[1].As_ppm, "<0.2");
  assert.equal(t.rows[0].Cu_ppm, 171);
});

test("#4146 stackTables: columns by name without punctuation or case, missing cells blank", () => {
  const s = stackTables([{ headers: ["Hole_ID", "Date Submitted", "Cu_ppm"], rows: [["A", "1", "5"]] }, { headers: ["hole id", "Date_Submitted", "Zn_ppm"], rows: [["B", "2", "7"]] }]);
  assert.deepEqual(s.headers, ["Hole_ID", "Date Submitted", "Cu_ppm", "Zn_ppm"]);
  assert.deepEqual(s.rows, [["A", "1", "5", ""], ["B", "2", "", "7"]]);
  assert.ok(isIntervalTable(["Hole_ID", "From_m", "To_m"]) && isIntervalTable(["HOLEID", "DepthFrom", "DepthTo"]) && !isIntervalTable(["Sample", "Type", "Au"]));
});

// TASKS.csv #4156 — 'Drop everything' on five files opened 15 dialogs, 12 of them dead ends: the sheets that cannot be data are left out and said
test("#4156 in a workbook of hole tables a small sheet with no hole column is left out and named", async () => {
  const logs = { name: "Logs", rows: [["HoleID", "Depth", "Mica"], ...Array.from({ length: 40 }, (_, i) => [`ZZ-0${1 + (i % 3)}`, String(i), "1"])] };
  const mylar = { name: "Mylar", rows: [["BatchID", "Sample", "time"], ["1", "a.sed", "0926"], ["1", "b.sed", "0946"]] };
  const mineralogy = { name: "Mineralogy", rows: [["Mica", "Chlorite", "Talc"], ["12.5", "8.1", "0.2"], ["12.5", "8.1", "0.2"]] };
  const out = await xlsxToCsvFiles(workbook([logs, mylar, mineralogy]), "Swir.xlsx");
  assert.deepEqual(out.map((s) => s.sheet), ["Logs"]);
  assert.match(mergedNote(out[0].merged), /Left out, no hole or depths: Mylar, Mineralogy\./);
  assert.ok(!/joined/.test(mergedNote(out[0].merged)), "one table is not 'joined'");
});

test("#4156 nothing is left out when no sheet has a hole column, or when the small sheet is the only one", async () => {
  const a = { name: "Notes", rows: [["Item", "Value"], ["a", "1"]] }, b = { name: "Codes", rows: [["Code", "Meaning"], ["x", "y"]] };
  const out = await xlsxToCsvFiles(workbook([a, b]), "Book.xlsx");
  assert.deepEqual(out.map((s) => s.sheet), ["Notes", "Codes"], "no hole table to be read beside: as before");
  const bigHole = { name: "Collars", rows: [["Hole_ID", "East", "North"], ["A", "1", "2"]] };
  const both = await xlsxToCsvFiles(workbook([bigHole, a]), "Book.xlsx");
  assert.deepEqual(both.map((s) => s.sheet), ["Collars"], "a short collar table is a hole table; the notes beside it are left out");
});

test("#4156 the last card says the project CRS is not set, with a way to set it", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/components/StartDialogs.jsx", import.meta.url), "utf8");
  assert.match(src, /project\?\.crsSet === false && !project\?\.localGrid && <div data-start-crs-unset="" style=\{\{ \.\.\.small, color: "var\(--color-warn-text\)" \}\}>\{tr\("Project CRS: not set\."\)\}/);
  assert.match(src, /onClick=\{\(\) => requestProjectCrs\(\)\}>\{tr\("Set it"\)\}/);
});
