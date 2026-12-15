// TASKS.csv #5017 (Codex audit 34, GS-363) — the mining-width table is made from the same lab, non-QC assays as Best intercepts
import test from "node:test";
import assert from "node:assert/strict";
import { miningWidthRows } from "../src/lib/miningWidthIntercepts.js";
import { row, units } from "./helpers/interceptRef.mjs";

const run = (assays) => miningWidthRows(assays, new Map(), { element: "Au", unit: "ppm", units, cutoff: 1, minWidth: 2 });

test("#5017 a hole with only pXRF readings, standards or excluded records has no mining-width row", () => {
  assert.equal(run([row("P1", 0, 1, 90, { source: "pXRF" })]).length, 0);
  assert.equal(run([row("S1", 0, 1, 90, { sample_type: "standard" })]).length, 0);
  assert.equal(run([row("T1", 0, 1, 90, { excluded: "total" })]).length, 0);
});

test("#5017 a lab interval among those records is composited alone", () => {
  const rows = run([row("H1", 0, 1, 3), row("H1", 1, 2, 90, { source: "pXRF" }), row("H1", 2, 3, 90, { sample_type: "standard" }), row("H1", 3, 4, 90, { excluded: "total" })]);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].from, rows[0].to, rows[0].grade], [0, 1, 3]);
});
