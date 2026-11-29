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
  assert.match(p, /tr\("\{n\} QA\/QC rows left out\.", /);
  assert.match(p, /return `\$\{parts\.join\("; "\)\}\. \$\{tr\("Trained on \{p\} points, \{c\} contacts\."/);
  const keys = ["{n} blocks of {c} m from {k} composites: {element} {min}–{max}{unit}.", "geoML reported: {w}.", "{n} blocks above the ground left out.", "{n} blocks over {range} m from any sample left out.",
    "{n} QA/QC rows left out.", "{n} duplicate rows dropped.", "{n} overlapping intervals averaged.", "{n} negative lab codes read as unassayed.", "Trained on {p} points, {c} contacts.",
    "{cells} blocks of {cell} m with the probability of {name} (showing ≥ 50%) and its uncertainty (hidden)"];
  for (const l of ["es", "pt", "fr", "ar"]) { const d = loc(l); for (const k of keys) assert.ok(d[k], `${l}: ${k}`); }
});
