// TASKS.csv #5742 — in a project in feet the UBC package's provenance, the block model CSV and VTK never said easting and northing are feet
// while heights are metres. Made-up blocks only.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { provenanceText, tensorFromCells } from "../src/lib/modelExport.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";
import { blockModelToVtk } from "../src/lib/vtkExport.js";

installEpsgRegistry(JSON.parse(fs.readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
after(() => setUnitsProject(null));

const cells = [0, 1].map((i) => ({ x: 1200000 + i * 50, y: 640000, z: 100, dx: 50, dy: 50, dz: 10, value: i }));
const model = { name: "Blocks", cells, params: {} };
const FEET = { crsSet: true, epsg: 2285 }, METRES = { crsSet: true, epsg: 26910 };
const FT = /easting and northing in US survey feet, elevations in metres/i;
const read = (project) => {
  setUnitsProject(project);
  return {
    prov: provenanceText(model, tensorFromCells(cells), [], project.epsg, []),
    csv: blockModelParamLines(model).join("\n"),
    vtk: new TextDecoder("latin1").decode(blockModelToVtk(model, "v1 | EPSG:2285").bytes).split("\n")[1],
  };
};

test("#5742 feet project: all three say feet across and metres up", () => {
  const out = read(FEET);
  for (const [name, text] of Object.entries(out)) assert.match(text, FT, name);
  assert.match(out.prov, /Grid: 2 x 1 x 1 cells, x [\d.-]+, y [\d.-]+ ft, z [\d.-]+ m\n/, "the extents too");
  assert.ok(out.vtk.length <= 256, "the VTK title line stays one line in bounds");
});

test("#5742 a metric project reads as before", () => {
  const out = read(METRES);
  for (const [name, text] of Object.entries(out)) assert.doesNotMatch(text, /feet|easting and northing in/i, name);
  assert.match(out.prov, /, y [\d.-]+, z [\d.-]+ m\n/);
});
