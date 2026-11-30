// TASKS.csv #1574 (review #1497, Lawyers) — the alteration halo can be built from a categorical custom layer (the Silicification
// log) and only from the intervals at or above a logged intensity; the dropdown says Code, not Assemblage
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { numericLayerFields } from "../src/lib/evidenceSources.js";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files

test("the numeric fields a custom log offers as an intensity floor", () => {
  const rows = [
    { hole_id: "A", from: 0, to: 2, value: "Pv", intensity: 2, description: "x" },
    { hole_id: "A", from: 2, to: 4, value: "Pchy", intensity: 1 },
    { hole_id: "B", from: 0, to: 3, value: "Pv", intensity: 3 },
    { hole_id: "B", from: 3, to: 5, value: "Vn", intensity: 1 },
  ];
  const fields = numericLayerFields(rows, { min: 3 }).filter((f) => f !== "from" && f !== "to");
  assert.ok(fields.includes("intensity"), fields.join());
  assert.ok(!fields.includes("value") && !fields.includes("description"), fields.join());
});

test("the run takes a source layer and an intensity floor; the pane offers the layer, the code and the floor", () => {
  const r = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(r, /const runAlterationModel = \(target, bodyOpts = \{\}, source = null\) => \{/);
  assert.match(r, /const customSrc = !isCode && source\?\.layer\?\.startsWith\("custom:"\) \? \(customLayers \|\| \[\]\)\.find\(\(c\) => String\(c\.id\) === source\.layer\.slice\(7\)\) \|\| null : pointSrc;/); // #4210: a point log ('points:<id>') is a custom source too
  assert.match(r, /String\(r\.value\) === String\(altValue\) && \(!minField \|\| \(minField\.vocab \? \(intensityRank\(r\[minField\.field\]\) \?\? -1\) : Number\(r\[minField\.field\]\)\) >= minField\.min\)/); // letters ranked since #2230
  assert.match(r, /const srcRows = customSrc \? \(modelArea === "checked" \? restrictRowsToHoles\(customSrc\.rows \|\| \[\], visibleHoles\) .*: customSrc\.rows\) : null;/ /* #2535: the Model area */);
  assert.match(r, /const altRows = \(\(pointSrc \? .*pointFlagIntervals\(srcRows, altValue, pointMin\) .*: customSrc \? srcRows : layers\[sourceKey\]\) \|\| \[\]\)/); // #4210: the rows read once, a point log turned into intervals
  assert.match(r, /const label = `\$\{head\}: \$\{altValue\}\$\{minField \? ` \(\$\{minField\.field\} ≥ \$\{minField\.vocab \? \(minField\.label \|\| minField\.min\) : minField\.min\}\)` : pointSrc \? ` \(≥ \$\{pointMin\}\)` : ""\}/ /* #4210: a point log's floor */); // vein: #2050; the letter: #2230
  const p = modellingPanesSource();
  assert.match(p, /<select aria-label=\{tr\("Code"\)\} value=\{alterationTarget\}/);
  assert.doesNotMatch(p, /aria-label=\{tr\("Assemblage"\)\}/);
  assert.match(p, /aria-label=\{tr\("Alteration layer"\)\}/);
  assert.match(p, /aria-label=\{tr\("Intensity field"\)\}/);
  assert.match(p, /runAlterationModel\(alterationTarget, \{[^}]*\}( \/\* #2380 \*\/)?, altPoint \? \{ layer: altSource\.layer, min: altPoint\.min \} \/\* #4210 \*\/ : altSource\.layer === "alt" && !altSource\.field \? null : \{ layer: altSource\.layer, field: altSource\.field \|\| null, min: altSource\.field \? Number\(altSource\.min\) : null, vocab: !!\(altSource\.field && altSource\.vocab\), minLabel: altSource\.minLabel \|\| null \/\* #2230 \*\/ \}\)/);
  // a categorical custom layer: one whose values are not numbers
  assert.match(p, /customLayersAll\.filter\(\(c\) => \(c\.rows \|\| \[\]\)\.some\(\(r\) => r\.value != null && r\.value !== "" && !Number\.isFinite\(Number\(r\.value\)\)\)\)/);
});
