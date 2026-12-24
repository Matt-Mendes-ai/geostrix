// TASKS.csv #5698 — a section opened again (new width, saved section, undo, refresh) was sent without Best intercepts' settings, so its Report boxes went
// back to a starting cut-off (1 g/t became 0.7). The settings are added in the ONE place every section passes through.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { reportIntercepts } from "../src/lib/sectionReport.js";

const src = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
const lineOf = (re) => src.split(/\r?\n/).filter((l) => re.test(l));

test("every way a section reaches its window carries Best intercepts' settings", () => {
  const send = lineOf(/const openSectionOrSay = async/);
  assert.equal(send.length, 1);
  assert.match(send[0], /payload = \{ \.\.\.sent, .*bestRule: keptIn\(scopeOf\(getProjectToken\(\)\)\)\.get\("bi\.rule"\)/);
  assert.equal(src.match(/bestRule:/g).length, 1, "set once, after what the caller sends, so no caller can leave it out");
  assert.equal(lineOf(/^\s*openSectionOrSay\(\{/).length, 2, "a new section and one opened again");
});

test("the settings decide the boxes: without them the cut-off is the section's own P90", () => {
  const points = Array.from({ length: 40 }, (_, i) => ({ hole_id: "A", depth: i + 0.5, x: 0, y: 0, z: -i, l: 0, assay: { sym: "Au", from: i, to: i + 1, value: i >= 10 && i < 14 ? 3 : i >= 20 && i < 26 ? 0.7 : 0.1, u: "g/t" } }));
  const set = reportIntercepts(points, { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 2, cutoffs: {} });
  assert.equal(set.cutoff, 1);
  assert.equal(set.rows.length, 1);
  const low = reportIntercepts(points, { sym: "Au", cutoff: 0.5, includeCutoff: "", dilution: 2, minLength: 2, cutoffs: {} });
  assert.equal(low.rows.length, 2);
});
