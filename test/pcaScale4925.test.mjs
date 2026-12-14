// TASKS.csv #4925 (audit 28, GS-277) — the Jacobi eigen-solver stopped on an absolute test (off-diagonal sum of squares below 1e-22), so a
// covariance matrix with tiny entries was never rotated: Cu = exp(t), Zn = exp(-t), t = ±1e-6 lie on one line in clr space, yet PCA
// gave 50 % / 50 %. The test is relative to the matrix's own size: rank one at every scale, eigenpairs with small residuals, and a zero
// matrix still finishes. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { pca, symmetricEigen, clrMatrix } from "../src/lib/geochemDomains.js";

const line = (amp) => [-amp, 0, amp, -amp, 0, amp];

test("Cu = exp(t), Zn = exp(-t) is rank one at every scale", () => {
  for (const amp of [1e-6, 1e-4, 1e-3, 1, 3]) {
    const samples = line(amp).map((t) => ({ values: { Cu: Math.exp(t), Zn: Math.exp(-t) } }));
    const { rows } = clrMatrix(samples, ["Cu", "Zn"], { Cu: "ppm", Zn: "ppm" });
    const e = pca(rows).explained;
    assert.ok(Math.abs(e[0] - 100) < 1e-6 && Math.abs(e[1]) < 1e-6, `amplitude ${amp}: ${e.map((v) => v.toFixed(3)).join(" / ")}`);
  }
});

test("the eigenpairs of a tiny and of an ordinary matrix have small residuals", () => {
  for (const s of [1e-14, 1e-8, 1, 1e6]) {
    const A = [[2, 1, 0.5], [1, 3, 0.2], [0.5, 0.2, 1]].map((r) => r.map((v) => v * s));
    const { values, vectors } = symmetricEigen(A);
    const norm = Math.sqrt(A.flat().reduce((a, v) => a + v * v, 0));
    values.forEach((lam, k) => {
      const v = vectors[k], res = A.map((row, i) => row.reduce((a, x, j) => a + x * v[j], 0) - lam * v[i]);
      assert.ok(Math.hypot(...res) <= 1e-10 * norm, `scale ${s}, pair ${k}: residual ${Math.hypot(...res)}`);
    });
  }
});

test("a zero matrix finishes, with zero eigenvalues", () => {
  const { values, vectors } = symmetricEigen([[0, 0], [0, 0]]);
  assert.deepEqual(values, [0, 0]);
  assert.equal(vectors.length, 2);
});
