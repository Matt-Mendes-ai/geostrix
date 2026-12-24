// TASKS.csv #5549 — a block listed twice in a block model file counted twice in volume and tonnes; two densities for one block: the last read won
import test from "node:test";
import assert from "node:assert/strict";
import { repeatedBlocks, blockAt } from "../src/lib/repeatedBlocks.js";
import { blockModelCellsFromRows, importBlockModelAttrs } from "../src/lib/blockModelCsv.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { blockCalc } from "../src/lib/blockCalc.js";
import { densityFromModel } from "../src/lib/densityFromModel.js";

const map = { x: "X", y: "Y", z: "Z", dx: "DX", dy: "DY", dz: "DZ" };
const rows = []; for (let i = 0; i < 12; i++) rows.push({ X: String(6000005 + 10 * (i % 4)), Y: String(15 + 10 * Math.floor(i / 4)), Z: "105", DX: "10", DY: "10", DZ: "10", CU: String(1 + i / 10), AG: "7" });
const tonnes = (cells) => gradeTonnageTable(cells, { cutoffs: [0], density: 2, unit: "%" })[0];

test("a row given twice is one block: volume and tonnes are those of the 12 blocks", () => {
  const r = blockModelCellsFromRows([...rows, rows[4], { ...rows[4], X: "6000005.0000001" }], map, "CU");
  assert.deepEqual([r.cells.length, r.repeats], [12, { same: 2, differ: 0, at: null }]);
  assert.deepEqual([tonnes(r.cells).volumeM3, tonnes(r.cells).tonnes], [12000, 24000]);
  assert.equal(blockModelCellsFromRows(rows, map, "CU").repeats, null);
});

test("rows that differ: the column is not loaded, whichever comes first; a column where they agree is", () => {
  const twice = { ...rows[4], CU: "9" };
  for (const all of [[...rows, twice], [twice, ...rows]]) {
    const [cu, ag] = importBlockModelAttrs(all, "m", map, ["CU", "AG"], 1e6);
    assert.ok(!cu.cells); assert.equal(cu.repeats.differ, 1); assert.equal(blockAt(cu.repeats.at), "6000005, 25, 105");
    assert.equal(ag.cells.length, 12); assert.equal(ag.repeats.same, 1);
  }
});

test("a small block inside a larger one, and two that share a face, are not repeats", () => {
  const c = { x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value: 1 };
  assert.equal(repeatedBlocks([c, { ...c, dx: 5, dy: 5, dz: 5 }, { ...c, x: 15 }, { ...c, z: 5.01 }]), null);
  assert.equal(repeatedBlocks([c, { ...c, density: 3 }]).differ, 1, "two densities kept with the block");
});

test("two densities for one block: none is taken, in either order; the same one twice is taken", () => {
  const lat = { dx: 10, dy: 10, dz: 10, ox: 0, oy: 0, oz: 0 }, c = { x: 5, y: 5, z: 5, dx: 10, dy: 10, dz: 10 }, d = [{ ...c, value: 2 }, { ...c, value: 4 }, { ...c, x: 15, value: 3 }, { ...c, x: 15, value: 3 }];
  for (const list of [d, [...d].reverse()]) {
    const f = densityFromModel(list, lat, 2.7); assert.deepEqual([f.of(c), f.has(c), f.of(d[2]), f.stats().twice], [2.7, false, 3, 1]);
  }
});

test("200,000 blocks with one repeat are read in well under a second", () => {
  const cells = []; for (let i = 0; i < 200000; i++) cells.push({ x: 500000 + 10 * (i % 100), y: 6e6 + 10 * (Math.floor(i / 100) % 100), z: 5 * Math.floor(i / 10000), dx: 10, dy: 10, dz: 5, value: i });
  assert.equal(repeatedBlocks(cells), null); cells.push({ ...cells[777] });
  const t = performance.now(), r = repeatedBlocks(cells); assert.deepEqual([r.same, r.differ, r.cells.length], [1, 0, 200000]); assert.ok(performance.now() - t < 2000);
});

test("the Block calculator: a repeated block once, and no result when its rows differ, with one model or two", async () => {
  const b = (x, value) => ({ x, y: 5, z: 5, dx: 10, dy: 10, dz: 10, value }), cu = [b(5, 1), b(15, 2), b(25, 3)], au = { name: "Au", cells: [b(5, 10), b(15, 20), b(25, 30)] }, m = (cells) => ({ name: "Cu", cells });
  for (const [f, more] of [["Cu * 2", []], ["Cu + Au", [{ var: "Au", model: au }]]]) {
    const plain = await blockCalc([{ var: "Cu", model: m(cu) }, ...more], f), twice = await blockCalc([{ var: "Cu", model: m([...cu, b(15, 2)]) }, ...more], f);
    assert.deepEqual([plain.repeated, twice.repeated, twice.missing], [0, 1, 0]); assert.deepEqual(twice.cells, plain.cells);
    for (const cells of [[...cu, b(15, 9)], [b(15, 9), ...cu]]) await assert.rejects(blockCalc([{ var: "Cu", model: m(cells) }, ...more], f), /Cu: 1 block\(s\) listed twice with different values \(first at 15, 5, 5\)\./);
  }
});
