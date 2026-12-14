// TASKS.csv #4791 — distToRings measured only the edges between listed vertices, so a ring stored without its first vertex repeated at
// the end lost its closing edge: 10 m west of a 1,000 m square's west side read 500.1 m, and three contacts there gave no sheet
// suggestion (with the vertex repeated, 10 m and a suggestion). Containment already closed rings; the distance now does too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { distToRings, contactOrientationNear } from "../src/lib/sheetFromContacts.js";

const open = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]]; // starts along the south edge; west edge is the closing one
const closed = [...open, [0, 0]];
const near = (a, b) => Math.abs(a - b) < 1e-9;

test("the closing edge counts, with or without the repeated vertex", () => {
  assert.ok(near(distToRings(-10, 500, [open]), 10), `${distToRings(-10, 500, [open])}`);
  assert.ok(near(distToRings(-10, 500, [closed]), 10));
  assert.ok(near(distToRings(500, 1010, [open]), 10));
  assert.equal(distToRings(500, 500, [open]), 0);
  assert.ok(near(distToRings(-300, 500, [open]), 300));
});

test("a hole ring without its repeated vertex: its closing edge counts too", () => {
  const hole = [[400, 400], [600, 400], [600, 600], [400, 600]];
  assert.ok(near(distToRings(410, 500, [open, hole]), 10), `${distToRings(410, 500, [open, hole])}`); // inside the hole, 10 m from its west side
  assert.ok(near(distToRings(410, 500, [closed, [...hole, hole[0]]]), 10));
});

test("three contacts 10 m off the closing edge give the same suggestion either way; 260 m off, none", () => {
  const rows = (x) => [[40, 250, 490], [38, 262, 500], [41, 255, 510]].map(([dip, dipDir, y]) => ({ x, y, dip, dipDir, cls: "contact" }));
  const layer = (ring) => ({ features: [{ attributes: { U: "PEG" }, parts: [ring] }] });
  const a = contactOrientationNear(rows(-10), layer(open), "U", ["PEG"]), b = contactOrientationNear(rows(-10), layer(closed), "U", ["PEG"]);
  assert.ok(a && a.n === 3, JSON.stringify(a));
  assert.deepEqual(a, b);
  assert.equal(contactOrientationNear(rows(-260), layer(open), "U", ["PEG"]), null);
  assert.equal(contactOrientationNear(rows(-260), layer(closed), "U", ["PEG"]), null);
});
