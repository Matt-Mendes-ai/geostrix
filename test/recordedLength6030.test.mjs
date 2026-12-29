// TASKS.csv #6030 — File > Export Project as OMF / Geoscience ANALYST: a hole's end is its recorded length. Where the data went deeper the files gave the deepest data as the end of the hole, and
// where no length was recorded too. The recorded length stays, a missing one is left out, and the deepest data is a column of its own. SYNTHETIC holes, and the bundled Altia South sample
// (GSQ, CC BY 4.0). Files written by v0.2.48 are read as before (test/fixtures/v0248).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { parseOMF } from "../src/lib/omf.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { parseGeoh5 } from "../src/lib/geoh5.js";
import { drillholeTables } from "../src/lib/geoh5Import.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const holesOf = async (store) => (await parseGeoh5(buf((await writeGeoh5(projectGeoh5Elements(store).elements)).bytes))).elements.filter((e) => e.kind === "drillhole");
const collarsOf = async (store) => { const el = (await parseOMF(buf(await writeOMF({ name: "t", elements: omfElementsFromProject(store).elements })))).elements.find((e) => e.name === "Collars"); return (n) => el.attributes.find((a) => a.name === n)?.values.map((v) => (Number.isNaN(v) ? null : v)); };
const lengths = (holes) => Papa.parse(drillholeTables(holes, "t", true)[0].text, { header: true, skipEmptyLines: true }).data.map((r) => r.depth);
const hole = (hole_id, length, x) => ({ hole_id, x, y: 0, z: 100, ...(length ? { length } : {}) });
const STORE = { project: {}, collars: [hole("PAST", 100, 0), hole("NONE", 0, 10), hole("INSIDE", 80, 20), hole("EMPTY", 0, 30)], survey: [], assays: [], assayElements: [],
  layers: { litho: [{ hole_id: "PAST", from: 90, to: 160, value: "A" }, { hole_id: "NONE", from: 0, to: 45, value: "A" }, { hole_id: "INSIDE", from: 0, to: 30, value: "A" }] } };

test("#6030 OMF: the recorded length stays, none is blank, the deepest data is its own column", async () => {
  const at = await collarsOf(STORE);
  assert.deepEqual([at("hole"), at("end_of_hole_m"), at("deepest_data_m")], [["PAST", "NONE", "INSIDE", "EMPTY"], [100, null, 80, null], [160, 45, 30, null]]);
  const plain = await collarsOf({ ...STORE, collars: [STORE.collars[2]] });
  assert.deepEqual([plain("end_of_hole_m"), plain("deepest_data_m")], [[80], undefined], "no column when every hole's data are within its length");
});

test("#6030 geoh5: the same; the path goes down to the data, and the lengths come back as recorded", async () => {
  const holes = await holesOf(STORE), by = Object.fromEntries(holes.map((h) => [h.name, h]));
  assert.deepEqual([by.PAST.endOfHole, by.NONE.endOfHole, by.INSIDE.endOfHole], [100, NaN, 80]);
  assert.deepEqual(lengths(holes), ["100", "", "80", ""]);
  assert.deepEqual(by.PAST.intervals.to, [160]); assert.deepEqual(by.PAST.intervals.columns.past_eoh, ["yes"]);
  assert.ok(!drillholeTables(holes, "t", true).some((t) => /past_eoh/.test(t.name + t.text)), "our own mark does not come back as a log");
  assert.equal(by.PAST.points, null, "the deepest data is no reading");
  const el = projectGeoh5Elements(STORE).elements;
  assert.equal(el[0].trace.at(-1)[2], -60);
  assert.deepEqual(el.map((e) => e.data.filter((d) => d.name === "deepest_data_m").map((d) => [d.association, d.values])), [[["object", [160]]], [["object", [45]]], [["object", [30]]], []]);
});

test("#6030 the Altia South sample: every hole's recorded length is in both files", async () => {
  const rd = (n) => Papa.parse(fs.readFileSync(new URL(`../sample_data/gsq_altia_south/${n}`, import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  const collars = rd("collars.csv").map((c) => ({ hole_id: c.hole_id, x: +c.x, y: +c.y, z: +c.z, ...(+c.length ? { length: +c.length } : {}) }));
  const litho = rd("litho.csv").map((r) => ({ hole_id: r.hole_id, from: +r.from, to: +r.to, value: r.lithology }));
  const store = { project: {}, collars, survey: [], layers: { litho }, assays: [], assayElements: [] };
  const want = collars.map((c) => c.length ?? null);
  assert.ok(want.length > 3);
  assert.deepEqual((await collarsOf(store))("end_of_hole_m"), want);
  assert.deepEqual((await holesOf(store)).map((h) => (Number.isNaN(h.endOfHole) ? null : h.endOfHole)), want);
});

test("files written by v0.2.48 still open with the same holes, intervals, values and fields", async () => {
  const file = (n) => buf(fs.readFileSync(new URL(`./fixtures/v0248/${n}`, import.meta.url)));
  const holes = (await parseGeoh5(file("site.geoh5"))).elements.filter((e) => e.kind === "drillhole");
  const tables = Object.fromEntries(drillholeTables(holes, "t", true).map((t) => [t.name, t.text.trim().split("\r\n").slice(1)]));
  assert.deepEqual(tables["t_collars.csv"], ["A,1000,2000,500,90,-60,120,negative_down", "B,1050,2000,500,,,30,negative_down"], "its End of hole, as that version wrote it");
  assert.deepEqual(tables["t_intervals_1_Lithology.csv"], ["A,0,120,TUFF", "B,0,30,RHY"]);
  assert.deepEqual(tables["t_assays_3.csv"], ["A,0,1,S1,0.0025,1", "A,1,2,S2,1.5,", "B,0,1,S3,,0.2"]);
  assert.deepEqual(tables["t_points.csv"], ["A,40,70,10,FLT"]);
  const omf = (await parseOMF(file("site.omf"))).elements;
  assert.deepEqual(omf.map((e) => [e.name, e.attributes.length]), [["Drillholes (paths)", 2], ["Drillholes (intervals)", 13], ["Collars", 3], ["Fault", 0]]);
});
