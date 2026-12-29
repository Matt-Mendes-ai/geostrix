// TASKS.csv #6029 — an element's results by a second method (methodValues, #2629) were in neither the OMF nor the geoh5, and nothing said so. Each method has its own column, named as in the
// person's file and in that column's unit, never in the element's own column. SYNTHETIC assays.
import { test } from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { readOmf, readGeoh5 } from "./helpers/secondReaders.mjs";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { projectGeoh5Elements, samplesBeside } from "../src/lib/geoh5Export.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { pickElementColumns } from "../src/lib/geochem.js";
import { swapInMethod } from "../src/lib/qaqc.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), none = (v) => (v == null || v === "" || Number.isNaN(v) ? null : +Number(v).toPrecision(6));
const geoBytes = async (s) => (await writeGeoh5(projectGeoh5Elements(s).elements)).bytes, omfBytes = (s) => writeOMF({ name: "t", elements: omfElementsFromProject(s).elements });
const inOmfFile = async (s) => Object.fromEntries(Object.entries(readOmf(await omfBytes(s))["Drillholes (intervals)"].data).map(([k, d]) => [k, Array.from(d.values)]));
const EL = [{ symbol: "Au", unit: "ppb" }, { symbol: "Cu", unit: "ppm" }, { symbol: "Si", unit: "% SiO2" }, { symbol: "U", unit: "ppm" }];
const row = (hole_id, i, values, methodValues, more) => ({ hole_id, from: i, to: i + 1, sample_id: `S${hole_id}${i}`, source: "assay", values, ...(methodValues ? { methodValues } : {}), ...more });
// stored in the element's unit: Au_FA_ppm 0.012 is 12 ppb, Cu_pct_OG62 1.5 is 15,000 ppm; U_103 states no unit (ppm)
const A = [
  row("A", 0, { Au: 10, Cu: 10000, Si: 50, U: 5 }, { Au: { Au_FA_ppm: 12 }, Cu: { Cu_pct_OG62: 15000 }, Si: { SiO2_XRF_pct: 51 }, U: { U_103: 6, U: 7 } }),
  row("A", 1, { Au: 20, Cu: 200, U: 8 }, { U: { U_103: 9 } }, { attrs: { u_103: "as typed" } }),
  row("B", 0, { Au: 2.5, U: 1 }, { Au: { Au_FA_ppm: 3 }, U: { U_103: 2 } }, { qualifiers: { Au: "<" } }),
  row("B", 1, { Cu: 40, U: 3 }),
];
const collars = ["A", "B"].map((hole_id, i) => ({ hole_id, x: i * 10, y: 0, z: 100, length: 5, azimuth: 0, dip: -90 }));
const store = (more = {}) => ({ project: {}, collars, assays: A, assayElements: EL, layers: {}, ...more });
const want = { Au_FA_ppm: [0.012, null, 0.003, null], Cu_pct_OG62: [1.5, null, null, null], SiO2_XRF_pct: [51, null, null, null], U_103: [6, 9, 2, null], U_other_ppm: [7, null, null, null] };
const first = { Au_ppb: [10, 20, 2.5, null], Cu_ppm: [10000, 200, null, 40], U_ppm: [5, 8, 1, 3] };

test("#6029 a second method's results are in both files, each in its own column and unit; the element's own column is as it was", async () => {
  const o = await inOmfFile(store()), inOmf = { Au_FA_ppm: "Au_FA (ppm)", Cu_pct_OG62: "Cu_pct_OG62 (%)", SiO2_XRF_pct: "SiO2_XRF_pct (%)", U_103: "U_103 (ppm)", U_other_ppm: "U_other (ppm)", Au_ppb: "Au (ppb)", Cu_ppm: "Cu (ppm)", U_ppm: "U (ppm)" };
  const at = A.map((r) => o.sample_id.indexOf(r.sample_id));
  for (const [k, v] of Object.entries({ ...want, ...first })) assert.deepEqual(o[inOmf[k]] && at.map((i) => none(o[inOmf[k]][i])), v, `OMF: ${k} in ${Object.keys(o)}`);
  const g = await readGeoh5(await geoBytes(store()));
  for (const [k, v] of Object.entries({ ...want, ...first })) assert.deepEqual(A.map((r) => none(g[r.hole_id].data[k]?.values[g[r.hole_id].data.sample_id.values.indexOf(r.sample_id)])), v, `geoh5: ${k}`);
  assert.equal(g.A.data.u_103_file.values.includes("as typed"), true, "a column of the file spelled the same keeps its own");
});

test("#6029 read back by GeoStrix the element is read from its own column and the second method stays beside it", async () => {
  // every sample has both results, so only the columns' order tells which is first
  const both = A.slice(0, 3).map((r) => ({ ...r, methodValues: { U: { U_103: r.values.U + 100 } } }));
  const r = await geoh5ToProjectObjects(buf(await geoBytes(store({ assays: both }))), 1e6, { baseName: "t" });
  const { data, meta } = Papa.parse(r.drillholeTables.find((t) => /assays/.test(t.name)).text, { header: true, skipEmptyLines: true });
  assert.deepEqual(data.map((d) => [d.U_ppm, d.U_103_ppm]), [["5", "105"], ["8", "108"], ["1", "101"]]);
  const u = pickElementColumns(meta.fields, data).find((e) => e.symbol === "U");
  assert.deepEqual([u.header, u.unit, u.methodCols.map((m) => [m.header, m.unit]), u.join], ["U_ppm", "ppm", [["U_103_ppm", "ppm"]], false]);
});

test("#6029 after 'Use this method instead' the results it replaced are the other column", async () => {
  const { rows } = swapInMethod(A.map(({ methodValues, ...r }) => (methodValues ? { ...r, methodValues: { U: { U_103: methodValues.U.U_103 } } } : r)), "U", "U_103");
  const g = await readGeoh5(await geoBytes(store({ assays: rows })));
  assert.deepEqual([[...g.A.data.U_ppm.values], [...g.A.data.U_other_ppm.values], g.A.data.U_103].map((v) => v && v.filter((x) => none(x) != null)), [[6, 9], [5, 8], undefined]);
});

test("#6029 two methods whose names differ only by their unit stay two columns, and a result that is no number goes to the first method's cell alone", async () => {
  const a = [row("A", 0, { U: 5 }, { U: { U_103: 6, U_103_ppm: 7 } }), row("A", 1, { Au: 1 }, { U: { U_103: 8 } }, { notRead: { U: "NSS" } })];
  const o = await inOmfFile(store({ assays: a }));
  assert.deepEqual([[...o["U_103 (ppm)"]].map(none), [...o["U_103_ppm_file (ppm)"]].map(none)], [[6, 8], [7, null]]);
  const r = await geoh5ToProjectObjects(buf(await geoBytes(store({ assays: a }))), 1e6, { baseName: "t" });
  const { data } = Papa.parse(r.drillholeTables.find((t) => /assays/.test(t.name)).text, { header: true, skipEmptyLines: true });
  assert.deepEqual(data.map((d) => [d.U_ppm, d.U_103_ppm, d.U_103_ppm_file]), [["5", "6", "7"], ["NSS", "8", ""]]);
});

test("#6029 the samples with no depth keep them too, and assays by one method give no new column", () => {
  const [t] = samplesBeside(store(), [{ ...A[0], from: null, to: null, sample_type: "Standard" }]), [d] = Papa.parse(t.content, { header: true, skipEmptyLines: true }).data;
  assert.deepEqual([d.Au_ppb, d.Au_FA_ppm, d.Cu_pct_OG62, d.SiO2_XRF_pct, d.U_103, d.U_other_ppm], ["10", "0.012", "1.5", "51", "6", "7"]);
  assert.deepEqual(projectGeoh5Elements(store({ assays: A.slice(3) })).elements[1].data.map((x) => x.name), ["DEPTH", "FROM", "TO", "sample_id", "Cu_ppm", "U_ppm"]);
});
