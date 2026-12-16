// TASKS.csv #5208 — the manual's numbered section-selection figures: numbered in a fixed order, each with a full caption (method, units, source), the table it is drawn from, vector
// text in an inline SVG, in every language, and every number in the words is the engine's answer for the example's data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { MANUAL_FIGURES, figureNumber, figuresOf } from "../scripts/manual/figures.js";
import { EXAMPLE, SIMPLIFIED, selection, simplifiedSelection } from "../src/lib/sectionSelectionExample.js";

const page = (dir) => fs.readFileSync(new URL(`../website/${dir}help/strixviewer/section-window.html`, import.meta.url), "utf8");
const figures = (html) => html.match(/<figure class="fig numbered".*?<\/figure>/gs) || [];

test("the figures are numbered by their place in the list, and both belong to the section window's page", () => {
  assert.deepEqual(MANUAL_FIGURES.map((f) => f.id), ["section-selection", "section-selection-simple", "section-route"]);
  assert.equal(figureNumber("section-selection"), 1);
  assert.equal(figureNumber("section-selection-simple"), 2);
  assert.equal(figuresOf("section-window").length, 3); // the third: #5227, the whole route
});

test("the English page carries Figure 1 and Figure 2 with a caption, a source line and a data table", () => {
  const [f1, f2] = figures(page(""));
  assert.ok(f1 && f2, "two numbered figures");
  for (const [f, n] of [[f1, 1], [f2, 2]]) {
    assert.match(f, new RegExp(`<b>Figure ${n}\\.</b>`));
    assert.match(f, /<figcaption class="cap">/);
    assert.match(f, /<i>Source: example made for this manual/);
    assert.match(f, new RegExp(`<caption>Data for Figure ${n}</caption>`));
    assert.match(f, /role="img" aria-label="Plan of/); // a real alternative description
    assert.match(f, /<svg[^>]*>[\s\S]*<text[^>]*>[\s\S]*<\/svg>/); // inline SVG with real text: vector and searchable
    assert.doesNotMatch(f, /<img\b/); // no raster
  }
});

test("the numbers in the words and the table are the engine's, not typed", () => {
  const [f1, f2] = figures(page("")), sel = selection(EXAMPLE), inIds = sel.filter((s) => s.inside).map((s) => s.id);
  assert.match(f1, new RegExp(`Holes ${inIds.join(", ")} are on the section`));
  assert.match(f1, new RegExp(`${inIds.length} of ${sel.length} holes are`));
  assert.match(f1, /from 140 to 340 m down the hole/);
  for (const s of sel) assert.match(f1, new RegExp(`<th scope="row">${s.id}</th><td>${s.collar.x}</td><td>${s.collar.y}</td>`));
  const simple = simplifiedSelection(SIMPLIFIED), k = simple.filter((s) => s.inside).length;
  assert.match(f2, new RegExp(`${k} of ${simple.length} holes are`));
  assert.match(f2, /cannot say whether the trace of an angled hole enters a section \(hole H5 in Figure 1\)/); // names the first figure by its number
  assert.match(f2, /buffer ±20 m/);
});

test("the units and the reference are on the caption: metres, azimuth, north up, a local grid, made-up data", () => {
  const [f1] = figures(page(""));
  assert.match(f1, /azimuth 90°, length 200 m, buffer ±25 m/);
  assert.match(f1, /Local grid in metres, north up\. Made-up data, no real project\./);
  assert.match(f1, /Collar E \(m\)/);
  assert.match(f1, /Offset from the line \(m, \+ is left of A to B\)/);
});

test("Spanish, Portuguese, French and Arabic pages carry the same two figures in their own words, with the geometry left to right", () => {
  for (const [dir, figure, units] of [["es/", "Figura", "azimut 90°"], ["pt-br/", "Figura", "azimute 90°"], ["fr/", "Figure", "azimut 90°"], ["ar/", "الشكل", "السمت 90°"]]) {
    const fs2 = figures(page(dir));
    assert.equal(fs2.length, 3, dir);
    assert.match(fs2[0], new RegExp(`${figure} 1`), dir);
    assert.match(fs2[1], new RegExp(`${figure} 2`), dir);
    assert.ok(fs2[0].includes(units), `${dir}: ${units}`);
    assert.match(fs2[0], /dir="ltr"/, `${dir}: the drawing never mirrors`);
    assert.doesNotMatch(fs2[0], /Which holes are on a section/, `${dir}: translated title`);
  }
});

test("the figure is drawn on the shared figure tokens: no raw colour in its source", () => {
  const src = fs.readFileSync(new URL("../src/help/diagrams/sectionSelection.jsx", import.meta.url), "utf8").split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join("\n"); // the code, not its comments (which cite TASKS.csv #ids)
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(src, /\b(?:rgb|hsl)a?\(/);
  assert.doesNotMatch(src, /paintOrder|halo/, "a halo is a second copy of every label: the PDF would hold each word twice");
});
