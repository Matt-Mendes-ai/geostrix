// TASKS.csv #5393 — a figure with holes on it does not leave a project that is not in metres without saying the paths are wrong.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figureWarning } from "../src/lib/metresBlock.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8"))); // 2227 is known to be in feet once the table is read

test("the line: the banner's in feet, the CRS reason in degrees, nothing in metres", () => {
  assert.equal(figureWarning({ epsg: 2227, crsSet: true }), "CRS in feet: hole paths are wrong; volumes and tonnes are withheld.");
  assert.equal(figureWarning({ epsg: 4326, crsSet: true }), "Needs a CRS in metres.");
  assert.equal(figureWarning({ epsg: 32610, crsSet: true }), null);
});

test("every figure that draws hole paths carries it", () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(src("lib/desktop.js"), /wrongPaths: figureWarning\(\)/);
  assert.match(src("components/SectionWindow.jsx"), /<SectionSVG wrongPaths=\{data\.wrongPaths\}/);
  assert.equal(src("modules/LayoutModule.jsx").split("{warnLine}").length - 1, 2, "the captured view and the drill plan frames");
  assert.match(src("modules/LayoutModule.jsx"), /el\.type === "viewport" \|\| el\.type === "drillplan" \? figureWarning\(\) : null/);
  for (const f of ["components/LevelPlanWindow.jsx", "components/FenceDiagramModal.jsx"]) assert.match(src(f), /data-wrong-paths="" [^>]*>\{figureWarning\(\)\}<\/text>/, f);
});

test("a terrain GeoTIFF states that its elevations are metres", async () => {
  const { terrainToGeoTIFFArrayBuffer } = await import("../src/lib/raster.js");
  const { fromArrayBuffer } = await import("geotiff");
  const buf = terrainToGeoTIFFArrayBuffer({ bbox: [6000000, 2100000, 6000100, 2100100], gridW: 2, gridH: 2, elevations: [1, 2, 3, 4] }, 2227);
  const keys = (await (await fromArrayBuffer(buf)).getImage()).getGeoKeys();
  assert.equal(keys.VerticalUnitsGeoKey, 9001);
  assert.equal(keys.ProjectedCSTypeGeoKey, 2227);
});
