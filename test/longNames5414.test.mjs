// TASKS.csv #5414 — a long file with its own Au_ppm column had it overwritten by the Au results before the dialog opened; and a '|' in a hole
// name or sample ID could make one sample of two holes. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { pivotLongAssays, sampleGroups } from "../src/lib/longAssays.js";
import { isElementColumn, inferUnit } from "../src/lib/geochem.js";

const headers = ["hole_id", "from", "to", "sample_id", "analyte", "units", "concentration", "Au_ppm"];
const row = (hole, from, sample, value, own = "") => ({ hole_id: hole, from, to: from + 1, sample_id: sample, analyte: "Au", units: "ppm", concentration: value, Au_ppm: own });
const pivot = (rows) => pivotLongAssays(rows, headers, (sym) => inferUnit(sym, sym), (a) => isElementColumn(a));

test("#5414 the file's own Au_ppm column is kept beside the Au results, under its own name", () => {
  const pv = pivot([row("SYN-1", 0, "S1", 4, 99)]);
  assert.equal(new Set(pv.headers).size, pv.headers.length, pv.headers.join(", "));
  assert.deepEqual([pv.rows[0].Au_ppm, pv.rows[0].file_Au_ppm], [4, 99]);
  assert.ok(pv.headers.includes("file_Au_ppm") && !isElementColumn("file_Au_ppm"), "not taken as a second gold column");
});

test("#5414 '|' in a hole name or a sample ID joins no two samples", () => {
  const pv = pivot([row("A", 1, "3|S", 1), row("A|1", 2, "S", 2)]);
  assert.deepEqual(pv.rows.map((r) => [r.hole_id, r.Au_ppm]), [["A", 1], ["A|1", 2]]);
  const rows = [{ h: "A", f: 1, t: 2, id: "3|S" }, { h: "A|1", f: 2, t: 3, id: "S" }];
  const group = sampleGroups(rows, (r) => JSON.stringify([r.h, r.f, r.t]), "id");
  assert.notEqual(group(rows[0]).key, group(rows[1]).key);
});
