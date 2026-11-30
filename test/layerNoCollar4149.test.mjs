// TASKS.csv #4149 — a downhole table whose hole ids (1 to 5) match no collar (RCKD-style names) was stored on holes that do not exist, with no word.
// Synthetic ids only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { surveyIdsWithoutCollar, collarIdMap, noCollarText } from "../src/lib/surveyCollarCheck.js";

const collars = ["ZZ-24-001", "ZZ-24-002", "ZZ-24-003", "ZZ-24-004", "ZZ-24-005"].map((hole_id) => ({ hole_id }));
const rows = (ids) => ids.map((HoleID) => ({ HoleID, Depth: 1 }));

test("#4149 ids with no collar are found and said", () => {
  const nc = surveyIdsWithoutCollar(rows(["1", "2", "2", "3", "ZZ-24-001"]), collars, "HoleID");
  assert.deepEqual(nc.ids, ["1", "2", "3"]);
  assert.equal(nc.stations, 4);
  assert.equal(noCollarText(nc), "3 hole id(s) have no collar: 1, 2, 3.");
  assert.equal(surveyIdsWithoutCollar(rows(["ZZ-24-001"]), collars, "HoleID"), null, "every id has its collar");
  assert.equal(surveyIdsWithoutCollar(rows(["1"]), [], "HoleID"), null, "no collars loaded: nothing to compare with");
});

test("#4149 the id map is offered only when exact: each id is the trailing number of exactly one collar", () => {
  const m = collarIdMap(["1", "2", "5"], collars);
  assert.deepEqual(m.map, { 1: "ZZ-24-001", 2: "ZZ-24-002", 5: "ZZ-24-005" });
  assert.equal(m.list, "1 → ZZ-24-001, 2 → ZZ-24-002, 5 → ZZ-24-005");
  assert.equal(collarIdMap(["1", "9"], collars), null, "one id with no collar: no map");
  assert.equal(collarIdMap(["1", "X1"], collars), null, "a name that is no number: no map");
  const two = [...collars, { hole_id: "YY-23-001" }];
  assert.equal(collarIdMap(["1"], two), null, "two collars end in 1: ambiguous");
  assert.equal(collarIdMap(["1", "01"], collars), null, "two ids on one collar");
  assert.equal(collarIdMap([], collars), null);
});

test("#4149 the commit applies the map, then says what is still unmatched, for every layer but survey and collars", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(src, /if \(target !== "collars" && target !== "survey" && mapping\?\.hole_id\) \{/);
  assert.match(src, /const idMap = nc && data\.mapCollarIds \? collarIdMap\(nc\.ids, liveCollars\) : null;/);
  assert.match(src, /if \(nc\) setNotices\(\(p\) => \[\.\.\.p, `\$\{fileName\}: \$\{noCollarText\(nc\)\}`\]\);/);
  const modal = fs.readFileSync(new URL("../src/components/ImportMappingModal.jsx", import.meta.url), "utf8");
  assert.match(modal, /onChange\(\{ \.\.\.modal, mapCollarIds: e\.target\.checked \}\)/);
  assert.match(modal, /const optionLooks = \[densityDoubt, uncollared, layerNoCollar,/, "the Options step nudge counts it");
});

test("#4149 both strings are in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    const j = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    for (const k of ["{n} hole id(s) have no collar: {ids}.", "Use the collars' ids: {list}."]) assert.ok(j[k] && j[k] !== k, `${l}: ${k}`);
  }
});

import { holeRows } from "../src/lib/surveyCollarCheck.js";
test("#4149 a row whose hole id is the text NULL / NA is not a hole with no collar (found live on a SWIR log)", () => {
  const r = rows(["NULL", "1", "NA", "", "2", "n/a"]);
  assert.deepEqual(holeRows(r, "HoleID").map((x) => x.HoleID), ["1", "", "2"], "NULL / NA / n/a left out; a blank stays for the commit's own 'no hole id' count");
  assert.deepEqual(surveyIdsWithoutCollar(holeRows(r, "HoleID"), collars, "HoleID").ids, ["1", "2"]);
  assert.ok(collarIdMap(["1", "2"], collars), "so the id map can be offered");
});
