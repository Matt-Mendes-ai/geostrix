// TASKS.csv #5107 (audit GS-453) — a bar's title keeps the measurement, not a whole number.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";

const row = (value) => [{ hole_id: "A", from: 1, to: 2, value }];

test("#5107 density, susceptibility and recovery titles", () => {
  const { svg } = buildStripLogSvgMarkup({ holeId: "A", collars: [{ hole_id: "A", length: 10 }], layers: { recovery: row(95), sg: row(2.63), magsusc: row(0.00042) }, logTracks: true });
  for (const t of ["2.63", "0.00042", "95"]) assert.ok(svg.includes(`<title>${t} (1-2 m)</title>`), t);
});
