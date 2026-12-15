// TASKS.csv #5106 (audit GS-452) — a track of measured zeros is not captioned as below detection.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";

const svg = (...rows) => buildStripLogSvgMarkup({ holeId: "A", collars: [{ hole_id: "A", length: 10 }], layers: {}, assaySymbols: ["U"], elementUnits: { U: "ppm" }, assays: rows.map((more, i) => ({ hole_id: "A", from: i, to: i + 1, ...more })) }).svg;
const zero = { values: { U: 0 } }, bdl = { values: { U: 0.5 }, qualifiers: { U: "<" } };

test("#5106 zeros, censored and mixed", () => {
  assert.doesNotMatch(svg(zero), /below detection/);
  assert.match(svg(zero), /above zero/);
  assert.match(svg(bdl), /all below/);
  assert.doesNotMatch(svg(zero, bdl), /all below/);
});
