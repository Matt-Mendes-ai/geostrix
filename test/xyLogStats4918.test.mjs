// TASKS.csv #4918 — the line under an X-Y plot is worked out over the samples the plot draws: a zero hidden by a log axis is not in it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { xyStats } from "../src/lib/geochemXY.js";

const axis = (k) => ({ label: k, element: true, unit: "ppm", value: (s) => s[k] });
const samples = [{ x: 0, y: 100 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }];
const stats = (opts, rows = samples) => xyStats(axis("x"), axis("y"), rows, {}, opts);

test("a log X axis leaves the zero out of the line, and a linear one has it", () => {
  const log = stats({ logX: true });
  assert.equal(log.n, 3);
  assert.ok(Math.abs(log.fit.slope - 1) < 1e-12);
  assert.ok(Math.abs(log.r - 1) < 1e-12);
  assert.equal(log.medianY, 2);
  const lin = stats({});
  assert.equal(lin.n, 4);
  assert.ok(lin.fit.slope < 0);
});

test("a log Y axis the same way, negatives too", () => {
  const rows = [{ x: 5, y: -1 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 0 }];
  assert.equal(stats({ logY: true }, rows).n, 2);
  assert.equal(stats({ logX: true, logY: false }, rows).n, 4);
});

test("the plot's scales reach the statistics, and a change of scale works them out again", () => {
  const g = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(g, /`stat\|\$\{xyKeyX\}\|\$\{xyKeyY\}\|\$\{xyMin\}\|\$\{!!xyDiag\?\.logX\}\|\$\{!!xyDiag\?\.logY\}`/);
  assert.match(g, /xyStats\([^\n]*logX: xyDiag\?\.logX, logY: xyDiag\?\.logY \}\)/);
  assert.match(g, /\[xyAxes, plotted, elementUnits, xyMin, xyDiag\]/);
});
