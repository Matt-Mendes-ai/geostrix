// TASKS.csv #6026 — File > Export Project as OMF: the readings at one depth of a hole (structures, mag. susc. points, a custom layer's readings) never reached the file. They are one point
// set, "Drillholes (readings)", with the hole, the depth and their fields. SYNTHETIC holes, and the bundled Cloncurry sample's structure log (GSQ, CC BY 4.0).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { omfElementsFromProject } from "../src/lib/omfProjectExport.js";
import { writeOMF } from "../src/lib/omfWriter.js";
import { parseOMF } from "../src/lib/omf.js";
import { normStructure } from "../src/lib/viewer/importHelpers.js";

const read = async (store) => {
  const bytes = await writeOMF({ name: "t", elements: omfElementsFromProject(store).elements });
  const { elements } = await parseOMF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const el = elements.find((e) => e.name === "Drillholes (readings)");
  return { elements, el, col: (n) => el?.attributes.find((a) => a.name === n)?.values.map((v) => (typeof v === "number" && !Number.isFinite(v) ? null : v)) };
};
const collars = [{ hole_id: "A", x: 1000, y: 2000, z: 500, length: 100, azimuth: 0, dip: 90 }, { hole_id: "NOLOG", x: 1100, y: 2000, z: 500, length: 60 }, { hole_id: "ONLY", x: 1200, y: 2000, z: 400, length: 80 }];

test("#6026 readings are points with the hole, the depth, their place and their fields; several at one depth; a hole with no intervals", async () => {
  const store = { project: {}, collars, survey: [], layers: {
    litho: [{ hole_id: "A", from: 0, to: 100, value: "TUFF" }],
    structure: [{ hole_id: "A", depth: 40, value: "FLT", dip: 0, azimuth: 90 }, { hole_id: "A", depth: 40, value: "VN", dip: 70, azimuth: 10, structure_id: "V1" }, { hole_id: "ONLY", depth: 12.5, value: "FLT", alpha: 30 }],
    magsusc: [{ hole_id: "ONLY", from: 12.5, to: 12.5, value: 0 }],
  }, customLayers: [{ name: "Photo", rows: [{ hole_id: "A", depth: 5, value: "0012" }] }] };
  const { el, col, elements } = await read(store);
  assert.deepEqual(elements.map((e) => [e.kind, e.name]), [["lines", "Drillholes (paths)"], ["lines", "Drillholes (intervals)"], ["points", "Drillholes (readings)"], ["points", "Collars"]]);
  assert.deepEqual([col("hole"), col("depth_m")], [["A", "A", "A", "ONLY", "ONLY"], [40, 40, 5, 12.5, 12.5]]);
  assert.deepEqual(Array.from(el.vertices), [1000, 2000, 460, 1000, 2000, 460, 1000, 2000, 495, 1200, 2000, 387.5, 1200, 2000, 387.5]);
  assert.deepEqual(col("Structure planes"), ["FLT", "VN", "", "", "FLT"]);
  assert.deepEqual([col("dip"), col("azimuth"), col("alpha")], [[0, 70, null, null, null], [90, 10, null, null, null], [null, null, null, null, 30]]);
  assert.deepEqual([col("Mag. susc."), col("Photo"), col("structure_id")], [[null, null, null, 0, null], ["", "", "0012", "", ""], ["", "V1", "", "", ""]]);
  assert.equal(elements[1].segments.length, 2, "the intervals are as before");
});

test("#6026 only readings: no interval element, and a project with none has no readings element", async () => {
  const only = await read({ project: {}, collars, survey: [], layers: { structure: [{ hole_id: "ONLY", depth: 1, value: "FLT" }] } });
  assert.deepEqual(only.elements.map((e) => e.name), ["Drillholes (paths)", "Drillholes (readings)", "Collars"]);
  const none = await read({ project: {}, collars, survey: [], layers: { litho: [{ hole_id: "A", from: 0, to: 1, value: "X" }] } });
  assert.deepEqual(none.elements.map((e) => e.name), ["Drillholes (paths)", "Drillholes (intervals)", "Collars"]);
});

test("#6026 the Cloncurry sample's structure log is in the OMF whole", async () => {
  const rd = (n) => Papa.parse(fs.readFileSync(new URL(`../sample_data/gsq_cloncurry/${n}`, import.meta.url), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true }).data;
  const map = { hole_id: "hole_id", depth: "depth", value: "structure", alpha: "alpha", beta: "beta" };
  const rows = rd("structure.csv").map((r) => normStructure(r, map));
  const cs = rd("collars.csv").map((c) => ({ hole_id: c.hole_id, x: +c.x, y: +c.y, z: +c.z, length: +c.length }));
  const st = rd("survey.csv").map((s) => ({ hole_id: s.hole_id, depth: +s.depth, azimuth: +s.azimuth_grid, dip: Math.abs(+s.dip) }));
  const { col, el } = await read({ project: {}, collars: cs, survey: st, layers: { structure: rows } });
  const line = (...a) => a.map((v) => (v == null || Number.isNaN(v) ? "" : v)).join("|");
  const [h, d, v, a, b] = ["hole", "depth_m", "Structure planes", "alpha", "beta"].map(col);
  assert.ok(rows.length > 20, `${rows.length} rows`);
  assert.equal(el.count, rows.length);
  assert.deepEqual(h.map((_, i) => line(h[i], d[i], v[i], a?.[i], b?.[i])).sort(), rows.map((r) => line(r.hole_id, r.depth, r.value, r.alpha, r.beta)).sort());
});
