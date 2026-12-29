// TASKS.csv #6015 — a point survey in longitude / latitude went in as metres when the project had no CRS and no mine grid: nothing asked. Made-up places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surveyDegrees, degreesUnplaced } from "../src/lib/surveyDegrees.js";
import { degreesState } from "../src/lib/degreeCoords.js";
import { unsetProjectCrs, placeIn } from "../src/lib/adoptCrs.js";
import { reprojectXY } from "../src/lib/reproject.js";

const none = { epsg: 3156, crsSet: false }, deg = [[122.5, -31.05], [122.51, -31.06], [122.52, -31.04]].map(([x, y]) => ({ X: x, Y: y, Longitude: x, Latitude: y, x, y }));
const at = (o) => surveyDegrees({ project: none, rows: deg, x: "X", y: "Y", ...o });

test("no CRS and no mine grid: X / Y in degrees are asked about, 'Metres' and 'WGS 84' settle it", () => {
  assert.equal(at(), "ask");
  assert.equal(at({ answer: "wgs84" }), "set");
  assert.equal(at({ answer: "metres" }), null);
  assert.equal(at({ rows: deg.slice(0, 1) }), "ask", "one station too");
});
test("longitude / latitude columns, a Source CRS or the file's header say it themselves", () => {
  assert.equal(at({ x: "Longitude", y: "Latitude" }), "set");
  assert.equal(at({ source: "4326" }), "set"); assert.equal(at({ header: 4326 }), "set");
  assert.equal(at({ source: "28351" }), null); assert.equal(at({ source: "mine" }), null, "'Local mine grid' chosen by hand is taken as given");
});
test("a small grid in whole metres, or past 180 / 90, is never asked about; with decimals 'Metres' is one answer away", () => {
  assert.equal(at({ rows: [{ X: 0, Y: 0 }, { X: 50, Y: 25 }, { X: 100, Y: 50 }] }), null);
  assert.equal(at({ rows: [{ X: 10.5, Y: 20.5 }, { X: 200.5, Y: 20.5 }] }), null);
  const small = [{ X: 10.5, Y: 20.5 }, { X: 60.5, Y: 20.5 }];
  assert.equal(at({ rows: small }), "ask"); assert.equal(at({ rows: small, answer: "metres" }), null);
});
test("the other imports, which ask for the CRS themselves, are as before", () => assert.equal(degreesState({ project: none, rows: deg, mapping: { x: "X", y: "Y" } }), null));
test("read as WGS 84 the project gets the metric CRS of the place, and the stations their metres", () => {
  const code = unsetProjectCrs(4326, placeIn(4326, deg)), p = reprojectXY(deg[0].x, deg[0].y, 4326, code);
  assert.equal(code, 7851);
  // by hand: transverse Mercator, GRS 80, central meridian 123, k 0.9996
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), ep = e2 / (1 - e2), la = -31.05 * Math.PI / 180, A = -0.5 * Math.PI / 180 * Math.cos(la), T = Math.tan(la) ** 2, C = ep * Math.cos(la) ** 2, N = a / Math.sqrt(1 - e2 * Math.sin(la) ** 2);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * la - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * la) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * la) - 35 * e2 ** 3 / 3072 * Math.sin(6 * la));
  const E = 500000 + 0.9996 * N * (A + (1 - T + C) * A ** 3 / 6), No = 1e7 + 0.9996 * (M + N * Math.tan(la) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24));
  assert.ok(Math.hypot(p.x - E, p.y - No) < 0.01, `${p.x} ${p.y} / ${E} ${No}`);
});
test("where no metric CRS is offered (past 84 degrees) degrees are refused, never kept as metres", () => {
  assert.equal(unsetProjectCrs(4326, { lon: 10, lat: 85 }), null);
  assert.equal(degreesUnplaced(none, 4326, null), true);
  for (const [p, src, to] of [[none, 4326, 7851], [none, 28351, null], [none, null, null], [{ ...none, localGrid: { name: "M" } }, 4326, null], [{ epsg: 28351, crsSet: true }, 4326, 28351]]) assert.equal(degreesUnplaced(p, src, to), false);
});
test("the three ways in refuse it", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.equal((g.match(/if \(degreesUnplaced\(project, [^\n]*unplacedText\(\)/g) || []).length, 3, "a CSV, one file from the picker, several at once");
});
