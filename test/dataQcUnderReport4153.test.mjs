// TASKS.csv #4153 (Kendal review) — Data QC under-reported partial surveys and missing data: a hole with no station over half its length (the 5 x spacing rule
// alone missed it), a 0 m station that only repeats the collar's set-up far off the first measured one, the north the azimuths were read from never asked nor
// recorded, elements (almost) all below detection, and assays with logs but no lithology log. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runDataQC } from "../src/lib/dataQC.js";
import { surveyGapFinder, surveyGapsOfRows } from "../src/lib/surveyGaps.js";
import { belowDetectionShares, belowDetectionInfos } from "../src/lib/dataQcBelowDetection.js";
import { coverageInfos } from "../src/lib/dataQcCoverage.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const collar = (id, length, azimuth = 90, dip = 60) => ({ hole_id: id, x: 0, y: 0, z: 100, azimuth, dip, length });
const st = (id, depth, azimuth = 90, dip = 60) => ({ hole_id: id, depth, azimuth, dip });
const every = (id, a, b, step) => { const o = []; for (let d = a; d <= b; d += step) o.push(st(id, d)); return o; };
const qc = (args) => runDataQC({ project: { azimuthNorth: { survey: { ref: "grid" } } }, layers: {}, boundaries: [], assays: [], ...args }).issues;
const survey = (out, id) => out.filter((i) => i.category === "Survey" && i.holeId === id).map((i) => i.message);

test("a stretch with no station over a quarter of the hole (and over 100 m) is said, though under 5 x the usual spacing", () => {
  // a project surveyed every 50 m: 5 x 50 = 250 m, so a 240 m stretch slipped through before
  const s = [...every("DH-23-001", 0, 400, 50), ...every("DH-23-002", 0, 400, 50), st("DH-23-004", 0), st("DH-23-004", 240), st("DH-23-004", 300), st("DH-23-004", 350), st("DH-23-004", 390)];
  const out = qc({ collars: [collar("DH-23-001", 400), collar("DH-23-002", 400), collar("DH-23-004", 400)], survey: s });
  assert.deepEqual(survey(out, "DH-23-004"), ["No survey station between 0 m and 240 m (60% of the hole): the path there is interpolated, not measured."]);
  assert.equal(survey(out, "DH-23-001").length, 0, "evenly surveyed holes are not flagged");
  // the finder: the hole's length decides the share; 90 m is under 100 m whatever the share
  const find = surveyGapFinder(new Map());
  assert.ok(find([st("H", 0), st("H", 120), st("H", 130)], 400), "120 m of 400 m");
  assert.equal(find([st("H", 0), st("H", 90), st("H", 100)], 120), null, "90 m is under 100 m");
  assert.equal(find([st("H", 0), st("H", 110), st("H", 120)], 1000), null, "110 m of a 1000 m hole is under a quarter");
});

test("a survey starting far down the hole (no station at the top) is a stretch from 0 m", () => {
  const out = qc({ collars: [collar("DH-23-007", 400)], survey: [st("DH-23-007", 180), st("DH-23-007", 230), st("DH-23-007", 280), st("DH-23-007", 330), st("DH-23-007", 380)] });
  assert.match(survey(out, "DH-23-007").join("\n"), /No survey station between 0 m and 180 m \(45% of the hole\)/);
  assert.equal(surveyGapsOfRows([st("DH-23-007", 180), st("DH-23-007", 230)], new Map([["DH-23-007", 400]])).widest.from, 0);
});

test("a 0 m station that repeats the collar's set-up far off the first measured one is said; on the gap's line when the gap starts at the top", () => {
  const collars = [collar("DH-23-010", 265, 140, 55), collar("DH-23-011", 400, 140, 55), collar("DH-23-012", 265, 140, 55), collar("DH-23-013", 265, 140, 55)];
  const s = [
    st("DH-23-010", 0, 140, 55), st("DH-23-010", 60, 148, 54), st("DH-23-010", 110, 149, 54), st("DH-23-010", 160, 150, 53), st("DH-23-010", 210, 151, 53), st("DH-23-010", 260, 151, 53), // 8° in azimuth at 60 m
    st("DH-23-011", 0, 140, 55), st("DH-23-011", 250, 152, 52), st("DH-23-011", 300, 152, 52), st("DH-23-011", 350, 153, 52), st("DH-23-011", 395, 153, 51), // a gap, and 12° off
    st("DH-23-012", 0, 140, 55), st("DH-23-012", 60, 143, 54), st("DH-23-012", 110, 144, 54), st("DH-23-012", 160, 145, 54), st("DH-23-012", 210, 146, 54), st("DH-23-012", 260, 147, 54), // 3°: within
    st("DH-23-013", 0, 133, 50), st("DH-23-013", 60, 148, 54), st("DH-23-013", 110, 148, 54), st("DH-23-013", 160, 148, 54), st("DH-23-013", 210, 148, 54), st("DH-23-013", 260, 148, 54), // a real 0 m shot, not the set-up
  ];
  const out = qc({ collars, survey: s });
  assert.deepEqual(survey(out, "DH-23-010"), ["The 0 m station is the collar's set-up, 8° azimuth and 1° dip off the first shot (60 m): check its north."]);
  const g = survey(out, "DH-23-011");
  assert.equal(g.length, 1, "one line for the hole");
  assert.match(g[0], /^No survey station between 0 m and 250 m \(63% of the hole\): the path there is interpolated, not measured\. The 0 m station is the collar's set-up, 12° azimuth and 3° dip off the first shot \(250 m\): check its north\.$/);
  assert.equal(survey(out, "DH-23-012").length, 0);
  assert.ok(!survey(out, "DH-23-013").some((m) => /set-up/.test(m)), "a measured 0 m station is not the set-up");
});

test("the north the survey azimuths were read from: said when no import recorded it", () => {
  const args = { collars: [collar("DH-23-001", 100)], survey: every("DH-23-001", 0, 100, 25) };
  const line = "No north is recorded for the survey azimuths: drawn as grid north.";
  assert.ok(runDataQC({ project: {}, layers: {}, boundaries: [], assays: [], ...args }).issues.some((i) => i.severity === "info" && i.message === line));
  assert.ok(!qc(args).some((i) => i.message === line), "recorded: not said");
  assert.ok(!runDataQC({ project: {}, layers: {}, boundaries: [], assays: [], collars: args.collars, survey: [] }).issues.some((i) => i.message === line), "no survey: not said");
});

// 40 synthetic intervals: Th always '<', U '<' on 38, Ag on a half-limit floor (unflagged) on 30, Cu always a result
const assays = Array.from({ length: 40 }, (_, i) => ({ hole_id: "DH-23-001", from: i * 2, to: i * 2 + 2,
  values: { Th: 0.5, U: i < 38 ? 0.05 : 0.3 + i / 100, Ag: i < 30 ? 0.25 : 1 + i / 10, Cu: 50 + i }, bdl: ["Th", ...(i < 38 ? ["U"] : [])] }));
const elements = [{ symbol: "Cu", unit: "ppm" }, { symbol: "Ag", unit: "ppm" }, { symbol: "U", unit: "ppm" }, { symbol: "Th", unit: "ppm" }];

test("the elements (almost) all below detection are named once, with the share of all results below", () => {
  const sh = Object.fromEntries(belowDetectionShares(assays, elements).map((s) => [s.symbol, s.share]));
  assert.deepEqual(sh, { Cu: 0, Ag: 0.75, U: 0.95, Th: 1 });
  const info = belowDetectionInfos(assays, elements);
  assert.equal(info.length, 1);
  assert.equal(info[0].message, "68% of the assay results are below detection; over 90% for Th 100%, U 95%."); // (40 + 38 + 30) / 160
  assert.deepEqual(belowDetectionInfos(assays, elements.filter((e) => e.symbol === "Cu" || e.symbol === "Ag")), [], "none over 90 %: no line");
  const out = runDataQC({ project: {}, collars: [collar("DH-23-001", 100)], survey: [], layers: {}, boundaries: [], assays, assayElements: elements }).issues;
  assert.equal(out.filter((i) => /below detection; over 90%/.test(i.message)).length, 1);
});

test("assays and logs but no lithology log: said; a lithology (or a custom layer named so) silences it; no log at all keeps its own line", () => {
  const collars = [collar("DH-23-001", 100)], line = "No lithology log: unit models have no logged rock types.";
  const has = (o) => coverageInfos({ collars, assays, ...o }).some((i) => i.message === line);
  assert.ok(has({ layers: { alt: [{ hole_id: "DH-23-001", from: 0, to: 10, code: "PHY" }] } }));
  assert.ok(!has({ layers: { alt: [{ hole_id: "DH-23-001", from: 0, to: 10 }], litho: [{ hole_id: "DH-23-001", from: 0, to: 10, code: "AND" }] } }));
  assert.ok(!has({ layers: {}, customLayers: [{ name: "Rock codes", rows: [{ hole_id: "DH-23-001", from: 0, to: 10 }] }] }));
  const none = coverageInfos({ collars, assays, layers: {} });
  assert.ok(!none.some((i) => i.message === line) && none.some((i) => /No lithology, alteration, vein, structure or other log/.test(i.message)));
});

test("wiring: the import asks the north when neither the file nor the project says, keeps the project's for next time, and the notice passes the hole lengths", () => {
  const m = src("components/ImportMappingModal.jsx");
  assert.match(m, /const needsNorth = northShown && !modal\.azimuthRef;/);
  assert.match(m, /const blocked = missingRequired\.length > 0 \|\| needsDate \|\| needsNorth \|\| importCount\(modal\) === 0;/);
  assert.match(m, /checked=\{modal\.azimuthRef === k /);
  assert.ok(!m.includes('(modal.azimuthRef || "grid")'), "no silent grid default");
  assert.match(m, /\{needsNorth && <div role="alert"[^>]*>\{tr\("Not in the file: choose one\."\)\}/);
  const p = src("modules/viewer/importPipelineImpl.js");
  assert.match(p, /const keptNorth = \(target\) => \{ const k = importStateRef\.current\?\.project\?\.azimuthNorth\?\.\[target\];/);
  assert.match(p, /: AZ_TARGETS\.has\(target\) \? keptNorth\(target\) : \{\}; \};/);
  assert.match(p, /const azOk = !azDetected \? !northToAsk\(target, mapping\) \|\| SAMPLE_FILES\.has\(file\)/);
  assert.match(p, /SAMPLE_FILES\.add\(f\);/);
  assert.match(p, /const sg = surveyGapsOfRows\(rows, new Map\(\(importStateRef\.current\.collars \|\| \[\]\)\.map\(\(c\) => \[c\.hole_id, Number\(c\.length\)\]\)\)\);/);
});
