// TASKS.csv #5420 (Codex review 2, A2-025) — an inversion result with no cells was reported as done (cells null or []), {} gave 'Cannot read properties
// of undefined', and text in the DOI column passed. Made-up cells.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply } from "./helpers/sidecarMock.mjs";
const DJ = await import("../src/lib/desktopJobs.js");

const read = async (body) => { engine(() => reply(body)); return DJ.sidecarJobResult("j"); };
const GOOD = {
  inversion: { x: [1, 2], y: [1, 2], z: [-1, -2], dx: [5, 5], dy: [5, 5], dz: [5, 5], value: [0, 0.5], support: [1, 1] },
  dcip2d: { s: [1, 2], z: [-1, -2], ds: [2, 2], dz: [1, 1], resistivity: [100, 200], support: [1, 1] },
  dcip3d: { x: [1, 2], y: [1, 2], z: [-1, -2], dx: [5, 5], dy: [5, 5], dz: [5, 5], resistivity: [100, 200], support: [1, 1] },
};

for (const [kind, good] of Object.entries(GOOD)) {
  test(`${kind}: no cells is a failed result with one readable message`, async () => {
    const empty = Object.fromEntries(Object.keys(good).map((k) => [k, []]));
    for (const [what, body] of [["missing", { kind }], ["null", { kind, cells: null }], ["a list", { kind, cells: [] }], ["{}", { kind, cells: {} }], ["empty columns", { kind, cells: empty }], ["a word", { kind, cells: "none" }]]) {
      const r = await read(body);
      assert.equal(r.ok, false, what); assert.equal(r.error, "Invalid result: no cells.", what);
    }
    const r = await read({ kind, cells: good });
    assert.equal(r.ok, true, r.error); assert.equal(r.data.cells.z.length, 2);
  });
}

test("a missing or mostly empty set of columns names a column, never a JavaScript error", async () => {
  const { x } = GOOD.inversion, only = await read({ kind: "inversion", cells: { x } });
  assert.match(only.error, /^Invalid result: column \w+, row \d+\.$/);
  const { support, ...rest } = GOOD.inversion; void support;
  assert.match((await read({ kind: "inversion", cells: rest })).error, /column support, row 1/);
});

test("optional columns: blanks pass, text does not", async () => {
  const s = GOOD.dcip2d;
  for (const doi of [[null, 0.1], [null, null], null]) assert.equal((await read({ kind: "dcip2d", cells: { ...s, doi } })).ok, true, JSON.stringify(doi));
  assert.match((await read({ kind: "dcip2d", cells: { ...s, doi: [0.1, "deep"] } })).error, /column doi, row 2/);
  assert.match((await read({ kind: "dcip2d", cells: { ...s, doi: "deep" } })).error, /column doi, row 1/);
  assert.match((await read({ kind: "dcip2d", cells: { ...s, chargeability: ["5", 6] } })).error, /column chargeability, row 1/);
  const nan = { dtype: "f8", n: 2, base: 0, decimals: null, b64: Buffer.from(Float64Array.from([NaN, 3]).buffer).toString("base64") };
  assert.equal((await read({ kind: "dcip2d", cells: { ...s, doi: nan } })).ok, true, "a blank in the binary form");
});

test("a job that makes no cells (a forward model, soundings) is as before", async () => {
  for (const body of [{ kind: "forward", predicted: [1] }, { chi: [1], doi: [null] }, { surfaces: [] }]) assert.equal((await read(body)).ok, true, JSON.stringify(body));
});
