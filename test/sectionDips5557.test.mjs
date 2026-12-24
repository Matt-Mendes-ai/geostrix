// TASKS.csv #5557, #5558 — the dip of the lines drawn on sections: the middle of an even number of lines, and a line whose ends lie straight above each other
import test from "node:test";
import assert from "node:assert/strict";
import { apparentDip, medianApparentDip } from "../src/lib/sectionDigitize3d.js";
import { shapeFrame } from "../src/lib/explicitBuild.js";

const P = (l) => l.map(([x, y, z]) => ({ x, y, z })), line = (dip) => P([[0, 0, 0], [100, 0, -100 * Math.tan((dip * Math.PI) / 180)]]);
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} against ${b}`);

test("two lines at 10 and 60 degrees: 35, so the surface is fitted as elevation over the map", () => {
  near(medianApparentDip([line(10), line(60)]), 35);
  assert.equal(shapeFrame("auto", medianApparentDip([line(60), line(10)])), "map");
  near(medianApparentDip([line(5), line(20), line(40), line(80)]), 30);
  near(medianApparentDip([line(5), line(50), line(80)]), 50);
  near(medianApparentDip([line(60), [], line(10)]), 35); assert.equal(medianApparentDip([]), null);
  assert.equal(shapeFrame("auto", medianApparentDip([line(40), line(50.001)])), "plane");
});

test("ends straight above each other: the long way of the line counts, not its ends", () => {
  const s = [[0, 0, -1], [100, 0, 0], [0, 0, 1]];
  for (const pts of [s, [...s].reverse(), s.map(([x, y, z]) => [456789 + x, 6234567 + y, 900 + z]), s.map(([x, y, z]) => [x * 0.6, x * 0.8, z]), [[0, 0, -1], [99.99999, 0, 0], [0, 0, 1]]]) near(apparentDip(P(pts)), 0, 1e-4);
});

test("straight, vertical, wiggly and equal-spread lines read as before", () => {
  for (const d of [0, 10, 45, 89]) near(apparentDip(line(d)), d);
  near(apparentDip(P([[5, 5, 0], [5, 5, 50]])), 90);
  near(apparentDip(P([[0, 0, 0], [30, 40, -50]])), 45);
  near(apparentDip(P([[0, 0, 0], [50, 0, 3], [100, 0, -3], [150, 0, 0]])), 0.8, 0.8);
  near(apparentDip(P([[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]])), 45); // no longest direction: the ends
  near(apparentDip(P([[7, 7, 7], [7, 7, 7]])), 0);
});
