// TASKS.csv #4931 (Codex audit 29, GS-283) — over five files a batch is one survey; a file without the chosen Value but with one other numeric
// column is read on that column (#3319). With five AppMx files and one AppRho file, the AppRho readings joined the merged chargeability survey:
// one name, one colour scale and one method for two quantities in different units, and the per-file method lookup (keyed by file name) never
// found the merged name. A file read on its own column now goes to a survey of its own column ("<batch> — AppRho"), whose method is guessed
// from that column. Synthetic file names.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { batchSurveyName, batchSourceOf } from "../src/lib/xyzBatch.js";

const names = ["L100_IP.xyz", "L200_IP.xyz", "L300_IP.xyz", "L400_IP.xyz", "L500_IP.xyz", "L600_IP.xyz"];

test("six files: the one read on AppRho is not merged into the AppMx survey", () => {
  const surveyName = batchSurveyName(names);
  const src = names.map((f, i) => batchSourceOf({ merged: true, surveyName, fileName: f, vCol: i === 5 ? "AppRho" : "AppMx", valueCol: "AppMx" }));
  assert.equal(new Set(src.slice(0, 5)).size, 1);
  assert.equal(src[0], surveyName);
  assert.notEqual(src[5], surveyName);
  assert.match(src[5], /AppRho/);
  // two AppRho files share their own survey
  assert.equal(batchSourceOf({ merged: true, surveyName, fileName: "x.xyz", vCol: "AppRho", valueCol: "AppMx" }), src[5]);
});

test("five files: each its own survey, as before (the control)", () => {
  assert.deepEqual(names.slice(0, 5).map((f, i) => batchSourceOf({ merged: false, surveyName: null, fileName: f, vCol: i === 4 ? "AppRho" : "AppMx", valueCol: "AppMx" })), names.slice(0, 5));
});

test("wired: each point's survey from it, and the method looked up by that survey", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(g, /const src = batchSourceOf\(\{ merged, surveyName, fileName: f\.name, vCol, valueCol \}\)/);
  assert.match(g, /_src: src \}/);
  assert.match(g, /const colOf = new Map\(ownColumns\.map\(\(o\) => \[o\.src, o\.col\]\)\)/);
});
