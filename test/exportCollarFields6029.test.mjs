// TASKS.csv #6029 (what was left) — File > Export Project as Geoscience ANALYST: a collar's own columns (hole type, year, property ...) are in the file, as the OMF has them, and come back on the
// collars when GeoStrix reads the file again. SYNTHETIC collars, and the bundled Macpass sample (Yukon Geological Survey, Open Government Licence - Yukon).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { readOmf, readGeoh5 } from "./helpers/secondReaders.mjs";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";
import { omfToProjectObjects } from "../src/lib/omfImport.js";
import { guessMapping } from "../src/lib/layersImport.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const geoh5 = async (store, opts) => (await writeGeoh5(projectGeoh5Elements(store).elements, opts)).bytes;
const omf = async (store) => readOmf(await writeOMF({ name: "t", elements: omfElementsFromProject(store).elements })).Collars.data;
const values = (data) => Object.fromEntries(Object.entries(data).map(([k, d]) => [k, d.values]));
const csv = (t) => Papa.parse(t.text, { header: true, skipEmptyLines: true });

const collars = [
  { hole_id: "0001", x: 1, y: 2, z: 3, length: 50, attrs: { "hole type": "RC", Year: 2021, Drilled: "2021-07-02", Permit: "0099", Cost: "120.5", Lined: true, "Total depth": "51", Easting: "9", dip: "steep", Team: { lead: "K" } } },
  { hole_id: "B", x: 4, y: 5, z: 6, azimuth: 10, dip: -60 },
  { hole_id: "C", x: 7, y: 8, z: 9, length: 20, attrs: { Year: 2022, Permit: "12", Cost: 0, Note: "" } },
  { hole_id: "no place", x: null, y: null, z: null, attrs: { Year: 1999 } },
];
const want = { hole: ["0001", "B", "C"], hole_type: ["RC", null, null], Year: [2021, null, 2022], Drilled: ["2021-07-02", null, null], Permit: ["0099", null, "12"], Cost: [120.5, null, 0], Lined: ["true", null, null], "Total depth": [51, null, null], Easting: [9, null, null], Team: ["{\"lead\":\"K\"}", null, null] };

test("#6029 the collars' own columns are in the geoh5: one point a hole, numbers as numbers, codes as text, dates readable, the same as in the OMF", async () => {
  const c = (await readGeoh5(await geoh5({ project: {}, collars }))).Collars;
  assert.equal(c.type, "Points"); assert.deepEqual(c.vertices, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(values(c.data), { ...want, dip_file: ["steep", null, null] });
  const { end_of_hole_m, dip, ...o } = values(await omf({ project: {}, collars }));
  assert.deepEqual([o, dip, end_of_hole_m], [want, ["steep", null, null], [50, null, 20]]);
  // no hole has a column of its own: no such object
  assert.equal((await readGeoh5(await geoh5({ project: {}, collars: [collars[1]] }))).Collars, undefined);
});

test("#6029 read back by GeoStrix they are the collars' columns again, not a point set, and none takes the place of the hole's own", async () => {
  const r = await geoh5ToProjectObjects(buf(await geoh5({ project: {}, collars })), 1e6, { baseName: "t" });
  assert.deepEqual([r.omfObjects.length, r.drillholes], [0, 3]);
  const { data, meta } = csv(r.drillholeTables[0]), g = guessMapping("collars", meta.fields);
  assert.deepEqual([g.hole_id, g.x, g.y, g.z, g.azimuth, g.dip, g.length], ["hole_id", "x", "y", "z", "azimuth", "dip", "length"], "a collar's own 'Total depth' or 'Easting' is not taken for the hole's");
  assert.deepEqual(data.map((d) => [d.hole_id, d.x, d.length, d.hole_type, d.Year, d.Drilled, d.Permit, d.Cost, d["Total depth"], d.dip_file]), [["0001", "1", "50", "RC", "2021", "2021-07-02", "0099", "120.5", "51", "steep"], ["B", "4", "", "", "", "", "", "", "", ""], ["C", "7", "20", "", "2022", "", "12", "0", "", ""]]);
  // another program's points named Collars stay points
  const theirs = await geoh5ToProjectObjects(buf(await geoh5({ project: {}, collars }, { contributors: ["X"] })), 1e6, { baseName: "t" });
  assert.deepEqual(theirs.omfObjects.map((o) => o.name), ["Collars"]);
  // the project's own points that happen to have the name stay too
  const own = { name: "Collars", kind: "points", origin: [0, 0, 0], vertices: [1, 1, 1], attributes: [] };
  const both = await geoh5ToProjectObjects(buf(await geoh5({ project: {}, collars, omfObjects: [own] })), 1e6, { baseName: "t" });
  assert.deepEqual(both.omfObjects.map((o) => [o.name, o.vertices.length]), [["Collars", 3]]);
});

test("#6029 the Collars points of an OMF imported before stay a point set: they are not the hole's own columns", async () => {
  for (const attrs of [undefined, { Year: 2020, end_of_hole_m: "x" }]) {
    const cs = ["A", "B"].map((hole_id, i) => ({ hole_id, x: i, y: 0, z: 0, length: 9, attrs }));
    const pts = (await omfToProjectObjects(buf(await writeOMF({ name: "t", elements: omfElementsFromProject({ project: {}, collars: cs }).elements })), 1e6)).omfObjects.filter((o) => o.name === "Collars");
    const r = await geoh5ToProjectObjects(buf(await geoh5({ project: {}, collars: cs, omfObjects: pts })), 1e6, { baseName: "t" });
    assert.deepEqual(r.omfObjects.map((o) => o.name), ["Collars"]);
    const { data, meta } = csv(r.drillholeTables[0]);
    assert.deepEqual(meta.fields.slice(7, -1), attrs ? ["Year", "end_of_hole_m_file"] : []); assert.deepEqual(data.map((d) => d[attrs ? "length" : "depth"]), ["9", "9"]);
  }
});

test("#6029 the Macpass sample: every column of every collar, in the geoh5, back from it, and in the OMF", async () => {
  const rows = Papa.parse(fs.readFileSync(new URL("../sample_data/yk_macpass/collars.csv", import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  const cols = Object.keys(rows[0]).filter((k) => !["hole_id", "x", "y", "z", "length"].includes(k));
  const cs = rows.map((r) => ({ hole_id: r.hole_id, x: +r.x, y: +r.y, z: +r.z, length: +r.length, attrs: Object.fromEntries(cols.map((k) => [k, r[k]])) }));
  assert.ok(cs.length > 500 && cols.length >= 5);
  const bytes = await geoh5({ project: {}, collars: cs }), a = (await readGeoh5(bytes)).Collars.data, b = await omf({ project: {}, collars: cs });
  const back = csv((await geoh5ToProjectObjects(buf(bytes), 1e6, { baseName: "m" })).drillholeTables[0]).data;
  for (const k of cols) {
    const w = rows.map((r) => r[k].trim());
    assert.deepEqual(a[k].values.map((v) => String(v ?? "").trim()), w, `geoh5 ${k}`); assert.deepEqual(b[k].values.map((v) => String(v ?? "").trim()), w, `OMF ${k}`); assert.deepEqual(back.map((r) => r[k].trim()), w, `back ${k}`);
  }
});
