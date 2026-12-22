// TASKS.csv #5366 — a scale bar never says "m" for a CRS that is not in metres, before the EPSG registry is read either: its own unit, or none
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installEpsgRegistry, isMetricProjectedEpsg, registryCodes, isGeographicCrs } from "../src/lib/crsDefs.js";
import { mapUnit, mapUnitMetres, setUnitsProject } from "../src/lib/metreUnits.js";
import { scaleBarLabel, scaleBarMidLabel } from "../src/lib/scaleBarLabel.js";
import { formatDistance } from "../src/lib/figureScale.js";
import { niceScaleBar } from "../src/lib/surfacePlan.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const bars = (epsg, more = {}) => { setUnitsProject({ epsg, ...more }); return [scaleBarLabel(2000), scaleBarMidLabel(2000, 180), formatDistance(500), niceScaleBar(1, 140).label]; };
const METRES = ["2 km", "1", "500 m", "100 m"], NONE = ["2,000", "1,000", "500", "100"];

test("before the registry is read: no unit for feet, yards and links, metres as before", () => {
  for (const c of [2285, 2926, 27291, 24370, 3140, 2066, 5472]) assert.deepEqual(bars(c), NONE, `EPSG:${c}`);
  for (const c of [26910, 2154, 27700]) assert.deepEqual(bars(c), METRES, `EPSG:${c}`);
  assert.deepEqual(bars(4326), ["2,000°", "1,000°", "500°", "100°"]);
  assert.deepEqual(bars(2285, { crsSet: false }), METRES); // no CRS chosen: the code is a placeholder
  assert.deepEqual(bars(999999), METRES);
});

test("with the registry: the CRS's own unit, and no code but a metric one says m", () => {
  installEpsgRegistry(JSON.parse(read("src/lib/epsgRegistry.json")));
  assert.deepEqual(bars(2285), ["2,000 ft", "1,000", "500 ft", "100 ft"]);
  assert.deepEqual(bars(27291), ["2,000 yd", "1,000", "500 yd", "100 yd"]);
  assert.deepEqual(bars(3140), NONE); // links
  assert.deepEqual(bars(2154), METRES);
  assert.ok(Math.abs(mapUnitMetres({ epsg: 27291 }) - 0.9144) < 1e-3 && mapUnitMetres({ epsg: 2154 }) === 1 && mapUnitMetres({ epsg: 4326 }) === 1);
  const wrong = registryCodes().filter((c) => (mapUnit({ epsg: Number(c) }) === "m") !== (isMetricProjectedEpsg(Number(c)) !== false));
  assert.deepEqual(wrong, []);
  assert.deepEqual(registryCodes().filter((c) => isGeographicCrs(Number(c)) && mapUnit({ epsg: Number(c) }) !== "°"), []);
  setUnitsProject(null);
});

test("Level plan, Fence and Layout ask for the unit", () => {
  assert.match(read("src/components/LevelPlanWindow.jsx"), /\{otherUnit\(barM\)[^\n]*\|\| `\$\{barM\} m`\}/);
  assert.match(read("src/components/FenceDiagramModal.jsx"), /u: mapUnit\(\) \|\| "—"/);
  assert.match(read("src/modules/LayoutModule.jsx"), /tr\("Scale bar assigned \(\{length\}\): [^\n]*length: scaleBarLabel\(meters\)/);
});
