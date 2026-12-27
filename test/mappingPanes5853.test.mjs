// TASKS.csv #5779 / #5853, group 9 — the points left open when the three mapping panes got their new look, checked in the app: the last polygon or line of a
// layer stayed drawn after it was removed, and in a project in feet a length and an area were feet called metres. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { interpretationLayer, addInterpretationLine, removeInterpretationLine, geologyPolygonLayer, addUnitPolygon, removeUnitPolygon } from "../src/lib/interpretation.js";
import { syncMapLayers } from "../src/lib/viewer/sceneBuilders.js";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { readFileSync } from "node:fs";

const P = (x, y) => ({ x, y, z: 0 }), square = [P(0, 0), P(1000, 0), P(1000, 1000), P(0, 1000)];
const scene = () => { const group = new THREE.Group(), cache = {}; return { group, cache, draw: (l) => syncMapLayers(group, cache, [l], { origin: { x: 0, y: 0, z: 0 }, terrain: null, renderer: null }) }; };

test("the last line of a layer is taken out of the 3D view with its row: on the ground and on a level", () => {
  for (const opts of [{ level: 250 }, {}]) {
    const s = scene(), drawn = { ...addInterpretationLine(interpretationLayer("L", ""), [P(0, 0), P(100, 0)], { type: "fault" }, opts), id: "L1", ...(opts.level ? {} : { drapeMode: "file", hasZ: true }) };
    s.draw(drawn); assert.equal(s.group.children.length, 1);
    s.draw({ ...removeInterpretationLine(drawn, 0), id: "L1" });
    assert.equal(s.group.children.length, 0, JSON.stringify(opts)); assert.deepEqual(Object.keys(s.cache), []);
  }
});

test("a project in feet: a drawn line's length is in metres and a polygon's area in square metres", () => {
  const line = () => addInterpretationLine(interpretationLayer("L", ""), [P(0, 0), P(1000, 0)], { type: "fault" }).features[0].attributes.length_m;
  const area = () => addUnitPolygon(geologyPolygonLayer("U"), square, { unit: "Basalt" }).features[0].attributes.area_m2;
  installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
  try {
    setUnitsProject({ epsg: 26908 }); assert.deepEqual([line(), area()], [1000, 1e6]);
    setUnitsProject({ epsg: 2225 }); assert.deepEqual([line(), area()], [305, 92903]); // 1,000 US ft = 304.8 m
  } finally { setUnitsProject(null); }
});
