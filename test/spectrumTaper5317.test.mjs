// TASKS.csv #5317 — power spectrum depths came from the filters' mirrored grid, whose sharp edges add a slow tail that read as a shallow source layer
// that is not there; and the matched filter's two weights summed to 1.41 at the crossover, so its two grids did not add back to the input.
// SYNTHETIC fields: random poles spread well past the grid, so nothing repeats.
import test from "node:test";
import assert from "node:assert/strict";
import { radialSpectrum, fitSpectrumDepths, matchedFilter, gridSmallForDepth } from "../src/lib/gridFilters.js";

const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const field = (N, d, n, depth, seed) => {
  const r = rng(seed), v = new Float64Array(N * N), S = Array.from({ length: n }, () => [(-0.5 + 2 * r()) * N * d, (-0.5 + 2 * r()) * N * d, r() - 0.5]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (const [a, b, q] of S) { const u = i * d - a, w = j * d - b, t = u * u + w * w + depth * depth; s += q * depth / (t * Math.sqrt(t)); } v[j * N + i] = s; }
  const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
  for (let k = 0; k < v.length; k++) v[k] = 100 * (v[k] - m) / sd + 0.1 * Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); // 0.1 % noise
  return v;
};

test("#5317 one source depth reports one layer at about that depth, on a field that does not repeat", () => {
  const N = 192, d = 25;
  for (const h of [200, 400]) for (const seed of [3, 4, 5]) {
    const fit = fitSpectrumDepths(radialSpectrum({ nx: N, ny: N, dx: d, dy: d, values: field(N, d, 250, h, seed) }));
    assert.equal(fit.shallow, null, `${h} m seed ${seed}: an invented shallow layer at ${fit.shallow?.h.toFixed(0)} m`);
    assert.ok(Math.abs(fit.deep.h - h) / h < 0.12, `${h} m seed ${seed}: deep ${fit.deep.h.toFixed(0)}`);
  }
});

test("#5317 the matched filter's deep and shallow grids add back to the input", () => {
  const N = 128, d = 25, A = field(N, d, 120, 400, 7), B = field(N, d, 500, 50, 8);
  const values = A.map((x, i) => x + 0.6 * B[i]), grid = { nx: N, ny: N, dx: d, dy: d, values };
  const m = matchedFilter(grid, { deep: { h: 400, c: 12 }, shallow: { h: 50, c: 4 } });
  let worst = 0;
  for (let k = 0; k < values.length; k++) worst = Math.max(worst, Math.abs(m.deep[k] + m.shallow[k] - values[k]));
  assert.ok(worst < 1e-6, `deep + shallow differs from the input by up to ${worst}`);
});

test("#5317 a grid under ten depths across is flagged (the deep figure reads low there)", () => {
  assert.equal(gridSmallForDepth(3200, 340), true);
  assert.equal(gridSmallForDepth(6400, 390), false);
  assert.equal(gridSmallForDepth(6400, undefined), false);
  const N = 128, d = 25, fit = fitSpectrumDepths(radialSpectrum({ nx: N, ny: N, dx: d, dy: d, values: field(N, d, 250, 800, 3) }));
  assert.ok(fit.deep.h < 0.9 * 800 && gridSmallForDepth(N * d, fit.deep.h), `800 m on a ${N * d} m grid: ${fit.deep.h.toFixed(0)}`);
});
