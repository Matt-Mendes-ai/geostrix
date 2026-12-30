// TASKS.csv #6037 — the other CSVs that named an oxide after its element: "Si_pct SiO2" (all drillhole tables, surface samples, anomaly classes),
// "avg_Si_% SiO2" (composites), "mean__SiO2" (grade statistics), "Si__SiO2" (block model). 50 % SiO2 goes out and comes back in.
import test from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { assayTableRows } from "../src/lib/drillholeTables.js";
import { surfaceSampleRows } from "../src/lib/overlayExport.js";
import { anomalyClasses } from "../src/lib/anomalyMap.js";
import { anomalyClassRows } from "../src/lib/tableExports.js";
import { compositeRows, sig6 } from "../src/lib/drillReportExport.js";
import { compositeSetCsvRows } from "../src/lib/compositeSet.js";
import { gradeStatsRows } from "../src/lib/analysisExports.js";
import { gradeStatsCsvRows } from "../src/lib/cutoffTable.js";
import { blockModelRows, valueColumnName } from "../src/lib/blockModelExport.js";
import { toExportCsv } from "../src/lib/tabular.js";
import { pickElementColumns, inferUnit, importStoreUnit, oxideColumnUnit, convertUnit, readAssayCell } from "../src/lib/geochem.js";
import { oxideOfHeader, oxideBasisUnit, oxidesOfElement, ELEMENT_SYMBOLS } from "../src/lib/geochemColumns.js";

const read = (rows) => { const { data, meta } = Papa.parse(toExportCsv(rows), { header: true, skipEmptyLines: true }); return { data, fields: meta.fields }; };
// the import's own steps for one column, into a project that stores the element in `stored` (null: a new project)
const asStored = (data, e, stored) => data.map((r) => {
  const c = readAssayCell(r[e.header]), v = c.qualifier === "<" ? c.value * 2 : c.value, ox = oxideOfHeader(e.header), got = convertUnit(v, ox ? oxideBasisUnit(oxideColumnUnit(e, e.header), ox.oxide) : e.unit, stored || importStoreUnit(e));
  return Number.isFinite(got) ? +got.toPrecision(4) : null;
});
const PLACES = new Set(["x", "y", "z", "hole_id", "from", "to", "sample_id"]); // mapped before the elements are looked for
const picked = (rows, symbol) => { const f = read(rows); return { ...f, e: pickElementColumns(f.fields.filter((h) => !PLACES.has(h)), f.data).find((x) => x.symbol === symbol) }; };

const samples = (v, symbol) => v.map((x, i) => ({ sample_id: `R${i}`, hole_id: "A-1", from: i, to: i + 1, x: 10 * i, y: 0, medium: "rock", values: { [symbol]: x } }));
const anomalies = (v, symbol, unit) => { const s = samples(v, symbol); return anomalyClassRows(s, anomalyClasses(s, { mode: "element", symbol }, { units: { [symbol]: unit } }), { crs: "local" }); };
const composites = (v, symbol, unit) => {
  const set = v.map((g, i) => ({ hole_id: "A-1", from: i, to: i + 1, length: 1, avgGrade: 2, coverage: 1, values: { Cu: { grade: 2, coverage: 1 }, [symbol]: { grade: g, coverage: 1 } } }));
  return compositeSetCsvRows(set, ["Cu", symbol], { Cu: "%", [symbol]: unit }, { base: compositeRows(set, { symbol: "Cu", unit: "%" }), sig6 });
};
const files = (v, symbol, unit) => ({
  "all drillhole tables": assayTableRows(samples(v, symbol), [{ symbol, unit }]), "surface samples": surfaceSampleRows(samples(v, symbol), [{ symbol, unit }]), "anomaly classes": anomalies(v, symbol, unit), composites: composites(v, symbol, unit),
  "composites of one element": compositeRows(v.map((g, i) => ({ hole_id: "A-1", from: i, to: i + 1, length: 1, avgGrade: g })), { symbol, unit }),
});

test("50 % SiO2 comes back as 50 % SiO2 from each of the CSVs", () => {
  for (const [name, rows] of Object.entries(files([50, 42.5], "Si", "% SiO2"))) {
    const { data, e } = picked(rows, "Si");
    assert.ok(e, `${name}: a column is read as silicon`);
    assert.deepEqual([importStoreUnit(e), asStored(data, e, null)], ["% SiO2", [50, 42.5]], `${name}, a new project`);
    assert.deepEqual(asStored(data, e, "% SiO2"), [50, 42.5], `${name}, a project that keeps SiO2`);
    assert.deepEqual(asStored(data, e, "%"), [23.37, 19.87], `${name}, a project that keeps Si`);
  }
});

test("every oxide, in % and in ppm", () => {
  for (const symbol of ELEMENT_SYMBOLS.filter((s) => s !== "Cu")) for (const { oxide } of oxidesOfElement(symbol)) for (const base of ["%", "ppm"]) {
    const unit = `${base} ${oxide}`;
    for (const [name, rows] of Object.entries(files([12, 3], symbol, unit))) {
      const { data, e } = picked(rows, symbol);
      assert.ok(e, `${name} ${unit}`); assert.deepEqual([importStoreUnit({ ...e, keepOxide: true }), asStored(data, e, unit)], [unit, [12, 3]], `${name} ${unit}`);
    }
  }
});

test("a result under the limit stays one, in the oxide's column", () => {
  const s = [{ ...samples([0.5], "Si")[0], qualifiers: { Si: "<" }, bdl: ["Si"] }], els = [{ symbol: "Si", unit: "% SiO2" }];
  assert.equal(assayTableRows(s, els)[0].SiO2_pct, "<1"); assert.equal(surfaceSampleRows(s, els)[0].SiO2_pct, "<1");
});

test("the grade statistics say the oxide and its unit", () => {
  const stats = { n: 2, mean: 46, median: 46, stdev: 5, cv: 11, min: 42, max: 50, q1: 44, q3: 48 }, one = (unit) => gradeStatsRows([{ key: "a", stats, plainMean: 46 }], { unit, weighted: true });
  assert.deepEqual(Object.keys(one("% SiO2")[0]), ["domain", "n", "mean_SiO2_pct", "mean_unweighted_SiO2_pct", "median_SiO2_pct", "stdev_SiO2_pct", "cv_pct", "min_SiO2_pct", "max_SiO2_pct", "q1_SiO2_pct", "q3_SiO2_pct", "basis"]);
  assert.ok("mean_Ta2O5_ppm" in one("ppm Ta2O5")[0]);
  const cut = gradeStatsCsvRows(one("% SiO2"), [{ cutoff: 40, n: 2, pctN: 100, mean: 46, pctMetal: 100, also: { Ta: 30, Cu: 1 } }], { unit: "% SiO2", alsoUnits: { Ta: "ppm Ta2O5", Cu: "ppm" } }), head = cut.find((r) => /^cutoff_/.test(r[0]));
  assert.deepEqual(head, ["cutoff_SiO2_pct", "n", "pct_samples", "mean_SiO2_pct", "pct_metal", "mean_Ta2O5_ppm", "mean_Cu_ppm", "basis"]);
});

test("a block model's grade columns are named for the oxide", () => {
  const model = (params, more = {}) => ({ params, cells: [{ x: 0, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 50 }], ...more });
  assert.equal(blockModelRows(model({ element: "Si", unit: "% SiO2" }))[0].SiO2_pct, 50);
  assert.equal(valueColumnName(model({ element: "Ta", unit: "ppm Ta2O5" })), "Ta2O5_ppm");
  assert.equal(valueColumnName(model({ element: "Si", unit: "% SiO2" }, { source: "kriging-variance" })), "KV_SiO2_pct2");
  assert.equal(valueColumnName(model({ element: "Si", unit: "% SiO2", value: "P90 − P10" }, { source: "geoml" })), "P90_P10_SiO2_pct");
});

test("plain elements keep their names", () => {
  const f = files([1.5, 2], "Zn", "%");
  assert.ok("Zn_pct" in f["all drillhole tables"][0] && "Zn_pct" in f["surface samples"][0] && "Zn_pct" in f["anomaly classes"][0] && "avg_Zn_%" in f.composites[0] && "avg_Zn_%" in f["composites of one element"][0]);
  const m = (unit, element = "Cu", source) => valueColumnName({ source, params: { element, unit }, cells: [] });
  assert.deepEqual([m("%"), m("ppm"), m("g/t", "Au"), m("%", "Cu", "kriging-variance"), m(null)], ["Cu_pct", "Cu_ppm", "Au_gpt", "KV_Cu_pct2", "Cu"]);
  assert.equal(valueColumnName({ property: "Si_% SiO2", params: { element: "Si", unit: "% SiO2" } }), "Si__SiO2"); // a property the model came with keeps its name
});
