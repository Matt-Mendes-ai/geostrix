// TASKS.csv #5740 — a DXF wrote a point of unknown elevation at 0 without a word, under a message saying "elevations kept". The writer counts
// them and the message says so. Made-up points only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { vectorDxfText } from "../src/lib/viewer/vectorDxf.js";

const out = (features, geomType) => vectorDxfText({ features, geomType }, { kind: "overlay", built: {}, label: "Soils", crs: "EPSG:32609" });
const pt = (z) => ({ geometry: [[500000, 6000000, z]], attributes: {} });

test("#5740 points with no elevation are counted; a real 0 is not one", () => {
  assert.equal(out([pt(NaN), pt(0), pt(120.5), pt(undefined)], "point").unknownZ, 2);
  assert.equal(out([pt(0), pt(120.5)], "point").unknownZ, 0);
});

test("#5740 a line's vertices too, a closed ring's repeated one once", () => {
  const ring = [[0, 0, NaN], [10, 0, 5], [10, 10, NaN], [0, 10, 5], [0, 0, NaN]];
  assert.equal(out([{ geometry: ring, attributes: {} }], "polygon").unknownZ, 2);
  assert.equal(out([{ geometry: [[0, 0], [10, 0]], attributes: {} }], "polyline").unknownZ, 2);
});

test("#5740 the message: the count, and 'Elevations kept' only when none is unknown", () => {
  const src = readFileSync(new URL("../src/modules/viewer/vectorExport.js", import.meta.url), "utf8");
  assert.match(src, /notice\(unknownZ \/\* #5740 \*\/ \? "[^\n]*\{n\} point\(s\) had no elevation and are written at 0\./);
  assert.match(src, /: "[^\n]*\(\.dxf, R12, elevations kept\)/, "and as before when every height is known");
});
