// TASKS.csv #4137 — geoML's run-status text after a grade run (the string PredictivePanel.jsx returns into the "geoML — {label}: {note}" notice) was one
// English paragraph of about 90 words, glued from template strings: never translated. It is whole sentences through tr() now, and shorter: the
// blocks shown, the hidden P90 - P10 model and the shells are in the Result block, not repeated.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const p = readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const loc = (l) => JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));

test("the grade run's notice is tr() sentences; no English template sentence is left in it", () => {
  const i = p.indexOf('return `${tr("{n} blocks of {c} m from {k} composites: {element} {min}–{max}{unit}."');
  assert.ok(i > 0, "the grade run returns its sentence through tr()");
  const line = p.slice(i, p.indexOf("\n", i));
  for (const gone of ["sample intervals", "showing the top quarter", "simulations added (hidden)", "geoML reported: ${", "Not a Mineral Resource estimate.`"]) assert.ok(!line.includes(gone), gone);
  assert.match(line, /tr\("geoML reported: \{w\}\.", \{ w: res\.data_warnings\.join\("; "\) \}\)/);
  assert.match(line, / \$\{tr\("Not a resource estimate\."\)\}`;$/);
});

test("the blocks left out and the data clean-up are sentences through tr(), in every language", () => {
  assert.match(p, /if \(r\.air\) out\.push\(tr\("\{n\} blocks above the ground left out\."/);
  assert.match(p, /if \(r\.far\) out\.push\(tr\("\{n\} blocks over \{range\} m from any sample left out\."/);
  assert.ok(!/`; left out \$\{/.test(p), "the old English clip note is gone");
  assert.match(p, /"\{n\} QA\/QC rows left out\."/);
  assert.match(p, /return `\$\{parts\.join\("; "\)\}\. \$\{tr\("Trained on \{p\} points, \{c\} contacts\."/);
  const keys = ["{n} blocks of {c} m from {k} composites: {element} {min}–{max}{unit}.", "geoML reported: {w}.", "{n} blocks above the ground left out.", "{n} blocks over {range} m from any sample left out.",
    "{n} QA/QC rows left out.", "Duplicate rows dropped: {n}.", "Overlapping intervals averaged: {n}.", "Negative lab codes read as unassayed: {n}.", "Trained on {p} points, {c} contacts.",
    "{cells} blocks of {cell} m with the probability of {name} (showing ≥ 50%) and its uncertainty (hidden)"];
  for (const l of ["es", "pt", "fr", "ar"]) { const d = loc(l); for (const k of keys) assert.ok(d[k], `${l}: ${k}`); }
});

// #5580 follow-up — "1 QA/QC rows left out." in a real run: that note has a singular, its three sisters read right for any count
test("the clean-up notes of a grade run read right for one, in every language", () => {
  const i = p.indexOf("const cleaned = ["), block = p.slice(i, p.indexOf("].filter(Boolean)", i));
  const said = (n) => new Function("tr", "left", "stats", "conflicts", `return [${block.slice(block.indexOf("[") + 1)}].filter(Boolean)`)((k, v) => k.replace("{n}", v.n), n, { duplicatesSkipped: n, negativeValues: n }, n);
  const rest = (n) => [`Duplicate rows dropped: ${n}.`, `Overlapping intervals averaged: ${n}.`, `Negative lab codes read as unassayed: ${n}.`];
  assert.deepEqual(said(0), []);
  assert.deepEqual(said(1), ["1 QA/QC row left out.", ...rest(1)]);
  assert.deepEqual(said(2), ["2 QA/QC rows left out.", ...rest(2)]);
  const one = "{n} QA/QC row left out.", many = "{n} QA/QC rows left out.";
  for (const l of ["es", "pt", "fr", "ar"]) { const d = loc(l); assert.ok(d[one]?.includes("{n}"), `${l}: ${one}`); assert.notEqual(d[one], d[many], l); }
});
