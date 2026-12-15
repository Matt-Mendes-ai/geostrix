// TASKS.csv #5147 (Codex audit 40, GS-484) — a magnetic-susceptibility log of -2, -1, 0 and 1 went through Grade statistics' lab rule (a negative
// value is a lab no-data code), leaving 0 and 1: the mean read +0.5 where Downhole logs' readings average -0.5. Grade statistics now marks a
// numeric layer's readings as signed (signedReadings), so a negative reading stays a value there; lab assays keep the lab rule, and the layer's
// valid range still applies (sourceAssays). Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceAssays } from "../src/lib/numericSources.js";
import { resolvedSegments, signedReadings } from "../src/lib/geochem.js";

const layer = { id: "L1", rows: [-2, -1, 0, 1].map((v, i) => ({ hole_id: "DH-23-001", from: i, to: i + 1, value: v })) };
const choice = { symbol: "MS", unit: "SI", field: "value", layerId: "L1", key: "custom:L1:value" };
const readings = () => sourceAssays(choice, { customLayers: [layer] }).assays;
const mean = (segs) => segs.reduce((a, s) => a + s.value * (s.to - s.from), 0) / segs.reduce((a, s) => a + (s.to - s.from), 0);
const units = { MS: "SI" };

test("signed readings keep their negatives: the mean is -0.5, as the readings themselves", () => {
  const rows = readings();
  assert.equal(rows.reduce((a, r) => a + r.values.MS, 0) / rows.length, -0.5); // what Downhole logs reads
  const segs = resolvedSegments(signedReadings(readings()), "MS", "SI", units);
  assert.deepEqual(segs.map((s) => s.value), [-2, -1, 0, 1]);
  assert.equal(mean(segs), -0.5);
});

test("lab assays keep the lab rule: a negative value is a no-data code", () => {
  const lab = [-2, -1, 0, 1].map((v, i) => ({ hole_id: "DH-23-002", from: i, to: i + 1, values: { MS: v } }));
  assert.deepEqual(resolvedSegments(lab, "MS", "SI", units).map((s) => s.value), [0, 1]);
});

test("the layer's valid range still leaves readings out", () => {
  const segs = resolvedSegments(signedReadings(sourceAssays(choice, { customLayers: [{ ...layer, validRange: [-1.5, null] }] }).assays), "MS", "SI", units);
  assert.deepEqual(segs.map((s) => s.value), [-1, 0, 1]);
});

test("Grade statistics marks a numeric layer's readings as signed", () => {
  assert.match(readFileSync(new URL("../src/components/GradeStatistics.jsx", import.meta.url), "utf8"), /const logAssays = useMemo\(\(\) => \(logData \? signedReadings\(logData\.assays\.map/);
});
