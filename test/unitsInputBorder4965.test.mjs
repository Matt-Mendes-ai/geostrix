// TASKS.csv #4965 — the Geophysics survey card's Units field (#3730) spread numInput (the `border` shorthand) and added `borderStyle: "dashed"`
// only while the units were guessed. React warns ("Removing borderStyle border…") when a longhand next to a shorthand comes and goes on
// a rerender, which it did when a guessed unit was typed over (seen in side 2's batch 29 live check). The dashed look is now the shorthand
// itself, so the style object always has the same keys.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

const src = geophysicsSource();
const line = src.split(/\r?\n/).find((l) => l.includes('aria-label={tr("Units of'));

test("the Units field's style never adds or drops a border longhand", () => {
  assert.ok(line, "the Units input");
  assert.doesNotMatch(line, /borderStyle|borderColor|borderWidth/);
  assert.match(line, /border: meta\.unitsGuessed \? "1px dashed var\(--color-border\)" : "1px solid var\(--color-border\)"/);
});

test("guessed and set give style objects with the same keys (the switch React checks)", () => {
  const numInput = { flex: 1, minWidth: 0, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4 };
  const style = (unitsGuessed) => ({ ...numInput, width: 58, flex: "none", border: unitsGuessed ? "1px dashed var(--color-border)" : "1px solid var(--color-border)" });
  assert.deepEqual(Object.keys(style(true)), Object.keys(style(false)));
  assert.match(src, /const numInput = \{[^}]*border: "1px solid var\(--color-border\)"/); // the shorthand it overrides
});
