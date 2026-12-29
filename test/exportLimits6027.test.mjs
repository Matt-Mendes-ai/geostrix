// TASKS.csv #6027 — File > Export Project as OMF / Geoscience ANALYST: a "<" result is kept as half its limit, and the files had only that number, so it read as measured. Each element with
// one has a second column with the limit as the lab reported it. SYNTHETIC assays, and the bundled Carbo Creek sample (GSQ, CC BY 4.0).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { parseGeoh5 } from "../src/lib/geoh5.js";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { parseOMF } from "../src/lib/omf.js";
import { drillholeTables } from "../src/lib/geoh5Import.js";
import { readAssayCell } from "../src/lib/geochem.js";
import { limitText } from "../src/lib/detectionLimit.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const geoh5 = async (store) => parseGeoh5(buf((await writeGeoh5(projectGeoh5Elements(store).elements)).bytes));
const omf = async (store) => parseOMF(buf(await writeOMF({ name: "t", elements: omfElementsFromProject(store).elements })));
const list = (v) => Array.from(v || [], (x) => (typeof x === "number" && Number.isNaN(x) ? null : x));
const EL = [{ symbol: "Au", unit: "g/t" }, { symbol: "Cu", unit: "%" }, { symbol: "Zn", unit: "ppm" }];
const collars = [{ hole_id: "A", x: 0, y: 0, z: 100, length: 50 }, { hole_id: "B", x: 9, y: 0, z: 100, length: 50 }];
const STORE = { project: {}, collars, survey: [], layers: {}, assayElements: EL, assays: [
  { hole_id: "A", from: 0, to: 1, sample_id: "S1", values: { Au: 0.0025, Cu: 10, Zn: 0 }, qualifiers: { Au: "<", Cu: ">" } },
  { hole_id: "A", from: 1, to: 2, sample_id: "S2", values: { Au: 1.5, Cu: 0.2, Zn: 40 } },
  { hole_id: "B", from: 0, to: 1, sample_id: "S3", values: { Au: 0.7, Cu: 0.3, Zn: 41 } },
  { hole_id: "B", from: 1, to: 2, sample_id: "S4", values: { Au: 0.005 }, bdl: ["Au"] }], // an older project's list
  surfaceElements: [{ symbol: "Au", unit: "ppb" }, { symbol: "As", unit: "ppm" }],
  surfaceSamples: [{ sample_id: "R1", x: 1, y: 1, z: 5, values: { Au: 0.5, As: 3 }, bdl: ["Au"] }, { sample_id: "R2", x: 2, y: 1, z: 5, values: { Au: 12, As: 4 } }],
};

test("#6027 the limit is the lab's: twice the stored half of a '<', the number itself of a '>'", () => {
  assert.deepEqual([limitText(STORE.assays[0], "Au"), limitText(STORE.assays[0], "Cu"), limitText(STORE.assays[0], "Zn"), limitText(STORE.assays[3], "Au"), limitText(STORE.assays[3], "Cu"), limitText({}, "Au")], ["<0.005", ">10", "", "<0.01", "", ""]);
});

test("#6027 geoh5: the numbers are as stored, the limits are text beside them, only for an element that has one", async () => {
  const ws = await geoh5(STORE), by = Object.fromEntries(ws.elements.map((e) => [e.name, e]));
  const a = by.A.intervalSets[0].columns, b = by.B.intervalSets[0].columns;
  assert.deepEqual([list(a["Au_g/t"]), list(a["Au_g/t limit"]), list(a["Cu_%"]), list(a["Cu_% limit"]), list(a.Zn_ppm)], [[0.0025, 1.5], ["<0.005", ""], [10, 0.2], [">10", ""], [0, 40]]);
  assert.deepEqual([list(b["Au_g/t"]), list(b["Au_g/t limit"])], [[0.7, 0.005], ["", "<0.01"]]);
  assert.ok(![...Object.keys(a), ...Object.keys(b)].some((k) => /^Zn.*limit/.test(k)) && !("Cu_% limit" in b));
  const at = (n) => list(by["Surface samples"].attributes.find((x) => x.name === n)?.values);
  assert.deepEqual([at("Au_ppb"), at("Au_ppb limit"), at("As_ppm limit")], [[0.5, 12], ["<1", ""], []]);
});

test("#6027 read back into GeoStrix, the limits are in their element's column of one assay table, as the import reads them", async () => {
  const holes = (await geoh5(STORE)).elements.filter((e) => e.kind === "drillhole");
  const tables = drillholeTables(holes, "t", true);
  assert.deepEqual(tables.map((x) => x.name), ["t_collars.csv", "t_assays.csv"]);
  const rows = Papa.parse(tables[1].text, { header: true, skipEmptyLines: true }).data;
  assert.deepEqual(rows.map((r) => [r.sample_id, r["Au_g/t"], r["Cu_%"], r.Zn_ppm]), [["S1", "<0.005", ">10", "0"], ["S2", "1.5", "0.2", "40"], ["S3", "0.7", "0.3", "41"], ["S4", "<0.01", "", ""]]);
  const c = readAssayCell(rows[0]["Au_g/t"]); assert.deepEqual([c.value, c.qualifier], [0.0025, "<"]);
  // another program's file keeps its columns as they are
  assert.ok(drillholeTables(holes, "t").some((x) => /limit/.test(x.name)));
});

test("#6027 OMF: the same, named as the elements are", async () => {
  const { elements } = await omf(STORE), at = (el, n) => list(elements.find((e) => e.name === el).attributes.find((x) => x.name === n)?.values);
  const iv = "Drillholes (intervals)";
  assert.deepEqual([at(iv, "Au (g/t)"), at(iv, "Au (g/t) limit"), at(iv, "Cu (%) limit"), at(iv, "Zn (ppm) limit")], [[0.0025, 1.5, 0.7, 0.005], ["<0.005", "", "", "<0.01"], [">10", "", "", ""], []]);
  assert.deepEqual(elements.find((e) => e.name === "Surface samples").attributes.map((x) => x.name).filter((n) => /limit/.test(n)).length, 1);
});

test("#6027 the Carbo Creek sample: every '<' of its assay file is in both files as the lab wrote it", async () => {
  const rd = (n) => Papa.parse(fs.readFileSync(new URL(`../sample_data/gsq_carbo_creek/${n}`, import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  const cs = rd("collars.csv").map((c) => ({ hole_id: c.hole_id, x: +c.x, y: +c.y, z: +c.z, length: +c.length })), ids = new Set(cs.map((c) => c.hole_id));
  const raw = rd("assays.csv").filter((r) => ids.has(r.hole_id) && r.from !== "" && r.to !== ""), head = Object.keys(raw[0]).filter((h) => /^[A-Z][a-z]? \((ppm|%)\)$/.test(h));
  const els = head.map((h) => ({ symbol: h.split(" ")[0], unit: h.match(/\((.*)\)/)[1], h }));
  const assays = raw.map((r) => { const a = { hole_id: r.hole_id, from: +r.from, to: +r.to, sample_id: r.sample_id, values: {}, qualifiers: {} }; for (const e of els) { const c = readAssayCell(r[e.h]); if (c.value != null) a.values[e.symbol] = c.value; if (c.qualifier) a.qualifiers[e.symbol] = c.qualifier; } return a; });
  const store = { project: {}, collars: cs, survey: [], layers: {}, assays, assayElements: els };
  const want = raw.flatMap((r) => els.map((e) => String(r[e.h]).replace(/\s/g, "")).filter((v) => /^[<>]/.test(v))).map((v) => v[0] + Number(v.slice(1))).sort();
  assert.ok(want.length > 80, `${want.length} limits`);
  const g = (await geoh5(store)).elements.flatMap((h) => h.intervalSets.flatMap((s) => Object.entries(s.columns).filter(([k]) => k.endsWith(" limit")).flatMap(([, v]) => v.filter(Boolean)))).sort();
  const o = (await omf(store)).elements.flatMap((e) => e.attributes.filter((a) => a.name.endsWith(" limit")).flatMap((a) => a.values.filter(Boolean))).sort();
  assert.deepEqual(g, want); assert.deepEqual(o, want);
});
