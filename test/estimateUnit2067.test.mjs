// TASKS.csv #2067 — an estimate's 'Values are' says its element and unit (params) instead of 'Not stated (the file names no unit)',
// without setting model.property (which would rename the estimate's export column, lib/blockModelExport.js)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944
const g = geophysicsSource();

test("#2067 the estimate's element and unit label the 'Values are' choice", () => {
  assert.match(g, /<option value="">\{!model\.property && model\.params\?\.element && !model\.params\?\.declaredGrade \? \(model\.params\.unit \? tr\("\{el\} \(\{unit\}\), from the estimate", \{ el: isGeomlSpread\(model\) \? `\$\{model\.params\.element\} P90 − P10` : model\.params\.element, unit: gradeUnitLabel\(model\.params\.element, model\.params\.unit\) \/\* #3286 \(3\) \*\/ \}\) : tr\("\{el\}, from the estimate", \{ el: isGeomlSpread\(model\) \? `\$\{model\.params\.element\} P90 − P10` : model\.params\.element \}\)\) : own \|\| tr\("Not stated \(the file names no unit\)"\)\}<\/option>/);
  // #5345: only geoML's spread is said to be one; an estimate still reads "Cu (%), from the estimate"
  // the value stays "" (no property set), so the export column keeps its name
  assert.doesNotMatch(g, /onUpdate\(model\.id, \{ property: model\.params/);
});
