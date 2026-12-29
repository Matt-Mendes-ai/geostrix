// TASKS.csv #6029 (oxides) — an element kept as its oxide (Si in "% SiO2") was written to a geoh5 as "Si_% SiO2", which the assay import reads as the element: 50 % SiO2 came back as 50 % Si (23.4 is
// right), 107 % SiO2 in a project that keeps SiO2. The column is named for the oxide now, SiO2_%, and the old name is still read for what it is. SYNTHETIC assays.
import { test } from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { readOmf, readGeoh5 } from "./helpers/secondReaders.mjs";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { pickElementColumns, readAssayCell, convertUnit, importStoreUnit, oxideColumnUnit, assayExportRows } from "../src/lib/geochem.js";
import { ELEMENT_SYMBOLS, oxidesOfElement, oxideOfHeader, oxideBasisUnit } from "../src/lib/geochemColumns.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), r6 = (v) => (Number.isFinite(v) ? +v.toPrecision(6) : null);
const store = (assayElements, assays, more = {}) => ({ project: {}, collars: [{ hole_id: "A", x: 0, y: 0, z: 100, length: 9, azimuth: 0, dip: -90 }], layers: {}, assayElements, assays: assays.map((a, i) => ({ hole_id: "A", from: i, to: i + 1, sample_id: `S${i}`, source: "assay", ...a })), ...more });
const elementsOf = (s) => projectGeoh5Elements(s).elements, tableOf = async (elements) => (await geoh5ToProjectObjects(buf((await writeGeoh5(elements)).bytes), 1e6, { baseName: "t" })).drillholeTables.find((t) => /assays/.test(t.name)).text;
const rowsOf = (text) => Papa.parse(text, { header: true, skipEmptyLines: true });
// the assay import's own steps on a table (GeochemModule.jsx: the element's column, its unit, the unit the project keeps), as [value, qualifier] a sample
const bring = (text, project = {}) => { const { data, meta } = rowsOf(text); return Object.fromEntries(pickElementColumns(meta.fields, data).map((e) => {
  const ox = oxideOfHeader(e.header), unit = project[e.symbol] || importStoreUnit(e);
  return [e.symbol, { unit, header: e.header, others: (e.methodCols || []).map((m) => m.header), cells: data.map((r) => { const c = readAssayCell(r[e.header]); return [r6(convertUnit(c.value, ox ? oxideBasisUnit(oxideColumnUnit(e, e.header), ox.oxide) : e.unit, unit)), c.qualifier || null]; }) }];
})); };
const SI = [{ symbol: "Si", unit: "% SiO2" }];
// 50 %, under 1 % (kept at half), over 90 %; a geoh5 keeps 7 digits
const LIMITS = [{ values: { Si: 50 } }, { values: { Si: 0.5 }, qualifiers: { Si: "<" } }, { values: { Si: 90 }, qualifiers: { Si: ">" } }];

test("50 % SiO2 comes back as 50 % SiO2, with its limits: into a new project, one that keeps Si and one that keeps SiO2", async () => {
  const text = await tableOf(elementsOf(store(SI, LIMITS)));
  assert.deepEqual(rowsOf(text).data.map((d) => d["SiO2_%"]), ["50", "<1", ">90"]);
  const oxide = { unit: "% SiO2", header: "SiO2_%", others: [], cells: [[50, null], [0.5, "<"], [90, ">"]] };
  assert.deepEqual(bring(text).Si, oxide);
  assert.deepEqual(bring(text, { Si: "% SiO2" }).Si, oxide);
  assert.deepEqual(bring(text, { Si: "%" }).Si, { ...oxide, unit: "%", cells: [[r6(50 / 2.1392), null], [r6(0.5 / 2.1392), "<"], [r6(90 / 2.1392), ">"]] });
});

test("every oxide the app knows, in % and in ppm", async () => {
  let n = 0;
  // an element has one unit in a project: its first oxide in one file, its second (FeO) in another
  for (const base of ["%", "ppm"]) for (const k of [0, 1]) {
    const els = ELEMENT_SYMBOLS.flatMap((symbol) => { const o = oxidesOfElement(symbol)[k]; return o ? [{ symbol, unit: `${base} ${o.oxide}` }] : []; }), got = bring(await tableOf(elementsOf(store(els, [{ values: Object.fromEntries(els.map((e, i) => [e.symbol, 12.5 + i])) }]))));
    els.forEach((e, i) => { assert.deepEqual([got[e.symbol]?.unit, got[e.symbol]?.cells], [e.unit, [[12.5 + i, null]]], e.unit); n++; });
  }
  assert.ok(n > 70, String(n));
});

test("a second method's results and a result that is no number keep to their columns", async () => {
  const s = store(SI, [{ values: { Si: 50 }, methodValues: { Si: { SiO2_XRF_pct: 51, SiO2: 52, Si_ICP_ppm: 100 } } }, { values: { Si: 40 }, methodValues: { Si: { SiO2_XRF_pct: 41 } } }, { values: {}, notRead: { Si: "NSS" }, methodValues: { Si: { SiO2_XRF_pct: 42 } } }, { values: { Si: 30 } }]); // the element has as many results as the other method: the import takes the fullest column of any file
  const { data, meta } = rowsOf(await tableOf(elementsOf(s)));
  assert.deepEqual(data.map((d) => [d["SiO2_%"], d.SiO2_XRF_pct, d["SiO2_other_%"], Math.round(Number(d.Si_ICP_ppm) / 100)]), [["50", "51", "52", 4675], ["40", "41", "", 0], ["NSS", "42", "", 0], ["30", "", "", 0]]);
  assert.equal(new Set(meta.fields).size, meta.fields.length, meta.fields.join());
  const si = bring(Papa.unparse(data)).Si;
  assert.equal(si.header, "SiO2_%"); assert.ok(si.others.includes("SiO2_XRF_pct"));
});

test("a file of an older GeoStrix, with the column 'Si_% SiO2', is read as the oxide too", async () => {
  const old = elementsOf(store(SI, LIMITS)).map((e) => ({ ...e, data: e.data?.map((d) => ({ ...d, name: d.name.replace("SiO2_%", "Si_% SiO2") })) }));
  assert.ok(old[0].data.some((d) => d.name === "Si_% SiO2 limit"), "the old names");
  assert.deepEqual(bring(await tableOf(old)).Si, { unit: "% SiO2", header: "SiO2_%", others: [], cells: [[50, null], [0.5, "<"], [90, ">"]] });
});

test("the OMF's drillhole columns and the assay CSV are as they were; the surface samples' column is named for the oxide", async () => {
  const s = store(SI, LIMITS, { surfaceElements: SI, surfaceSamples: [{ sample_id: "R1", x: 1, y: 2, z: 3, values: { Si: 60 } }] });
  const omf = readOmf(await writeOMF({ name: "t", elements: omfElementsFromProject(s).elements }));
  assert.deepEqual([...omf["Drillholes (intervals)"].data["Si (% SiO2)"].values], [50, 0.5, 90]); assert.deepEqual([...omf["Drillholes (intervals)"].data["Si (% SiO2) limit"].values].map((v) => v || ""), ["", "<1", ">90"]);
  assert.deepEqual([...omf["Surface samples"].data["SiO2_%"].values], [60]);
  assert.deepEqual([...(await readGeoh5((await writeGeoh5(elementsOf(s))).bytes))["Surface samples"].data["SiO2_%"].values], [60]);
  assert.deepEqual(assayExportRows(s.assays, SI).map((r) => r.SiO2_pct), [50, "<1", ">90"]);
});
