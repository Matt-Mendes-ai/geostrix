// TASKS.csv #5563 / #5566 — no true width for a hole drawn vertical only because it has no direction, nor for metres past the end of the hole. One rule
// and one tooltip for Best intercepts and the Mining width table.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noTrueWidth, noTrueWidthText, trueWidthForIntercept, widthTraces } from "../src/lib/trueWidth.js";
import { diluteIntercepts } from "../src/lib/miningWidthIntercepts.js";
import { interceptRows } from "../src/lib/drillReportExport.js";

const hole = (extra) => ({ hole_id: "H", x: 0, y: 0, z: 100, length: 100, azimuth: 90, dip: 60, ...extra });
const trace = (c, survey = []) => widthTraces([c], survey.map((s) => ({ hole_id: "H", ...s }))).get("H");

test("no survey and no azimuth or dip: no width; a vertical collar or a survey is a direction", () => {
  for (const extra of [{ dip: null, azimuth: null }, { dip: 60, azimuth: null }, { dip: null }, { azimuth: "", dip: "" }]) assert.equal(noTrueWidth(trace(hole(extra)), 30), "direction", JSON.stringify(extra));
  for (const [c, s] of [[hole(), []], [hole({ dip: 90, azimuth: null }), []], [hole({ dip: -90, azimuth: null }), []], [hole({ dip: null, azimuth: null }), [{ depth: 0, azimuth: 0, dip: 70 }]]]) assert.equal(noTrueWidth(trace(c, s), 30), null);
  assert.equal(noTrueWidth(trace(hole({ dip: null, azimuth: null }), [{ depth: 0, dip: null }]), 30), "direction", "a station with no dip is no survey");
});

test("past the end of the hole: no width, with the half metre Data QC allows", () => {
  const t = trace(hole());
  assert.equal(noTrueWidth(t, 110), "past");
  assert.equal(noTrueWidth(t, 100.4), null);
  assert.equal(trueWidthForIntercept(t, 90, 110, 0, 0), null);
  assert.equal(trueWidthForIntercept(t, 100, 110, 0, 0), null);
  assert.ok(trueWidthForIntercept(t, 80, 100, 0, 0).trueWidth > 0);
  assert.ok(Math.abs(trueWidthForIntercept(t, 80.4, 100.4, 0, 0).trueWidth - 20 * Math.sin(Math.PI / 3)) < 1e-9, "a rounding past the end keeps its width");
});

test("the tooltip says why, and for a hole with no length where its trace ends", () => {
  assert.equal(noTrueWidthText(trace(hole({ dip: null })), 30), "No survey, azimuth or dip");
  assert.equal(noTrueWidthText(trace(hole()), 110), "Past the end of the hole");
  const noLength = trace(hole({ length: null }), [{ depth: 0, azimuth: 90, dip: 60 }, { depth: 40.25, azimuth: 90, dip: 60 }]);
  assert.equal(noTrueWidthText(noLength, 60), "No hole length: the trace ends at 40.3 m");
  assert.equal(noTrueWidthText(noLength, 30), undefined);
});

test("the Mining width rows follow the same rule and tooltip", () => {
  const traces = widthTraces([hole(), hole({ hole_id: "N", dip: null }), hole({ hole_id: "P" })], []);
  const rows = diluteIntercepts([{ hole_id: "H", from: 10, to: 20, avgGrade: 2 }, { hole_id: "N", from: 10, to: 20, avgGrade: 2 }, { hole_id: "P", from: 90, to: 110, avgGrade: 2 }], traces, { dipDeg: 0, dipDirDeg: 0, minWidth: 1 });
  const by = Object.fromEntries(rows.map((r) => [r.hole_id, r]));
  assert.ok(by.H.trueWidthM > 0 && by.H.noWidth === undefined);
  assert.deepEqual([by.N.trueWidthM, by.N.noWidth], [null, "No survey, azimuth or dip"]);
  assert.deepEqual([by.P.trueWidthM, by.P.noWidth], [null, "Past the end of the hole"]);
  assert.equal(diluteIntercepts([{ hole_id: "N", from: 10, to: 20, avgGrade: 2 }], traces, { minWidth: 1 })[0].noWidth, undefined, "no dip typed: the panel's own line says it");
});

test("a dash in the CSV, the tables and the sheet, with the reason in the cell's tooltip", () => {
  const r = { hole_id: "H", from: 90, to: 110, length: 20, avgGrade: 1, tw: null };
  const row = interceptRows([r], { symbol: "Au", unit: "g/t", trueWidth: { dipDir: 90, dip: 45 } })[0];
  assert.equal(row.true_width_m, "—");
  assert.equal(row.true_width_factor, "—");
  const src = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8");
  assert.match(src, /r\.tw \? r\.tw\.trueWidth\.toFixed\(2\) : "—"\]/, "the sheet");
  assert.match(src, /<td style=\{td\} title=\{r\.noTw\}>\{r\.tw/, "the table");
  assert.match(src, /return widthTraces\(collars, survey, desurveyMethod\);/);
  const mining = readFileSync(new URL("../src/components/MiningWidthIntercepts.jsx", import.meta.url), "utf8");
  assert.match(mining, /widthTraces\(collars, survey, desurveyMethod\)/);
  assert.match(mining, /<td style=\{cell\} title=\{r\.noWidth\}>\{r\.noWidth \? "—"/);
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));
    for (const k of ["No survey, azimuth or dip", "Past the end of the hole", "No hole length: the trace ends at {m} m", "Diluted over the downhole length"]) assert.ok(d[k], `${lang}: ${k}`);
  }
});
