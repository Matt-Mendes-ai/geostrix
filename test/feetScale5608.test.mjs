// TASKS.csv #5608 — in a project in feet, a typed scale is the ratio the sheet prints, and "km" is kilometres
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { printedScale, scaleFromPrinted } from "../src/lib/layoutGeometry.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8"))); // 2285 is in feet

test("#5608 the typed scale is the printed one in feet, and unchanged in metres", () => {
  try {
    setUnitsProject({ epsg: 2285, crsSet: true }); // Washington North, US feet
    assert.equal(printedScale(5000), 1524);
    assert.ok(Math.abs(scaleFromPrinted(5000) * 0.3048006 - 5000) < 1);
    setUnitsProject({ epsg: 26910, crsSet: true });
    assert.equal(printedScale(5000), 5000);
    assert.equal(scaleFromPrinted(5000), 5000);
    assert.equal(printedScale(1234.5), 1234.5);
  } finally { setUnitsProject(null); }
  const layout = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(layout, /updateSelected\(\{ scale: scaleFromPrinted\(v\) \}\)/);
  assert.match(layout, /printedScale\(Number\(s\)\)\.toLocaleString\(\)/);
});

test("#5608 the Trends distance is in kilometres and the section buffer reads in the project's unit", () => {
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  assert.match(src("lib/trendCandidates.js"), /\* mapUnitMetres\(\); \/\/ #5608/);
  assert.match(src("modules/viewer/ViewerPartsBufferReadout.jsx"), /acrossLabel\(tr\("±\{each\} m, \{total\} m wide"/);
});
