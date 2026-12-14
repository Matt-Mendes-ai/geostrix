// TASKS.csv #4922 (audit 28, GS-274) — the Correlation CSV says whether below-detection values were left out of the pairs ('Detected
// pairs only'): X = [0.5, 1, 2] (0.5 flagged) against Y = [100, 1, 2] is Spearman -0.5 with it and 1 without, and the n alone cannot
// tell why rows went. Surface and drillhole headers, the option on and off. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { correlationCsvBasis, correlationMatrix } from "../src/lib/correlation.js";

test("the coefficient the header has to explain: dropping the flagged value changes Spearman", () => {
  assert.equal(correlationMatrix({ X: [0.5, 1, 2], Y: [100, 1, 2] }, ["X", "Y"], "spearman").X.Y.r, -0.5);
  assert.equal(correlationMatrix({ X: [null, 1, 2], Y: [100, 1, 2] }, ["X", "Y"], "spearman").X.Y.r, 1);
});

test("both headers state the below-detection policy, and it changes with the option", () => {
  const surface = { surface: true, methodLabel: "Spearman rank", samples: 3 };
  const holes = { surface: false, methodLabel: "Spearman rank", includeQAQC: false, qaqcCount: 2, intervals: 3 };
  for (const base of [surface, holes]) {
    const off = correlationCsvBasis({ ...base, detectedOnly: false }), on = correlationCsvBasis({ ...base, detectedOnly: true });
    assert.match(off, /^# Spearman rank; pairwise deletion; /);
    assert.match(off, /below-detection values kept in the pairs/);
    assert.match(on, /below-detection values left out of every pair \(detected pairs only\)/);
    assert.notEqual(on, off);
  }
});

test("the rest of each header is as before", () => {
  assert.equal(correlationCsvBasis({ surface: true, methodLabel: "M", samples: 12, detectedOnly: false }),
    "# M; pairwise deletion; 12 surface samples with a result (QC split off at import); below-detection values kept in the pairs.");
  assert.equal(correlationCsvBasis({ surface: false, methodLabel: "M", includeQAQC: true, qaqcCount: 4, intervals: 40, detectedOnly: true }),
    "# M; pairwise deletion; QAQC inserts INCLUDED; 40 intervals, not length-weighted; below-detection values left out of every pair (detected pairs only).");
  assert.match(correlationCsvBasis({ surface: false, methodLabel: "M", includeQAQC: false, qaqcCount: 4, intervals: 40, detectedOnly: false }), /QAQC inserts excluded \(4 rows\)/);
});

test("the panel's export uses it with the option", () => {
  const src = fs.readFileSync(new URL("../src/components/CorrelationMatrix.jsx", import.meta.url), "utf8");
  assert.match(src, /correlationCsvBasis\(\{[^}]*detectedOnly[^}]*\}\)/);
});
