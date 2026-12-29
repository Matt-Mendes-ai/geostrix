// TASKS.csv #6029 — File > Export Project as OMF: the lines and surfaces of a project (imported from an OMF or a .geoh5) were written with no field at all, and a point set lost its text.
// Each field goes with its name, unit, number or text, blanks and its place (vertex, segment, face); one that OMF data cannot hold is named. SYNTHETIC objects, and the bundled Blake River
// gravity stations (Geological Survey of Canada, Open Government Licence - Canada).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { projectGeoh5Elements, countWhy } from "../src/lib/geoh5Export.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { omfToProjectObjects } from "../src/lib/omfImport.js";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";

const buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const omf = async (store) => { const { elements, left } = omfElementsFromProject(store); return { left, objects: (await omfToProjectObjects(buf(await writeOMF({ name: "t", elements })), 1e6)).omfObjects }; };
// a field as compared: blanks alike, numbers as they are
const fields = (o) => o.attributes.map((a) => [a.name, a.location, a.kind === "numeric" ? "number" : "text", Array.from(a.values, (v) => (v == null || v === "" || Number.isNaN(v) ? null : v))]);
const A = (name, location, kind, values, more) => ({ name, location, kind, values, ...more });
const LINE = { name: "Faults", kind: "lines", origin: [0, 0, 0], vertices: [0, 0, 0, 10, 0, 0, 20, 5, 0], segments: [0, 1, 1, 2],
  attributes: [A("throw", "segments", "numeric", [0, null], { units: "m" }), A("code", "segments", "string", ["0012", ""]), A("age", "vertices", "category", ["Eocene", "", "12"]), A("rank", "vertices", "numeric", [1, NaN, 3])] };
const SURF = { name: "Mag sheet", kind: "surface", origin: [100, 0, 0], vertices: [0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 10, 5], triangles: [0, 1, 2, 1, 3, 2],
  attributes: [A("TMI", "vertices", "numeric", [1.5, -2, 0, NaN], { units: "nT" }), A("domain", "faces", "category", ["", "ore"]), A("dip (deg)", "faces", "numeric", [0, 45], { units: "deg" }), A("shade", "vertices", "vector", Array(12).fill(7))] };
const PTS = { name: "Stations", kind: "points", origin: [0, 0, 0], vertices: [1, 2, 3, 4, 5, 6], attributes: [A("line", "vertices", "category", ["L1", ""]), A("read", "vertices", "numeric", [0, null])] };

test("#6029 lines, surfaces and points keep their fields: name, unit, number or text, blanks and place; a vector is named", async () => {
  const { objects, left } = await omf({ project: {}, omfObjects: [LINE, SURF, PTS] });
  const by = Object.fromEntries(objects.map((o) => [o.name, fields(o)]));
  assert.deepEqual(by.Faults, [["throw (m)", "segments", "number", [0, null]], ["code", "segments", "text", ["0012", null]], ["age", "vertices", "text", ["Eocene", null, "12"]], ["rank", "vertices", "number", [1, null, 3]]]);
  assert.deepEqual(by["Mag sheet"], [["TMI (nT)", "vertices", "number", [1.5, -2, 0, null]], ["domain", "faces", "text", [null, "ore"]], ["dip (deg)", "faces", "number", [0, 45]]]);
  assert.deepEqual(by.Stations, [["line", "vertices", "text", ["L1", null]], ["read", "vertices", "number", [0, null]]]);
  assert.deepEqual(left, ["Not written: Mag sheet / shade (3 values each)."]);
  // geoh5 says it in the same words, so in the person's language: "9 values for 3 vertices" was always English
  assert.deepEqual([countWhy(9, 3), countWhy(2, 3), countWhy(3, 9)], ["3 values each", "2 / 3", "3 / 9"]);
  const { skipped } = await writeGeoh5([{ kind: "points", name: "P", vertices: [0, 0, 0, 1, 1, 1], data: [{ name: "rgb", values: [1, 2, 3, 4, 5, 6] }] }]);
  assert.deepEqual(skipped.map((s) => [s.name, countWhy(s.got, s.want)]), [["P / rgb", "3 values each"]]);
});

test("#6029 written and read once more, the fields are the same: nothing is lost on the second round", async () => {
  const one = (await omf({ project: {}, omfObjects: [LINE, SURF, PTS] })).objects, two = await omf({ project: {}, omfObjects: one });
  assert.deepEqual(two.objects.map(fields), one.map(fields)); assert.deepEqual(two.left, []);
});

test("#6029 the same text stays text in a .geoh5 made from an OMF", async () => {
  const one = (await omf({ project: {}, omfObjects: [LINE] })).objects;
  const { bytes } = await writeGeoh5(projectGeoh5Elements({ project: {}, omfObjects: [{ ...one[0], attributes: [...one[0].attributes, A("lot", "segments", "category", ["7", "8"])] }] }).elements);
  const back = (await geoh5ToProjectObjects(buf(bytes), 1e6)).omfObjects[0];
  assert.deepEqual(fields(back).find((f) => f[0] === "lot"), ["lot", "segments", "text", ["7", "8"]]);
  assert.deepEqual(fields(back).find((f) => f[0] === "code"), ["code", "segments", "text", ["0012", null]]);
});

test("#6029 lines with no field and a project's own surfaces are as before", () => {
  const s = { project: {}, boundaries: [{ name: "Claim", polylines: [[[0, 0, 1], [5, 0, 1], [5, 5, 1]]] }] };
  const [c] = omfElementsFromProject(s).elements; assert.deepEqual([c.type, c.name, c.data], ["lines", "Claim", []]);
});

test("#6029 the Blake River stations: as a line with their year and gravity, every value comes back", async () => {
  const rows = Papa.parse(fs.readFileSync(new URL("../sample_data/blake_river/stations.csv", import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data.slice(0, 1500);
  const n = rows.length, num = (k) => rows.map((r) => (r[k] === "" ? null : +r[k])), o = { name: "Stations", kind: "lines", origin: [0, 0, 0], vertices: rows.flatMap((r) => [+r.EASTING, +r.NORTHING, +r.ELEVATION]),
    segments: Array.from({ length: n - 1 }, (_, i) => [i, i + 1]).flat(), attributes: [A("STATION", "vertices", "string", rows.map((r) => r.STATION)), A("YEAR", "vertices", "numeric", num("YEAR")), A("BOUGUER", "vertices", "numeric", num("BOUGUER"), { units: "mGal" })] };
  const { objects } = await omf({ project: {}, omfObjects: [o] });
  assert.deepEqual(fields(objects[0]), [["STATION", "vertices", "text", rows.map((r) => r.STATION || null)], ["YEAR", "vertices", "number", num("YEAR")], ["BOUGUER (mGal)", "vertices", "number", num("BOUGUER")]]);
});
