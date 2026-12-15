// TASKS.csv #4828 — principal components of the eight core Sentinel-2 bands (Grant Boxer's Sent2_Processing_Plugin v1.23.0: covariance PCA).
// A synthetic scene built from two known directions, so the components, their shares and the scores are known by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { pcaFit, pcaScores, pcaCsvRows, productOutputs, PCA_BANDS } from "../src/lib/s2Products.js";
import { INDEX_PRESETS, SENSORS } from "../src/lib/spectralIndices.js";

const near = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
// pixel i = 0.3 + a_i d1 + b_i d2, a = +-0.02 and b = +-0.01 uncorrelated; d1 = the first four bands / 2, d2 = the last four / 2
const n = 100;
const a = (i) => (i % 2 ? -0.02 : 0.02), b = (i) => (i % 4 < 2 ? 0.01 : -0.01);
const scene = () => Array.from({ length: 8 }, (_, k) => Float32Array.from({ length: n }, (_, i) => 0.3 + (k < 4 ? a(i) : b(i)) / 2));

test("#4828 the two directions come back as PC1 and PC2, 80 % and 20 %", () => {
  const fit = pcaFit(scene());
  near(fit.eigenvalues[0], (4e-4 * n) / (n - 1), 1e-7); near(fit.eigenvalues[1], (1e-4 * n) / (n - 1), 1e-7); near(fit.eigenvalues[2], 0, 1e-9);
  near(fit.percent[0], 80, 0.01); near(fit.percent[1], 20, 0.01); near(fit.cumulative[1], 100, 0.01);
  fit.loadings[0].forEach((x, k) => near(x, k < 4 ? 0.5 : 0));
  fit.loadings[1].forEach((x, k) => near(x, k < 4 ? 0 : 0.5));
});

test("#4828 the scores are the pixel's place along each component; a pixel without a band has none", () => {
  const bands = scene(), fit = pcaFit(bands);
  bands[2][5] = NaN;
  const [pc1, pc2] = pcaScores(bands, fit, 2);
  near(pc1[0], 0.02); near(pc2[0], 0.01); near(pc1[1], -0.02); near(pc2[2], -0.01);
  assert.ok(Number.isNaN(pc1[5]) && Number.isNaN(pc2[5]));
});

test("#4828 too few usable pixels is refused; the table lists every component", () => {
  assert.throws(() => pcaFit(scene().map((c) => c.slice(0, 40))), /pixels/);
  const rows = pcaCsvRows(pcaFit(scene()));
  assert.equal(rows.length, 9);
  assert.deepEqual(rows[0].slice(0, 5), ["component", "eigenvalue", "variance %", "cumulative %", "B2"]);
  assert.equal(rows[1][0], "PC1"); near(Number(rows[1][2]), 80, 0.01);
});

test("#4828 the preset makes the chosen number of components from one fit", () => {
  const p = INDEX_PRESETS.find((x) => x.pca);
  assert.deepEqual(p.uses, PCA_BANDS);
  for (const r of p.uses) assert.ok(SENSORS.sentinel2.roles.includes(r), r);
  const outs = productOutputs(p, { components: 3 });
  assert.deepEqual(outs.map((o) => o.suffix), ["PC1", "PC2", "PC3"]);
  const bands = Object.fromEntries(PCA_BANDS.map((r, k) => [r, scene()[k]]));
  const pc2 = outs[1].make(bands);
  near(pc2[0], 0.01);
  near(outs[1].meta().pca.percent[0], 80, 0.01);
  assert.equal(productOutputs(p, { components: 99 }).length, 8);
  assert.equal(productOutputs(p, {}).length, 4);
});
