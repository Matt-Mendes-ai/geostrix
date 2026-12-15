// TASKS.csv #5155 (Codex audit 40, GS-492) — Grade statistics offers numeric interval layers (density) in its element list, but the CSV stamp
// still said 'drillhole assays', counted the assay QA/QC exclusions and printed the lab reading rules for a layer-only analysis. The stamp's
// source lines (gradeStatsSourceLines) now name the layer, field, unit, valid range and despike for a layer, and keep the QA/QC count and the
// lab rules for the assay path only. Synthetic settings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gradeStatsSourceLines } from "../src/lib/analysisExports.js";
import { ASSAY_READING_RULES } from "../src/lib/provenance.js";

const all = (o) => [...o.element, ...o.samples].join("\n");

test("lab assays: the source, the QA/QC exclusions and the lab reading rules, as before", () => {
  const lab = gradeStatsSourceLines({ source: "assays", element: "Au (g/t)", domains: "none (all samples)", includeQAQC: false, qaqcExcluded: 4 });
  assert.deepEqual(lab.element, ["Element: Au (g/t) | source: drillhole assays | domains: none (all samples)"]);
  assert.equal(lab.samples[0], "QAQC inserts: excluded (4 rows)");
  assert.ok(lab.samples.includes(ASSAY_READING_RULES));
});

test("a density layer: its layer, field, unit, range and despike; no QA/QC or lab rules", () => {
  const log = { layer: "Density", field: "value", validRange: [1.5, 5], outOfRange: 3, despikeM: 0.5, pointRows: 0 };
  const d = all(gradeStatsSourceLines({ source: "assays", element: "Density (g/cm3)", domains: "Lithology", log }));
  assert.match(d, /source: numeric layer 'Density', field value \| domains: Lithology/);
  assert.match(d, /Element: Density \(g\/cm3\)/);
  assert.match(d, /valid range 1\.5 to 5, 3 readings outside it left out; despiked over 0\.5 m/);
  assert.doesNotMatch(d, /QAQC|drillhole assays|Assay reading/);
  const plain = all(gradeStatsSourceLines({ source: "assays", element: "Density (g/cm3)", domains: "none (all samples)", log: { layer: "Density", field: "value" } }));
  assert.match(plain, /no valid range set; not despiked/);
});

test("surface samples: unchanged", () => {
  const s = gradeStatsSourceLines({ source: "surface", element: "Cu (ppm)", domains: "Medium" });
  assert.deepEqual(s, { element: ["Element: Cu (ppm) | source: surface samples (one sample = weight 1) | domains: Medium"], samples: [] });
});

test("Grade statistics stamps through the helper", () => {
  const g = readFileSync(new URL("../src/components/GradeStatistics.jsx", import.meta.url), "utf8");
  assert.match(g, /gradeStatsSourceLines\(\{ source, element: `\$\{symLabel\} \(\$\{unit\}\)`, domains: /);
  assert.match(g, /log: logData \?/);
});
