// TASKS.csv #5507 / #5508 — anomaly classes and below-detection results: a tie never lifts one out of the lowest class, a
// limit above the middle of the detected values cannot be ranked, and a table with no spread has one neutral class.
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { anomalyClasses } from "../src/lib/anomalyMap.js";
import { sampleValues } from "../src/lib/evidence.js";
import { planClassOf } from "../src/lib/surfacePlan.js";
import { isBelowDetection } from "../src/lib/assayFlags.js";

const units = { Au: "ppm", As: "ppm" };
// a number is a result; "<x" is stored as the import stores it: half the limit, and named in the bdl list
const sample = (cell, i, more = {}) => {
  const below = typeof cell === "string";
  return { sample_id: `S${i}`, x: i * 10, y: 0, medium: "soil", values: { Au: below ? Number(cell.slice(1)) / 2 : cell }, bdl: below ? ["Au"] : [], ...more };
};
const table = (cells) => cells.map((c, i) => sample(c, i));
const classes = (samples, cfg = {}, ctx = {}) => anomalyClasses(samples, { mode: "element", symbol: "Au", scheme: "percentile", coherence: false, ...cfg }, { units, ...ctx });
const anomalous = (r) => [...r.classOf].map((k, i) => (k >= r.anomalousFrom ? i : -1)).filter((i) => i >= 0);
const noteText = (r) => r.notes.map((n) => n.text).join(" | ");

test("96 % below detection: only detected results are anomalous, and the share is said", () => {
  const cells = Array.from({ length: 1000 }, (_, i) => (i < 960 ? "<0.005" : 0.005 + (i - 960) * 0.001));
  const r = classes(table(cells));
  assert.deepEqual(anomalous(r), Array.from({ length: 40 }, (_, k) => 960 + k));
  assert.ok([...r.classOf].slice(0, 960).every((k) => k === 0));
  assert.match(noteText(r), /below detection/);
  assert.deepEqual(r.notes.find((n) => /below detection/.test(n.text)).params, { p: 96, sym: "Au" });
});

test("every result below detection, or every value equal: one neutral class and nothing anomalous", () => {
  for (const cells of [Array(100).fill("<0.005"), Array(100).fill(5)]) {
    const r = classes(table(cells));
    assert.deepEqual(r.classes.map((c) => c.label), ["No spread"]);
    assert.ok([...r.classOf].every((k) => k === 0));
    assert.deepEqual(anomalous(r), []);
  }
});

test("equal detected values share the class of their lowest rank", () => {
  // 40 ones, 55 fives, 5 nines: the fives start at the 40th percentile, though they cover the 75th and 90th
  const r = classes(table([...Array(40).fill(1), ...Array(55).fill(5), ...Array(5).fill(9)]));
  assert.equal(r.classOf[50], 0);
  assert.equal(r.classOf[99], 4);
});

test("a limit above the middle of the detected values is its own class, left out of the percentiles", () => {
  const detected = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
  const alone = classes(table(detected));
  const r = classes(table([...detected, "<100"]));
  assert.equal(r.unranked, 0);
  assert.equal(r.classes[0].label, "Limit too high to rank");
  assert.deepEqual(r.notes.find((n) => /too high/.test(n.text)).params, { n: 1 });
  assert.equal(r.classOf[99], 0);
  assert.deepEqual([...r.classOf].slice(0, 99), [...alone.classOf].map((k) => k + 1));
  assert.equal(r.anomalousFrom, alone.anomalousFrom + 1);
});

test("a table with few ties classes as before, a low limit included", () => {
  const cells = Array.from({ length: 200 }, (_, i) => (i < 20 ? "<0.01" : 0.01 + i * 0.003));
  const r = classes(table(cells));
  assert.equal(r.unranked, -1);
  assert.equal(r.classes.length, 6);
  const sorted = cells.map((c) => (typeof c === "string" ? 0.005 : c)).sort((a, b) => a - b);
  const q = [0.5, 0.75, 0.9, 0.95, 0.98].map((p) => { const at = p * 199, lo = Math.floor(at); return sorted[lo] + (at - lo) * (sorted[Math.min(199, lo + 1)] - sorted[lo]); });
  cells.forEach((c, i) => assert.equal(r.classOf[i], q.filter((x) => (typeof c === "string" ? 0.005 : c) >= x).length, `sample ${i}`));
});

test("typed classes: a limit above the first break cannot be ranked, one under it is in the lowest class", () => {
  const cells = [0.1, 0.2, 0.6, 1.5, "<0.2", "<5"];
  const r = classes(table(cells), { scheme: "custom", custom: { Au: { breaks: { "*": [0.5, 1] } } } });
  assert.equal(r.classes[r.unranked].label, "Limit too high to rank");
  assert.equal(r.classOf[5], r.unranked);
  assert.equal(r.classOf[4], 1);
  assert.equal(r.anomalousFrom, 3);
  assert.equal(r.classOf[3], 3);
});

test("hot spots and the evidence layer leave it out too, and the plan map keeps its class", () => {
  const s = table([...Array.from({ length: 30 }, (_, i) => 1 + i / 10), "<100"]);
  const hot = classes(s, { mode: "hotspot", hotRadius: 50 });
  assert.equal(hot.classOf[30], hot.unranked);
  assert.equal(hot.classes[hot.unranked].label, "Limit too high to rank");
  assert.ok(Number.isNaN(sampleValues(s, { kind: "element", symbol: "Au" }, units)[30].value));
  const a = classes(s);
  const plan = planClassOf(a, s, "Au", isBelowDetection);
  assert.equal(plan.classOf[30], a.unranked);
});

test("the pathfinder index does not score a result it cannot rank", () => {
  const s = table([...Array.from({ length: 30 }, (_, i) => 1 + i / 10), "<100"]).map((q, i) => ({ ...q, values: { ...q.values, Cu: 10 + (i % 9) } })); // two elements: an index needs them (#6019)
  const r = anomalyClasses(s, { mode: "index", elements: ["Au", "Cu"], coherence: false }, { units: { ...units, Cu: "ppm" } });
  assert.equal(r.classOf[30], -1);
  assert.ok(r.classOf[29] >= 0);
});

test("the new legend words are translated", () => {
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));
    for (const key of ["below the 50th percentile, or below detection", "below the 75th percentile, or below detection", "No spread", "Limit too high to rank", "Limit too high to rank: {n}.", "{p}% of the {sym} results are below detection.", "No spread in {list}: in the lowest class."]) assert.ok(d[key], `${lang}: ${key}`);
  }
});

test("a limit above the median but under the anomalous cut stays in the lowest class, and that class says so", () => {
  // 100 detected values 0.1 ... 40; anomalous starts near 38, so "<30" (above the median, 20) cannot be anomalous
  const detected = Array.from({ length: 100 }, (_, i) => Math.round((i + 1) * 4) / 10);
  const r = classes(table([...detected, ...Array(30).fill("<30")]));
  assert.equal(r.unranked, -1);
  assert.ok([...r.classOf].slice(100).every((k) => k === 0));
  assert.match(r.classes[0].label, /or below detection$/);
  const low = classes(table([...detected, "<0.2"]));
  assert.doesNotMatch(low.classes[0].label, /below detection/);
});

test("they stay in the percentiles: the cuts are those of the whole table", () => {
  const detected = Array.from({ length: 60 }, (_, i) => i + 21); // 21 ... 80
  const r = classes(table([...Array(40).fill("<2"), ...detected]));
  assert.equal(r.unranked, -1);
  assert.equal(anomalous(r).length, 5); // the top 5 of 100, not of the 60 detected
});

test("against a threshold, only a limit above the threshold cannot be ranked", () => {
  const thresholds = [{ symbol: "Au", values: { soil: 10 }, method: "manual", methodLabel: "typed", direction: "above", unit: "ppm", decided: "2026-01-01", domain: "surface", groupBy: "medium" }];
  const detected = Array.from({ length: 40 }, (_, i) => (i + 1) / 2);
  const r = classes(table([...detected, "<9", "<12"]), { scheme: "threshold" }, { thresholds });
  assert.equal(r.classOf[41], r.unranked);
  assert.equal(r.classOf[40], 1); // "<9": in the lowest class, after the unranked one
  assert.equal(r.classes[1].label, "below the 75th percentile");
});

test("a below-detection result adds no more than background to hot spots, the index and the evidence layer", () => {
  const cells = [...Array.from({ length: 30 }, (_, i) => (i + 1) / 10), "<2.5"];
  const s = table(cells).map((x, i) => ({ ...x, x: i < 30 ? i * 1000 : 0 }));
  const z = sampleValues(s, { kind: "element", symbol: "Au" }, units);
  assert.ok(z[30].value <= 0);
});

test("the plan map draws below detection in a row of its own, so its lowest class does not say it too", () => {
  const detected = Array.from({ length: 100 }, (_, i) => Math.round((i + 1) * 4) / 10);
  const s = table([...detected, ...Array(30).fill("<30")]);
  for (const cfg of [{}, { scheme: "custom", custom: { Au: { breaks: { "*": [10, 35] } } } }]) {
    const a = classes(s, cfg), plan = planClassOf(a, s, "Au", isBelowDetection);
    assert.match(a.classes[0].label, /or below detection/); // the 3D view and the files have no row of their own
    assert.doesNotMatch(plan.labels[0], /below detection/);
    assert.equal(plan.labels.length, a.classes.length);
    assert.deepEqual(plan.labels.slice(1), a.classes.slice(1).map((c) => c.label));
  }
  const src = readFileSync(new URL("../src/components/SurfacePlanMap.jsx", import.meta.url), "utf8");
  assert.equal((src.match(/pc\.labels\[k\]/g) || []).length, 3, "the saved picture's key, the Layout's legend rows and the key beside the map (#5779)");
});
