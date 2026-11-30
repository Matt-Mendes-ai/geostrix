// TASKS.csv #4170 — the X-Y scatter coloured by a field of a POINT-log Y layer (readings at a depth, no interval: the SWIR mineral flags) greyed 257 of 281 samples: a sample was coloured
// only when its mid-depth equalled a reading's depth exactly, though its Y value is read with the readings' support (numericSources.sourceAssays). Now the colour is the field of the
// reading nearest the sample's middle among those whose support reaches the sample, the same readings the Y value comes from. SYNTHETIC rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldColouring } from "../src/lib/geochemXYColour.js";
import { sourceAssays } from "../src/lib/numericSources.js";

const NONE = "#b8bec7";
const mk = (rows) => { const layer = { id: "custom_pl", name: "SWIR", rows, unit: "as logged" }; return { ctx: { layers: {}, customLayers: [layer] }, choice: { key: "custom:custom_pl:value", label: "SWIR", symbol: "SWIR", unit: "as logged", field: "value", layerId: "custom_pl" } }; };
const point = (hole_id, depth, value, flag) => ({ hole_id, depth, value, flag });
// readings 5 m apart on H1: flag "yes" at 10, "no" elsewhere; the support is 1 m (less would need closer readings)
const sparse = [0, 5, 10, 15, 20].map((d) => point("H1", d, 1, d === 10 ? "yes" : "no"));

test("a reading inside the sample's interval colours it, whether or not it is at the middle (it was exact-middle only)", () => {
  const { ctx, choice } = mk(sparse);
  const c = fieldColouring(choice, "flag", ctx);
  assert.equal(c.at({ hole_id: "H1", from: 9.6, to: 10.9 }), "yes", "the reading at 10 m is inside 9.6-10.9, the middle is 10.25");
  assert.equal(c.at({ hole_id: "H1", from: 10, to: 11 }), "yes", "on the edge of the interval");
  assert.equal(c.at({ hole_id: "H1", from: 14, to: 16.5 }), "no");
  assert.notEqual(c.colourOf({ hole_id: "H1", from: 9.6, to: 10.9 }), NONE);
});

test("a reading whose support reaches the sample colours it (the Y value was read from it); beyond the support the sample is grey", () => {
  const { ctx, choice } = mk(sparse); // support 1 m: a reading at 10 covers 9.5-10.5
  const c = fieldColouring(choice, "flag", ctx);
  assert.equal(c.at({ hole_id: "H1", from: 10.3, to: 11.3 }), "yes", "the window 9.5-10.5 overlaps 10.3-11.3");
  assert.equal(c.at({ hole_id: "H1", from: 10.8, to: 11.8 }), null, "no reading's window reaches it");
  assert.equal(c.colourOf({ hole_id: "H1", from: 10.8, to: 11.8 }), NONE);
  assert.equal(c.at({ hole_id: "H2", from: 10, to: 11 }), null, "another hole has no readings");
});

test("the nearest reading to the sample's middle wins; dense readings shorten the support, as the value's own read does", () => {
  const dense = [10, 10.3, 10.6, 10.9, 11.2].map((d, i) => point("H1", d, 1, i % 2 ? "b" : "a")); // 0.3 m apart: support 0.3 m, windows +-0.15 m
  const { ctx, choice } = mk(dense);
  const c = fieldColouring(choice, "flag", ctx);
  assert.equal(c.at({ hole_id: "H1", from: 10.5, to: 10.7 }), "a", "middle 10.6: the reading at 10.6 (index 2, 'a')");
  assert.equal(c.at({ hole_id: "H1", from: 10.2, to: 10.4 }), "b", "middle 10.3");
  assert.equal(c.at({ hole_id: "H1", from: 9.5, to: 9.8 }), null, "0.2 m from the first reading: beyond +-0.15 m of support");
  assert.equal(c.at({ hole_id: "H1", from: 11.4, to: 11.6 }), null);
  const tie = mk([point("H1", 10, 1, "up"), point("H1", 11, 1, "down")]);
  assert.equal(fieldColouring(tie.choice, "flag", tie.ctx).at({ hole_id: "H1", from: 10.3, to: 10.7 }), "up", "an exact tie takes the shallower reading");
});

test("a reading logged with from = to, and one with only a depth, are both points; an interval row keeps its own interval and wins", () => {
  const rows = [{ hole_id: "H1", from: 10, to: 10, value: 1, flag: "fromto" }, point("H1", 20, 1, "depthonly"), { hole_id: "H1", from: 30, to: 32, value: 1, flag: "interval" }];
  const { ctx, choice } = mk(rows);
  const c = fieldColouring(choice, "flag", ctx);
  assert.equal(c.at({ hole_id: "H1", from: 9.8, to: 10.9 }), "fromto");
  assert.equal(c.at({ hole_id: "H1", from: 19.7, to: 20.4 }), "depthonly");
  assert.equal(c.at({ hole_id: "H1", from: 30.5, to: 31.5 }), "interval");
  assert.equal(c.at({ hole_id: "H1", from: 33, to: 34 }), null, "an interval row has no support beyond its interval");
});

test("the samples coloured are exactly the ones the Y value is read for: the same readings, with the same support (generated rows)", () => {
  // readings every 0.8 m with a 2-value flag, one hole; 60 samples of 0.4-1.6 m at positions that avoid the exact edges of a window
  const rows = []; for (let i = 0; i < 40; i++) rows.push(point("H1", 3 + i * 0.8, 1 + (i % 3), i % 2 ? "x" : "y"));
  const { ctx, choice } = mk(rows);
  const c = fieldColouring(choice, "flag", ctx);
  const win = sourceAssays(choice, ctx).assays; // windows of the Y value's own read
  let coloured = 0, n = 0;
  for (let k = 0; k < 60; k++) {
    const from = 1 + k * 0.537, to = from + 0.4 + (k % 5) * 0.3, s = { hole_id: "H1", from, to };
    const reads = win.some((a) => a.to > from && a.from < to), got = c.at(s);
    assert.equal(got != null, reads, `sample ${from.toFixed(3)}-${to.toFixed(3)}: the colour exists exactly when a reading's window overlaps it`);
    n++; if (got != null) coloured++;
  }
  assert.ok(coloured > 20 && coloured < n, `a real mix: ${coloured} of ${n} coloured`);
});

test("the review's case in miniature: a point log whose readings sit between the samples' middles colours every sample that has a Y value", () => {
  // samples are 1.5 m intervals from 0; readings every 2 m at 1.0, 3.0, ...: no reading is ever at a sample's middle (0.75, 2.25, ...), the old rule coloured none
  const rows = []; for (let d = 1; d < 40; d += 2) rows.push(point("H1", d, 1, d % 4 === 1 ? "a" : "b"));
  const { ctx, choice } = mk(rows);
  const c = fieldColouring(choice, "flag", ctx);
  const win = sourceAssays(choice, ctx).assays;
  let withY = 0, coloured = 0;
  for (let from = 0; from < 36; from += 1.5) {
    const s = { hole_id: "H1", from, to: from + 1.5 };
    if (win.some((a) => a.to > s.from && a.from < s.to)) { withY++; if (c.at(s) != null) coloured++; }
  }
  assert.ok(withY >= 15);
  assert.equal(coloured, withY, "every sample that has a Y value has a colour");
});
