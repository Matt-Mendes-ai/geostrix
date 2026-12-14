import test from "node:test";
import assert from "node:assert/strict";
import { parseKML, kmlToMapLayers } from "../src/lib/kml.js";

const ring = (lon, extra = "") => `<LinearRing>${extra}<coordinates>${lon},52,30 ${lon + 0.01},52,31 ${lon + 0.01},52.01,32 ${lon},52,30</coordinates></LinearRing>`;
const polygon = (mode, lon, hole = false, extra = "") => `<Polygon>${mode ? `<altitudeMode>${mode}</altitudeMode>` : ""}<outerBoundaryIs>${ring(lon, extra)}</outerBoundaryIs>${hole ? `<innerBoundaryIs>${ring(lon + 0.002)}</innerBoundaryIs>` : ""}</Polygon>`;
const placemark = (geometry) => `<kml><Document><Placemark><name>p</name>${geometry}</Placemark></Document></kml>`;
const heights = (xml) => kmlToMapLayers(parseKML(xml).features)[0].features.flatMap((f) => f.parts.map((part) => part.map((v) => v[2] ?? null)));
const Z = [30, 31, 32, 30], FLAT = [null, null, null, null];

test("an absolute polygon keeps its heights, on the outer ring and on a hole", () => {
  assert.deepEqual(heights(placemark(polygon("absolute", -130, true))), [Z, Z]);
});

test("several polygons of one placemark each follow their own mode", () => {
  const xml = placemark(`<MultiGeometry>${polygon("absolute", -130)}${polygon("clampToGround", -131, true)}${polygon("", -132)}${polygon("relativeToGround", -133)}${polygon("absolute", -134)}</MultiGeometry>`);
  assert.deepEqual(heights(xml), [Z, FLAT, FLAT, FLAT, FLAT, Z]);
});

test("a mode written inside the ring still counts when the polygon has none, and a namespace prefix is read", () => {
  assert.deepEqual(heights(placemark(polygon("", -130, false, "<altitudeMode>absolute</altitudeMode>"))), [Z]);
  assert.deepEqual(heights(placemark(polygon("clampToGround", -130, false, "<altitudeMode>absolute</altitudeMode>"))), [FLAT], "the polygon's own mode governs");
  assert.deepEqual(heights(placemark(polygon("absolute", -130).replace(/<(\/?)(Polygon|altitudeMode|outerBoundaryIs|LinearRing|coordinates)/g, "<$1kml:$2"))), [Z]);
});

test("points and lines keep reading their own mode", () => {
  const xml = placemark(`<MultiGeometry><Point><altitudeMode>absolute</altitudeMode><coordinates>-130,52,9</coordinates></Point><LineString><coordinates>-130,52,9 -130,52.1,9</coordinates></LineString></MultiGeometry>`);
  assert.deepEqual(parseKML(xml).features.map((f) => !!f.absolute), [true, false]);
});
