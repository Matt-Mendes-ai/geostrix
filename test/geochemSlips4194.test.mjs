// TASKS.csv #4194 (the #4143 Kendal review's small slips in Geochem): the ones fixed here — (1) Best intercepts' Including cut-off and top cut survived a change of unit ('Including (>= 7000000 ppm)' for S),
// (2) a typed cut-off above the new element's maximum was "kept" ('Cut-off 300 kept from Cu' for W, whose maximum is 120), (4) the Grade stats plot labelled 'P99 1250' beside 'P99 = 1245 ppm', (9) the Correlation
// header counted '199 surface samples' for a matrix of 194 that have a result. SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cutoffOnElementChange } from "../src/lib/interceptCutoff.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("(2) a typed cut-off is kept between elements of one unit only while a sample of the new element reaches it", () => {
  const base = { cutoff: 300, typed: true, fromUnit: "ppm", toUnit: "ppm", kept: null, suggestion: 40 };
  assert.deepEqual(cutoffOnElementChange({ ...base, max: 5000 }), { cutoff: 300, suggested: false, note: { kind: "kept", value: 300 } }, "reachable: kept, as before");
  assert.deepEqual(cutoffOnElementChange({ ...base, max: 120 }), { cutoff: 40, suggested: true, note: { kind: "reset", value: 40 } }, "W tops at 120: 300 reaches nothing, so the suggestion");
  assert.deepEqual(cutoffOnElementChange(base), { cutoff: 300, suggested: false, note: { kind: "kept", value: 300 } }, "no maximum known: kept");
  assert.equal(cutoffOnElementChange({ ...base, max: 300 }).cutoff, 300, "a maximum equal to the cut-off still reaches it");
  assert.equal(cutoffOnElementChange({ ...base, max: 120, kept: 80 }).cutoff, 80, "a cut-off the user last used for that element is restored as before");
  assert.equal(cutoffOnElementChange({ ...base, toUnit: "%", suggestion: 0.4, max: 9 }).cutoff, 0.4, "another unit: the suggestion, as before");
});

test("(1)(2)(4)(9) wired", () => {
  const b = read("../src/components/BestIntercepts.jsx");
  assert.match(b, /suggestion: suggestCutoff\(sym\), max: maxOf\(sym\) \}\);/);
  assert.match(b, /if \(\(elementUnits\[symbol\] \|\| "ppm"\) !== \(elementUnits\[sym\] \|\| "ppm"\)\) \{ setIncludeCutoff\(""\); setTopCut\(""\); setMinGradeLen\(0\); \/\* #5139 \*\/ \}/);
  const g = read("../src/components/GradeStatistics.jsx");
  assert.match(g, /\{`\$\{name\} \$\{capText\(v\)\}`\}/, "the plot's line labels read like the text: four figures");
  assert.match(g, /P97\.5 = \{a\}, P99 = \{b\} \{unit\}", \{ a: capText\(prob\.p975\), b: capText\(prob\.p99\)/);
  const c = read("../src/components/CorrelationMatrix.jsx");
  assert.match(c, /const surfaceWithResults = useMemo\(\(\) => \(surface \? assays\.filter\(\(a\) => symbols\.some\(\(s\) => a\.values\?\.\[s\] != null\)\)\.length : assays\.length\)/);
  assert.match(c, /chip\(tr\("Surface samples"\), fmtNum\(surfaceWithResults\)\)/); assert.match(c, /\$\{surfaceWithResults\} surface samples with a result|correlationCsvBasis\(\{[^}]*samples: surfaceWithResults/); // #4922 — the header line moved to lib/correlation.js
});
