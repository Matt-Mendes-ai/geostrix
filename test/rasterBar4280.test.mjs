// TASKS.csv #4280 (Kendal review) — a geophysics sheet's colour bar was headed with the grid's file name, had no unit, only its two end labels
// (the 2nd and 98th percentiles, unmarked), and the plain rock samples were a grey dot in the key while the plan drew them red. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rasterLegendGroups } from "../src/lib/legendGroups.js";
import { legendScale } from "../src/lib/legendScale.js";
import { mapSnapshotPayload } from "../src/lib/mapSnapshot.js";
import { colorForMedium } from "../src/lib/layers.js";

const stops = (lo, hi) => [0, 0.25, 0.5, 0.75, 1].map((t) => ({ value: lo + t * (hi - lo), color: "#440154" }));
const grid = { nx: 2, ny: 2, x0: 0, yTop: 0, dx: 1, dy: 1, values: "", valid: 4 };

test("#4280 a value grid's bar: its method and unit, round ticks between the ends, and the clipped ends marked", () => {
  const [g] = rasterLegendGroups([{ id: "r1", name: "SYN_TMI_25m.grd", grid, surveyMethod: "mag", colourRange: [54800, 55300], colourStops: stops(54800, 55300) }]);
  assert.equal(g.label, "Magnetics (TMI) (nT)");
  assert.ok(g.ramp.minLabel.startsWith("≤ ") && g.ramp.maxLabel.startsWith("≥ "), `${g.ramp.minLabel} … ${g.ramp.maxLabel}`);
  assert.ok(g.ramp.ticks.length >= 3 && g.ramp.ticks.length <= 5, JSON.stringify(g.ramp.ticks));
  assert.ok(g.ramp.ticks.every((t) => t.at > 0 && t.at < 1));
  // no method, no unit: the name without its file extension, and it says the unit is not stated
  const [h] = rasterLegendGroups([{ id: "r2", name: "SYN_K_25m.grd", grid, colourRange: [0.0791, 0.557], colourStops: stops(0.0791, 0.557) }]);
  assert.match(h.label, /^SYN_K_25m · unit not stated$/);
  // a typed unit wins; a min-max stretch has no clipped ends
  const [k] = rasterLegendGroups([{ id: "r3", name: "SYN_K", unit: "%", grid, colourStyle: { palette: "viridis", stretch: "minmax" }, colourRange: [0, 1], colourStops: stops(0, 1) }]);
  assert.equal(k.label, "SYN_K (%)");
  assert.ok(!k.ramp.minLabel.startsWith("≤"));
  // other ramps keep no linear ticks (a model's, an overlay's)
  assert.equal(legendScale({ stops: stops(0, 50), colorMode: "continuous" }, 0, 50).ticks.length, 0);
});

test("#4280 the plan's plain samples are keyed in the colours the plan draws them, by medium", () => {
  const p = mapSnapshotPayload({ src: "data:", pxW: 10, pxH: 10, view: { cx: 0, cy: 0, mPerPx: 1 }, size: { w: 10, h: 10 }, samples: 5, sampleMedia: [{ medium: "rock", colour: colorForMedium("rock"), n: 4 }, { medium: "soil", colour: colorForMedium("soil"), n: 1 }] });
  const rows = p.legendItems.filter((r) => /^(Rock|Soil) \(/.test(r[0]));
  assert.deepEqual(rows.map((r) => [r[0], r[1]]), [["Rock (4)", colorForMedium("rock")], ["Soil (1)", colorForMedium("soil")]]);
  assert.match(readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8"), /sampleMedia: samplesOn && !sampleCol \? mediaOf\(surfaceSamples\) : null/);
});
