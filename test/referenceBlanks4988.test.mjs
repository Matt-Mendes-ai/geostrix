// TASKS.csv #4988 (audit 32, GS-335) — a pasted reference spectrum read a blank reflectance as 0: rows 2100,0.4 / 2200, / 2300,0.4 gave three
// pairs, and resampling at 2,150, 2,200 and 2,250 nm made 0.2, 0 and 0.2 (a false absorption feature) with 100 % coverage. Both fields are
// checked before they are numbers; a row with a wavelength and no reflectance is a gap, which no band is interpolated across, and the
// coverage counts the bands the gap leaves out. A real 0 stays 0. Made-up spectra.
import test from "node:test";
import assert from "node:assert/strict";
import { parseSpectrum, resampleSpectrum } from "../src/lib/spectralMatch.js";

const nanToGap = (a) => Array.from(a, (v) => (Number.isNaN(v) ? "gap" : +v.toFixed(6)));

test("a blank reflectance is a gap, not 0, and no band is drawn across it", () => {
  const r = parseSpectrum("2100,0.4\n2200,\n2300,0.4\n2400,0.5");
  assert.deepEqual(r.wl, [2100, 2200, 2300, 2400]);
  assert.ok(Number.isNaN(r.value[1]));
  const s = resampleSpectrum(r, [2150, 2200, 2250, 2350]);
  assert.deepEqual(nanToGap(s.value), ["gap", "gap", "gap", 0.45]);
  assert.equal(s.covered, 0.25);
});

test("a true 0 reflectance is kept", () => {
  const r = parseSpectrum("2100 0.4\n2200 0\n2300 0.4");
  assert.deepEqual(r.value, [0.4, 0, 0.4]);
  assert.deepEqual(nanToGap(resampleSpectrum(r, [2150, 2200]).value), [0.2, 0]);
});

test("leading and trailing blanks, incomplete rows, text and a header line", () => {
  const r = parseSpectrum("Wavelength,Reflectance\n2000,\n2100,0.3\n2150;n/a\n2200,0.2\n2300,0.25\n2400");
  assert.deepEqual(r.wl, [2000, 2100, 2150, 2200, 2300, 2400]);
  assert.deepEqual(nanToGap(r.value), ["gap", 0.3, "gap", 0.2, 0.25, "gap"]);
  const s = resampleSpectrum(r, [2050, 2100, 2125, 2250, 2350]);
  assert.deepEqual(nanToGap(s.value), ["gap", 0.3, "gap", 0.225, "gap"]);
  assert.equal(s.covered, 0.4);
});

test("fewer than three measured pairs is still no spectrum", () => {
  assert.equal(parseSpectrum("2100,0.4\n2200,\n2300,0.4"), null);
  assert.equal(parseSpectrum("2100,\n2200,\n2300,"), null);
});

test("micrometres still become nanometres, gaps included", () => {
  const r = parseSpectrum("2.1,0.4\n2.2,\n2.3,0.4\n2.4,0.5");
  assert.deepEqual(r.wl.map((w) => Math.round(w)), [2100, 2200, 2300, 2400]);
});
