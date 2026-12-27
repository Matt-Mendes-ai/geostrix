// TASKS.csv #4255 (Kendal review) — Interpret's Dip and Dip direction were plain text boxes: '45,5' stayed as typed and Finish said a range sentence that named neither box.
// They are the comma-aware number box now (0 to 90, 0 to 360). Synthetic text only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDecimal } from "../src/lib/parseDecimal.js";
import { attitudeAttrs } from "../src/lib/interpretation.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("a decimal comma reads as a number, and the stored attitude is the same as with a point", () => {
  assert.equal(parseDecimal("45,5").value, 45.5);
  assert.equal(parseDecimal("135").value, 135);
  const a = attitudeAttrs("fault", String(parseDecimal("45,5").value), String(parseDecimal("135").value));
  assert.deepEqual(a, attitudeAttrs("fault", "45.5", "135"));
  assert.equal(a.dip, 45.5); assert.equal(a.dip_dir, 135);
});

test("wiring: both boxes are NumberInput with their ranges, writing the layer's own string state", () => {
  const p = src("components/InterpretPane.jsx");
  // one box for both since #5779: angleBox(label, value, max, set), a UnitBox (tileParts.jsx: a NumberInput that may stay empty)
  assert.match(p, /<UnitBox label=[^\n]* min=\{0\} max=\{max\} value=\{value !== "" && Number\.isFinite\(Number\(value\)\) \? Number\(value\) : null\} onChange=\{\(v\) => set\(v == null \? "" : String\(v\)\)\}/);
  assert.ok(p.includes("angleBox(tr(attitude[2]), angle, 90, setAngle)") && p.includes("angleBox(tr(attitude[3]), direction, 360, setDirection)"));
  assert.ok(!/<input value=\{angle\}/.test(p) && !/<input value=\{direction\}/.test(p));
});
