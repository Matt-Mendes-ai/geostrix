// TASKS.csv #5431 — a KML vertex that is no longitude / latitude (latitude 95, 'nan') was dropped by the reader and its neighbours joined across the gap: a
// line drawn straight over it, a claim without its corner, nothing said. As GeoJSON (#5418): the line is split, the ring goes, and it is said. Made-up places.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseKML, kmlToMapLayers, kmlToProjectPolylines, kmlFeaturesToRows } from "../src/lib/kml.js";
import { lonLatMapLayers } from "../src/lib/lonLatMapFile.js";
import { damagedSaid } from "../src/lib/damagedParts.js";

const pm = (name, g) => `<Placemark><name>${name}</name>${g}</Placemark>`, doc = (...p) => `<kml><Document>${p.join("")}</Document></kml>`;
const line = (c) => `<LineString><coordinates>${c}</coordinates></LineString>`, point = (c) => `<Point><coordinates>${c}</coordinates></Point>`;
const ring = (c, side = "outer") => `<${side}BoundaryIs><LinearRing><coordinates>${c}</coordinates></LinearRing></${side}BoundaryIs>`;
const poly = (...r) => `<Polygon>${r.join("")}</Polygon>`;
const sq = (x, y, d) => `${x},${y} ${x + d},${y} ${x + d},${y + d} ${x},${y + d} ${x},${y}`;
const hurt = (c) => c.replace(" ", " 1,95 ");
const DAMAGED = doc(
  pm("road", line("10,50 11,50 12,95 13,50 14,50")),
  pm("claim", `<MultiGeometry>${poly(ring(hurt(sq(0, 0, 4))), ring(sq(1, 1, 1), "inner"))}${poly(ring(sq(20, 0, 4)))}</MultiGeometry>`),
  pm("holed", poly(ring(sq(30, 0, 4)), ring(hurt(sq(31, 1, 1)), "inner"))),
  pm("good", poly(ring(sq(40, 0, 4)), ring(sq(41, 1, 1), "inner"))), pm("lost", line("1,95 2,95")), pm("spot", point("5,95")), pm("hole", point("6,50,100")));

test("boundaries: the line is split, the damaged ring goes with its hole, a damaged hole is named", () => {
  const k = parseKML(DAMAGED), r = kmlToProjectPolylines(k.features, 32631);
  assert.deepEqual(r.polylines.map((p) => p.length), [2, 2, 5, 5, 5, 5]); assert.deepEqual(r.partNames, ["road", "road", "claim", "holed", "good", "good"]);
  assert.equal(r.failed, 0); assert.ok(r.polylines.flat().every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  const said = damagedSaid([...k.damaged.filter((d) => d.why !== "point"), ...r.damaged]);
  assert.equal(said.text, "4 damaged part(s) left out: features lost, road, claim, holed"); assert.match(said.more, /Feature holed, part 2 \(hole\)/);
});

test("map layers: the same parts, both routes, the good vertices kept as they were", async () => {
  const k = parseKML(DAMAGED), l = kmlToMapLayers(k.features, k), by = Object.fromEntries(l.map((x) => [x.name, x.features]));
  assert.deepEqual(by.lines.map((f) => f.parts), [[[[10, 50], [11, 50]], [[13, 50], [14, 50]]]]);
  assert.deepEqual(by.polygons.map((f) => [f.attributes.name, f.parts.length]), [["claim", 1], ["holed", 1], ["good", 2]]); assert.equal(by.points.length, 1);
  assert.deepEqual(Object.keys(by.polygons[0]).sort(), ["attributes", "parts"]);
  assert.equal(damagedSaid(l.damaged).text, "5 damaged part(s) left out: features lost, spot, road, claim, holed");
  const via = await lonLatMapLayers(new File([DAMAGED], "synth.kml")); assert.equal(via.damaged.length, 5);
});

test("a height, a space after the comma, 'nan', an unnamed placemark, damage at either end", () => {
  const k = parseKML(`<kml><Placemark>${line("nan,nan 1, 2, 30 3,4,50 5,200")}</Placemark></kml>`);
  assert.deepEqual(k.features[0].coords, [[1, 2, 30], [3, 4, 50]]); assert.equal(k.badTuples, 2);
  const r = kmlToProjectPolylines(k.features, 32631); assert.deepEqual(r.polylines.map((p) => p.map((v) => v.z)), [[30, 50]]); assert.equal(r.damaged[0].feature, 1);
});

test("a good file is as it was: no gaps, nothing said; the row reader still has every good vertex", () => {
  const k = parseKML(doc(pm("road", line("10,50 11,50")), pm("good", poly(ring(sq(40, 0, 4))))));
  assert.deepEqual(k.damaged, []); assert.ok(k.features.every((f) => !("gaps" in f))); assert.equal(kmlToMapLayers(k.features, k).damaged, undefined); assert.deepEqual(kmlToProjectPolylines(k.features, 32631).damaged, []);
  assert.equal(kmlFeaturesToRows(parseKML(doc(pm("road", line("10,50 11,50 12,95 13,50")))).features).rows.length, 3);
});

test("the two windows say it", () => {
  assert.match(fs.readFileSync("src/modules/GeophysicsModule.jsx", "utf8"), /damaged: lost \} = await readKmlFile[\s\S]{0,900}damagedSaid\(\[\.\.\.lost\.filter/);
  assert.match(fs.readFileSync("src/components/SurfaceMappingPanel.jsx", "utf8"), /kmlToMapLayers\(kml\.features, kml\);\r?\n\s*if \(layers\.damaged\)/);
});
