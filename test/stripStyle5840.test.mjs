// TASKS.csv #5840 (c) — the strip log's class colours of an element that is not shown in 3D (lib/stripStyle.js, #5779). SYNTHETIC values only.
import test from "node:test";
import assert from "node:assert/strict";
import { stripStyleMaker } from "../src/lib/stripStyle.js";
import { assayColorFor } from "../src/lib/legendGroups.js";

const elements = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }];
const range = () => ({ min: 0, max: 100 });

test("#5840 an element not shown in 3D gets the classes ticking it would give, once", () => {
  const style = stripStyleMaker({}, ["Au"], elements, range), cu = style("Cu");
  assert.ok(cu.breaks.length >= 2, `${cu.breaks.length} classes`);
  assert.equal(style("Cu"), cu, "made once");
  assert.notEqual(assayColorFor(1, 1, cu), assayColorFor(99, 1, cu), "low and high grades differ");
});

test("#5840 its own classes are kept, shown or not; a shown element is left to the 3D View", () => {
  const own = { Cu: { breaks: [{ value: 5, color: "#112233" }] } }, style = stripStyleMaker(own, ["Au"], elements, range);
  assert.equal(style("Cu"), own.Cu);
  assert.equal(style("Au"), undefined);
});

test("#5840 no values yet: a style all the same", () => {
  assert.ok(stripStyleMaker({}, [], elements, () => null)("Au").breaks);
});
