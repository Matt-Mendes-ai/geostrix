// TASKS.csv #5145 (audit 40, GS-482) — the compositing cap survived a change of element while its conversion used the new element's unit: a 0.5 typed for an element shown in % meant
// 5,000 ppm, and 0.0005 ppm for one shown in ppb (a 5,000 ppm result was cut to 0.0005). The cap is kept in the stored unit, for the element it was typed for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromDisplay, toDisplay } from "../src/lib/displayUnits.js";

const s = readFileSync(new URL("../src/components/CompositingModal.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("a cap kept in the stored unit follows the display unit: 0.5 % is 5,000 ppm, and reads 5,000,000 ppb", () => {
  const stored = fromDisplay(0.5, "ppm", "%");
  assert.equal(stored, 5000);
  assert.equal(+toDisplay(stored, "ppm", "ppb").toPrecision(12), 5000000);
  assert.equal(+toDisplay(stored, "ppm", "%").toPrecision(12), 0.5);
});

test("the cap is state in the stored unit, the box is derived from it in the unit shown, and an element change clears it", () => {
  assert.match(s, /const \[capStored, setCapStored\] = useState\(null\)/);
  assert.doesNotMatch(s, /setCapValue/);
  assert.match(s, /const capValue = capStored == null \? null : \+toDisplay\(capStored, unit, shownUnit\)\.toPrecision\(12\)/);
  assert.match(s, /onChange=\{\(v\) => setCapStored\(v == null \? null : fromDisplay\(v, unit, shownUnit\)\)\}/);
  assert.match(s, /<select value=\{symbol\} onChange=\{\(e\) => \{ setSymbol\(e\.target\.value\); setCapStored\(null\);/);
});
