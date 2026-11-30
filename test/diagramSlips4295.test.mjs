// TASKS.csv #4295 — two slips of #4203 (the diagrams reading surface samples): the multi-element diagram's cap line said 'spread evenly across 495 hole(s)' for rocks (each sample its own group), and the
// Lithology filter said 'no log loaded' for rocks with no text column to filter by. SYNTHETIC (source pins).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the cap line names no holes: it counts the samples drawn, in every language", () => {
  const p = read("../src/components/GeochemPlot.jsx");
  assert.match(p, /\{tr\("\{shown\} of \{total\} samples drawn, spread evenly\.", \{ shown: shown\.length, total: lines\.length \}\)\}/);
  assert.match(p, /const \{ shown \} = useMemo\(\(\) => spreadLines\(lines, MAX_LINES,/);
  assert.ok(!/hole\(s\)", \{ shown/.test(p));
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${l}.json`));
    assert.ok(d["{shown} of {total} samples drawn, spread evenly."], l);
    assert.ok(!("{shown} of {total} samples drawn, spread evenly across {groups} hole(s)" in d), `${l}: the old key is renamed`);
  }
});

test("the Lithology filter is out of the way when surface samples have no text column to filter by", () => {
  const g = read("../src/modules/GeochemModule.jsx");
  assert.match(g, /<div data-lith-menu="" style=\{\{ position: "relative", display: diagSurface && !rockField \? "none" : "flex"/);
  assert.match(g, /const hasLithLog = diagSurface \? !!rockField : \(layers\?\.litho \|\| \[\]\)\.length > 0;/);
});
