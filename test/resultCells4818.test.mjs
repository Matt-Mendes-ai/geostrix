// TASKS.csv #4818 — an inversion result whose columns don't match is refused, naming the column and row, before a model is built from it.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply } from "./helpers/sidecarMock.mjs";
const DJ = await import("../src/lib/desktopJobs.js");

const enc = (T, dtype) => (v) => ({ dtype, n: v.length, base: 0, decimals: null, b64: Buffer.from(T.from(v).buffer).toString("base64") });
const FORMS = { plain: (v) => v, float32: enc(Float32Array, "f4"), float64: enc(Float64Array, "f8") };
const potential = () => ({ x: [1, 2, 3], y: [4, 5, 6], z: [-7, -8, -9], dx: [5, 5, 5], dy: [5, 5, 5], dz: [5, 5, 5], value: [0, 0.5, 0], support: [1, 1, 0] });
const read = async (kind, cells) => { engine(() => reply({ kind, cells })); return DJ.sidecarJobResult("j"); };
const form = (cells, f) => Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, f(v)]));

for (const [name, f] of Object.entries(FORMS)) {
  test(`#4818 ${name} columns: a good result passes`, async () => {
    const r = await read("inversion", form(potential(), f));
    assert.equal(r.ok, true, r.error);
    assert.deepEqual(r.data.cells.z, [-7, -8, -9]);
  });
  for (const [what, edit, at] of [
    ["a short column", (c) => { c.value = [0, 0.5]; }, /column value, row 3/],
    ["a long column", (c) => { c.y = [4, 5, 6, 7]; }, /column y, row 4/],
    ["a missing column", (c) => { delete c.dz; }, /column dz, row 1/],
    ["a zero size", (c) => { c.dx = [5, 0, 5]; }, /column dx, row 2/],
    ["a negative thickness", (c) => { c.dz = [5, 5, -5]; }, /column dz, row 3/],
  ]) {
    test(`#4818 ${name} columns: ${what}`, async () => {
      const c = potential(); edit(c);
      const r = await read("inversion", form(c, f));
      assert.equal(r.ok, false);
      assert.match(r.error, at);
    });
  }
}

test("#4818 a coordinate or value that is not a number", async () => {
  for (const [k, v] of [["x", [1, null, 3]], ["z", FORMS.float64([-7, NaN, -9])], ["value", [0, null, 0]]]) {
    const r = await read("inversion", { ...potential(), [k]: v });
    assert.match(r.error || "", new RegExp(`column ${k}, row 2`));
  }
});

test("#4818 sections and 3D DC/IP: their own columns; a blank chargeability or DOI is allowed", async () => {
  const s = { s: [1, 2], z: [-1, -2], ds: [2, 2], dz: [1, 1], resistivity: [100, 200], support: [1, 1], chargeability: [5, null], doi: [null, 0.1] };
  assert.equal((await read("dcip2d", s)).ok, true);
  assert.match((await read("dcip2d", { ...s, chargeability: [5] })).error, /column chargeability, row 2/);
  const d = potential(); d.resistivity = d.value; delete d.value;
  assert.equal((await read("dcip3d", d)).ok, true);
  assert.match((await read("dcip3d", { ...d, resistivity: [1, 0, -1].map(Number) , x: [1, 2] })).error, /column/);
});
