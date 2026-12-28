// TASKS.csv #2075 (review #2013, Geophysics) — a gridded point survey with no z was drawn flat at the collars' median elevation with no
// word, and the 3D legend listed points that are not drawn.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947
const rd = (f) => readFileSync(new URL(f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const g = geophysicsSource(), v = rd("../src/modules/ViewerModule.jsx");

test("the gridding notice says where the raster is drawn and why", () => {
  // #2239: the stations' own median elevation comes before the collar-median basis when the gridded points have z
  assert.match(g, /const where = terrain \? tr\(" Draped on the terrain\."\) : ptsZ != null \? tr\(" Drawn flat at \{z\} m, the stations' median elevation \(there is no terrain to drape it on\)\.", \{ z: Math\.round\(ptsZ\)\.toLocaleString\(\) \}\) : tr\(" Drawn flat at \{z\} m \(\{basis\}\), not on the ground: there is no terrain\./);
  assert.match(g, /drapeAt\.source === "collars" \? tr\("the collars' median elevation"\)/);
  assert.match(g, /const lines = potential \? lineLevelNote\(pts, geophysSurveys\?\.\[idwKey\]\?\.units\) : ""[^]*?text: kept \+ howText \+ where \+ lines,/); // #2846: the method's sentence before it // #2557: the notice has a variant for radiometric / EM grids
});
test("the 3D legend ramps only the points that are drawn (with a z)", () => {
  // #2878: the 3D and Layout legends share lib/legendGroups.js geophysLegendGroups, which keeps the drawn points only
  assert.match(v, /const geo = geophysLegendGroups\(\{ rows: layers\?\.geophys_pts, visible: !!layerVisible\.geophys_pts/);
  assert.match(rd("../src/lib/legendGroups.js"),/const pts = \(rows \|\| \[\]\)\.filter\(\(r\) => Number\.isFinite\(r\.z\) &&/);
});
