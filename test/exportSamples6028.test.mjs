// TASKS.csv #6028 — File > Export Project as OMF / Geoscience ANALYST: each assay interval says its sample type and parent sample when the project has any, and the samples with no depth
// (standards, blanks) go in a CSV beside the export, never at a made-up depth. SYNTHETIC samples, and the bundled Edinburgh Park sample (GSQ, CC BY 4.0).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import Papa from "papaparse";
import { mkTemp } from "./helpers/mkTemp.mjs";

const { writeBeside } = createRequire(import.meta.url)("../electron/fileSafety.js");
const saved = [], said = [];
let beside = null; // what the main process does with the second file
globalThis.window = globalThis;
globalThis.window.dispatchEvent = (e) => said.push(e.detail);
globalThis.window.desktop = { saveFile: async (o) => { saved.push(o); return { ok: true, filePath: "C:/out/site.omf", ...(o.beside ? beside(o.beside) : {}) }; } };
const { exportProjectOmf, omfElementsFromProject } = await import("../src/lib/omfProjectExport.js");
const { exportProjectGeoh5, projectGeoh5Elements } = await import("../src/lib/geoh5Export.js");
const { writeGeoh5 } = await import("../src/lib/geoh5Write.js");
const { parseGeoh5 } = await import("../src/lib/geoh5.js");
const { drillholeTables } = await import("../src/lib/geoh5Import.js");

const collars = [{ hole_id: "A", x: 0, y: 0, z: 100, length: 50 }];
const EL = [{ symbol: "Au", unit: "g/t" }];
const plain = [{ hole_id: "A", from: 0, to: 1, sample_id: "S1", values: { Au: 1 } }, { hole_id: "A", from: 1, to: 2, sample_id: "S2", values: { Au: 2 } }];
const typed = [{ ...plain[0], sample_type: "Original" }, { ...plain[1], sample_type: "Duplicate", parent_id: "0001" },
  { hole_id: "A", from: NaN, to: NaN, sample_id: "S3", sample_type: "Standard", qc_code: "CRM-1", values: { Au: 5.1 } }, { hole_id: "", from: null, to: null, sample_id: "S4", sample_type: "Blank", values: { Au: 0.0025 }, qualifiers: { Au: "<" } }];
const store = (assays) => ({ project: { name: "site" }, collars, survey: [], layers: {}, assays, assayElements: EL });
const at = (el, n) => { const d = el.data.find((x) => x.name === n); return d && Array.from(d.strings || d.values, (v) => v ?? ""); };

test("#6028 the sample type and the parent are on each interval, as text; not there when the project has none", async () => {
  const iv = (s) => omfElementsFromProject(s).elements.find((e) => e.name === "Drillholes (intervals)");
  assert.deepEqual([at(iv(store(typed)), "sample_type"), at(iv(store(typed)), "parent_id"), at(iv(store(typed)), "sample_id")], [["Original", "Duplicate"], ["", "0001"], ["S1", "S2"]]);
  assert.deepEqual([at(iv(store(plain)), "sample_type"), at(iv(store(plain)), "parent_id")], [undefined, undefined]);
  const { bytes } = await writeGeoh5(projectGeoh5Elements(store(typed)).elements);
  const holes = (await parseGeoh5(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))).elements;
  assert.deepEqual(holes[0].intervalSets[0].columns.parent_id, ["", "0001"]);
  const tables = drillholeTables(holes, "t", true);
  assert.deepEqual(tables.map((x) => x.name), ["t_collars.csv", "t_assays.csv"], "one assay table, with the type and the parent beside the sample id");
  const back = Papa.parse(tables[1].text, { header: true, skipEmptyLines: true }).data;
  assert.deepEqual(back.map((r) => [r.sample_id, r.sample_type, r.parent_id, r["Au_g/t"]]), [["S1", "Original", "", "1"], ["S2", "Duplicate", "0001", "2"]]);
});

for (const [name, run] of [["OMF", exportProjectOmf], ["geoh5", exportProjectGeoh5]]) test(`#6028 ${name}: the samples with no depth are in the CSV beside it, and the message says how many and where`, async () => {
  saved.length = said.length = 0; beside = (b) => ({ beside: `C:\\out\\site${b.end}` });
  await run(store(typed));
  assert.equal(saved.length, 1); assert.equal(saved[0].beside.end, "_samples_no_depth.csv");
  const rows = Papa.parse(saved[0].beside.content.replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  assert.deepEqual(rows.map((r) => [r.sample_id, r.sample_type, r.qc_code, r.from, r.to, r.Au_gpt]), [["S3", "Standard", "CRM-1", "", "", "5.1"], ["S4", "Blank", "", "", "", "<0.005"]]);
  assert.match(said[0].message, /Samples with no depth or collar: 2, in site_samples_no_depth\.csv\./); assert.equal(said[0].sticky, true, "it stays until dismissed");
  // none: no second file, no word of it
  saved.length = said.length = 0;
  await run(store(plain));
  assert.equal(saved[0].beside, undefined); assert.doesNotMatch(said[0].message, /Samples with/); assert.equal(said[0].sticky, false);
  // the second file could not be written: said
  saved.length = said.length = 0; beside = () => ({ besideError: "disk full" });
  await run(store(typed));
  assert.match(said[0].message, /Not written: _samples_no_depth\.csv \(disk full\)\./);
});

test("#6028 the file beside never replaces one that is there, and only the export's own name is taken", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-6028-"));
  const f = path.join(dir, "site.v2.omf"), first = path.join(dir, "site.v2_samples_no_depth.csv");
  fs.writeFileSync(first, "mine");
  assert.deepEqual(await writeBeside(f, { end: "_samples_no_depth.csv", content: "a" }), { beside: path.join(dir, "site.v2_samples_no_depth (2).csv") });
  assert.deepEqual(await writeBeside(f, { end: "_samples_no_depth.csv", content: "b" }), { beside: path.join(dir, "site.v2_samples_no_depth (3).csv") });
  assert.equal(fs.readFileSync(first, "utf8"), "mine");
  for (const end of ["/../x.csv", "_x.exe", "_..\\x.csv", undefined]) assert.deepEqual(await writeBeside(f, { end, content: "c" }), {});
  assert.equal(fs.readdirSync(dir).length, 3);
  const bad = await writeBeside(path.join(dir, "none", "a.omf"), { end: "_x.csv", content: "c" }); assert.match(bad.besideError, /ENOENT/);
  let gone = null; const full = { open: async () => ({ writeFile: async () => { throw new Error("ENOSPC"); }, close: async () => {} }), unlink: async (p) => { gone = p; } };
  assert.deepEqual(await writeBeside(f, { end: "_x.csv", content: "c" }, full), { besideError: "ENOSPC" }); assert.equal(gone, path.join(dir, "site.v2_x.csv"));
});

test("#6028 the Edinburgh Park sample: every assay row is on an interval or in the CSV, with its type and parent", () => {
  const rd = (n) => Papa.parse(fs.readFileSync(new URL(`../sample_data/gsq_edinburgh_park/${n}`, import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  const num = (v) => (v === "" || v == null ? NaN : +v);
  const cs = rd("collars.csv").map((c) => ({ hole_id: c.hole_id, x: +c.x, y: +c.y, z: +c.z, length: +c.length }));
  const assays = rd("assays.csv").map((r) => ({ hole_id: r.hole_id, from: num(r.from), to: num(r.to), sample_id: r.sample_id, sample_type: r.sample_type, parent_id: r.duplicate_of, qc_code: r.standard_id, values: { Au: num(r["Au (ppm)"]) } }));
  const { elements, noPlace } = omfElementsFromProject({ project: {}, collars: cs, survey: [], layers: {}, assays, assayElements: [{ symbol: "Au", unit: "ppm" }] });
  const iv = elements.find((e) => e.name === "Drillholes (intervals)"), placed = assays.filter((a) => Number.isFinite(a.from) && Number.isFinite(a.to));
  assert.ok(placed.length > 100, `${placed.length} placed, ${noPlace.length} not`);
  assert.equal(iv.segments.length / 2 + noPlace.length, assays.length);
  const key = (a) => [a.sample_id || "", a.sample_type || "", a.parent_id || ""].join("|"), id = at(iv, "sample_id"), ty = at(iv, "sample_type"), pa = at(iv, "parent_id");
  assert.deepEqual(id.map((s, i) => key({ sample_id: s, sample_type: ty?.[i], parent_id: pa?.[i] })).sort(), assays.filter((a) => !noPlace.includes(a)).map(key).sort());
});
