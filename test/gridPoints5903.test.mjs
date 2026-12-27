// TASKS.csv #5903 — terrain from points on a local mine grid: X under 180 and Y under 90 was read as longitude / latitude without asking, so the grid's
// (10, 20) went to (9446700, 7182048)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gridPointsInDegrees } from "../src/lib/gridImport.js";
import { tieFromOrigin } from "../src/lib/localGridTie.js";

const tie = tieFromOrigin({ lx: 0, ly: 0, wx: 620000, wy: 5800000, rotationDeg: 0, scale: 1, epsg: 26910 });
const tied = { epsg: 3156, crsSet: false, localGrid: { name: "Mine", tie } }, untied = { ...tied, localGrid: { name: "Mine" } };
const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const never = () => { throw new Error("asked"); };

test("#5903 small numbers on a mine grid are asked about, once", async () => {
  const asked = [], ask = (a) => async (text, choices) => { asked.push([text, choices.map((c) => c.label)]); return a; };
  assert.equal(await gridPointsInDegrees(tied, { name: "p.csv" }, ask("metres")), false);
  assert.equal(await gridPointsInDegrees(tied, { name: "p.csv" }, ask("wgs84")), true);
  assert.equal(await gridPointsInDegrees(tied, { name: "p.csv" }, ask(null)), null, "dismissed: nothing is imported");
  assert.deepEqual(asked[0], ["p.csv: x / y look like degrees, not metres.", ["WGS 84", "Metres"]]);
});
test("#5903 columns named longitude and latitude are not asked about; degrees need the tie", async () => {
  assert.equal(await gridPointsInDegrees(tied, { name: "p.csv", x: "Longitude", y: "Latitude" }, never), true);
  await assert.rejects(gridPointsInDegrees(untied, { name: "p.csv", x: "lon", y: "lat" }, never), (e) => e.said && /^Tie the mine grid to a CRS first/.test(e.message));
  assert.equal(await gridPointsInDegrees(untied, { name: "p.csv" }, async () => "metres"), false);
});
test("#5903 any other project goes its own way, not asked", async () => {
  for (const p of [{ epsg: 26910, crsSet: true }, { epsg: 3156, crsSet: false }]) assert.equal(await gridPointsInDegrees(p, { name: "p.csv" }, never), true);
  assert.ok(/if \(inDegrees\) inDegrees = await gridPointsInDegrees\(project, /.test(g)); assert.ok(/if \(inDegrees === null\) return;/.test(g));
});
