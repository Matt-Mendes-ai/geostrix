// TASKS.csv #4768 (Codex audit 16, GS-130) — 'Load from view' put a column break back on every row of the same label, so a break on 'A' in
// Lithology also landed on 'A' in Alteration. It now goes back to the same row: its group, its label and which row of that label it is.
// Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import { toggleColumnBreak, startsColumn, carryColumnBreaks } from "../src/lib/legendColumns.js";

const H = (label) => [label, null, { heading: true }];
const breaksOf = (items) => items.map((it, i) => (startsColumn(it) ? i : -1)).filter((i) => i >= 0);

test("a break on 'A' in one group stays off 'A' in the other", () => {
  const rows = [H("Lithology"), ["A", "#111"], ["B", "#222"], H("Alteration"), ["A", "#333"], ["C", "#444"]];
  const kept = carryColumnBreaks(toggleColumnBreak(rows, 1), rows.map((r) => r.slice()));
  assert.deepEqual(breaksOf(kept), [1]);
});

test("groups reordered: the break follows its own row", () => {
  const rows = [H("Lithology"), ["A", "#111"], ["B", "#222"], H("Alteration"), ["A", "#333"], ["C", "#444"]];
  const old = toggleColumnBreak(rows, 4); // Alteration's A
  const fresh = [H("Alteration"), ["A", "#333"], ["C", "#444"], H("Lithology"), ["A", "#111"], ["B", "#222"]];
  assert.deepEqual(breaksOf(carryColumnBreaks(old, fresh)), [1]);
});

test("a label twice in one group: only the same occurrence takes the break", () => {
  const rows = [H("Veins"), ["Q", "#111"], ["Q", "#222"], ["Q", "#333"]];
  assert.deepEqual(breaksOf(carryColumnBreaks(toggleColumnBreak(rows, 2), rows.map((r) => r.slice()))), [2]);
});

test("rows before the first heading, and a heading's own break, are kept as before", () => {
  const rows = [["A", "#111"], ["A", "#222"], H("Alteration"), ["A", "#333"]];
  const old = toggleColumnBreak(toggleColumnBreak(rows, 1), 2);
  assert.deepEqual(breaksOf(carryColumnBreaks(old, rows.map((r) => r.slice()))), [1, 2]);
  const fresh = [["A", "#111"], H("Alteration"), ["A", "#333"]];
  assert.deepEqual(breaksOf(carryColumnBreaks(old, fresh)), [1], "the second A is gone, and its break; the heading keeps its own");
});
