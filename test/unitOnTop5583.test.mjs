// TASKS.csv #5583 — where map polygons overlap, the comparisons and groupings read the unit the map shows: features are filled in their order, so the last
// one that holds a point is on top. They read the first one: two overlapping units in the other order turned 100 % agreement with a model into 0 %.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapAgreement } from "../src/lib/predictedMap.js";
import { fitToMap, mappedUnitsAt } from "../src/lib/mapFit.js";
import { groupKeyFn } from "../src/lib/thresholds.js";
import { analyseCatchments } from "../src/lib/catchments.js";
import { routeTerrain } from "../src/lib/hydrology.js";
import { extractMapContacts, pointInRings } from "../src/lib/mapLayers.js";

const box = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const poly = (unit, ...b) => ({ parts: box(...b), attributes: { unit } });
const layer = (features, hidden = []) => ({ id: 1, name: "Geology", geomType: "polygon", styleField: "unit", fields: ["unit"], features,
  categories: [...new Set(features.map((f) => f.attributes.unit))].map((value) => ({ value, color: "#888888", visible: !hidden.includes(value) })) });
const grid = { nx: 10, ny: 10, nodes: Array.from({ length: 100 }, (_, k) => ({ i: k % 10, j: Math.floor(k / 10), x: 5 + 10 * (k % 10), y: 95 - 10 * Math.floor(k / 10) })) };
const all = (u) => grid.nodes.map(() => u);
const A = poly("A", -1, -1, 101, 101), B = poly("B", -1, -1, 101, 101);

test("#5583 the model is compared with the unit on top, in either order", () => {
  for (const [features, top, under] of [[[A, B], "B", "A"], [[B, A], "A", "B"]]) {
    const good = mapAgreement(grid, all(top), layer(features), ["A", "B"]);
    assert.equal(good.overall, 1, `${top} is on top`);
    assert.deepEqual(good.units.map((u) => u.unit), [top]);
    assert.equal(good.overlapNodes, 100);
    assert.equal(mapAgreement(grid, all(under), layer(features), ["A", "B"]).overall, 0, `${under} is covered`);
    assert.deepEqual([...new Set(mappedUnitsAt(grid, layer(features)))], [top]);
    const fit = fitToMap(grid, all(top), layer(features), "unit", ["A", "B"]);
    assert.equal(fit.overall, 1);
    assert.equal(fit.differ, 0);
    assert.equal(fit.overlapNodes, 100);
  }
});

test("#5583 polygons of one unit on each other are not an overlap of units", () => {
  const two = layer([A, poly(" a ", -1, -1, 101, 101)]);
  assert.equal(mapAgreement(grid, all("A"), two, ["A"]).overlapNodes, 0);
  assert.equal(fitToMap(grid, all("A"), two, "unit", ["A"]).overlapNodes, 0);
});

test("#5583 a hidden unit covers nothing; where only hidden units lie they still count", () => {
  const over = layer([A, B], ["B"]);
  const a = mapAgreement(grid, all("A"), over, ["A", "B"]);
  assert.equal(a.overall, 1);
  assert.equal(a.overlapNodes, 0);
  assert.equal(groupKeyFn("layer:1:unit", [over])({ x: 50, y: 50 }), "A");
  assert.equal(groupKeyFn("layer:1:unit", [layer([A], ["A"])])({ x: 50, y: 50 }), "A");
});

test("#5583 nothing comparable: points off the map, or a model with none of the units", () => {
  const off = mapAgreement(grid, all("A"), layer([poly("A", 500, 500, 600, 600)]), ["A"]);
  assert.deepEqual([off.mappedNodes, off.overall, off.overlapNodes], [0, null, 0]);
  const other = mapAgreement(grid, all("Z"), layer([A, B]), ["Z"]);
  assert.deepEqual([other.overall, other.overlapNodes], [null, 100]);
});

test("#5583 sample groups take the unit on top", () => {
  const s = { x: 50, y: 50 };
  assert.equal(groupKeyFn("layer:1:unit", [layer([A, B])])(s), "B");
  assert.equal(groupKeyFn("layer:1:unit", [layer([B, A])])(s), "A");
  assert.equal(groupKeyFn("layer:1:unit", [layer([A, poly(null, -1, -1, 101, 101)])])(s), "(blank)");
  assert.equal(groupKeyFn("layer:1:unit", [layer([A])])({ x: 500, y: 500 }), "(outside the map)");
});

test("#5583 a catchment's rock mix is of the units on top", () => {
  const w = 101, dx = 10, z = new Float32Array(w * w);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) z[j * w + i] = 0.1 * Math.abs(i - 50) * dx + 0.02 * (w - 1 - j) * dx + 100;
  const terrain = { bbox: [0, 0, 1000, 1000], gridW: w, gridH: w, elevations: z };
  const S = [{ sample_id: "S1", x: 500, y: 100, medium: "stream sediment", values: { Cu: 10 } }];
  const under = poly("A", -20, -20, 1020, 1020), over = poly("B", -20, -20, 1020, 1020);
  for (const [features, top] of [[[under, over], "B"], [[over, under], "A"]]) {
    const r = analyseCatchments(S, routeTerrain(terrain), terrain, { symbol: "Cu", minAreaKm2: 0.003, snapM: 30, lithoLayer: 1, lithoField: "unit" }, { units: { Cu: "ppm" }, mapLayers: [layer(features)] });
    assert.deepEqual(r.results[0].lith.map((u) => [u.unit, Math.round(u.pct)]), [[top, 100]]);
  }
});

// a contact drawn along a polygon's edge is with the unit that lies beside it on the map
const points = (c) => c.lines.flat();
const inside = (p, f, m = 8) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([dx, dy]) => pointInRings([p[0] + dx, p[1] + dy], f.parts));

test("#5583 a dyke on an intrusion on the host touches the intrusion, not the host", () => {
  const host = poly("host", 0, 0, 1000, 1000), intr = poly("intrusion", 200, 200, 800, 800), dyke = poly("dyke", 450, 300, 550, 700);
  const keys = extractMapContacts(layer([host, intr, dyke]), "unit").contacts.map((c) => c.key).sort();
  assert.deepEqual(keys, ["dyke|intrusion", "host|intrusion"]);
});

test("#5583 two polygons of one unit make no contact inside each other", () => {
  const host = poly("host", 0, 0, 1000, 1000), one = poly("intrusion", 200, 200, 500, 500), two = poly("intrusion", 400, 300, 700, 600);
  for (const features of [[host, one, two], [host, two, one]]) {
    const { contacts } = extractMapContacts(layer(features), "unit");
    assert.deepEqual(contacts.map((c) => c.key), ["host|intrusion"]);
    assert.equal(points(contacts[0]).filter((p) => inside(p, one) || inside(p, two)).length, 0);
  }
});

test("#5583 one polygon drawn on another keeps its contact in either order", () => {
  const host = poly("host", 0, 0, 1000, 1000), dyke = poly("dyke", 450, 300, 550, 700);
  for (const features of [[host, dyke], [dyke, host]]) {
    const { contacts, diagnostics } = extractMapContacts(layer(features), "unit");
    assert.deepEqual(contacts.map((c) => c.key), ["dyke|host"]);
    assert.ok(contacts[0].lengthM > 900 && diagnostics);
  }
});

test("#5583 the comparison says where units overlap", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(read("modules/viewer/modellingRuns.js"), /overlapNote\(a\.overlapNodes\)/);
  assert.match(read("modules/viewer/modellingRuns.js"), /overlapNodes: fit\.overlapNodes/);
  assert.match(read("components/MapModelPanel.jsx"), /fit\.overlapNodes > 0 && .*overlapNote\(fit\.overlapNodes\)/);
});
