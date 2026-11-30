// TASKS.csv #4161 (Kendal review) — an Excel date column (Date_Submitted, serial 45551) arrived as 'Not imported (numeric, not an element)'. It is offered as a kept field and
// stored as ISO dates (with its year) as collar and surface-sample dates are: no project-format change, the kept fields are text already. Synthetic rows only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dateColumnReader, excelSerialIso } from "../src/lib/dateColumns.js";
import { assayTextColumns, assayUsedColumns, defaultExtraColumns, chosenExtraColumns, assayAttrs, assayDateReaders } from "../src/lib/assayExtraFields.js";
import { assayImportFindings } from "../src/lib/assayImportFindings.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const rows = Array.from({ length: 6 }, (_, i) => ({ Hole_ID: "H1", From: i, To: i + 1, Cu_ppm: 100 + i, Date_Submitted: String(45551 + (i % 3)), Depth_Check: String(30000 + i), Zone: i % 2 ? "North" : "South" }));

test("an Excel serial is a date: 1899-12-30 plus the days, whole days only, and only in range", () => {
  assert.equal(excelSerialIso(25569), "1970-01-01");
  assert.equal(excelSerialIso(45551), "2024-09-16");
  assert.equal(excelSerialIso("45551.75"), "2024-09-16");
  assert.equal(excelSerialIso(1200), null);
  assert.equal(excelSerialIso(99999), null);
});

test("a column of serials is read as dates under a date header, never under another header", () => {
  const vals = rows.map((r) => r.Date_Submitted);
  const r = dateColumnReader(vals, "Date_Submitted");
  assert.equal(r.order, "serial"); assert.equal(r.toIso("45552"), "2024-09-17");
  assert.equal(dateColumnReader(vals, "Depth_Check"), null);
  assert.equal(dateColumnReader(vals), null, "no header: as before");
  assert.equal(dateColumnReader(["45551", "abc"], "Date_Submitted"), null);
  assert.equal(dateColumnReader(["2024-09-16", "2024-09-17"], "Date_Submitted").order, "iso", "text dates are read as before");
});

test("the assay import offers the date column as a kept field, ticked by default, beside the text columns; a numeric non-date column is not offered", () => {
  const headers = Object.keys(rows[0]);
  const used = assayUsedColumns({ hole_id: "Hole_ID", from: "From", to: "To" }, {}, [{ header: "Cu_ppm" }]);
  const offer = assayTextColumns(headers, rows, used);
  assert.deepEqual(offer.map((c) => c.col), ["Date_Submitted", "Zone"]);
  assert.ok(offer[0].date && !offer[1].date);
  assert.deepEqual(chosenExtraColumns({}, offer), ["Date_Submitted", "Zone"]);
  assert.deepEqual(defaultExtraColumns([{ col: "D", distinct: 500, date: true }, { col: "N", distinct: 500 }]), ["D"], "a date column is ticked whatever its number of values");
});

test("a kept date column is stored as ISO dates with its year; the same rows without readers keep the written text", () => {
  const { readers, ambiguous } = assayDateReaders(rows, ["Date_Submitted", "Zone"]);
  assert.deepEqual(ambiguous, []);
  assert.deepEqual(assayAttrs(rows[0], ["Date_Submitted", "Zone"], readers).attrs, { Date_Submitted: "2024-09-16", "Date_Submitted year": "2024", Zone: "South" });
  assert.equal(assayAttrs(rows[0], ["Date_Submitted"]).attrs.Date_Submitted, "45551");
});

test("the 'not imported' list no longer names a date column the import keeps", () => {
  const headers = Object.keys(rows[0]);
  const base = { rows: [], elements: [{ header: "Cu_ppm", symbol: "Cu" }], unitOf: () => "ppm", headers, allRows: rows };
  const mapping = ["Hole_ID", "From", "To"];
  assert.ok(assayImportFindings({ ...base, used: mapping }).notImported.includes("Date_Submitted"));
  assert.ok(!assayImportFindings({ ...base, used: [...mapping, "Date_Submitted"] }).notImported.includes("Date_Submitted"));
});

test("wiring: the Geochem import reads the readers, the other date readers pass their header", () => {
  const g = rd("../src/modules/GeochemModule.jsx");
  assert.match(g, /assayAttrs\(r, extraCols, assayDates\.readers\)/);
  assert.match(g, /\.\.\.extraCols \/\* #4161/);
  assert.match(rd("../src/lib/geochemColumns.js"), /attrText\(r\[h\]\)\), h\)/);
  assert.match(rd("../src/modules/viewer/importPipelineImpl.js"), /r\[c\]\), c\)/);
});
