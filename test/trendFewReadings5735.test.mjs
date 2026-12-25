// TASKS.csv #5735 — the Trend helper pre-selected a plane from 3 readings, and did so for 56 % of made-up handfuls with no pattern at all. As for logged contacts (#4209)
// it now takes 8; fewer are still a card to choose. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { trendCandidates } from "../src/lib/trendCandidates.js";

const beds = (n) => Array.from({ length: n }, (_, i) => ({ kind: "bedding", dip: 55 + (i % 3), dipDir: 120 + (i % 4) }));

test("#5735 3 to 7 readings are a card, not pre-selected; 8 are", () => {
  for (const n of [3, 5, 7]) {
    const r = trendCandidates({ structures: beds(n) });
    assert.deepEqual([r.candidates.length, r.suggestedId, r.candidates[0].suggested, r.none, r.candidates[0].strength], [1, null, false, true, "fair"], `${n} readings`);
    assert.ok(r.candidates[0].warnings.includes(`From only ${n} readings.`));
  }
  assert.equal(trendCandidates({ structures: beds(8) }).suggestedId, "structures:bedding");
});

test("#5735 a handful of readings does not keep a better-supported suggestion from being pre-selected", () => {
  const surface = []; for (let x = 0; x <= 400; x += 40) for (let y = 0; y <= 400; y += 40) surface.push({ x, y, z: -0.6 * x });
  const r = trendCandidates({ structures: beds(4), surfaces: [{ id: "s", name: "Surface A", pts: surface }] });
  assert.equal(r.suggestedId, "model:s");
});

test("#5735 readings with no pattern are pre-selected in under 5 % of 500 made-up handfuls of 3", () => {
  let s = 5; const u = () => (s = (s * 16807) % 2147483647) / 2147483647; let hit = 0;
  for (let k = 0; k < 500; k++) if (trendCandidates({ structures: [0, 1, 2].map(() => ({ kind: "bedding", dip: (Math.acos(u()) * 180) / Math.PI, dipDir: u() * 360 })) }).suggestedId) hit++;
  assert.ok(hit < 25, `${hit} of 500`);
});
