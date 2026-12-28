// TASKS.csv #3231 (#2925 (3)) — 'n of m samples plotted' counted points drawn outside a fixed diagram's axes
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { onAxes, drawnSamples } from "../src/lib/drawnSamples.js"; // moved out of GeochemPlot.jsx (#5931)

test("a point counts when it is inside the diagram's axes", () => {
  const tas = { xRange: [35, 80], yRange: [0, 16] };
  assert.equal(onAxes(tas, { x: 50, y: 5 }), true);
  assert.equal(onAxes(tas, { x: 30, y: 5 }), false);
  assert.equal(onAxes(tas, { x: 50, y: 20 }), false);
  assert.equal(onAxes({ ...tas, dynamicRange: true }, { x: 30, y: 5 }), true, "a fitted range holds every point");
  assert.equal(onAxes({ ternary: true }, { x: 2, y: 2 }), true);
  const m = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.deepEqual(drawnSamples([{ x: 50, y: 5 }, { x: 30, y: 5 }], { ...tas, project: (a) => a }), [{ x: 50, y: 5 }]);
  assert.match(m, /const drawnRows = .*drawnSamples\(plotted, diagram, elementUnits\)/);
});
