// TASKS.csv #5706 — the Maps plan's card says what is on the map: the map layers, boundaries and point surveys the plan draws are listed with the
// rest, and one that is not drawn (switched off, or empty) is not.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planVectorRows } from "../src/lib/mapsPlan.js";

const ring = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
const layer = (id, extra) => ({ id, name: id, bbox: [0, 0, 1, 1], features: [{ parts: [[[0, 0], [1, 1]]] }], ...extra });

test("#5706 a map layer, a boundary and a point survey drawn on the plan each have a row in its colour", () => {
  const rows = planVectorRows({
    mapLayers: [layer("Geology", { styleField: "unit", categories: [{ color: "#111111" }, { color: "#222222", visible: false }, { color: "#333333" }] }), layer("Roads", { color: "#444444" })],
    boundaries: [{ id: "b1", name: "Claim", color: "#555555", polylines: [ring] }, { id: "b2", name: "Plain", polylines: [ring] }],
    surveys: [{ key: "mag", name: "Ground mag" }, { key: "grav", name: "Gravity" }],
    surveyColours: ["#aa0000", "#00aa00"],
  });
  assert.deepEqual(rows.map((r) => [r.kind, r.name, r.colours]), [
    ["map", "Geology", ["#111111", "#333333"]],
    ["map", "Roads", ["#444444"]],
    ["line", "Claim", ["#555555"]],
    ["line", "Plain", ["#e2a63c"]],
    ["survey", "Ground mag", ["#aa0000"]],
    ["survey", "Gravity", ["#00aa00"]],
  ]);
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length);
});

test("#5706 what the plan does not draw has no row, and a survey keeps its colour when the one before it is off", () => {
  const rows = planVectorRows({
    mapLayers: [layer("off", { visible: false }), layer("empty", { features: [] }), layer("nowhere", { bbox: null })],
    boundaries: [{ id: "b1", name: "off", visible: false, polylines: [ring] }, { id: "b2", name: "one point", polylines: [[ring[0]]] }],
    surveys: [{ key: "mag", name: "Ground mag" }, { key: "grav", name: "Gravity" }],
    surveysHidden: new Set(["mag"]),
    surveyColours: ["#aa0000", "#00aa00"],
  });
  assert.deepEqual(rows.map((r) => [r.name, r.colours]), [["Gravity", ["#00aa00"]]]);
});

test("#5706 the card lists those rows, and is there when they are all the map holds", () => {
  const plan = readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const card = plan.slice(plan.indexOf('className="gs-mapcard"'), plan.indexOf('<div className="gs-mapstrip"'));
  assert.match(card, /tr\("On the map"\)[\s\S]*\{vectorRows\.map\(/);
  assert.match(plan, /terrain \|\| vectorRows\.length > 0\) && \(/);
  assert.match(plan, /planVectorRows\(\{ mapLayers, boundaries, surveys, surveysHidden, surveyColours: SURVEY_COLOURS \}\)/);
});
