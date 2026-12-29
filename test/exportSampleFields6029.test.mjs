// TASKS.csv #6029 (what was left) — File > Export Project as OMF / Geoscience ANALYST: a surface sample keeps every column it was imported with (its medium, rock type, dates, notes), what the
// lab could not measure, and its "<" / ">" limits; the program's own duplicates, standards and blanks go in a CSV beside the file. SYNTHETIC samples, and the bundled Lapland rock samples
// (Geological Survey of Finland, CC BY 4.0).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import Papa from "papaparse";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { readOmf, readGeoh5 } from "./helpers/secondReaders.mjs";

const { writeBeside } = createRequire(import.meta.url)("../electron/fileSafety.js");
const saved = [], said = [];
globalThis.window = globalThis;
globalThis.window.dispatchEvent = (e) => said.push(e.detail);
const dir = mkTemp(path.join(os.tmpdir(), "gs-6029-"));
globalThis.window.desktop = { saveFile: async (o) => { saved.push(o); return { ok: true, filePath: path.join(dir, "site.omf"), ...(o.beside ? await writeBeside(path.join(dir, "site.omf"), o.beside) : {}) }; } };
const { exportProjectOmf, omfElementsFromProject } = await import("../src/lib/omfProjectExport.js");
const { exportProjectGeoh5, projectGeoh5Elements } = await import("../src/lib/geoh5Export.js");
const { writeGeoh5 } = await import("../src/lib/geoh5Write.js");
const { writeOMF } = await import("../src/lib/omfWriter.js");
const { geoh5ToProjectObjects } = await import("../src/lib/geoh5Import.js");
const { omfToProjectObjects } = await import("../src/lib/omfImport.js");
const { surfaceAttrColumns, surfaceAttrs } = await import("../src/lib/geochemColumns.js");

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const none = (v) => (v == null || v === "" || Number.isNaN(v) ? null : v);
// both files, each read by our reader and by the second one -> [{ what, text, name, values }]
async function files(store) {
  const omf = await writeOMF({ name: "t", elements: omfElementsFromProject(store).elements }), geo = (await writeGeoh5(projectGeoh5Elements(store).elements)).bytes;
  const ours = (o) => Object.fromEntries(o.attributes.map((a) => [a.name, { text: a.kind !== "numeric", values: Array.from(a.values, none) }])), S = (r) => r.omfObjects.find((o) => o.name === "Surface samples");
  return { "OMF, ours": ours(S(await omfToProjectObjects(buf(omf), 1e6))), "OMF, second": readOmf(omf)["Surface samples"].data, "geoh5, ours": ours(S(await geoh5ToProjectObjects(buf(geo), 1e6))), "geoh5, second": (await readGeoh5(geo))["Surface samples"].data };
}

const EL = [{ symbol: "Cu", unit: "ppm" }, { symbol: "Au", unit: "ppb" }];
const S = [
  { sample_id: "0001", x: 10, y: 20, z: 5, medium: "soil", values: { Cu: 12, Au: 0.5 }, bdl: ["Au"], attrs: { Horizon: "B", Date: "2023-06-05", "Date year": "2023", Depth_cm: "30", Site: "0012", Note: "wet, \"grey\"\nclay", Cu: "partial" } },
  { sample_id: "0002", x: 11, y: 21, z: 6, medium: "rock chip", values: { Cu: 10000 }, over: ["Cu"], nd: ["Au"], notRead: { Au: "NSS" }, cert: "VA23-1", attrs: { Horizon: "", Depth_cm: "7.5", Site: "7", Note: "é" } },
  { sample_id: "3", x: 12, y: 22, z: 7, medium: "soil", values: { Cu: 0 }, prospect: "West" },
];
const QC = [
  { id: "a", sample_id: "0001D", medium: "soil", kind: "duplicate", source: "inserted", type: "Field dup", parent_id: "0001", values: { Cu: 13 }, attrs: { Horizon: "B" } },
  { id: "b", sample_id: "STD1", kind: "standard", source: "inserted", type: "Standard", code: "CRM-7", batch: "VA23-1", values: { Cu: 500, Au: 2.5 }, bdl: ["Au"] },
  { id: "c", sample_id: "BLK", kind: "blank", source: "lab", batch: "VA23-1", values: { Cu: 1 } },
];
const store = (more = {}) => ({ project: { name: "site" }, surfaceSamples: S, surfaceElements: EL, ...more });

test("#6029 every column of a surface sample is in both files, numbers as numbers, text and codes as text, a date readable", async () => {
  const want = {
    sample_id: ["0001", "0002", "3"], medium: ["soil", "rock chip", "soil"], not_detected: [null, "Au", null], not_read: [null, "Au: NSS", null], certificate: [null, "VA23-1", null], prospect: [null, null, "West"],
    Horizon: ["B", null, null], Date: ["2023-06-05", null, null], "Date year": [2023, null, null], Depth_cm: [30, 7.5, null], Site: ["0012", "7", null], Note: ["wet, \"grey\"\nclay", "é", null],
  };
  for (const [what, got] of Object.entries(await files(store()))) {
    for (const [k, v] of Object.entries(want)) { assert.deepEqual(got[k]?.values, v, `${what}: ${k}`); assert.equal(got[k].text, typeof v.find((x) => x != null) === "string", `${what}: ${k} text`); }
    // an over-range result keeps its mark (#6017 keeps it in the sample's `over` list), and a field named as an element does not take the element's place
    assert.deepEqual(got.Cu_ppm.values, [12, 10000, 0], what); assert.deepEqual(got["Cu_ppm limit"]?.values, [null, ">10000", null], what);
    assert.deepEqual(got.Cu.values, ["partial", null, null], what);
  }
});

test("#6029 a field with the name of a column the export writes gets a name of its own; a sample with no other field gives no new column", async () => {
  const same = [{ ...S[2], attrs: { Medium: "till", medium_file: "x", SAMPLE_ID: "old-9", Cu_ppm: "3" } }];
  for (const [what, got] of Object.entries(await files(store({ surfaceSamples: same })))) {
    assert.deepEqual([got.medium.values, got.sample_id.values], [["soil"], ["3"]], what);
    assert.equal(Object.values(got).filter((d) => d.values[0] === "till").length, 1, what); assert.equal(Object.values(got).filter((d) => d.values[0] === "old-9").length, 1, what);
  }
  const bare = projectGeoh5Elements(store({ surfaceSamples: [{ sample_id: "1", x: 0, y: 0, z: 0, values: { Cu: 1 } }], surfaceElements: [EL[0]] })).elements[0];
  assert.deepEqual(bare.data.map((d) => d.name), ["sample_id", "Cu_ppm"]);
});

for (const [name, run] of [["OMF", exportProjectOmf], ["geoh5", exportProjectGeoh5]]) test(`#6029 ${name}: the surface program's duplicates, standards and blanks are in a CSV beside the file, and said`, async () => {
  saved.length = said.length = 0;
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  await run(store({ surfaceQc: { records: QC } }));
  assert.deepEqual(fs.readdirSync(dir), ["site_surface_qc.csv"]);
  const rows = Papa.parse(fs.readFileSync(path.join(dir, "site_surface_qc.csv"), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  assert.deepEqual(rows.map((r) => [r.sample_id, r.sample_type, r.parent_id, r.qc_code, r.source, r.medium, r.batch, r.Cu_ppm, r.Au_ppb, r.Horizon]), [["0001D", "Field dup", "0001", "", "inserted", "soil", "", "13", "", "B"], ["STD1", "Standard", "", "CRM-7", "inserted", "", "VA23-1", "500", "<5", ""], ["BLK", "blank", "", "", "lab", "", "VA23-1", "1", "", ""]]);
  assert.match(said[0].message, /Samples with no depth or collar: 3, in site_surface_qc\.csv\./); assert.equal(said[0].sticky, true);
  // with drill standards too: two files, both said
  saved.length = said.length = 0;
  await run(store({ surfaceQc: { records: QC }, collars: [{ hole_id: "A", x: 0, y: 0, z: 0, length: 5 }], assays: [{ hole_id: "A", from: null, to: null, sample_id: "S", sample_type: "Standard", values: { Cu: 1 } }], assayElements: [EL[0]] }));
  assert.match(said[0].message, /: 1, in site_samples_no_depth\.csv\..*: 3, in site_surface_qc \(2\)\.csv\./);
  // none: no file, no word of it
  saved.length = said.length = 0;
  await run(store({ surfaceQc: { records: [] } }));
  assert.equal(saved[0].beside, undefined); assert.doesNotMatch(said[0].message, /Samples with/);
});

test("#6029 the Lapland rock samples: every column of the file, sample by sample, in both formats", async () => {
  const f = fs.readdirSync(new URL("../sample_data/fi_lapland/", import.meta.url)).find((n) => n.endsWith(".csv") && /^sample_id,x,y,z,medium,rock_type/.test(fs.readFileSync(new URL(`../sample_data/fi_lapland/${n}`, import.meta.url), "utf8").replace(/^\uFEFF/, "")));
  const { data, meta } = Papa.parse(fs.readFileSync(new URL(`../sample_data/fi_lapland/${f}`, import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }), rows = data.slice(0, 400);
  const mapping = { sample_id: "sample_id", x: "x", y: "y", z: "z", medium: "medium" }, els = meta.fields.filter((h) => /_(ppm|pct|ppb)$/.test(h)).map((h) => ({ header: h })), cols = surfaceAttrColumns(meta.fields, rows, mapping, els);
  assert.ok(cols.includes("rock_type") && cols.includes("sample_type"), cols.join());
  const samples = rows.map((r) => ({ sample_id: r.sample_id, x: +r.x, y: +r.y, z: 100, medium: r.medium, values: {}, ...surfaceAttrs(r, cols) }));
  for (const [what, got] of Object.entries(await files({ project: {}, surfaceSamples: samples, surfaceElements: [] }))) for (const c of cols) assert.deepEqual(got[c].values.map((v) => (v == null ? "" : String(v))), samples.map((s) => s.attrs?.[c] ?? ""), `${what}: ${c}`);
});
