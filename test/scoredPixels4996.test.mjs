// TASKS.csv #4996 (audit 32, GS-343) — the hyperspectral match counted the pixels it ACCEPTED as valid, not those it scored: a ten-band zero
// spectrum and a 1..10 one against an all-ones reference gave one NaN and one angle, and the message said two valid pixels; an RX or
// matched-filter run with one usable pixel (no background) said one valid pixel and returned no score at all, imported as a blank map.
// matchMap now returns `scored` (finite results) beside `valid`; the tab reports the scored count and refuses a map with none. Made-up spectra.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { matchMap } from "../src/lib/spectralMatch.js";

const bands = (pixels) => Array.from({ length: pixels[0].length }, (_, b) => Float32Array.from(pixels.map((p) => p[b])));
const ones = new Array(10).fill(1), ramp = Array.from({ length: 10 }, (_, i) => i + 1), zero = new Array(10).fill(0);

test("a zero spectrum is accepted but not scored", () => {
  const r = matchMap(bands([zero, ramp]), "sam", ones);
  assert.equal(r.valid, 2);
  assert.equal(r.scored, 1);
  assert.ok(Number.isNaN(r.map[0]) && Number.isFinite(r.map[1]));
});

test("RX and the matched filter with one usable pixel score nothing", () => {
  for (const kind of ["rx", "mf"]) {
    const r = matchMap(bands([ramp, ramp.map(() => NaN)]), kind, kind === "mf" ? ones : null);
    assert.equal(r.valid, 1, kind);
    assert.equal(r.scored, 0, kind);
  }
});

test("a normal run scores every accepted pixel", () => {
  const px = Array.from({ length: 30 }, (_, i) => ramp.map((v, k) => v + ((i * 3 + k) % 7)));
  for (const kind of ["sam", "mf", "rx"]) { const r = matchMap(bands(px), kind, ones); assert.equal(r.scored, 30, kind); }
});

test("the tab reports the scored pixels and refuses a map with none", () => {
  const s = fs.readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8");
  assert.match(s, /valid: \(stats\?\.scored \?\? 0\)\.toLocaleString\(\)/);
  assert.match(s, /if \(!stats\?\.scored\) throw new Error\(/);
});
