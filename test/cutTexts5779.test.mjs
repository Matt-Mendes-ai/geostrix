// TASKS.csv #5779 — no words cut in the Targeting and Geology map panels, in any language: a pair of boxes with a list in it stands side by side only while the chosen words fit, a list's
// long words went to a grey note or a group heading, and a layer's name shows whole. The widths themselves were measured in the built app at 1,366 and 1,024 px.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"), css = read("styles/app.css");
const panels = ["EvidenceOverlayPane", "UndrilledZonesPane", "ProbableGradePanel", "DrillProgramSection"].map((f) => [f, read(`components/${f}.jsx`)]);

test("a pair with a list in it wraps by the width of its words: a list is as wide as what is chosen, and no pair with a list is a fixed grid", () => {
  assert.match(css, /\.tl-pair:has\(select\) \{ display: flex; flex-wrap: wrap;/);
  assert.match(css, /\.tl-pair:has\(select\) > \* \{ flex: 1 1 [^;]+; min-width: auto; max-width: 100%; \}/);
  assert.match(css, /\.tl-box select \{ field-sizing: content; max-width:/);
  const evidence = panels[0][1]; // its own inline grid is left for two numbers only
  for (const [, open, body] of evidence.matchAll(/<div (style=\{(?:[^{}]*\b)?pair\b[^}]*\})>([\s\S]*?)<\/div>/g)) assert.doesNotMatch(body, /<select|pick\(/, open);
  assert.equal(evidence.split('"tl-pair"').length - 1, 5);
});

test("the grade model's list reads Au, Ag…: how each is made is its group's heading, and a grey note where there is room", () => {
  const g = panels[2][1];
  assert.match(g, /<optgroup label=\{tr\("2 m composites"\)\}>\{options\.filter\(\(o\) => o\.id\.startsWith\("fit:"\)\)\.map\(\(o\) => <option key=\{o\.id\} value=\{o\.id\}>\{o\.element\}<\/option>\)\}<\/optgroup>/);
  assert.match(g, /<NotedBox note=\{!half && /); assert.ok(g.includes("modelField={modelField(true)}"));
  const u = panels[1][1]; assert.match(u, /s\.id === unitId [^?]*\? s\.name :/); assert.match(u, /<NotedBox note=\{unit && !crossing\.has\(unit\.id\) && !volumeWithheld\(unit\) \? mm3\(/); // a withheld volume stays withheld (#5540)
});

test("a map layer's name and an evidence's show whole, on as many lines as they take", () => assert.match(css, /\[data-evidence-card\] \.sp-two > span, \[data-map-card\] \.sp-two > span \{ white-space: normal; overflow-wrap: anywhere; \}/));

test("the opened File CRS says its whole sentence", () => assert.match(read("components/SurfaceMappingPanel.jsx"), /<AdvancedFold data-fine-tune="geomap"[^\n]*\n\s*<SourceCrsField line /));
