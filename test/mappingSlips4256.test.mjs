// TASKS.csv #4256 (Kendal review, Geological Mapping) — small slips: the ones changed here. Synthetic text only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { attributeFields } from "../src/lib/viewer/identify.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("(5) Identify prints a field named like an identifier as text, not as a quantity", () => {
  const f = Object.fromEntries(attributeFields({ Sample_ID: 60010605, "Station No": 1234567, Easting: 1234567, Year: 1984, Count: 250000 }));
  assert.equal(f.Sample_ID, "60010605");
  assert.equal(f["Station No"], "1234567");
  assert.equal(f.Year, "1984");
  assert.match(f.Easting, /1.234.567/, "a coordinate is still a number with separators");
  assert.match(f.Count, /250.000/);
});

test("(1) (3) (6) (7) (11) (13) the wiring of the small slips", () => {
  const v = src("modules/ViewerModule.jsx");
  assert.match(v, /<span style=\{\{ flexShrink: 0, whiteSpace: "nowrap", color: "var\(--color-text\)" \}\}>\{tr\("\{n\} surface samples"/);
  assert.match(v, /<span style=\{\{ flex: 1, minWidth: 0, textAlign: "right", color: "var\(--color-text-muted\)" \}\}>\{tr\("kept a readable size at any zoom"\)/);
  assert.match(src("components/Ribbon.jsx"), /querySelectorAll\("\.ge-ribbon-btn:not\(\.ge-ribbon-more-btn\)"\)/);
  const s = src("components/SurfaceMappingPanel.jsx");
  assert.match(s, /if \(l\.interpretation\) return tr\(one \? "\{n\} type" : "\{n\} types", \{ n \}\);/); // three line types, not three units
  assert.match(s, /\{pendingNow \? \(<>/); // the column check, then the sets again: a reading added to a set shows them (#5779; it was a step's result key)
  assert.match(s, /\{!pendingStruct\.cols\.dip && <div role="status"[^>]*>\{tr\("No dip column found\."\)\}<\/div>\}/);
  assert.match(s, /tr\(pendingStruct\.rows\.length === 1 \? "\{name\}: \{rows\} row — check the columns" : "\{name\}: \{rows\} rows — check the columns"/);
  assert.match(src("modules/GeochemModule.jsx"), /\.map\(\(\[m, k\]\) => `\$\{m\} \(\$\{k\}\)`\)\.join\(", "\)/);
});

test("(2) (9) (12) the select shrinks to the sidebar, the net points at the tool by its name, the placeholder is the name alone", () => {
  assert.match(src("components/SurfaceAnomalyControls.jsx"), /fontFamily: "inherit", minWidth: 0, maxWidth: "100%" \}/);
  assert.match(src("components/StereonetModal.jsx"), /tr\("Outcrop: Geological Mapping › Outcrop structures\."\)/);
  const p = src("components/InterpretPane.jsx");
  assert.match(p, /<UnitBox label=\{`\$\{label\} \(°\)`\}/); // #5779: the name is over the box, the unit in it
  assert.match(p, /aria-label=\{label\} title=\{tr\("\{v\} \(optional\)", \{ v: label \}\)\}/);
});
