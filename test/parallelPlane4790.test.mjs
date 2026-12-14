// TASKS.csv #4790 — a vertical plane striking along a section has no trace on it (the two planes coincide or never meet), but the
// apparent-dip formula atan(tan(dip) cos(ddir - secAz)) turned rounding into an answer: on a north section the same plane written with
// dip directions 90 and 270 gave 45° and -71.6°, and both showed in the alpha-0 fan of a vertical hole. The trace is now the
// intersection line of the plane and the section (pole x section normal); a near-zero one is undefined (null), left out of the fan and
// of the likely dip, and an oriented pick parallel to the section is drawn as a ring that says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apparentDipOn, alphaOnlyFan } from "../src/lib/sectionStructures.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;

test("a vertical plane parallel to the section has no apparent dip, whichever way it is written", () => {
  assert.equal(apparentDipOn(90, 90, 0), null);
  assert.equal(apparentDipOn(90, 270, 0), null);
  assert.equal(apparentDipOn(90, 0, 90), null);
  assert.equal(apparentDipOn(90, 180, 270), null);
});

test("perpendicular, oblique, along-strike and nearly vertical planes keep their apparent dips", () => {
  assert.ok(near(apparentDipOn(60, 90, 90), 60));
  assert.ok(near(apparentDipOn(60, 270, 90), -60));
  assert.ok(near(apparentDipOn(60, 0, 90), 0)); // strike along the section: a horizontal trace
  assert.ok(near(apparentDipOn(90, 0, 0), 90)); // vertical, across the section
  assert.ok(near(apparentDipOn(90, 45, 0), 90)); // vertical, oblique: still a vertical trace
  assert.ok(near(apparentDipOn(30, 45, 0), Math.atan(Math.tan(30 * Math.PI / 180) * Math.cos(Math.PI / 4)) * 180 / Math.PI));
  assert.ok(near(apparentDipOn(89.9, 90, 0), 0, 1e-6)); // nearly vertical along the section: a horizontal trace, not 45
  assert.ok(near(Math.abs(apparentDipOn(90, 89.9, 0)), 90, 1e-6)); // vertical, 0.1° off the section: a vertical trace
  assert.ok(near(apparentDipOn(0, 0, 0), 0));
});

test("the alpha-0 fan of a vertical hole on a north section leaves out the planes parallel to it", () => {
  const r = alphaOnlyFan(0, 0, 90, 0);
  assert.ok(r.fan.length > 0 && r.fan.length < 36, `${r.fan.length}`);
  for (const ad of r.fan) assert.ok(near(Math.abs(ad), 90, 1e-6), `${ad}`); // every other vertical plane cuts it in a vertical line
  assert.ok(near(Math.abs(r.likely), 90, 1e-6));
  // a prior parallel to the section picks no undefined sample
  const p = alphaOnlyFan(0, 0, 90, 0, [1, 0, 0]);
  assert.ok(Number.isFinite(p.likely));
});

test("the section payload uses apparentDipOn, and the section draws a parallel pick as a ring that says so", () => {
  const pay = readFileSync(new URL("../src/modules/viewer/sectionPayload.js", import.meta.url), "utf8");
  assert.match(pay, /apparentDip = apparentDipOn\(s\.dip, s\.azimuth, azimuth\)/);
  assert.match(pay, /inSection/);
  const sw = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.match(sw, /row\.inSection \? tr\("\{label\}: parallel to the section, no trace", \{ label: row\.label \}\)/);
});
