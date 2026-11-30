// TASKS.csv #4148 — a collar file's crs column holding a sentence (not just a code) was called an unrecognized EPSG and nothing was asked.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { epsgOfCell, crsCodeByName, declaredCollarEpsg } from "../src/lib/declaredCollarCrs.js";
import { crsName } from "../src/lib/reproject.js";
import { listSupportedCrs } from "../src/lib/crsDefs.js";

const byName = (t) => crsCodeByName(t, listSupportedCrs());
const cell = (t) => epsgOfCell(t, crsName, byName);

test("#4148 the code is read from the words of a CRS cell", () => {
  const sentence0 = "NAD83(CSRS)v7 / UTM zone 9N (EPSG:22709 in the report; EPSG:26909 or 3156 are equivalent for this purpose)";
  assert.equal(epsgOfCell(sentence0, () => true), "22709", "the report's own code first, when the app has it");
  assert.equal(epsgOfCell(sentence0, (c) => c !== "22709"), "26909", "else the first it knows (the big registry may not be loaded)");
  assert.ok(["22709", "26909"].includes(cell(sentence0)));
  assert.equal(cell("CRS is UTM zone 9N, EPSG:99999 (a typo) or EPSG:26909"), "26909", "the first one the app knows");
  assert.equal(cell("EPSG: 3156"), "3156");
  assert.equal(cell("epsg/26910"), "26910");
  assert.equal(cell("26909"), "26909");
  assert.equal(cell(" 3156 "), "3156");
  assert.equal(cell("NAD83(CSRS) / UTM zone 9N"), "3156", "an exact CRS name from the picker's own list");
  assert.equal(cell("local mine grid"), "", "nothing readable: no code, so the project CRS is asked");
  assert.equal(cell(""), "");
  assert.equal(cell(null), "");
});

test("#4148 a plain unknown code stays as written (the dialog calls it unrecognized)", () => {
  assert.equal(cell("99999"), "99999");
});

test("#4148 the sentence's code is what the project adopts", () => {
  const sentence = "NAD83(CSRS)v7 / UTM zone 9N (EPSG:22709 in the report; EPSG:26909 or 3156 are equivalent for this purpose)";
  assert.ok(["22709", "26909"].includes(declaredCollarEpsg([sentence, sentence, sentence].map(cell), "")));
  assert.equal(declaredCollarEpsg(["local grid", "local grid"].map(cell), ""), null, "no code in the file: nothing declared");
});

test("#4148 the collar import reads the cell through epsgOfCell", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(src, /_rowEpsg: perRowEpsgCol \? epsgOfCell\(r\[perRowEpsgCol\], crsName, \(t\) => crsCodeByName\(t, listSupportedCrs\(\)\)\) : ""/);
});

test("#4148 a column that names no CRS does not silence the project CRS question", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(src, /m\.sourceEpsg \|\| \(m\.perRowEpsgCol && \(m\.allRows \|\| \[\]\)\.some\(\(r\) => epsgOfCell\(r\[m\.perRowEpsgCol\]/);
  assert.doesNotMatch(src, /m\.sourceEpsg \|\| m\.perRowEpsgCol \|\| m\.localGridOn/);
  const modal = fs.readFileSync(new URL("../src/components/ImportMappingModal.jsx", import.meta.url), "utf8");
  assert.equal((modal.match(/epsgOfCell\(/g) || []).length, 2, "the dialog's own lines read the cell the same way");
});
