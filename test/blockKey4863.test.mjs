// TASKS.csv #4863 (audit 24, GS-216) — a block's lattice index was packed into one Number, (i * 2000003 + j) * 2000003 + k, which passes
// 2^53 at i = 2300: neighbours (2300, 0, 0) and (2300, 0, 1) got one key, so a density or a secondary grade of one block was read for its
// neighbour (two unit blocks at 2 and 4 t/m³ weighed 8 t, not 6) and a limit on a secondary grade judged the wrong block. Synthetic lattices.
import test from "node:test";
import assert from "node:assert/strict";
import { densityFromModel, latticeKeyer } from "../src/lib/densityFromModel.js";
import { setJoin, applyLimits } from "../src/lib/setLimits.js";
import { withSetColumns } from "../src/lib/estimateSet.js";

const lat = { dx: 1, dy: 1, dz: 1, ox: 0, oy: 0, oz: 0 };
const A = { x: 2300.5, y: 0.5, z: 0.5 }, B = { x: 2300.5, y: 0.5, z: 1.5 };

test("the key: distinct for adjacent blocks far from the origin, signed indices, and the same block from any point inside it", () => {
  const key = latticeKeyer(lat);
  assert.notEqual(key(A), key(B));
  const seen = new Set();
  for (const i of [-70000, -65537, -65536, -1, 0, 1, 2300, 65535, 65536, 9e6]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1, 2]) seen.add(key({ x: i + 0.5, y: j + 0.5, z: k + 0.5 }));
  assert.equal(seen.size, 10 * 3 * 4);
  assert.equal(key({ x: 2300.2, y: 0.7, z: 1.1 }), key(B));
});

test("a density model's join: each block its own density, in either order, and the tonnes follow", () => {
  for (const cells of [[{ ...A, value: 2 }, { ...B, value: 4 }], [{ ...B, value: 4 }, { ...A, value: 2 }]]) {
    const d = densityFromModel(cells, lat, null);
    assert.equal(d.of(A), 2);
    assert.equal(d.of(B), 4);
    assert.equal(d.of(A) * 1 + d.of(B) * 1, 6);
    assert.equal(d.has({ x: 2300.5, y: 0.5, z: 2.5 }), false);
  }
});

test("a set's join and limits: the secondary grade of each block, so a limit keeps the right one", () => {
  for (const cells of [[{ ...A, value: 2 }, { ...B, value: 9 }], [{ ...B, value: 9 }, { ...A, value: 2 }]]) {
    const join = setJoin(lat, [{ element: "SiO2", unit: "%", name: "SiO2", cells }]);
    assert.equal(join.valueAt(A, 0), 2);
    assert.equal(join.valueAt(B, 0), 9);
    const r = applyLimits([{ ...A, value: 1 }, { ...B, value: 1 }], join, [{ op: "max", value: 4 }]);
    assert.deepEqual(r.cells.map((c) => c.z), [0.5]);
    assert.equal(r.failed, 1);
  }
});

test("the set's export columns: each block its own member value (the lattice origin at the first block, 2300 blocks west)", () => {
  const set = { id: "s1", elements: ["Fe", "SiO2"] }, u = { dx: 1, dy: 1, dz: 1 }, O = { x: 0.5, y: 0.5, z: 0.5 };
  const own = { id: "fe", name: "Fe", params: { element: "Fe", unit: "%", set }, cells: [{ ...O, ...u, value: 40 }, { ...A, ...u, value: 50 }, { ...B, ...u, value: 55 }] };
  const si = { id: "si", name: "SiO2", params: { element: "SiO2", unit: "%", set }, cells: [{ ...O, ...u, value: 1 }, { ...A, ...u, value: 2 }, { ...B, ...u, value: 9 }] };
  const out = withSetColumns(own, [own, si]);
  const c = (out.exportExtra || []).find((x) => x.element === "SiO2");
  assert.ok(c, "a SiO2 column");
  assert.equal(c.get(A), 2);
  assert.equal(c.get(B), 9);
});
