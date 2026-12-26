// TASKS.csv #5846 — QAQC > Totals: "Export totals (CSV)" was greyed out for good (its count was a fixed 0). It writes the samples the list
// shows, all of them (the list draws the first 50), with the tolerance used, and is greyed only while the list is empty.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { majorOxides, oxideTotals, outsideTolerance } from "../src/lib/oxideTotals.js";
import { qaqcTotalsRows, qaqcTotalsStamp } from "../src/lib/analysisExports.js";
import { toExportCsv } from "../src/lib/tabular.js";
import { withStamp } from "../src/lib/provenance.js";

const majors = majorOxides(["Si SiO2", "Ti TiO2", "Al Al2O3", "Mg MgO", "Ca CaO", "K K2O"].map((s) => ({ symbol: s.split(" ")[0], unit: `% ${s.split(" ")[1]}` })));
const sample = (i, si) => ({ hole_id: i % 2 ? "H-1" : "H-2", from: i, to: i + 1, sample_id: `S${i}`, values: { Si: si, Ti: 1, Al: 15, Mg: 6, Ca: 9, K: 2 } }); // si + 33
const assays = [sample(1, 65), sample(2, 40.5), sample(3, 75.25), sample(4, 57), sample(5, 69), { hole_id: "H-3", from: 0, to: 1, values: { Si: 50 } }];

test("the file holds the samples outside the tolerance with their sums and the side they are on, and the tolerance in its head", () => {
  const res = oxideTotals(assays, majors), out = outsideTolerance(res, "90", "102");
  const rows = qaqcTotalsRows(out, "90");
  const text = withStamp(toExportCsv(rows), qaqcTotalsStamp({ res, majors, out, lo: "90", hi: "102", excluded: 1 }));
  const head = text.split("\n").filter((l) => l.startsWith("#")).join("\n");
  assert.match(head, /tolerance: below 90 % or above 102 %/);
  assert.match(head, /2 of 5 sample\(s\) with every major oxide/);
  assert.match(head, /1 sample\(s\) missing at least one major have no total/);
  assert.match(head, /1 excluded sample\(s\) left out/);
  assert.match(head, /SiO2, TiO2, Al2O3, MgO, CaO, K2O/);
  const back = Papa.parse(text.replace(/\r\n/g, "\n"), { header: true, comments: "#", skipEmptyLines: true }).data;
  assert.deepEqual(back, [
    { hole_id: "H-2", from: "2", to: "3", sample_id: "S2", total_pct: "73.5000", outside: "below" },
    { hole_id: "H-1", from: "3", to: "4", sample_id: "S3", total_pct: "108.2500", outside: "above" },
  ]); // 90 and 102 themselves (S4, S5) are inside, as in the list
});

test("one limit typed; every listed sample is written, not the 50 drawn", () => {
  const many = Array.from({ length: 120 }, (_, i) => sample(i, 20)), res = oxideTotals(many, majors);
  assert.equal(qaqcTotalsRows(outsideTolerance(res, "90", ""), "90").length, 120);
  assert.match(qaqcTotalsStamp({ res, majors, out: res.totals, lo: "90", hi: "" }).join("\n"), /tolerance: below 90 %(?! or)/);
  assert.match(qaqcTotalsStamp({ res, majors, out: [], lo: "", hi: "102" }).join("\n"), /tolerance: above 102 %/);
  assert.equal(qaqcTotalsRows(outsideTolerance(oxideTotals(assays, majors), "", "102"), "")[0].outside, "above");
});

test("wired: the button counts the listed samples and writes them, not the duplicates", () => {
  const q = readFileSync(new URL("../src/components/QAQCPanel.jsx", import.meta.url), "utf8");
  assert.match(q, /const exportCount = tab === "totals" \? totals\.out\.length :/);
  assert.match(q, /\} else if \(tab === "totals"\) \{[^\n]*\n\s*rows = qaqcTotalsRows\(totals\.out, totals\.lo\);/);
  const t = readFileSync(new URL("../src/components/OxideTotalsTab.jsx", import.meta.url), "utf8");
  assert.match(t, /return \{ node, res, out, lo, hi, excludedN, action:/);
});
