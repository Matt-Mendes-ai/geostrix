// TASKS.csv #5600 — single bad stations of a magnetic survey are named before an inversion, and a few cells far above the rest do
// not take the colour scale (the legend says ≥ where the colours end)
import test from "node:test";
import assert from "node:assert/strict";
import { farOffStations, farOffPacked } from "../src/lib/badStations.js";
import { legendScale } from "../src/lib/legendScale.js";
import { spectrumStops } from "../src/lib/inversion.js";
import { farOffFor } from "../src/lib/surveyChecksClient.js";

// 13 lines 100 m apart, stations every 12.5 m: a dyke-like anomaly of 300 nT, a regional and 1.5 nT of noise
const survey = (spikes = {}) => {
  let seed = 7;
  const noise = () => { seed = (seed * 48271) % 2147483647; return (seed / 2147483647 - 0.5) * 5; };
  const rows = [];
  for (let line = 0; line < 13; line++) for (let s = 0; s <= 128; s++) {
    const x = 649200 + s * 12.5, y = 6099400 + line * 100;
    const dyke = line > 2 && line < 10 ? 300 / (1 + ((x - 649900) / 70) ** 2) : 0;
    rows.push({ x, y, value: 56000 + 0.02 * (y - 6100000) + dyke + noise() + (spikes[rows.length] || 0) });
  }
  return rows;
};

test("#5600 the bad readings are named, largest first; a survey without them names none", () => {
  const spikes = { 100: 620, 401: -480, 777: 900, 1000: -350, 1500: 540 };
  const found = farOffStations(survey(spikes));
  assert.deepEqual(found.map((f) => f.i), [777, 100, 1500, 401, 1000]);
  for (const f of found) assert.ok(Math.abs(f.off - spikes[f.i]) < 40, `${f.i}: ${f.off}`);
  assert.deepEqual(farOffStations(survey()), []);
});

test("#5600 two bad readings side by side are both named; a short or a flat survey names none", () => {
  assert.deepEqual(farOffStations(survey({ 500: 700, 501: 650 })).map((f) => f.i), [500, 501]);
  assert.deepEqual(farOffStations(survey().slice(0, 5)), []);
  assert.deepEqual(farOffStations(survey().map((r) => ({ ...r, value: 1 }))), []);
});

test("#5600 the worker's packed request gives the same answer", async () => {
  const rows = survey({ 100: 620 });
  assert.deepEqual(farOffPacked({ xs: rows.map((r) => r.x), ys: rows.map((r) => r.y), vs: rows.map((r) => r.value) }), farOffStations(rows));
  assert.deepEqual(await farOffFor("t5600", rows), farOffStations(rows));
});

test("#5600 colours that end below the highest value: the bar ends there and says so", () => {
  const capped = legendScale({ stops: spectrumStops(0, 0.012), colorMode: "continuous" }, 0, 0.0568);
  assert.equal(capped.max, 0.012);
  assert.match(capped.maxLabel, /^≥ 0\.012$/);
  const whole = legendScale({ stops: spectrumStops(0, 0.0568), colorMode: "continuous" }, 0, 0.0568);
  assert.equal(whole.max, 0.0568);
  assert.doesNotMatch(whole.maxLabel, /≥/);
});
