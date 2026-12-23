// TASKS.csv #5512 — a CSV places nothing on Earth, so a project with no CRS (a local mine grid) still exports its tables. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { drillholeTableFiles } from "../src/lib/drillholeTables.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("the tables carry the grid's own numbers and say there is no CRS", () => {
  const files = drillholeTableFiles({ collars: [{ hole_id: "DH-1", x: 1200.5, y: 340, z: 95, azimuth: 90, dip: 60, length: 50 }], epsg: "unset", version: "0" });
  const csv = files.find((f) => f.name === "collars.csv").text;
  assert.ok(!/epsg/i.test(csv.split(/\r?\n/)[0]));
  assert.match(csv, /DH-1,1200\.5,340,95/);
  assert.match(files.find((f) => f.name === "provenance.txt").text, /local grid, no CRS/);
});

test("neither the drillhole tables nor the survey plan's CSV asks for a CRS without one", () => {
  assert.match(read("../src/modules/viewer/drillholeExport.js"), /project\?\.crsSet === false && !tx\.tieOf\(project\) \? \{ epsg: "unset", tie: null \}/);
  assert.match(read("../src/components/SurveyPlannerPanel.jsx"), /if \(ext === "csv" && project\?\.crsSet === false && !project\.localGrid\?\.tie\)/);
});
