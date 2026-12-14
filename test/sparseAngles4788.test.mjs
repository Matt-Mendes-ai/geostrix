// TASKS.csv #4788 — angle columns in a custom layer were found from its first 500 rows only: 500 rows of hole_id / depth and one reading of
// alpha 25 / beta 60 on row 501 gave no pick (the same rows reversed gave it). A layer held as a column table was skipped by the same
// 500-row test, and the beta column was matched against the first 500 rows' keys. Every row's keys count now.
import { test } from "node:test";
import assert from "node:assert/strict";
import { angleColumns, customAlphaPicks } from "../src/lib/alphaPicks.js";
import { tableFromRows } from "../src/lib/rowTableBuild.js";
import { publishedLayers } from "../src/lib/tableFields.js";

const filler = (n) => Array.from({ length: n }, (_, i) => ({ hole_id: "DH-23-001", depth: i }));
const late = { hole_id: "DH-23-001", depth: 500, value: "VN", Vein_alpha: 25, Vein_beta: 60 };

test("an angle column that first appears after row 500 is found", () => {
  assert.deepEqual(angleColumns([...filler(500), late]), ["Vein_alpha"]);
});

test("a sparse array layer gives the late reading with its beta, either way round", () => {
  for (const rows of [[...filler(500), late], [late, ...filler(500)]]) {
    const p = customAlphaPicks([{ name: "Veins log", rows }]);
    assert.equal(p.length, 1);
    assert.deepEqual([p[0].depth, p[0].alpha, p[0].beta], [500, 25, 60]);
  }
});

test("a beta column that appears later than its alpha column is paired", () => {
  const rows = [{ hole_id: "DH-23-001", depth: 1, Vein_alpha: 30 }, ...filler(600), { hole_id: "DH-23-001", depth: 700, Vein_alpha: 40, Vein_beta: 120 }];
  const p = customAlphaPicks([{ name: "Veins log", rows }]);
  assert.deepEqual(p.map((x) => [x.depth, x.alpha, x.beta ?? null]), [[1, 30, null], [700, 40, 120]]);
});

test("a layer held as a column table gives the late reading too", () => {
  const layer = publishedLayers([{ id: "v1", name: "Veins log", rows: tableFromRows([...filler(500), late]) }])[0];
  const p = customAlphaPicks([layer]);
  assert.equal(p.length, 1);
  assert.deepEqual([p[0].depth, p[0].alpha, p[0].beta], [500, 25, 60]);
});
