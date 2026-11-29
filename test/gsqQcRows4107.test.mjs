// TASKS.csv #4107 (the action sweep, Geochem) — the GSQ samples' assay tables mark their QC rows (sample_type Standard / Duplicate, a generic "QC"), and the sample loader dropped the mark: Edinburgh Park's 28 duplicates
// sat on their originals' intervals as ordinary drill samples (counted twice in grades, intercepts and compositing, absent from QAQC) and its 28 standards, Carbo Creek's 2 and Cloncurry's 16 "QC" rows were
// dropped or read as drill samples. The loader now keeps the marks as the assay import does.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { waAssays } from "../src/lib/sampleWa.js";
import { excludeQAQC, duplicatePairs, standardGroups, labAssays } from "../src/lib/qaqc.js";
import { isMarkedQcRow } from "../src/lib/qaqcCore.js";

const rowsOf = (id) => waAssays(fs.readFileSync(new URL(`../sample_data/${id}/assays.csv`, import.meta.url), "utf8").replace(/^﻿/, ""), "assays.csv");
const units = (r) => Object.fromEntries(r.elements.map((e) => [e.symbol, e.unit]));

test("Edinburgh Park: 832 drill samples, 28 duplicates that name their originals (28 pairs), 28 standards that name their certified standard", () => {
  const r = rowsOf("gsq_edinburgh_park");
  assert.equal(r.rows.length, 888, "every row of the table: the standards have no depth and are kept for QAQC");
  const dup = r.rows.filter((x) => x.sample_type === "duplicate"), std = r.rows.filter((x) => x.sample_type === "standard");
  assert.equal(dup.length, 28); assert.equal(std.length, 28);
  assert.ok(dup.every((x) => x.parent_id && x.from != null), "a duplicate names its original (duplicate_of) and sits at its depth");
  assert.ok(std.every((x) => x.from === null && x.to === null && x.qc_code), "a standard has no depth and names its standard");
  assert.equal(r.rows.filter((x) => !isMarkedQcRow(x)).length, 832, "the drill samples");
  assert.equal(excludeQAQC(r.rows).length, 832, "grades, intercepts and compositing leave the QC rows out");
  const au = units(r);
  const pairs = duplicatePairs(r.rows, "Au", au);
  assert.equal(pairs.length, 28, "QAQC pairs each duplicate with its original by the sample id");
  assert.ok(pairs.every((p) => p.how === "parent id"));
  assert.ok(standardGroups(r.rows).length > 0, "the standards are grouped for the control chart");
});
test("Carbo Creek: its 2 depth-less standards are kept as QC records (109 drill samples); Cloncurry's 16 rows marked QC are standards, not drill samples", () => {
  const c = rowsOf("gsq_carbo_creek");
  assert.equal(c.rows.length, 111); assert.equal(c.rows.filter((x) => x.sample_type === "standard").length, 2); assert.equal(labAssays(excludeQAQC(c.rows)).length, 109);
  const k = rowsOf("gsq_cloncurry");
  assert.equal(k.rows.filter((x) => isMarkedQcRow(x)).length, 16); assert.equal(excludeQAQC(k.rows).length, 525);
});
test("a sample table without a sample_type is read as before (no QC mark invented)", () => {
  const r = rowsOf("wa_gold");
  assert.ok(r.rows.length > 1000 && r.rows.every((x) => x.sample_type === undefined && x.from != null));
});
