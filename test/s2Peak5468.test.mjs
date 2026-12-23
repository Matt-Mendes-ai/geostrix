// TASKS.csv #5468 — a peak only where the curve opens downward and its vertex lies within 560-865 nm; anything else is "No peak",
// with no wavelength. Synthetic spectra.
import test from "node:test";
import assert from "node:assert/strict";
import { parabolaPeak, ironMinerals, classPicture, productOutputs, FE_CLASSES, NO_PEAK, NO_CLASS } from "../src/lib/s2Products.js";

const up = (v) => (x) => 0.2 + 1e-6 * (x - v) ** 2, down = (v) => (x) => 0.3 - 1e-6 * (x - v) ** 2;
const at = (f) => [f(560), f(740), f(865)];

test("#5468 a trough is not a peak, at any of the class wavelengths", () => {
  for (const v of [735, 780, 850]) assert.ok(Number.isNaN(parabolaPeak(...at(up(v)))), `trough at ${v}`);
});

test("#5468 a vertex outside 560-865 nm is not measured; the ends themselves are", () => {
  for (const v of [450, 559, 866, 1200]) assert.ok(Number.isNaN(parabolaPeak(...at(down(v)))), `vertex at ${v}`);
  for (const v of [561, 864]) assert.ok(Math.abs(parabolaPeak(...at(down(v))) - v) < 0.01);
});

// the middle band against the line from B3 to B8A: 1 DN (0.0001) is what rounding three stored values can do
test("#5468 a fit that rounding could make is not a peak", () => {
  const a = 0.2, c = 0.21, line = a + ((c - a) * 180) / 305;
  assert.ok(Number.isNaN(parabolaPeak(a, Math.fround(line + 0.0001), c)), "1 DN above the line");
  const flat = 0.2;
  assert.ok(Number.isNaN(parabolaPeak(flat, flat + 0.0001, flat)));
  assert.ok(Math.abs(parabolaPeak(flat, flat + 0.0002, flat) - 712.5) < 0.1, "2 DN is a peak");
});

test("#5468 no peak is its own class, apart from masked and from a missing band; user limits cannot colour it", () => {
  // pixels: goethite, trough at 780, vertex at 900, masked (vegetation) trough, missing B6
  const specs = [down(780), up(780), down(900), up(780), down(780)];
  const col = (x) => Float32Array.from(specs, (f) => f(x));
  const b = { B3: col(560), B6: col(740), B8A: col(865), B4: Float32Array.from([0.2, 0.2, 0.2, 0.05, 0.2]), B8: Float32Array.from([0.25, 0.25, 0.25, 0.5, 0.25]) };
  b.B6[4] = NaN;
  for (const i of [0, 1, 2]) { b.B8[i] = b.B4[i] * 1.2; }
  const limits = { ndvi: [0, 0.3], ndwiMax: 0.5, peak: { goethite: [775, 785], jarosite: [730, 740], hematite: [500, 950] }, ratio: {} };
  const r = ironMinerals(b, { method: "peak", limits });
  assert.equal(r.classes[0], 1);
  assert.deepEqual([...r.classes].slice(1), [NO_PEAK.code, NO_PEAK.code, NO_CLASS, NO_CLASS]);
  assert.ok(Number.isNaN(r.values[1]) && Number.isNaN(r.values[2]));
  assert.deepEqual([r.noPeak, r.masked, r.invalid], [2, 1, 1]);
});

test("#5468 the class map and its legend show No peak for the peak product only", () => {
  const p = classPicture(Uint8Array.from([NO_PEAK.code, NO_CLASS]));
  assert.deepEqual([p[0][0], p[1][0], p[2][0], p[3][0], p[3][1]], [...NO_PEAK.color, 255, 0]);
  const legend = (femin) => productOutputs({ femin }, {}).find((o) => o.legend).legend.units.map((u) => u.name);
  assert.deepEqual(legend("peak"), [...FE_CLASSES.map((c) => c.name), "No peak"]);
  assert.deepEqual(legend("ratio"), FE_CLASSES.map((c) => c.name));
});
