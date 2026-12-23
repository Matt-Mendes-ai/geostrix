// TASKS.csv #5461 — the "far from your project" test of a map import compared a metric file with layers still in degrees, read as metres, and
// offered it unticked as 6,000 km away. Only what is comparable is compared. Made-up coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyTables, heldRefBox } from "../src/lib/mapImportReview.js";
import { reprojectXY, isGeographicCrs } from "../src/lib/reproject.js";

const toCommonFor = (common) => (b, epsg) => {
  if (epsg === common) return b;
  const c = [[b[0], b[1]], [b[2], b[3]]].map(([x, y]) => reprojectXY(x, y, epsg, common));
  return c.every(Boolean) ? [c[0].x, c[0].y, c[1].x, c[1].y] : null;
};
const review = ({ mapLayers = [], collars = [], projectEpsg = null, epsg = 32610, at = [500000, 5999000] }) => {
  const toCommon = toCommonFor(projectEpsg || epsg), common = projectEpsg || epsg;
  const refBox = heldRefBox({ mapLayers, collars, projectEpsg, common, toCommon, geographic: isGeographicCrs(common) });
  const table = { name: "metric", epsg, layers: [{ geomType: "line", fields: [], features: [{ parts: [[at, [at[0] + 100, at[1] + 100]]] }] }] };
  return { refBox, row: classifyTables([table], { toCommon, refBox })[0] };
};
const degrees = { bbox: [-123.0043, 54.1483, -123.0012, 54.1498], sourceEpsg: 4326, crsNote: "in WGS 84 (EPSG:4326), the project's coordinate system" };

test("no CRS: a metric file beside a layer in degrees is compared with it converted, and ticked", () => {
  const { row } = review({ mapLayers: [degrees], at: [499900, 6000000] });
  assert.equal(row.cls, "map");
  assert.ok((row.away?.distM ?? 0) < 2000);
});

test("degrees with no known CRS are left out of a metric comparison, and the other way round", () => {
  assert.equal(review({ mapLayers: [{ bbox: degrees.bbox, sourceEpsg: null, crsNote: "" }] }).row.cls, "map");
  assert.equal(review({ collars: [{ x: 500000, y: 6000000 }], epsg: 4326, at: [-123.0, 54.14] }).refBox, null);
});

test("a metric file truly far from metric drilling is still offered unticked", () => {
  for (const projectEpsg of [32610, null]) {
    const { row } = review({ collars: [{ x: 500000, y: 6000000 }, { x: 500400, y: 6000300 }], projectEpsg, at: [900000, 6400000] });
    assert.equal(row.cls, "regional");
    assert.ok(row.away.distM > 300000);
  }
});

test("wired: the panel's comparison box is this one", () => {
  assert.match(readFileSync(new URL("../src/components/SurfaceMappingPanel.jsx", import.meta.url), "utf8"), /const refBox = heldRefBox\(\{ mapLayers, collars, projectEpsg: /);
});
