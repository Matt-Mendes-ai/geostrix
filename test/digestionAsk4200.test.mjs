// TASKS.csv #4200 (remainder of #4183, the Kendal review: 1,220 aqua-regia core samples read as tholeiitic basalt, CCPI above 90 for 99 %, and nothing asked or said how they were digested) — the digestion is asked
// once, when a classifier is opened and the file names no method; aqua regia leaves the silicate majors (Al, Na, K, Mg, Ti) short, so a classifier that writes a layer is confirmed first and the warning covers them. SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { partialDigestionFor, partialMajorsFor, digestionUnknownFor, DIGESTION_ANSWERS, MAJOR_PARTIAL_ELEMENTS, AQUA_REGIA } from "../src/lib/digestion.js";

const el = (symbol, methods) => ({ symbol, unit: "ppm", ...(methods ? { methods } : {}) });
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("aqua regia leaves the silicate majors short, four-acid does not; the resistant elements as before", () => {
  const ar = [el("Al", ["aqua regia"]), el("Na", ["ME-ICP41"]), el("K", ["AQ250"]), el("Mg", ["aqua regia"]), el("Ti", ["aqua regia"]), el("Fe", ["aqua regia"]), el("Zr", ["aqua regia"])];
  assert.deepEqual(partialDigestionFor(ar, ["Al", "Na", "K", "Mg", "Ti", "Fe", "Zr"]).map((x) => x[0]), ["Al", "Na", "K", "Mg", "Ti", "Zr"], "Fe is not one");
  const fa = [el("Al", ["four-acid"]), el("K", ["ME-MS61"]), el("Zr", ["four-acid"])];
  assert.deepEqual(partialDigestionFor(fa, ["Al", "K", "Zr"]).map((x) => x[0]), ["Zr"], "four-acid dissolves the majors, not the zircon");
  assert.deepEqual(partialDigestionFor([el("Al", ["fusion"]), el("Zr", ["fusion"])], ["Al", "Zr"]), []);
  assert.deepEqual(partialMajorsFor(ar, ["Al", "Fe", "Zr", "K"]).map((x) => x[0]), ["Al", "K"]);
  assert.ok(MAJOR_PARTIAL_ELEMENTS.has("Ti") && AQUA_REGIA.test("ME-MS41") && !AQUA_REGIA.test("ME-MS61") && !AQUA_REGIA.test("fusion"));
});

test("the question is for the elements the digestion matters for that have no kept method", () => {
  const els = [el("Al"), el("Na", []), el("K", ["unknown"]), el("Zr", ["four-acid"]), el("Cu")];
  assert.deepEqual(digestionUnknownFor(els, ["Al", "Na", "K", "Zr", "Cu", "Ba", "Mg"]), ["Al", "Na"], "an answer (even 'unknown') is not asked again; Cu and an absent Mg do not matter");
  assert.deepEqual(DIGESTION_ANSWERS.map((a) => a[0]), ["four-acid", "aqua regia", "fusion", "unknown"]);
  // the answers read as the methods they stand for
  assert.deepEqual(partialDigestionFor([el("Al", ["aqua regia"])], ["Al"]).length, 1);
  assert.deepEqual(partialDigestionFor([el("Zr", ["four-acid"])], ["Zr"]).length, 1);
  assert.deepEqual(partialDigestionFor([el("Zr", ["unknown"]), el("Al", ["unknown"])], ["Zr", "Al"]), []);
});

test("wiring: a classifier asks once, stores the answer on the elements, confirms before a layer on aqua regia; the classifier reads the assays' elements", () => {
  const g = read("../src/modules/GeochemModule.jsx");
  const a = g.indexOf("const runMethod = async"), b = g.indexOf("setNotices((p) => [...p, notice(\"{n} QC insert(s)", a);
  const f = g.slice(a, b);
  assert.match(f, /let els = assayElements;/);
  assert.match(f, /const missing = method\.requires\.filter\(\(s\) => !assaySymSet\.has\(s\)\);/, "the drill assays' elements, not the diagram source's (#4203)");
  assert.match(f, /const unknown = digestionUnknownFor\(els, method\.requires\);/);
  assert.match(f, /askChoice\(tr\("How were these assays digested\?"\), DIGESTION_ANSWERS\.map\(/);
  assert.match(f, /setAssayElements\(\(prev\) => prev\.map\(\(e\) => \(unknown\.includes\(e\.symbol\) \? \{ \.\.\.e, methods: \[how\] \} : e\)\)\);/);
  assert.match(f, /if \(how == null\) return;/);
  assert.match(f, /majors\.length && !await askConfirm\(tr\("Aqua regia leaves \{list\} short: the layer would show the digestion, not the rock\. Write it anyway\?"/);
  assert.match(g, /const pd = partialDigestionFor\(els, method\.requires\);/);
});

test("the warning names the majors too, and the new words are in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${l}.json`));
    for (const k of ["How were these assays digested?", "Four-acid", "Aqua regia", "Fusion", "Not known", "Aqua regia leaves {list} short: the layer would show the digestion, not the rock. Write it anyway?",
      "Partial digestion: {list}. Classifiers and immobile-element diagrams need a total digestion: four-acid or aqua regia leaves zircon, and aqua regia silicates, undissolved."]) assert.ok(d[k], `${l}: ${k}`);
  }
});
