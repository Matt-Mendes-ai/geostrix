// TASKS.csv #4289 (Kendal review) — the collar 'Class breaks' box read a decimal comma as a list separator ('1500,5' gave the breaks 5 and 1,500; '1.234,5;
// 1.800,5' gave 1.23, 1.8 and 5) with no word, and a break below the lowest hole value made an upside-down class. It reads the list as Grade stats'
// Cut-offs do (#4186), leaves out what is not read or lies outside the holes' values, and the box says so. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBreaks, parseBreaks, collarColouring } from "../src/lib/collarMapStyle.js";
import { parseBreaks as graduatedBreaks } from "../src/lib/mapGraduated.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4289 a decimal comma is a decimal; a mixed token is not guessed at", () => {
  assert.deepEqual(readBreaks("1500,5"), { values: [1500.5], rejected: [] });
  assert.deepEqual(readBreaks("0,5"), { values: [0.5], rejected: [] });
  assert.deepEqual(readBreaks("1.234,5; 1.800,5"), { values: [], rejected: ["1.234,5", "1.800,5"] });
  assert.deepEqual(parseBreaks("60, 50; 55 55"), [50, 55, 60]);
  assert.deepEqual(parseBreaks("320,480,680"), [320, 480, 680]);
  assert.deepEqual(graduatedBreaks("0,5 / 2,5"), [0.5, 2.5], "the map layer and contour boxes read it alike");
});

test("#4289 breaks at or beyond the holes' values are left out of the legend, and said", () => {
  const holes = [1045, 1525, 1710, 2040, 2080].map((v, i) => ({ hole_id: `DH-23-00${i + 1}`, v }));
  const values = new Map(holes.map((h) => [h.hole_id, h.v]));
  const c = collarColouring(holes, { values, breaks: parseBreaks("0,5; 1500,5; 5000") });
  assert.deepEqual(c.outside, [0.5, 5000]);
  assert.deepEqual(c.legend.map((l) => l.label), ["1,045 – 1,500.5 (1)", "> 1,500.5 – 2,080 (4)"]);
});

test("#4289 the plan's box is marked when something is left out", () => {
  const p = src("components/MapsPlanView.jsx");
  assert.ok(p.includes("useMemo(() => readBreaks(breaksText), [breaksText])"));
  assert.ok(p.includes('aria-invalid={breaksLeft.length > 0} title={breaksLeft.length ? tr("Left out: {list}.", { list: breaksLeft.join("; ") }) : undefined}'));
});
