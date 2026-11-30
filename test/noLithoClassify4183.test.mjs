// TASKS.csv #4183 (the #4143 Kendal review) — Jensen wrote a 'Lithology (geochem)' layer calling all 2,486 m of porphyry core "tholeiitic basalt" with one click and no question (the project had no
// lithology logged), and Geochem opened on the VMS Alteration Box Plot with 99 % of the samples at CCPI above 90: nothing asked how the samples were read. A volcanic classifier on a project with
// NO lithology logged now asks first (as the logged case asks which codes are volcanic, and AI / CCPI asks for a protolith), and the tab opens on the neutral X-Y scatter when no lithology is
// logged at all: no deposit style assumed. The component's behaviour is source-pinned here and walked in the live app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { GEOCHEM_METHODS } from "../src/lib/geochemDiagrams.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const g = read("../src/modules/GeochemModule.jsx");

test("the volcanic classifiers are the ones that ask: Winchester and Jensen are volcanicOnly, AI / CCPI is not (it asks for a protolith itself)", () => {
  assert.deepEqual(Object.keys(GEOCHEM_METHODS).filter((k) => GEOCHEM_METHODS[k].volcanicOnly).sort(), ["litho_jensen", "litho_winchester"]);
  assert.ok(!GEOCHEM_METHODS.alteration_boxplot.volcanicOnly);
});

test("runMethod asks before a volcanic classifier writes a layer on a project with no lithology logged, and says so in every language", () => {
  const ask = g.match(/if \(method\.volcanicOnly && !volcanic && !\(layers\.litho \|\| \[\]\)\.length && !await askConfirm\(tr\("No lithology logged: read every sample as volcanic\?"\)\)\) return;/);
  assert.ok(ask, "the question, answered No: nothing is written");
  // it comes after the logged-codes question and before the layer is replaced or written
  const iLogged = g.indexOf("if (method.volcanicOnly && !volcanic && (layers.litho || []).length) {");
  assert.ok(iLogged > 0 && g.indexOf(ask[0]) > iLogged, "after the logged case");
  assert.ok(g.indexOf(ask[0]) < g.indexOf("// TASKS.csv #503 — the box plot needs its protolith set-up first"), "before the box plot set-up and any write");
  assert.ok(g.indexOf(ask[0]) < g.indexOf("Replace the {n} intervals already in the {v} layer?"), "before the layer is replaced");
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(read(`../src/locales/${l}.json`))["No lithology logged: read every sample as volcanic?"], l);
});

test("the opening check puts a project with no lithology log on the X-Y scatter, not the VMS box plot (the other conditions are #2911's)", () => {
  assert.match(g, /if \(diagramId === "boxplot" && \(diagSurface \|\| !\(layers\?\.litho \|\| \[\]\)\.length \|\| noVolcanicCodes\(\(layers\?\.litho \|\| \[\]\)\.map\(\(r\) => r\.value\)\) \|\| BULK_COMMODITIES\.has\(leadFor\(dAssays, dEls\)\)\)\) setDiagramId\("xy"\);/);
});
