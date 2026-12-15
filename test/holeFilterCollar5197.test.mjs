// TASKS.csv #5197 (audit GS-532) — a collar's own length / depth / dip: an attribute of the same name (empty, or a raw positive-down dip) took
// over from the canonical value, so a 400 m collar with an empty Length attribute failed length>300 and a 70° collar with DIP=70 failed dip<-60.
// The built-in fields now read the canonical value first (the attribute when there is none); a source attribute is reached on its own as attr.<name>.
import test from "node:test";
import assert from "node:assert/strict";
import { collarNumber, holesForFilter } from "../src/lib/holeFilter.js";

test("#5197 an empty Length attribute does not hide the collar's length", () => {
  const c = { hole_id: "A", length: 400, attrs: { Length: "" } };
  assert.equal(collarNumber(c, "length"), 400);
  assert.deepEqual(holesForFilter([c], "length>300").holes.map((h) => h.hole_id), ["A"]);
});

test("#5197 a raw positive-down DIP attribute does not override the displayed dip", () => {
  const a = { hole_id: "A", dip: 70, attrs: { DIP: "70" } }, b = { hole_id: "B", dip: 70, attrs: {} };
  assert.equal(collarNumber(a, "dip"), -70);
  assert.deepEqual(holesForFilter([a, b], "dip<-60").holes.map((h) => h.hole_id), ["A", "B"]);
});

test("#5197 survey-derived orientation is read when the file has no dip column; an attribute is the fallback, not the rule", () => {
  assert.equal(collarNumber({ dip: 55, azimuth: 120, attrs: {} }, "azimuth"), 120);
  assert.equal(collarNumber({ attrs: { Dip: "-65" } }, "dip"), -65, "no canonical dip: the attribute is read as written");
  assert.equal(collarNumber({ length: 400, attrs: { Length: "250" } }, "length"), 400);
});

test("#5197 a source attribute of a built-in name is filtered on its own with attr.<name>", () => {
  const c = { hole_id: "A", length: 400, attrs: { Length: "250" } };
  assert.equal(collarNumber(c, "attr.length"), 250);
  assert.equal(holesForFilter([c], "attr.length<300").holes.length, 1);
  assert.equal(holesForFilter([c], "attr.length>300").holes.length, 0);
  assert.ok(Number.isNaN(collarNumber({ length: 400, attrs: {} }, "attr.length")), "no such attribute");
});

test("#5197 other attributes read as before", () => {
  assert.equal(collarNumber({ attrs: { Year: " 2019 " } }, "year"), 2019);
  assert.ok(Number.isNaN(collarNumber({ attrs: { year: "n/a" } }, "year")));
});
