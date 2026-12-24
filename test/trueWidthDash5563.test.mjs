// TASKS.csv #5563 — no true width for a hole drawn vertical only because it has no direction, nor for metres past the end of the hole.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { desurveyHole } from "../src/lib/desurvey.js";
import { noTrueWidth, trueWidthForIntercept } from "../src/lib/trueWidth.js";
import { interceptRows } from "../src/lib/drillReportExport.js";

const hole = (extra) => ({ hole_id: "H", x: 0, y: 0, z: 100, length: 100, azimuth: 90, dip: 60, ...extra });

test("no survey and no azimuth or dip: no width; a vertical collar or a survey is a direction", () => {
  for (const extra of [{ dip: null, azimuth: null }, { dip: 60, azimuth: null }, { dip: null }, { azimuth: "", dip: "" }]) {
    const c = hole(extra), t = desurveyHole(c, []);
    assert.equal(noTrueWidth(t, 30, c, []), "direction", JSON.stringify(extra));
  }
  for (const [c, s] of [[hole(), []], [hole({ dip: 90, azimuth: null }), []], [hole({ dip: -90, azimuth: null }), []], [hole({ dip: null, azimuth: null }), [{ hole_id: "H", depth: 0, azimuth: 0, dip: 70 }]]]) assert.equal(noTrueWidth(desurveyHole(c, s), 30, c, s), null);
  const c = hole({ dip: null, azimuth: null });
  assert.equal(noTrueWidth(desurveyHole(c, [{ depth: 0, dip: null }]), 30, c, [{ depth: 0, dip: null }]), "direction", "a station with no dip is no survey");
});

test("past the end of the hole: no width, with the half metre Data QC allows", () => {
  const c = hole(), t = desurveyHole(c, []);
  assert.equal(noTrueWidth(t, 110, c, []), "past");
  assert.equal(noTrueWidth(t, 100.4, c, []), null);
  assert.equal(trueWidthForIntercept(t, 90, 110, 0, 0), null);
  assert.equal(trueWidthForIntercept(t, 100, 110, 0, 0), null);
  assert.ok(trueWidthForIntercept(t, 80, 100, 0, 0).trueWidth > 0);
  assert.ok(Math.abs(trueWidthForIntercept(t, 80.4, 100.4, 0, 0).trueWidth - 20 * Math.sin(Math.PI / 3)) < 1e-9, "a rounding past the end keeps its width");
});

test("a dash in the CSV, the table and the sheet, with the reason in the cell's tooltip", () => {
  const r = { hole_id: "H", from: 90, to: 110, length: 20, avgGrade: 1, tw: null };
  const row = interceptRows([r], { symbol: "Au", unit: "g/t", trueWidth: { dipDir: 90, dip: 45 } })[0];
  assert.equal(row.true_width_m, "—");
  assert.equal(row.true_width_factor, "—");
  const src = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8");
  assert.match(src, /r\.tw \? r\.tw\.trueWidth\.toFixed\(2\) : "—"\]/, "the sheet");
  assert.match(src, /<td style=\{td\} title=\{noWidthText\(r\)\}>\{r\.tw/, "the table");
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));
    for (const k of ["No survey, azimuth or dip", "Past the end of the hole"]) assert.ok(d[k], `${lang}: ${k}`);
  }
});
