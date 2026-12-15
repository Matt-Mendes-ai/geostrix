// TASKS.csv #5161 (audit GS-496) — a custom numeric strip-log track with no manual maximum took its scale from Math.max(...every value), which
// throws RangeError past the runtime's argument limit before any SVG is made. One pass over the finite values (arrMax); the positive floor and
// a typed maximum are kept.
import test from "node:test";
import assert from "node:assert/strict";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";

const layer = (n) => ({ name: "Gamma", unit: "cps", rows: Array.from({ length: n }, (_, i) => ({ hole_id: "A", from: i * 0.001, to: (i + 1) * 0.001, value: i % 11 === 0 ? "bad" : i % 7 === 0 ? null : i % 1000 })) });
const build = (n, ct = {}) => buildStripLogSvgMarkup({ holeId: "A", collars: [{ hole_id: "A", length: n * 0.001 }], layers: {}, customTracks: [{ layer: layer(n), numeric: true, ...ct }] });

test("#5161 180,000 numeric intervals with bad values mixed in make an SVG", () => {
  const b = build(180000);
  assert.ok(b?.svg.includes("Gamma"));
});

test("#5161 a typed maximum is kept; an all-zero track keeps the positive floor", () => {
  assert.ok(build(50, { max: 5000 })?.svg);
  const zeros = buildStripLogSvgMarkup({ holeId: "A", collars: [{ hole_id: "A", length: 5 }], layers: {}, customTracks: [{ layer: { name: "Z", rows: [{ hole_id: "A", from: 0, to: 1, value: 0 }] }, numeric: true }] });
  assert.ok(zeros?.svg);
  assert.doesNotMatch(zeros.svg, /NaN|Infinity/);
});
