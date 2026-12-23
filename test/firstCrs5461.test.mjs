// TASKS.csv #5461 — a map imported before the project had a CRS kept its own coordinates; the first CRS chosen only labelled the project, so
// degrees were read as metres. Those layers are converted then. Made-up coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toFirstCrs, isUnconverted } from "../src/lib/firstCrsMapImport.js";
import { reprojectXY } from "../src/lib/reproject.js";

const layer = (name, pts, extra = {}) => ({ name, sourceEpsg: 4326, crsNote: "in WGS 84 (EPSG:4326), the project's coordinate system", features: [{ parts: [pts], attributes: {} }], bbox: [0, 0, 1, 1], ...extra });
const good = [[-123.0012341, 54.1483129], [-123.0043212, 54.1498764]];

test("a layer rounded to 2 decimals is NOT converted, and is named", async () => {
  const old = layer("old", [[-123, 54.15], [-123.01, 54.14]]);
  const r = await toFirstCrs([old], 32610);
  assert.equal(r.layers[0], old);
  assert.deepEqual([r.converted, r.rounded], [[], ["old"]]);
});

test("a layer kept in its own degrees lands where its file says, z kept", async () => {
  const r = await toFirstCrs([layer("g", [[...good[0], 812.35], good[1]])], 32610);
  const want = reprojectXY(...good[0], 4326, 32610), [x, y, z] = r.layers[0].features[0].parts[0][0];
  assert.ok(Math.abs(x - want.x) < 0.006 && Math.abs(y - want.y) < 0.006, `${x} ${y}`);
  assert.equal(z, 812.35);
  assert.deepEqual(r.converted, ["g"]);
  assert.match(r.layers[0].crsNote, /reprojected .*4326.*32610/);
  assert.ok(r.layers[0].bbox[0] <= x && r.layers[0].bbox[2] >= x);
  assert.equal(isUnconverted(r.layers[0]), false); // never twice
});

test("left alone: no CRS of its own, already reprojected, the same CRS, or numbers its CRS cannot hold", async () => {
  const none = layer("n", good, { sourceEpsg: null, crsNote: "no CRS in file — assumed EPSG:?" });
  const done = layer("d", [[500000.12, 6000000.34]], { crsNote: "reprojected WGS 84 → UTM 10N" });
  const same = layer("s", [[500000.12, 6000000.34]], { sourceEpsg: 32610, crsNote: "in UTM 10N, the project's coordinate system" });
  const metres = layer("m", [[500000.12, 6000000.34]]); // says degrees, holds metres
  const r = await toFirstCrs([none, done, same, metres], 32610);
  assert.deepEqual(r.layers, [none, done, same, metres]);
  assert.deepEqual([r.converted, r.rounded], [[], []]);
});

test("wired: only a project with no CRS, one Undo step, and the dialog no longer says nothing is converted", () => {
  const s = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.match(s, /if \(before\?\.crsSet !== false \|\| !liveRef\.current\.mapLayers\?\.some\(\(l\) => l\.sourceEpsg\)\) return;/);
  assert.match(s, /import\("\.\/firstCrsMapImport\.js"\)/);
  assert.match(s, /snap\.crsStep = live\.project\?\.crsStep \?\? null;/);
  assert.doesNotMatch(readFileSync(new URL("../src/modules/CartographyModule.jsx", import.meta.url), "utf8"), /nothing is converted/);
});
