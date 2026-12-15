// TASKS.csv #5154 (Codex audit 40, GS-491) — the Gi* denominator vanishes when a sample's neighbourhood holds every sample of its medium, or the
// medium's values do not vary: the map gave z = 0, 'not significant', a result where there is no statistic. Such a sample now has no z (NaN)
// and no class (drawn as 'no value'), and a note says why. A genuine finite z near zero keeps its class. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { anomalyClasses, anomalyLegendGroup } from "../src/lib/anomalyMap.js";

const units = { Cu: "ppm" };
const line = (vals) => vals.map((v, i) => ({ sample_id: `S-${i + 1}`, x: i * 10, y: 0, medium: "soil", values: { Cu: v } }));
const hot = (S, R) => anomalyClasses(S, { mode: "hotspot", symbol: "Cu", hotRadius: R }, { units });
const noStat = (a) => a.notes.find((n) => /no Gi\* statistic/.test(n.text));

test("a radius that takes in all twenty samples: no statistic, no class, and a note", () => {
  const a = hot(line(Array.from({ length: 20 }, (_, i) => 10 + 5 * i)), 200);
  assert.ok(Array.from(a.stat).every((z) => Number.isNaN(z)));
  assert.ok(Array.from(a.classOf).every((k) => k === -1));
  assert.equal(noStat(a)?.params.n, 20);
  assert.ok(anomalyLegendGroup(a).items.some(([label]) => label === "no value"));
});

test("ten equal values: no statistic either", () => {
  const a = hot(line(Array(10).fill(25)), 15);
  assert.ok(Array.from(a.classOf).every((k) => k === -1));
  assert.equal(noStat(a)?.params.n, 10);
});

test("a genuine z near zero stays a finite 'not significant'", () => {
  const vals = [20, 30, 25, 35, 22, 28, 31, 24, 27, 33, 21, 29];
  const a = hot(line(vals), 15);
  const i = 5;
  assert.ok(Number.isFinite(a.stat[i]) && Math.abs(a.stat[i]) < 1.96);
  assert.equal(a.classOf[i], 2);
  assert.equal(noStat(a), undefined);
});
