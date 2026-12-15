// TASKS.csv #4957 — an airborne height of zero is not replaced by 30 m. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { airHeight } from "../src/lib/temInvert.js";

test("#4957 zero is a height; blank or unreadable is the 30 m default", () => {
  assert.equal(airHeight(0), 0.01); assert.equal(airHeight("0"), 0.01); // the engine needs the system above the ground, as the ground loop's
  for (const v of ["", null, undefined, "x"]) assert.equal(airHeight(v), 30);
  assert.equal(airHeight("45"), 45);
  assert.match(readFileSync(new URL("../src/components/TemInvertPanel.jsx", import.meta.url), "utf8"), /h: airHeight\(st\.h\)/);
});
