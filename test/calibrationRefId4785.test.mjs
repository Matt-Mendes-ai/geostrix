// TASKS.csv #4785 — the calculator's outcrop references were named by their rank near the chosen hole (oc:0 = the nearest): after a change
// of hole the same id named another reading (90°/30° became 210°/65°) while the known dip and dip direction stayed those of the first. An
// outcrop reference is now named by its place in the whole list of measurements, so the selection keeps naming the reading whose angles
// are in the fields; one that is no longer among the new hole's nearest stays listed with its distance from that hole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nearbyOutcropRefs, outcropRefOf } from "../src/lib/coreCalcPick.js";

const outcrop = [
  { x: 799, y: 0, dip: 65, dipDir: 210, cls: "bedding" },
  { x: 1, y: 0, dip: 30, dipDir: 90, cls: "contact" },
  { x: 5000, y: 0, dip: 10, dipDir: 10, cls: "contact" },
  { x: 3, y: 0, dip: "", dipDir: 45, cls: "contact" }, // no dip: never offered
];
const A = { hole_id: "DH-23-001", x: 0, y: 0 }, B = { hole_id: "DH-23-002", x: 800, y: 0 };

test("an outcrop reference keeps its id whichever hole is chosen", () => {
  const a = nearbyOutcropRefs(outcrop, A), b = nearbyOutcropRefs(outcrop, B);
  assert.deepEqual(a.map((m) => m.id), ["oc:1", "oc:0"]);
  assert.deepEqual(b.map((m) => m.id), ["oc:0", "oc:1"]);
  const id = a[0].id;
  assert.deepEqual([outcropRefOf(outcrop, id).dipDir, outcropRefOf(outcrop, id).dip], [90, 30]); // the same reading from either hole
  assert.equal(b.find((m) => m.id === id).dipDir, 90);
  assert.equal(Math.round(b.find((m) => m.id === id).dist), 799);
});

test("the chosen reference stays listed after a change to a hole it is far from", () => {
  const C = { hole_id: "DH-23-003", x: 5000, y: 10 };
  assert.deepEqual(nearbyOutcropRefs(outcrop, C).map((m) => m.id), ["oc:2"]);
  const kept = nearbyOutcropRefs(outcrop, C, "oc:1");
  assert.deepEqual(kept.map((m) => m.id), ["oc:2", "oc:1"]);
  assert.ok(kept[1].dist > 4000 && kept[1].far === true);
  assert.equal(outcropRefOf(outcrop, "oc:3"), null); // no dip
  assert.equal(outcropRefOf(outcrop, "oc:9"), null);
  assert.equal(outcropRefOf(outcrop, "x"), null);
});

test("the calculator lists, picks and saves outcrop references by these ids", () => {
  const c = readFileSync(new URL("../src/components/CoreOrientationCalculator.jsx", import.meta.url), "utf8");
  assert.match(c, /nearbyOutcropRefs\(outcropMeasurements, collars\.find\(\(x\) => x\.hole_id === holeId\), selectedRefId\)/);
  assert.match(c, /const m = outcropRefOf\(outcropMeasurements, id\);/);
  assert.match(c, /nearbyOutcrop\.map\(\(m\) => <option key=\{m\.id\} value=\{m\.id\}>/);
  assert.doesNotMatch(c, /nearbyOutcrop\[Number\(id\.slice\(3\)\)\]/);
  assert.match(c, /outcrop measurement at \$\{Math\.round\(oc\.x\)\} E, \$\{Math\.round\(oc\.y\)\} N/);
});
