// TASKS.csv #5140 (Codex audit 40, GS-477) — the anomaly map found the saved surface threshold by symbol alone: a 0.5 % Cu rule over samples
// now stored in ppm (1,000-12,000) flagged all twelve, as 0.5 < 1,000. A saved threshold is now read in the samples' unit: converted between
// mass fractions (0.5 % = 5,000 ppm: eight flagged), refused for any other pair (a fresh decision), and a record with no unit (legacy) is
// read in the samples' unit, as before. Catchments read the same helper. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anomalyClasses } from "../src/lib/anomalyMap.js";
import { surfaceThresholdIn } from "../src/lib/thresholds.js";

const units = { Cu: "ppm" };
const samples = Array.from({ length: 12 }, (_, i) => ({ sample_id: `S-${i + 1}`, x: i * 10, y: 0, medium: "soil", values: { Cu: (i + 1) * 1000 } }));
const rec = (over) => ({ symbol: "Cu", groupBy: "none", method: "p90", methodLabel: "90th percentile", values: { All: 0.5 }, decided: "2026-12-15", unit: "%", ...over });
const flagged = (thresholds) => { const a = anomalyClasses(samples, { mode: "element", symbol: "Cu", scheme: "threshold" }, { units, thresholds }); return { n: Array.from(a.classOf).filter((k) => k >= a.anomalousFrom).length, a }; };

test("a 0.5 % threshold over ppm samples flags the eight at or above 5,000 ppm", () => {
  assert.equal(flagged([rec()]).n, 8);
  assert.equal(surfaceThresholdIn([rec()], "Cu", "ppm").saved.values.All, 5000);
  assert.equal(surfaceThresholdIn([rec({ unit: "ppm", values: { All: 5000 } })], "Cu", "%").saved.values.All, 0.5);
});

test("a record with no unit (legacy) is read in the samples' unit, as before", () => {
  assert.equal(flagged([rec({ unit: undefined, values: { All: 5000 } })]).n, 8);
});

test("a saved threshold in a unit that does not convert is not applied: percentile classes and a note", () => {
  const { a } = flagged([rec({ unit: "cps", values: { All: 3 } })]);
  assert.match(a.label, /percentile classes/);
  assert.ok(a.notes.some((n) => /another unit/.test(n.text) && n.params.u === "cps"));
  assert.equal(surfaceThresholdIn([rec({ unit: "cps" })], "Cu", "ppm").saved, null);
  assert.equal(surfaceThresholdIn([rec({ source: "drill" })], "Cu", "ppm").saved, null); // a drill rule is never a surface one (#2196)
});

test("catchments read the saved threshold through the same helper", () => {
  assert.match(readFileSync(new URL("../src/lib/catchments.js", import.meta.url), "utf8"), /surfaceThresholdIn\(thresholds, o\.symbol, unit\)/);
});
