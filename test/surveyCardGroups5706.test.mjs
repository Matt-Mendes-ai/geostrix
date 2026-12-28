// #5706: a method panel shows a card for every grid of its group: a gridded K, eTh or eU survey had none (the panel's "rad" was compared with "rad_k")
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SURVEY_METHODS } from "../src/lib/geophysSurveys.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

const src = geophysicsSource();

test("every method the three panels stand for is in a group named as the panel", () => {
  for (const [m, group] of [["rad_k", "rad"], ["rad_th", "rad"], ["rad_u", "rad"], ["rad_tc", "rad"], ["mag", "mag"], ["mag_rtp", "mag"], ["grav", "grav"], ["grav_fa", "grav"]]) assert.equal(SURVEY_METHODS[m].group, group, m);
});

test("the panel finds its grids by that rule, once, and never by the method's own name", () => {
  const rule = src.match(/const paneRasters = inMethodPane \? \(rasters \|\| \[\]\)\.filter\((\(r\) => [^;]+?)\) : \[\];/);
  assert.ok(rule, "the rule");
  const pick = new Function("SURVEY_METHODS", "methodHint", `return ${rule[1]};`);
  const rasters = ["rad_k", "rad_u", "mag", "mag_rtp", "grav_fa", "em_cond", undefined].map((surveyMethod, id) => ({ id, surveyMethod }));
  const of = (hint) => rasters.filter(pick(SURVEY_METHODS, hint)).map((r) => r.surveyMethod);
  assert.deepEqual(of("rad"), ["rad_k", "rad_u"]);
  assert.deepEqual(of("mag"), ["mag", "mag_rtp"]);
  assert.deepEqual(of("grav"), ["grav_fa"]);
  assert.doesNotMatch(src, /surveyMethod === methodHint/);
  assert.match(src, /\{paneRasters\.map\(\(r\) => <SurveyCard/);
});
