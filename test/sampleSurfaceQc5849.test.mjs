// TASKS.csv #5849 — a sample project's surface QC (the Edinburgh Park soils' standards and duplicates) is loaded as the surface import loads it
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { waSurface, loadWaSampleExtras, WA_SAMPLES } from "../src/lib/sampleWa.js";
import { standardsByCode } from "../src/lib/surfaceQaqc.js";

const HEAD = "sample_id,x,y,qc_type,medium,standard_id,duplicate_of,batch,Au (ppm)";
const csv = [HEAD, "S1,100,200,Sample,soil,,,b1,0.01", "S2,110,200,Duplicate,soil,,S1,b1,0.02", "CRM-7,,,Standard,soil,OREAS 1,,b1,0.5", "S3,,,Sample,soil,,,b1,0.03"].join("\n");

test("waSurface keeps the marked QC rows apart from the samples", () => {
  const { samples, qc } = waSurface(csv, "soil");
  assert.deepEqual(samples.map((s) => s.sample_id), ["S1"], "a duplicate is not a sample; a sample with no place is left out");
  assert.deepEqual(qc.map((r) => [r.sample_id, r.kind, r.batch, r.values.Au]), [["S2", "duplicate", "b1", 0.02], ["CRM-7", "standard", "b1", 0.5]]);
  assert.equal(qc[0].parent_id, "S1");
  assert.equal(qc[1].code, "OREAS 1", "the standard is named by its standard_id");
});

test("a table with no qc_type column has no QC rows", () => {
  const { samples, qc } = waSurface("sample_id,x,y,medium,Au (ppm)\nS1,1,2,soil,0.1", "soil");
  assert.equal(samples.length, 1);
  assert.deepEqual(qc, []);
});

const loadSample = async (which, runs = 1) => {
  const st = { samples: [], elements: [], qc: null }, set = (k) => (v) => { st[k] = typeof v === "function" ? v(st[k]) : v; };
  const store = { setAssays() {}, setAssayElements() {}, setSurfaceSamples: set("samples"), setSurfaceElements: set("elements"), setSurfaceQc: set("qc"), addCustomLayer() {}, addRaster() {} };
  const readFile = async (rel) => { const b = fs.readFileSync(new URL(`../sample_data/${WA_SAMPLES[which].dir}/${rel}`, import.meta.url)); return { name: rel, text: async () => b.toString("utf8"), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
  let notes; for (let i = 0; i < runs; i++) notes = await loadWaSampleExtras(which, readFile, store, { existingSurfaceElements: st.elements, project: { crsSet: true, epsg: WA_SAMPLES[which].epsg } });
  return { ...st, notes: notes.map((n) => n.text ?? String(n)).join("\n") };
};

test("Edinburgh Park: 1,549 samples, 43 standards and 45 duplicates (31 pairs name each other: #5850), as the import has them; loaded twice, not doubled", async () => {
  for (const runs of [1, 2]) {
    const { samples, elements, qc, notes } = await loadSample("gsq_edinburgh_park", runs), n = (k) => qc.records.filter((r) => r.kind === k).length;
    assert.deepEqual([samples.length, n("standard"), n("duplicate"), n("blank")], [1549, 43, 45, 0]);
    assert.match(notes, /88 QC/);
    const units = Object.fromEntries(elements.map((e) => [e.symbol, e.unit]));
    assert.deepEqual(standardsByCode(qc.records, "Ag", units, {}).map((g) => [g.code, g.n]).sort(), [["OREAS2Ca", 7], ["OREAS42P", 11], ["OREAS43P", 13], ["OREAS44P", 12]]);
  }
});

test("a sample with no marked rows leaves the project's surface QC alone", async () => {
  for (const which of Object.keys(WA_SAMPLES).filter((k) => WA_SAMPLES[k].surface && k !== "gsq_edinburgh_park")) assert.equal((await loadSample(which)).qc, null, which);
});
