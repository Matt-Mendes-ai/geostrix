// TASKS.csv #5733 — flat beds imported without a direction were left out of the Trend helper: 20 of them beside 6 beds at 25° gave a trend of 26°, and 20 alone
// 'no clear direction'. A flat bed has no dip direction, but its pole is upright and counts. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { gatherTrendData } from "../src/lib/trendHelperData.js";
import { trendCandidates, trendFromCandidate, candidateNumbers } from "../src/lib/trendCandidates.js";
import { suggestTrend } from "../src/lib/mcpTrend.js";
import { parseStructureRows } from "../src/lib/mapStructures.js";

const beds = (n, dip, dd) => Array.from({ length: n }, (_, i) => ({ e: 654000 + i * 9, n: 6100000 + i, dip, dd, t: "bedding" }));
const helper = (rows) => trendCandidates(gatherTrendData({ surfaceStructures: [{ id: "s", name: "s", rows: parseStructureRows(rows, { x: "e", y: "n", dip: "dip", dipDir: "dd", type: "t" }).rows }] }));

test("#5733 flat beds count the same with a blank direction, the word 'flat' or a direction of 0", () => {
  for (const [dip, dd] of [[0, ""], ["flat", ""], [0, 0]]) {
    const c = helper([...beds(20, dip, dd), ...beds(6, 25, 90)]).candidates[0];
    assert.equal(c.n, 26); assert.ok(c.dip > 4 && c.dip < 8 && Math.abs(c.dipAzimuth - 90) < 2, `${c.dip} -> ${c.dipAzimuth}`);
  }
});

test("#5733 a field of flat beds is a trend: nearly flat, with no direction to its numbers", () => {
  const r = helper(beds(20, 0, "")), c = r.candidates[0];
  assert.equal(r.suggestedId, c.id); assert.equal(c.strength, "strong"); assert.equal(c.words, "Lies nearly flat."); assert.equal(c.numbers, "dip 0°");
  assert.equal(trendFromCandidate(c).name, "Trend: 0°");
});

test("#5733 a small dip gives its direction only where the readings fix it", () => {
  // the same mean, 3° to 120°: tight readings fix the direction, scattered ones do not
  const ring = (s) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 2 * Math.PI, x = 3 * Math.sin((120 * Math.PI) / 180) + s * Math.cos(a), y = 3 * Math.cos((120 * Math.PI) / 180) + s * Math.sin(a); return { kind: "bedding", dip: Math.hypot(x, y), dipDir: ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360 }; });
  const tight = trendCandidates({ structures: ring(1) }).candidates[0], loose = trendCandidates({ structures: ring(9) }).candidates[0];
  for (const c of [tight, loose]) assert.ok(Math.abs(c.dip - 3) < 0.3 && Math.abs(c.dipAzimuth - 120) < 3, `${c.dip} -> ${c.dipAzimuth}`);
  assert.match(tight.numbers, /^dip 3° → 1(19|20|21)°$/); assert.equal(loose.numbers, "dip 3°");
  assert.equal(candidateNumbers({ dip: 9.4, dipAzimuth: 90 }), "dip 9.4° → 090°", "a typed trend keeps its direction");
});

test("#5733 flat core picks with no direction count too, in the pane and for an AI app", () => {
  const structure = Array.from({ length: 12 }, (_, i) => ({ hole_id: "DH-23-001", depth: i, value: "Bedding", dip: 0, azimuth: i % 2 ? null : "" }));
  assert.equal(trendCandidates({ structures: structure.map((s) => ({ kind: s.value, dip: s.dip, dipDir: s.azimuth })) }).candidates[0].n, 12);
  const c = suggestTrend({ collars: [], survey: [], layers: { structure }, assays: [] }).suggested;
  assert.deepEqual([c.readings, c.dip, c.dip_direction, c.numbers], [12, 0, null, "dip 0°"]);
});
