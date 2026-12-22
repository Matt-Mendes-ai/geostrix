// TASKS.csv #5316 (Main) — the metal-at-risk table, the Grade statistics cap line and the cap warning's zone must give the same answer as
// the top cut itself where results overlap: each result is cut before they are averaged.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { capAudit, resolvedSegments, valueLengthArrays, overlapSegments } from "../src/lib/geochem.js";
import { metalAtRisk, metalShareAbove } from "../src/lib/metalAtRisk.js";
import { capEffect } from "../src/lib/probPlot.js";
import { capAboveZone } from "../src/lib/capWarning.js";

const row = (hole_id, from, to, Au) => ({ hole_id, from, to, values: { Au } });
// H1 1-2 m holds two results, 20 and 2 (mean 11); the rest do not overlap
const assays = [row("H1", 0, 1, 4), row("H1", 1, 2, 20), row("H1", 1.0, 2.0001, 2), row("H1", 3, 4, 1), row("H2", 0, 1, 8)];
const units = { Au: "ppm" };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

const data = () => {
  const { values, lengths } = valueLengthArrays(assays, "Au", "ppm", units);
  return { values, lengths, over: overlapSegments(assays, "Au", "ppm", units) };
};

test("the overlapping segments are listed with their results", () => {
  const { over } = data();
  assert.equal(over.length, 1);
  assert.deepEqual([...over[0].parts].sort((a, b) => a - b), [2, 20]);
});

test("the Grade statistics cap line removes what the top cut removes", () => {
  const { values, lengths, over } = data();
  for (const cap of [10, 3, 15, 25]) {
    const audit = capAudit(assays, "Au", "ppm", units, cap), fx = capEffect(values, lengths, cap, over);
    near(fx.pctMetalRemoved, audit.pctMetalRemoved, `removed at ${cap}`);
    assert.equal(fx.above, audit.nCapped, `samples above ${cap}`);
  }
});

test("the metal-at-risk table's 'a cap here removes' and capped mean are the top cut's", () => {
  const { values, lengths, over } = data();
  const t = metalAtRisk(values, lengths, over);
  assert.ok(t.rows.length > 0);
  for (const r of t.rows) {
    const audit = capAudit(assays, "Au", "ppm", units, r.grade);
    near(r.capRemovesPct, audit.pctMetalRemoved, `cap ${r.grade}`);
    near(r.meanCapped, audit.metalAfter / lengths.reduce((a, b) => a + b, 0), `mean at ${r.grade}`);
  }
});

test("a segment with one result above the cap counts as above it, in the share and in the warning's zone", () => {
  const { values, lengths, over } = data();
  const cap = 15; // the pair averages 11, its higher result is 20
  const total = values.reduce((t, v, i) => t + v * lengths[i], 0);
  near(metalShareAbove(values, lengths, cap, over), (100 * 11 * over[0].w) / total, "share");
  assert.equal(capAboveZone(resolvedSegments(assays, "Au", "ppm", units), cap).above, 1);
});

test("without overlaps nothing moves", () => {
  const plain = [row("H1", 0, 1, 4), row("H1", 1, 2, 20), row("H2", 0, 1, 8)];
  assert.deepEqual(overlapSegments(plain, "Au", "ppm", units), []);
  assert.deepEqual(capEffect([4, 8, 20], null, 10, []), capEffect([4, 8, 20], null, 10));
});

test("the screens pass the overlapping results on", () => {
  const read = (p) => fs.readFileSync(new URL(`../src/components/${p}`, import.meta.url), "utf8");
  assert.match(read("CapAuditHint.jsx"), /<MetalAtRiskTable [^>]*overlaps=\{/);
  assert.match(read("GradeStatistics.jsx"), /capEffect\(prob\.vs, prob\.ws, capValue, prob\.over\)/);
  assert.match(read("GradeStatistics.jsx"), /<MetalAtRiskTable [^>]*overlaps=\{prob\.over\}/);
  assert.match(read("MetalAtRiskTable.jsx"), /metalAtRisk\(values, weights, overlaps\)/);
});
