// TASKS.csv #5595 — a planned hole that runs past the end of a section line was drawn on over the plot's frame (218 m past it in the review's section):
// it is cut at the frame as drilled holes are, and its names stand on the part that is drawn
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { visibleEnds } from "../src/lib/sectionPath.js";

const frame = [0, 0, 100, 100];

test("#5595 the ends of what shows: the trace is cut where it leaves the frame, between its points too", () => {
  assert.deepEqual(visibleEnds([[50, 10], [150, 60]], frame), [[50, 10], [100, 35]]);
  assert.deepEqual(visibleEnds([[140, 10], [60, 50], [40, 140]], frame), [[100, 30], [60 - 20 * 50 / 90, 100]]);
  assert.deepEqual(visibleEnds([[-50, 50], [150, 50]], frame), [[0, 50], [100, 50]]); // no point of it inside
  assert.deepEqual(visibleEnds([[10, 10], [20, 30]], frame), [[10, 10], [20, 30]]);
});

test("#5595 none of it inside: nothing", () => {
  assert.equal(visibleEnds([[150, 10], [200, 60]], frame), null);
  assert.equal(visibleEnds([], frame), null);
  assert.deepEqual(visibleEnds([[5, 5]], frame), [[5, 5], [5, 5]]);
  assert.equal(visibleEnds([[500, 5]], frame), null);
});

test("#5595 the section cuts a planned hole, its crossings' names and its own name at the frame", () => {
  const s = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(s, /<g key=\{`ph\$\{i\}`\} data-planned="" clipPath=\{`url\(#\$\{plotClipId\}\)`\}>/);
  assert.match(s, /if \(labelled\.has\(k\) && inPlot\(\[x, y\]\)\) floatLabels\.push\(\{ key: `pp\$\{i\}_\$\{k\}`/);
  const from = s.indexOf("plannedHoles.forEach((ph) => {"), names = s.slice(from, s.indexOf("collarLabelsCrowded(collarGap", from));
  assert.match(names, /const shown = visibleEnds\(t\.map\(at\), frame\);\n\s*if \(!shown\) return;/);
});
