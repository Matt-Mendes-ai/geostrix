// TASKS.csv #3874 (#3713) — the strip-log figure's key gives each assay bar's colour classes as the 3D legend words them.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const strip = fs.readFileSync(new URL("../src/components/StripLog.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const view = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the prop is the 3D View's class breaks per element", () => {
  assert.match(view, /assayClasses=\{\(sym\) => stripStyle\(sym\)\?\.breaks\}/); // #5779: its own classes, ticked or not
  assert.match(strip, /replaceElementId = null, assayClasses = null \}\)/);
});

test("one key row per assay bar with classes: <= first, a-b between, > last; the figure grows by 14 px a row", () => {
  assert.match(strip, /i === 0 \? `≤ \$\{word\(b\.max\)\}` : i === br\.length - 1 \? `> \$\{word\(br\[i - 1\]\.max\)\}` : `\$\{word\(br\[i - 1\]\.max\)\}–\$\{word\(b\.max\)\}`/);
  assert.match(strip, /const word = distinctBoundFormat\(br\.map\(\(b\) => b\.max\), fmtLegendValue\);/); // #5646
  assert.match(strip, /const keyH = \(hasCalc \? 38 : 0\) \+ keyRowsBefore\(classKeys\.length\) \* 16;/); // #4189: the wrapped rows (keyLayout); #3900: the key rows at 10 px
  assert.match(strip, /\{classKeys\.map\(\(k, ki\) =>/);
});

test("#5779 the key takes the unit of its column's head", () => {
  assert.match(strip, /const u = gradeUnitLabel\(t\.sym, elementUnits\[t\.sym\]\);/);
  assert.match(strip, /label: sym \? `\$\{sym\} \(\$\{gradeUnitLabel\(sym, elementUnits\[sym\]\)\}\)`/);
});
