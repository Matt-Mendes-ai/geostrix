// TASKS.csv #5104 (audit GS-450) — a hole whose only tracks are recovery, custom or density still has a depth.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";

const base = { holeId: "A", collars: [{ hole_id: "A" }] };
const row = [{ hole_id: "A", from: 0, to: 10, value: 3 }];

test("#5104 recovery, density and custom tracks alone set the depth", () => {
  for (const opts of [{ layers: { recovery: row } }, { layers: { sg: row }, logTracks: true }, { layers: {}, customTracks: [{ layer: { name: "Gamma", rows: row }, numeric: true }] }]) {
    const r = buildStripLogSvgMarkup({ ...base, ...opts, pxPerMeter: 2 });
    assert.ok(r, Object.keys(opts.layers)[0] || "custom");
    assert.match(r.svg, /A — 10 m/);
  }
  assert.equal(buildStripLogSvgMarkup({ ...base, layers: {} }), null);
});
