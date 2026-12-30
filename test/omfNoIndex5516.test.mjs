// TASKS.csv #5516 — OMF v1's mapped data: "indices linked to legend values or -1 for no data" (omf-python's data documentation). A block model's blocks without a rock
// unit came in as a unit named "-1". The file here is laid out as omf-python writes it: whole-number indices, a colour legend before the names. Made-up model.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { parseOMF } from "../src/lib/omf.js";
import { omfToProjectObjects } from "../src/lib/omfImport.js";
import { unitBlocks } from "../src/lib/rockUnits.js";
import { unitModel, unitShares, modelUnits } from "../src/lib/geologyForward.js";

const NAMES = ["Andesite", "Basalt"], INDEX = [0, 0, -1, 1, 1, -1, 0, 7]; // 7: past the legend, a fault of the file
function omfBytes({ grade = true } = {}) {
  const objects = {}, chunks = []; let at = 60, n = 0;
  const add = (cls, o) => { const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`; objects[id] = { __class__: cls, ...o }; return id; };
  const scalars = (typed, dtype) => { const z = zlib.deflateSync(Buffer.from(typed.buffer)), id = add("ScalarArray", { array: { start: at, dtype, length: z.length } }); chunks.push(z); at += z.length; return id; };
  const colours = add("Legend", { name: "colours", values: add("ColorArray", { array: [[120, 180, 120], [90, 90, 110]] }) }), names = add("Legend", { name: "Lithology", values: add("StringArray", { array: NAMES }) });
  const data = [add("MappedData", { name: "Lithology", location: "cells", array: scalars(BigInt64Array.from(INDEX, BigInt), "<i8"), legends: [colours, names] })];
  if (grade) data.unshift(add("ScalarData", { name: "AU", location: "cells", array: scalars(Float64Array.from(INDEX, (_, i) => 0.5 + i / 10), "<f8") }));
  const geometry = add("VolumeGridGeometry", { origin: [500000, 6200000, 0], axis_u: [1, 0, 0], axis_v: [0, 1, 0], axis_w: [0, 0, 1], tensor_u: [10, 10], tensor_v: [10, 10], tensor_w: [10, 10] });
  const project = add("Project", { name: "p", origin: [0, 0, 0], units: "m", elements: [add("VolumeElement", { name: "BM", subtype: "volume", geometry, data })] });
  const head = Buffer.alloc(60); head.set([0x84, 0x83, 0x82, 0x81]); head.write("OMF-v0.9.0", 4); head.write(project.replace(/-/g, ""), 36, "hex"); head.writeBigUInt64LE(BigInt(at), 52);
  const b = Buffer.concat([head, ...chunks, Buffer.from(JSON.stringify(objects))]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

test("#5516 index -1 of an OMF rock column is a block without a unit, not a unit named -1", async () => {
  const col = (await parseOMF(omfBytes())).elements[0].attributes.find((a) => a.kind === "category");
  assert.deepEqual(Array.from(col.values), ["Andesite", "Andesite", "", "Basalt", "Basalt", "", "Andesite", "7"], "an index past the legend is still shown as it is");
  assert.deepEqual(Array.from(col.colors).slice(1, 4), [[120, 180, 120], null, [90, 90, 110]]);
  const { voxelModels: [m] } = await omfToProjectObjects(omfBytes(), 1e6), own = m.rockUnits.columns.find((c) => c.kind === "text");
  assert.deepEqual([own.units, own.blank], [["7", "Andesite", "Basalt"], 2]);
  const v = unitModel({ id: "v1", ...m }, "Lithology");
  assert.deepEqual(modelUnits(v).map((u) => u.label), ["7", "Andesite", "Basalt"]);
  assert.equal(unitShares(v).none.cells, 2, "the Geology card counts them as blocks without a unit");
});

test("#5516 in a file that holds only rock units, those blocks are no blocks of the unit model", async () => {
  const { voxelModels: [m] } = await omfToProjectObjects(omfBytes({ grade: false }), 1e6);
  assert.equal(m.cells.length, 6);
  assert.equal(unitBlocks({ id: "v1", ...m }, "Lithology").cells.length, 6);
});
