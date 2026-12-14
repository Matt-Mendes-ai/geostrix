// TASKS.csv #4934 (Codex audit 29, GS-286) — standard RTP took the zero wavenumber's gain 1 / sin^2 I before any guard: on grid G (16 x 16,
// 10 m, values within +-2) inclination 0 gave no finite cell and 0.1 deg gave 15,927-15,947, and at 2 deg the wavenumbers past the guard reached
// +-500. The constant is now dropped (the output keeps a zero mean, as it always had) and the gain is capped at 1 / sin^2 20 deg, so RTP is
// unchanged from 20 deg up and bounded below it. Grid G from the audit; synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { applyGridFilter } from "../src/lib/gridFilters.js";

const values = Float64Array.from({ length: 256 }, (_, i) => Math.sin(i * 0.4) + Math.cos(i * 0.32));
const G = { nx: 16, ny: 16, dx: 10, dy: 10, values };
const rtp = (I, D = 0) => applyGridFilter(G, "rtp", { inclination: I, declination: D }).values;
const maxAbs = (v) => v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;

test("zero, near-zero and low inclinations of both signs: every cell finite and bounded", () => {
  const capGain = 1 / Math.sin((20 * Math.PI) / 180) ** 2;
  for (const I of [0, 0.1, -0.1, 1, 2, -2, 5, 10, -15, 19.9]) {
    const v = rtp(I);
    assert.equal(v.filter(Number.isFinite).length, 256, `I ${I}`);
    assert.ok(maxAbs(v) < 4 * capGain, `I ${I}: ${maxAbs(v)}`); // input within +-2; before: Infinity, 15,947, 584
    assert.ok(Math.abs(mean(v)) < 1e-9, `I ${I}: mean ${mean(v)}`);
  }
});

test("the polar identity (the control): at 90 deg the grid comes back less its mean", () => {
  const v = rtp(90), m = mean(values);
  assert.ok(v.every((x, k) => Math.abs(x - (values[k] - m)) < 1e-9));
});

test("from 20 deg up the cap never acts: RTP is the low-latitude RTP with Ia = I, at either sign", () => {
  for (const I of [20, 60, -45]) {
    const a = rtp(I, 20), b = applyGridFilter(G, "rtpa", { inclination: I, declination: 20, amplitudeInclination: I }).values;
    assert.ok(a.every((x, k) => Number.isFinite(x) && Math.abs(x - b[k]) < 1e-9), `I ${I}`);
  }
});
