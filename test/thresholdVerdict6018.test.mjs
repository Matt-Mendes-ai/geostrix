// TASKS.csv #6018 — a '<10' result among values of 1 to 2 was 'anomalous: yes' in the threshold CSV (by half its limit, 5) while the map said its limit is too high to
// rank it. One verdict now: the map's. Made-up series.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { thresholdRows, drillThresholdRows } from "../src/lib/analysisExports.js";
import { anomalyClasses } from "../src/lib/anomalyMap.js";
import { populations, candidateThresholds, thresholdVerdict, thresholdCount, isLowRule, UNRANKED } from "../src/lib/thresholds.js";

const units = { Au: "ppm" };
const series = (extra) => [...Array.from({ length: 100 }, (_, i) => ({ Au: +(1 + i / 100).toFixed(2) })), ...extra].map((e, i) => ({ sample_id: `S${i}`, x: i, y: 0, medium: "soil", values: { Au: e.lt ? e.lt / 2 : e.gt || e.Au }, ...(e.lt ? { bdl: ["Au"] } : {}), ...(e.gt ? { over: ["Au"] } : {}) }));
const popsOf = (list) => populations(list, { valueOf: (s) => s.values.Au, keyOf: () => "All" }).map((p) => ({ ...p, cand: candidateThresholds(p.summary) }));
const LOW = "amean2sdLow";

for (const method of ["p95", LOW]) test(`${method}: every sample has the map's verdict, and the window's count is the file's`, () => {
  assert.equal(isLowRule(method), method === LOW);
  const list = series([{ lt: 10 }, { lt: 2.5 }, { lt: 1 }, { lt: 0.5 }, { gt: 1.5 }, { gt: 100 }]), pops = popsOf(list);
  if (method === LOW) pops[0].cand.values[method] = 1.1; // the >100 pulls mean - 2 SD under zero
  const t = pops[0].cand.values[method];
  const rows = thresholdRows(list, { symbol: "Au", unit: "ppm", units, pops, keyOf: () => "All", method, methodLabel: "rule" });
  const saved = { symbol: "Au", unit: "ppm", groupBy: "none", method, methodLabel: "rule", values: { All: t }, decided: "2026-12-28", ...(isLowRule(method) ? { direction: "below" } : {}) };
  const map = anomalyClasses(list, { mode: "element", symbol: "Au", scheme: "threshold" }, { units, thresholds: [saved] });
  const of = (i) => { const c = map.classes[map.classOf[i]]?.label; return c === "Limit too high to rank" ? UNRANKED : map.classOf[i] >= map.anomalousFrom ? "yes" : "no"; };
  assert.deepEqual(rows.map((r) => r.anomalous), list.map((_, i) => of(i)));
  assert.equal(rows[100].anomalous, UNRANKED); assert.equal(rows[100].robust_z, ""); assert.equal(rows[100].Au_reported, "<10"); assert.equal(rows[100].below_detection, "yes");
  const c = thresholdCount(pops[0], t, isLowRule(method), (k) => !!list[pops[0].idx[k]].bdl);
  assert.deepEqual([c.n, c.unranked], [rows.filter((r) => r.anomalous === "yes").length, rows.filter((r) => r.anomalous === UNRANKED).length]);
  assert.equal(rows[0].Au_reported, ""); assert.equal(rows[104].Au_reported, ">1.5");
  const drill = list.map((s, i) => ({ hole_id: "H", from: i, to: i + 1, values: s.values, ...(s.bdl ? { qualifiers: { Au: "<" } } : {}) }));
  assert.deepEqual(drillThresholdRows(drill, { symbol: "Au", unit: "ppm", units, pops, keyOf: () => "All", method, methodLabel: "rule" }).map((r) => [r.anomalous, r.robust_z]), rows.map((r) => [r.anomalous, r.robust_z]), "the drill file");
});

test("the limit inside and outside the threshold, both ways", () => {
  assert.equal(thresholdVerdict(5, true, 1.95), UNRANKED, "<10");
  assert.equal(thresholdVerdict(0.975, true, 1.95), "no", "<1.95 is under 1.95");
  assert.equal(thresholdVerdict(0.5, true, 1.95), "no");
  assert.equal(thresholdVerdict(5, true, 1.1, true), UNRANKED);
  assert.equal(thresholdVerdict(0.55, true, 1.1, true), "yes", "<1.1 is at or under 1.1");
  assert.equal(thresholdVerdict(0.6, true, 1.1, true), UNRANKED, "its half is under the threshold, its limit is not");
  assert.deepEqual([thresholdVerdict(1.95, false, 1.95), thresholdVerdict(1.1, false, 1.1, true), thresholdVerdict(1, false, null)], ["yes", "yes", ""]);
});

test("the window counts by the same rule", () => {
  assert.match(readFileSync(new URL("../src/components/ThresholdToolkit.jsx", import.meta.url), "utf8"), /thresholdCount\(p, p\.cand\.values\[method\], isLowRule\(method\), \(k\) => flaggedLt\(popData\[p\.idx\[k\]\]\)\)/);
});
