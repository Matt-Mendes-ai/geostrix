// TASKS.csv #5938 (usability review of v0.2.47) — "Hole length" in the collar import said no unit: the choice is under Fine-tune, and a length in feet was loaded as metres unseen.
// The label carries the unit the lengths are read in, whatever decided it: the choice, the header, the units row or the project.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as U from "../src/lib/headerUnits.js";

const mark = (length, o = {}, crsFeet = false) => U.unitMark(U.importUnitPlan({ target: "collars", mapping: { hole_id: "h", x: "x", y: "y", z: "z", length }, ...o }, crsFeet), "length");

test("#5938 metres unless something says feet, and it follows the choice", () => {
  assert.equal(mark("length"), " (m)");
  assert.equal(mark("length", { units: "ft" }), " (ft)");
  assert.equal(mark("length", { units: "m" }), " (m)");
  assert.equal(mark("TD_ft"), " (ft)");
  assert.equal(mark("TD_ft", { units: "m" }), " (m)");
  assert.equal(mark("length", { rowUnits: { length: "ft" } }), " (ft)");
});

test("#5938 a project in feet: no unit while the dialog asks, then the one chosen", () => {
  assert.equal(mark("length", {}, true), "");
  assert.equal(mark("length", { units: "ft" }, true), " (ft)");
  assert.equal(mark("length", { units: "m" }, true), " (m)");
  assert.equal(mark("TD_m", {}, true), " (m)");
});

test("#5938 no length column, no unit", () => assert.equal(mark(""), ""));

test("#5938 the dialog puts it on the label and in the list's name", () => {
  const s = readFileSync(new URL("../src/components/ImportMappingModal.jsx", import.meta.url), "utf8");
  assert.ok(s.includes('const lengthUnit = unitMark(unitsFor, "length");'));
  assert.ok(s.includes('{shortName(tr(f.label))}{f.key === "length" && lengthUnit && <bdi>{lengthUnit}</bdi>}'));
  assert.ok(s.includes('aria-label={tr(f.label) + (f.key === "length" ? lengthUnit : "")}'));
});
