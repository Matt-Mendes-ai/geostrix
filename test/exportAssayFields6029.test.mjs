// TASKS.csv #6029 (the last of what was left) — File > Export Project as OMF / Geoscience ANALYST: a drill sample keeps the other columns of its file (zone, batch, date), its standard's name and
// certificate, the elements not detected and the results that are no number; and a map layer of points is in the files. SYNTHETIC assays and points.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { readOmf, readGeoh5 } from "./helpers/secondReaders.mjs";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { projectGeoh5Elements, samplesBeside } from "../src/lib/geoh5Export.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { omfToProjectObjects } from "../src/lib/omfImport.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), none = (v) => (v == null || v === "" || Number.isNaN(v) ? null : v);
const geoBytes = async (store, opts) => (await writeGeoh5(projectGeoh5Elements(store).elements, opts)).bytes, omfBytes = (store) => writeOMF({ name: "t", elements: omfElementsFromProject(store).elements });

const EL = [{ symbol: "Au", unit: "ppb" }, { symbol: "Cu", unit: "ppm" }];
const A = [
  { hole_id: "A", from: 0, to: 1, sample_id: "0001", source: "assay", srcFile: "f.csv", values: { Au: 5, Cu: 10 }, attrs: { Zone: "North", Batch: "0042", Date: "2023-06-05", Rep: "3", Note: "wet, \"grey\"\nclay" } },
  { hole_id: "A", from: 1, to: 2, sample_id: "0002", source: "assay", values: { Au: 7 }, nd: ["Cu"], attrs: { Zone: "South", Batch: "7" } },
  { hole_id: "B", from: 0, to: 2, sample_id: "0003", source: "pXRF", values: { Cu: 20 }, notRead: { Au: "NSS; see note" }, qc_code: "CRM-7", certificate: "VA23-1", sample_type_src: "Control" },
  { hole_id: "B", from: 2, to: 3, sample_id: "0004", source: "assay", values: { Au: 1, Cu: 0 }, attrs: { Zone: "", SAMPLE_ID: "old-4", Lithology: "x" } },
];
const collars = ["A", "B"].map((hole_id, i) => ({ hole_id, x: i * 10, y: 0, z: 100, length: 5, azimuth: 0, dip: 90 }));
const store = (more = {}) => ({ project: {}, collars, assays: A, assayElements: EL, layers: { litho: [{ hole_id: "A", from: 0, to: 2, value: "BAS", Zone: "logged" }, { hole_id: "B", from: 0, to: 3, value: "RHY" }] }, ...more });
const want = { Zone: ["North", "South", null, null], Batch: ["0042", "7", null, null], Date: ["2023-06-05", null, null, null], Rep: [3, null, null, null], Note: ["wet, \"grey\"\nclay", null, null, null], not_detected: [null, "Cu", null, null],
  not_read: [null, null, "Au: NSS; see note", null], qc_code: [null, null, "CRM-7", null], certificate: [null, null, "VA23-1", null], source: ["assay", "assay", "pXRF", "assay"], sample_type_src: [null, null, "Control", null], SAMPLE_ID_file: [null, null, null, "old-4"], Lithology_file: [null, null, null, "x"] };

test("#6029 every column of a drill sample is on its interval in both files, numbers as numbers, codes as text", async () => {
  // OMF: the samples' segments are those with a sample id
  for (const [what, data] of [["ours", Object.fromEntries((await omfToProjectObjects(buf(await omfBytes(store())), 1e6)).omfObjects.find((o) => o.name === "Drillholes (intervals)").attributes.map((a) => [a.name, a.values]))], ["second", Object.fromEntries(Object.entries(readOmf(await omfBytes(store()))["Drillholes (intervals)"].data).map(([k, d]) => [k, d.values]))]]) {
    const at = ["0001", "0002", "0003", "0004"].map((id) => Array.from(data.sample_id).indexOf(id));
    for (const [k, v] of Object.entries(want)) assert.deepEqual(data[k] && at.map((i) => none(data[k][i])), v, `OMF, ${what}: ${k}`);
  }
  const g = await readGeoh5(await geoBytes(store()));
  for (const [k, v] of Object.entries(want)) {
    const got = ["A", "A", "B", "B"].map((h, i) => { const s = g[h].data.sample_id.values.indexOf(A[i].sample_id); return none(g[h].data[k]?.values[s]); });
    assert.deepEqual(got, v, `geoh5: ${k}`);
    for (const h of "AB") if (g[h].data[k]) assert.equal(g[h].data[k].text, typeof v.find((x) => x != null) === "string", `${h} ${k}: one kind in every hole`);
  }
  assert.ok(g.A.data.Zone.values.includes("logged"), "the log's own field of that name stays");
  // assays with nothing more give no new column; a source is a column only when it tells rows apart
  const bare = projectGeoh5Elements(store({ layers: {}, assays: A.slice(0, 1).map(({ attrs, ...a }) => a) })).elements[0].data.map((d) => d.name);
  assert.deepEqual(bare, ["DEPTH", "FROM", "TO", "sample_id", "Au_ppb", "Cu_ppm"]);
});

test("#6029 read back by GeoStrix the columns are in the assay table, not logs, and a result that is no number is in its element's cell", async () => {
  const r = await geoh5ToProjectObjects(buf(await geoBytes(store())), 1e6, { baseName: "t" });
  assert.deepEqual(r.drillholeTables.map((t) => t.name).sort(), ["t_Lithology.csv", "t_assays_2.csv", "t_collars.csv", "t_surveys.csv"]);
  const { data } = Papa.parse(r.drillholeTables.find((t) => /assays/.test(t.name)).text, { header: true, skipEmptyLines: true });
  assert.deepEqual(data.map((d) => [d.sample_id, d.Au_ppb, d.Cu_ppm, d.Zone, d.Batch, d.Note, d.not_detected, d.qc_code, d.certificate, d.not_read]), [["0001", "5", "10", "North", "0042", "wet, \"grey\"\nclay", "", "", "", undefined], ["0002", "7", "", "South", "7", "", "Cu", "", "", undefined], ["0003", "NSS; see note", "20", "", "", "", "", "CRM-7", "VA23-1", undefined], ["0004", "1", "0", "", "", "", "", "", "", undefined]]);
  // no row has a number for the element: it has no column to go to, and the text keeps its own
  const only = await geoh5ToProjectObjects(buf(await geoBytes(store({ layers: {}, assays: A.slice(2, 3) }))), 1e6, { baseName: "t" });
  assert.match(only.drillholeTables.find((t) => /assays/.test(t.name)).text, /not_read[^]*Au: NSS; see note/);
});

test("#6029 the samples with no depth keep the same columns in the table beside the file", () => {
  const std = { hole_id: "A", from: null, to: null, sample_id: "S1", sample_type: "Standard", qc_code: "CRM-7", certificate: "VA23-1", source: "assay", values: { Au: 3 }, nd: ["Cu"], attrs: { Zone: "Lab", source: "mine" } };
  const [t] = samplesBeside(store(), [std]), [row] = Papa.parse(t.content, { header: true, skipEmptyLines: true }).data;
  assert.deepEqual([row.sample_id, row.qc_code, row.certificate, row.Au_ppb, row.Cu_ppm, row.not_detected, row.Zone, row.source, row.source_file], ["S1", "CRM-7", "VA23-1", "3", "", "Cu", "Lab", "assay", "mine"]);
  assert.deepEqual(Object.keys(row), ["hole_id", "from", "to", "sample_id", "sample_type", "parent_id", "qc_code", "source", "Au_ppb", "Cu_ppm", "not_detected", "certificate", "Zone", "source_file"], "no column twice");
});

test("#6029 more text than a geoh5 should hold: a sample's column is left out of every hole, once named; the others stay", async () => {
  const { bytes, skipped } = await writeGeoh5(projectGeoh5Elements(store({ layers: {} })).elements, { maxText: 5000 });
  assert.ok(skipped.length > 0 && skipped.every((s) => s.megabytes > 0 && /^Assays \/ /.test(s.name)) && new Set(skipped.map((s) => s.name)).size === skipped.length, JSON.stringify(skipped));
  const g = await readGeoh5(bytes), gone = skipped.map((s) => s.name.slice(9));
  for (const h of "AB") { for (const k of gone) assert.equal(g[h].data[k], undefined, `${h} ${k}`); assert.ok(g[h].data.Cu_ppm && g[h].data.sample_id); }
});

const PTS = { name: "Springs", geomType: "point", features: [
  { geometry: [[1, 2, 3]], parts: [[[1, 2, 3]]], attributes: { Kind: "hot", Code: "007", T: 61.5 } },
  { geometry: [[5, 5]], parts: [[[5, 5]]], attributes: { Kind: "no height" } },
  { geometry: [[4, 5, 6]], parts: [[[4, 5, 6]], [[7, 8, 9]]], attributes: { Kind: "cold", T: "12" } },
] };
test("#6029 a map layer of points is a point set in both files with its attributes; one with no elevation is said", async () => {
  const st = { project: {}, mapLayers: [PTS] }, w = { Kind: ["hot", "cold", "cold"], Code: ["007", null, null], T: [61.5, 12, 12] };
  const ours = (r) => { const o = r.omfObjects.find((x) => x.name === "Springs"); return { kind: o?.kind, vertices: Array.from(o?.vertices || [], (v, i) => v + (o.origin?.[i % 3] || 0)), data: Object.fromEntries((o?.attributes || []).map((a) => [a.name, a])) }; };
  for (const [what, o] of [["OMF", ours(await omfToProjectObjects(buf(await omfBytes(st)), 1e6))], ["OMF, second", readOmf(await omfBytes(st)).Springs], ["geoh5", ours(await geoh5ToProjectObjects(buf(await geoBytes(st)), 1e6))], ["geoh5, second", (await readGeoh5(await geoBytes(st))).Springs]]) {
    assert.deepEqual(Array.from(o?.vertices || []), [1, 2, 3, 4, 5, 6, 7, 8, 9], what);
    assert.deepEqual(Object.fromEntries(Object.entries(o.data).map(([k, d]) => [k, Array.from(d.values, none)])), w, what);
  }
  assert.deepEqual(projectGeoh5Elements(st).left, ["No elevation or terrain: Springs."]);
  // on a terrain, a point with no height is on it
  const terrain = { name: "t", bbox: [0, 0, 10, 10], gridW: 2, gridH: 2, elevations: Float32Array.from([50, 50, 50, 50]) }, on = projectGeoh5Elements({ ...st, terrain });
  assert.deepEqual([on.elements.find((x) => x.name === "Springs").vertices.slice(3, 6), on.left], [[5, 5, 50], []]);
});

test("#6029 the Edinburgh Park sample: the lab, the kind of sample and the standard's name of every assay, in both files", async () => {
  const rd = (f) => Papa.parse(fs.readFileSync(new URL(`../sample_data/gsq_edinburgh_park/${f}.csv`, import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  const rows = rd("assays"), ks = ["sample_kind", "lab", "standard_id"];
  const st = { project: {}, collars: rd("collars").map((c) => ({ hole_id: c.hole_id, x: +c.x, y: +c.y, z: +c.z || 0, length: +c.length || undefined })), assayElements: [{ symbol: "Cu", unit: "ppm" }],
    assays: rows.map((r) => ({ hole_id: r.hole_id, from: r.from === "" ? null : +r.from, to: r.to === "" ? null : +r.to, sample_id: r.sample_id, sample_type: r.sample_type, source: "assay", values: r["Cu (ppm)"] === "" || Number.isNaN(+r["Cu (ppm)"]) ? {} : { Cu: +r["Cu (ppm)"] }, attrs: Object.fromEntries(ks.map((k) => [k, r[k]])) })) };
  const sig = (id, vs) => [id, ...vs.map((v) => v ?? "")].map((x) => String(x).trim()).join("|"), { noPlace } = projectGeoh5Elements(st), out = new Set(noPlace);
  const w = rows.filter((_, i) => !out.has(st.assays[i])).map((r) => sig(r.sample_id, ks.map((k) => r[k]))).sort();
  assert.ok(w.length > 500, String(w.length));
  const o = readOmf(await omfBytes(st))["Drillholes (intervals)"].data, g = await readGeoh5(await geoBytes(st)), gs = [];
  assert.deepEqual(o.sample_id.values.map((id, i) => sig(id, ks.map((k) => o[k]?.values[i]))).sort(), w, "OMF");
  for (const h of Object.values(g)) h.data?.sample_id?.values.forEach((id, i) => gs.push(sig(id, ks.map((k) => h.data[k]?.values[i]))));
  assert.deepEqual(gs.sort(), w, "geoh5");
});
