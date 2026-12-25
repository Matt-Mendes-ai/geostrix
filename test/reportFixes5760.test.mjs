// TASKS.csv #5760 — three small fixes from checking report CSVs by hand. Made-up holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runDataQC, runDataQCSliced } from "../src/lib/dataQC.js";
import { holeTotals } from "../src/lib/accumulation.js";
import { holeTotalRows } from "../src/lib/drillReportExport.js";
import { t as tr, useDictionary, currentLanguage } from "../src/lib/i18n.js";

test("#5760 totals per hole carry the metres sampled, as the interval table does", () => {
  const cut = (from, to, sampledLength) => ({ hole_id: "SYN-1", from, to, length: to - from, avgGrade: 2, sampledLength, unsampledM: to - from - sampledLength, intervals: 2 });
  const [row] = holeTotalRows(holeTotals([cut(10, 14, 3), cut(20, 26, 6)]), { symbol: "Au", dispUnit: "ppm" });
  assert.equal(row.total_length_m_downhole, 10);
  assert.equal(row.sampled_m, 9);
});

const hole = (hole_id) => ({ hole_id, x: 500000, y: 6200000, z: 1000, azimuth: 90, dip: -60, length: 100 });
const args = (collars) => ({ project: {}, collars, survey: [], layers: {}, boundaries: [], assays: [], assayElements: [] });

test("#5760 the file's messages are English in every language; the screen's are not", async () => {
  const es = JSON.parse(fs.readFileSync(new URL("../src/locales/es.json", import.meta.url), "utf8"));
  const english = runDataQC(args([hole("SYN-1")])).issues.map((i) => i.message);
  useDictionary("es", es);
  try {
    const screen = runDataQC(args([hole("SYN-1")])).issues.map((i) => i.message);
    assert.notDeepEqual(screen, english, "the screen speaks Spanish");
    const file = (await runDataQCSliced(args([hole("SYN-1")]), { english: true })).issues.map((i) => i.message);
    assert.deepEqual(file, english);
    assert.equal(currentLanguage(), "es", "the language is put back");
    assert.equal(tr("Hole"), es.Hole);
  } finally { useDictionary("en", null); }
  const modal = fs.readFileSync(new URL("../src/components/DataQCModal.jsx", import.meta.url), "utf8");
  assert.match(modal, /runDataQCSliced\(ranWith\.current\.args, \{ english: true \}\)/, "the export runs on what the screen's run read");
});

test("#5760 a collar id entered twice is one hole in the no-survey note", () => {
  const notes = runDataQC(args([hole("SYN-1"), hole("SYN-1")])).issues.filter((i) => /have no survey data/.test(i.message));
  assert.equal(notes.length, 1);
  assert.match(notes[0].message, /^1 hole\(s\)/);
});
