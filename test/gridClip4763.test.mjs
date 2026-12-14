// TASKS.csv #4763 — a rotated Layout grid lost a whole diagonal line: the frame clipper kept the first and last corner hits it found,
// and at 45° / 135° a line through two opposite corners met each corner twice, so 'first and last' could be the same corner (a
// zero-length line). The clipper is now clipLineToFrame in lib/layoutGeometry.js: hits are deduplicated within a tolerance and the
// farthest distinct pair is kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clipLineToFrame } from "../src/lib/layoutGeometry.js";

const len = (s) => (s ? Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) : 0);
// the grid's easting / northing lines through the frame centre at camera azimuth `az` (UtmGridOverlay's line equations)
const centreLines = (az, W, H, c = 0) => {
  const beta = (-az * Math.PI) / 180, cb = Math.cos(beta), sb = Math.sin(beta);
  return { e: clipLineToFrame(cb, -sb, c, W, H), n: clipLineToFrame(-sb, -cb, c, W, H) };
};

test("both diagonals of a square frame keep their full length", () => {
  const diag = Math.hypot(400, 400);
  for (const az of [45, 135, 225, 315, -45]) {
    const { e, n } = centreLines(az, 400, 400);
    assert.ok(Math.abs(len(e) - diag) < 1e-6, `easting line at ${az}°: ${len(e)}`);
    assert.ok(Math.abs(len(n) - diag) < 1e-6, `northing line at ${az}°: ${len(n)}`);
  }
});

test("an unrotated frame and a non-square frame clip to the frame edges", () => {
  const { e, n } = centreLines(0, 400, 400);
  assert.equal(len(e), 400);
  assert.equal(len(n), 400);
  // 600 x 200 at 45°: a centre line runs corner-free from the top edge to the bottom edge, 200·√2 long
  const r = centreLines(45, 600, 200);
  assert.ok(Math.abs(len(r.e) - 200 * Math.SQRT2) < 1e-6);
  assert.ok(Math.abs(len(r.n) - 200 * Math.SQRT2) < 1e-6);
  // at 45° the northing line through that frame's bottom-right corner (300, 100) runs from it to the top edge at (100, -100);
  // the easting line through the same corner only touches it
  const beta = (-45 * Math.PI) / 180, cb = Math.cos(beta), sb = Math.sin(beta);
  const s = clipLineToFrame(-sb, -cb, -sb * 300 - cb * 100, 600, 200);
  assert.ok(Math.abs(len(s) - 200 * Math.SQRT2) < 1e-6, `${len(s)}`);
  assert.equal(clipLineToFrame(cb, -sb, cb * 300 - sb * 100, 600, 200), null);
});

test("a line touching only a corner, or missing the frame, gives no segment; a near-corner line keeps its short piece", () => {
  const nx = Math.SQRT1_2, ny = Math.SQRT1_2; // u + v = c·√2
  assert.equal(clipLineToFrame(nx, ny, 200 * Math.SQRT2, 400, 400), null); // through the corner (200, 200) only
  assert.equal(clipLineToFrame(nx, ny, 300, 400, 400), null); // outside
  const near = clipLineToFrame(nx, ny, 200 * Math.SQRT2 - 0.01, 400, 400); // a hair inside that corner
  assert.ok(near && len(near) > 0 && len(near) < 0.05, `${len(near)}`);
  for (const p of near) for (const q of p) assert.ok(Math.abs(q) <= 200 + 1e-6);
});

test("UtmGridOverlay draws its lines with clipLineToFrame (the inline first/last clipper is gone)", () => {
  const src = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  const i = src.indexOf("function UtmGridOverlay"), body = src.slice(i, src.indexOf("\nfunction ", i + 10));
  assert.ok(i > 0);
  assert.match(body, /clipLineToFrame\(/);
  assert.doesNotMatch(body, /pts\[0\], pts\[pts\.length - 1\]/);
});
