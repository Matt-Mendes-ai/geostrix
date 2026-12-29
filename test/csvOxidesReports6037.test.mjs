// TASKS.csv #6037 — an element kept as its oxide was "Si_% SiO2" in the surface analysis, catchment and intercept CSVs. The assay import read that as the
// element: 50 % SiO2 came back as 50 % Si, 107 % SiO2 in a project that keeps SiO2. The column is named for the oxide now.
import test from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { thresholdRows, drillThresholdRows } from "../src/lib/analysisExports.js";
import { catchmentRows } from "../src/lib/tableExports.js";
import { interceptRows, holeTotalRows } from "../src/lib/drillReportExport.js";
import { toExportCsv } from "../src/lib/tabular.js";
import { pickElementColumns, inferUnit, importStoreUnit, oxideColumnUnit, convertUnit, readAssayCell } from "../src/lib/geochem.js";
import { oxideOfHeader, oxideBasisUnit, oxidesOfElement, ELEMENT_SYMBOLS } from "../src/lib/geochemColumns.js";

const read = (rows) => { const { data, meta } = Papa.parse(toExportCsv(rows), { header: true, skipEmptyLines: true }); return { data, fields: meta.fields }; };
// the import's own steps for one column, into a project that stores the element in `stored` (null: a new project)
const asStored = (data, e, stored) => data.map((r) => {
  const c = readAssayCell(r[e.header]), ox = oxideOfHeader(e.header), v = convertUnit(c.value, ox ? oxideBasisUnit(oxideColumnUnit(e, e.header), ox.oxide) : e.unit, stored || importStoreUnit(e));
  return Number.isFinite(v) ? +v.toPrecision(4) : null;
});
const picked = (rows, symbol = "Si") => { const f = read(rows); return { ...f, e: pickElementColumns(f.fields, f.data).find((x) => x.symbol === symbol) }; };
const byHand = (header, symbol) => ({ symbol, header, unit: inferUnit(header, symbol) });

const samples = (v, symbol = "Si") => v.map((x, i) => ({ sample_id: `R${i}`, hole_id: "A-1", from: i, to: i + 1, medium: "rock", values: { [symbol]: x } }));
const opts = (symbol, unit) => ({ symbol, unit, units: { [symbol]: unit }, pops: [], keyOf: () => "rock", method: "m", methodLabel: "none" });
const catch3 = (v, symbol, unit) => catchmentRows({ results: samples(v, symbol).map((s) => ({ ...s, value: s.values[symbol] })), background: 1, threshold: 2, thresholdLabel: "r" }, { symbol, unit, crs: "" });
const intercepts = (v, symbol, unit, more = {}) => interceptRows(v.map((g, i) => ({ hole_id: "A-1", from: i, to: i + 1, length: 1, avgGrade: g, cutGrade: g, avgGradeByLength: g, intervals: 1, including: [{ from: i, to: i + 1, length: 1, avgGrade: g }], extras: { [symbol]: g } })), { symbol, unit, ...more });
const files = (v, symbol, unit) => ({ surface: thresholdRows(samples(v, symbol), opts(symbol, unit)), drill: drillThresholdRows(samples(v, symbol), opts(symbol, unit)), catchments: catch3(v, symbol, unit), intercepts: intercepts(v, symbol, unit) });

test("50 % SiO2 comes back as 50 % SiO2 from each of the CSVs", () => {
  for (const [name, rows] of Object.entries(files([50, 42.5], "Si", "% SiO2"))) {
    const { data, e } = picked(rows);
    assert.ok(e, `${name}: a column is read as silicon`);
    assert.deepEqual([importStoreUnit(e), asStored(data, e, null)], ["% SiO2", [50, 42.5]], `${name}, a new project`);
    assert.deepEqual(asStored(data, e, "% SiO2"), [50, 42.5], `${name}, a project that keeps SiO2`);
    assert.deepEqual(asStored(data, e, "%"), [23.37, 19.87], `${name}, a project that keeps Si`);
  }
});

test("every oxide, in % and in ppm", () => {
  for (const symbol of ELEMENT_SYMBOLS) for (const { oxide } of oxidesOfElement(symbol)) for (const base of ["%", "ppm"]) {
    const unit = `${base} ${oxide}`;
    for (const [name, rows] of Object.entries(files([12, 3], symbol, unit))) {
      const { data, e } = picked(rows, symbol);
      assert.ok(e, `${name} ${unit}`); assert.deepEqual([importStoreUnit({ ...e, keepOxide: true }), asStored(data, e, unit)], [unit, [12, 3]], `${name} ${unit}`);
    }
  }
});

test("every grade column of the intercepts, chosen by hand", () => {
  const rows = intercepts([50, 42.5], "Si", "% SiO2", { including: { cutoff: 1, text: () => "" }, topCut: 60, weighted: true }), { data, fields } = read(rows);
  const cols = fields.filter((f) => f.startsWith("SiO2"));
  assert.deepEqual(cols, ["SiO2_avg_%", "SiO2_avg_%_cut", "SiO2_avg_%_by_length", "SiO2_including_avg_%"]);
  for (const c of cols) assert.deepEqual(asStored(data, byHand(c, "Si"), "% SiO2"), [50, 42.5], c);
  assert.ok(rows[0].grade_top_cut.includes("the SiO2_avg_% column")); // the note names the column that is there
  assert.ok(!fields.some((f) => /Si_/.test(f)));
  const also = interceptRows([{ hole_id: "A-1", from: 0, to: 1, length: 1, avgGrade: 2, intervals: 1, extras: { Si: 50, Ag: 3 } }], { symbol: "Cu", unit: "%", extraSymbols: ["Si", "Ag"], elementUnits: { Si: "% SiO2" } })[0];
  assert.deepEqual([also["avg_Cu_%"], also["SiO2_avg_%"], also.avg_Ag_ppm], [2, 50, 3]);
  const hole = holeTotalRows([{ hole_id: "A-1", intercepts: 1, thicknessM: 2, sampledM: 2, gt: 100, meanGrade: 50, extras: { Ta: 30 } }], { symbol: "Si", dispUnit: "% SiO2", extraSymbols: ["Ta"], extraUnitOf: () => "ppm Ta2O5" })[0];
  assert.deepEqual([hole["SiO2_avg_%"], hole["Ta2O5_avg_ppm"], hole["grade_x_length_SiO2_%_m"]], [50, 30, 100]);
});

test("a metal equivalent stated in an oxide is no oxide column", () => {
  const r = interceptRows([{ hole_id: "A-1", from: 0, to: 1, length: 1, avgGrade: 2, intervals: 1 }], { symbol: "Li", unit: "% Li2O", meq: () => 2.5 })[0];
  assert.equal(r["Li2OEq_%"], 2.5); assert.equal(oxideOfHeader("Li2OEq_%"), null);
  assert.equal(interceptRows([{ hole_id: "A-1", from: 0, to: 1, length: 1, avgGrade: 2, intervals: 1 }], { symbol: "LiEq", unit: "% Li2O" })[0]["Li2OEq_avg_%"], 2);
});

test("the reported result beside the value keeps its unit; plain elements keep their names", () => {
  const s = { sample_id: "R1", medium: "rock", values: { Ta: 15 }, qualifiers: { Ta: "<" }, bdl: ["Ta"] }, r = thresholdRows([s], opts("Ta", "ppm Ta2O5"))[0];
  const name = Object.keys(r).find((k) => /reported/.test(k));
  assert.equal(name, "Ta2O5_reported_ppm"); assert.match(String(r[name]), /^</); assert.equal(oxideColumnUnit(byHand(name, "Ta"), name), "ppm");
  const f = files([1.5], "Cu", "%");
  assert.ok("Cu_%" in f.surface[0] && "Cu_reported" in f.surface[0] && "Cu_%" in f.drill[0] && "Cu_%" in f.catchments[0] && "avg_Cu_%" in f.intercepts[0]);
});
