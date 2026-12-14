// TASKS.csv #4943 (Codex audit 29, GS-295) — tilt-depth reported the upper middle depth as the median: the first 64 values of grid G as 8 x 8
// gave 36 depths whose middle pair is 7.48161 and 8.15260 m, and the median came back 8.15260 instead of 7.81710. It now uses the shared median
// (lib/arrayStats.js: the mean of the middle pair for an even count), so the result and the raster's stored medianDepthM agree with every other
// median in the app. Grid G from the audit; synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tiltDepth } from "../src/lib/gridFilters.js";
import { median } from "../src/lib/arrayStats.js";

const g8 = { nx: 8, ny: 8, dx: 10, dy: 10, values: Float64Array.from({ length: 64 }, (_, i) => Math.sin(i * 0.4) + Math.cos(i * 0.32)) };

test("an even count: the mean of the middle pair", () => {
  const td = tiltDepth(g8);
  const d = [...td.values].filter(Number.isFinite).sort((a, b) => a - b);
  assert.equal(td.count, d.length);
  assert.equal(d.length % 2, 0);
  assert.ok(Math.abs(td.median - (d[d.length / 2 - 1] + d[d.length / 2]) / 2) < 1e-12, `${td.median}`);
  assert.equal(td.median, median(d));
});

test("odd and empty sets follow the shared convention (the controls)", () => {
  assert.equal(median([3, 1, 2]), 2);
  const plane = { nx: 5, ny: 5, dx: 10, dy: 10, values: Float64Array.from({ length: 25 }, (_, k) => 100 + 2 * (k % 5) + 3 * Math.floor(k / 5)) };
  assert.equal(tiltDepth(plane).median, null); // no contact (#4942): no median
});

test("wired: the result's median is the shared one", () => {
  const s = readFileSync(new URL("../src/lib/gridFilters.js", import.meta.url), "utf8");
  assert.match(s, /median: depths\.length \? median\(depths\) : null/);
});
