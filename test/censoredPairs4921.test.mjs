// TASKS.csv #4921 (audit 28, GS-273) — the Correlation table's 'pairs with a value below detection' is counted among the pairs the
// method uses: log10 Pearson leaves out a pair with a value of 0 or below, so those are not counted either, and the count never exceeds
// the cell's n. The count is cached per method. Synthetic columns.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { correlationMatrix, belowDetectionRows, belowDetectionPairs } from "../src/lib/correlation.js";

const A = [0.5, 0.5, 0.5, 2, 3], B = [0, 0, 0, 1, 2];
const la = Uint8Array.from([1, 1, 1, 0, 0]), lb = new Uint8Array(5);
const flagged = (method) => belowDetectionPairs(A, B, la, belowDetectionRows(la), belowDetectionRows(lb), method);

test("on log values a pair holding a 0 is not a pair, so it is not a below-detection pair", () => {
  const n = correlationMatrix({ A, B }, ["A", "B"], "log").A.B.n;
  assert.equal(n, 2);
  assert.equal(flagged("log"), 0);
});

test("Spearman and raw Pearson keep the zero pairs, and count them", () => {
  for (const method of ["spearman", "pearson"]) {
    assert.equal(correlationMatrix({ A, B }, ["A", "B"], method).A.B.n, 5);
    assert.equal(flagged(method), 3);
  }
});

test("the flagged count never exceeds n, whichever the method", () => {
  const X = [0.5, -1, 0, 4, 2, 0.25, null, 7], Y = [3, 2, 0.5, 0, null, 0.1, 5, 1];
  const lx = Uint8Array.from([1, 0, 1, 0, 0, 1, 0, 0]), ly = Uint8Array.from([0, 0, 1, 1, 0, 1, 1, 0]);
  for (const method of ["log", "spearman", "pearson"]) {
    const n = correlationMatrix({ X, Y }, ["X", "Y"], method).X.Y.n;
    const k = belowDetectionPairs(X, Y, lx, belowDetectionRows(lx), belowDetectionRows(ly), method);
    assert.ok(k <= n, `${method}: ${k} flagged of ${n}`);
  }
});

test("the panel counts with the method and caches the count per method", () => {
  const src = fs.readFileSync(new URL("../src/components/CorrelationMatrix.jsx", import.meta.url), "utf8");
  assert.match(src, /belowDetectionPairs\(caches\.cols\[a\], caches\.cols\[b\], caches\.lt\[a\], ltRows\(a\), ltRows\(b\), method\)/);
  assert.match(src, /`ltpair\|\$\{method\}\|/);
});
