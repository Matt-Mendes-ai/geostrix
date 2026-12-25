// TASKS.csv #5737 — two imported sets of one kind, 88/090 and 88/045, were averaged into 88/069, 'strong', a direction neither set has. The sets are now compared with each
// other: the card names two that differ by more than 20° and more than their scatter gives. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { gatherTrendData } from "../src/lib/trendHelperData.js";
import { trendCandidates } from "../src/lib/trendCandidates.js";
import { parseStructureRows } from "../src/lib/mapStructures.js";

let s = 11; const u = () => (s = (s * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
const set = (name, n, dipDir, sd = 10) => ({ id: `id_${name}`, name, rows: parseStructureRows(Array.from({ length: n }, (_, i) => { const d = 80 + sd * g(), a = dipDir + sd * g(); return { e: 654000 + i, n: 6100000, dip: d > 90 ? 180 - d : d, dd: ((d > 90 ? a + 180 : a) + 360) % 360, t: "bedding" }; }), { x: "e", y: "n", dip: "dip", dipDir: "dd", type: "t" }).rows });
const look = (sets) => trendCandidates(gatherTrendData({ surfaceStructures: sets }));
const said = (r) => r.candidates[0]?.warnings.filter((w) => /^Sets /.test(w)) || [];

test("#5737 two sets 25° apart are named with the angle between them, and the card is no more than fair", () => {
  const r = look([set("north", 20, 90, 4), set("south", 20, 65, 4)]);
  assert.equal(said(r).length, 1); assert.match(said(r)[0], /^Sets north and south differ by 2[2-8]°\.$/);
  assert.equal(r.candidates[0].strength, "fair");
});

test("#5737 at 10° of scatter two sets 30° apart are told nearly always, two of one direction, or ten small ones, nearly never", () => {
  const rate = (mk) => { let hit = 0; for (let k = 0; k < 200; k++) { const r = look(mk()); if (said(r).length || !r.candidates.length) hit++; } return hit / 200; };
  const apart = rate(() => [set("a", 20, 90), set("b", 20, 60)]), one = rate(() => [set("a", 20, 90), set("b", 20, 90)]), ten = rate(() => Array.from({ length: 10 }, (_, k) => set(`s${k}`, 6, 90)));
  assert.ok(apart > 0.95 && one < 0.02 && ten < 0.04, `${apart} ${one} ${ten}`);
});

test("#5737 one set, sets under 3 readings and core picks say nothing", () => {
  for (const sets of [[set("a", 30, 90, 4)], [set("a", 30, 90, 4), set("b", 2, 60, 4)]]) assert.deepEqual(said(look(sets)), []);
  assert.deepEqual(said(trendCandidates({ structures: Array.from({ length: 20 }, (_, i) => ({ kind: "Vein", dip: 80, dipDir: i % 2 ? 90 : 65 })) })), []);
});
