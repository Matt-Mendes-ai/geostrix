// TASKS.csv #4677 — a block model whose property is named like one of the export's own fields (KV, SUPPORT, XC, RL ...) wrote two
// columns of that name: the CSV writers gave 'KV' twice (0.2, then a blank: the grade 7.5 lost) and the object writer put the grade
// in place of the XC coordinate. One field map now gives every writer unique names (case folded); the property's column is the one
// renamed, so the export's own fields keep their meaning. Synthetic values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockModelRows, blockModelCsvTextSync, blockModelCsvText, blockFieldMap, blockModelParamLines } from "../src/lib/blockModelExport.js";
import { parseTableText } from "../src/lib/tabular.js";
import { blockModelToVtk } from "../src/lib/vtkExport.js";

const cell = { x: 700, y: 500, z: 10, dx: 5, dy: 5, dz: 5, value: 7.5, kv: 0.2, support: "interpolated", nSamples: 4 };
const model = (property, more = {}) => ({ name: "made-up model", property, cells: [{ ...cell }, { ...cell, x: 705, value: 8.5, kv: 0.3 }], ...more });
const reread = (csv) => parseTableText(csv).rows;
const upperSet = (h) => new Set(h.map((s) => s.toUpperCase()));

for (const [prop, names] of [["KV", "datamine"], ["SUPPORT", "datamine"], ["kv", "datamine"], ["XC", "datamine"], ["RL", "micromine"], ["N_SAMPLES", "micromine"]]) {
  test(`a property named ${prop} (${names}): unique columns, the grade and the coordinates survive`, async () => {
    const m = model(prop);
    const map = blockFieldMap(m, names);
    for (const csv of [blockModelCsvTextSync(m, names), await blockModelCsvText(m, names)]) {
      const header = csv.split("\r\n")[0].split(",");
      assert.equal(upperSet(header).size, header.length, `unique header: ${header.join(",")}`);
      const rows = reread(csv);
      const [X, Y, Z] = names === "micromine" ? ["EAST", "NORTH", "RL"] : ["XC", "YC", "ZC"];
      assert.deepEqual(rows.map((r) => [r[X], r[Y], r[Z]]), [[700, 500, 10], [705, 500, 10]], "coordinates");
      assert.deepEqual(rows.map((r) => Number(r[map.value])), [7.5, 8.5], `the grade under ${map.value}`); // Number: N_SAMPLES_2 is a "sample" header, read as text
      assert.deepEqual(rows.map((r) => r.KV), [0.2, 0.3], "the kriging variance");
      assert.deepEqual(rows.map((r) => r.SUPPORT), ["interpolated", "interpolated"]);
      assert.deepEqual(rows.map((r) => Number(r.N_SAMPLES)), [4, 4]); // the reader keeps an N_SAMPLES column as text (a "sample" header)
    }
    const objs = blockModelRows(m, names);
    const X = names === "micromine" ? "EAST" : "XC";
    assert.equal(objs[0][X], 700, "the object writer keeps the coordinate");
    assert.equal(objs[0][map.value], 7.5);
    assert.equal(objs[0].KV, 0.2);
    assert.equal(blockModelCsvTextSync(m, names), (await import("../src/lib/tabular.js")).toExportCsv(objs), "the object and text writers agree");
  });
}

test("an ordinary property keeps its name and the file is as before", () => {
  const m = model("Au");
  assert.equal(blockFieldMap(m).value, "Au");
  assert.equal(blockModelCsvTextSync(m).split("\r\n")[0], "XC,YC,ZC,XINC,YINC,ZINC,Au,N_SAMPLES,SUPPORT,SUPPORT_CODE,KV");
});

test("a set member's column named like a field is renamed too, and the header line names the renamed value", () => {
  const m = model("Cu", { params: { unit: "ppm" }, exportExtra: [{ name: "KV", get: () => 1 }, { name: "cu", get: () => 2 }] });
  const header = blockModelCsvTextSync(m).split("\r\n")[0].split(",");
  assert.equal(upperSet(header).size, header.length, header.join(","));
  const rows = reread(blockModelCsvTextSync(m));
  const map = blockFieldMap(m);
  assert.deepEqual(rows.map((r) => r[map.extra[0]]), [1, 1]);
  assert.deepEqual(rows.map((r) => r[map.extra[1]]), [2, 2]);
  assert.deepEqual(rows.map((r) => r.Cu), [7.5, 8.5]);
  const kvModel = model("KV", { params: { unit: "ppm" } });
  assert.ok(blockModelParamLines(kvModel).some((l) => l.startsWith(`Values: ${blockFieldMap(kvModel).value} in ppm`)));
});

test("the VTK arrays get unique names too", () => {
  const { bytes } = blockModelToVtk(model("KV"));
  const text = Buffer.from(bytes).toString("latin1");
  const names = [...text.matchAll(/SCALARS (\S+) float/g)].map((m) => m[1].toUpperCase());
  assert.equal(new Set(names).size, names.length, names.join(","));
});
