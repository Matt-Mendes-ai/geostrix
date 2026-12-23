// TASKS.csv #5526 — past the 16 palette colours a unit's colour is an hsl(...) string: the section fill was one grey.
import { test } from "node:test";
import assert from "node:assert/strict";
const { cssRgb, sectionPixels } = await import("../src/lib/modelSection.js");

test("hex and hsl colours are both read", () => {
  assert.deepEqual(cssRgb("#ff8000"), [255, 128, 0]);
  assert.deepEqual(cssRgb("#f80"), [255, 136, 0]);
  assert.deepEqual(cssRgb("hsl(0, 100%, 50%)"), [255, 0, 0]);
  assert.deepEqual(cssRgb("hsl(120, 100%, 25%)"), [0, 128, 0]);
  assert.deepEqual(cssRgb("hsl(240, 50%, 60%)"), [102, 102, 204]);
  assert.equal(cssRgb("teal-ish"), null);
});

test("the section fill takes an hsl unit colour", () => {
  const px = sectionPixels({ nx: 1, ny: 1, nodes: [{ i: 0, j: 0 }] }, [1], () => "hsl(120, 100%, 25%)");
  assert.deepEqual([...px], [0, 128, 0, 255]);
});
