// TASKS.csv #4107 (Matt: "press every main action ... and check that it produces what it says") — the lasting smoke test of the Geochem and Layout tabs. Each test drives what the action's button runs (the pure
// function or the store path behind it) on the repo samples and asserts that SOMETHING WAS PRODUCED: a count above zero, a non-empty table, a sheet with its map and furniture. A main action that returns nothing
// (the Faults pane's Build made nothing for six releases, #4103) fails here. The Electron-level pass (the real buttons, files written by Export) is scripts/smoke-geochem-layout.mjs, run under the heavy lock.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Papa from "papaparse";
import { waAssays, waSurface } from "../src/lib/sampleWa.js";
import { computeBestIntercepts, compositeDownhole, valueIn, gradeUnitLabel } from "../src/lib/geochem.js";
import { populations, candidateThresholds } from "../src/lib/thresholds.js";
import { correlationMatrix } from "../src/lib/correlation.js";
import { correlationRows, isoconRows, thresholdRows, gradeStatsRows, qaqcDuplicateRows } from "../src/lib/analysisExports.js";
import { groupMeans, isoconBalance } from "../src/lib/isoconGroups.js";
import { excludeQAQC, duplicatePairs } from "../src/lib/qaqc.js";
import { fitLevelling, writeLevelled } from "../src/lib/levelling.js";
import { planSheet, interceptsSheet, logSheet, sectionSheet, SHEET_KINDS } from "../src/lib/layoutSheets.js";
import { addCalculatedElement } from "../src/lib/calcElement.js";

const read = (id, f) => fs.readFileSync(new URL(`../sample_data/${id}/${f}`, import.meta.url), "utf8").replace(/^﻿/, "");
const assaysOf = (id) => { const r = waAssays(read(id, "assays.csv")); return { rows: r.rows, elements: r.elements, units: Object.fromEntries(r.elements.map((e) => [e.symbol, e.unit])) }; };
const collarsOf = (id) => Papa.parse(read(id, "collars.csv"), { header: true, skipEmptyLines: true, dynamicTyping: true }).data.filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
const gold = assaysOf("wa_gold"), zinc = assaysOf("wa_zinc_copper");

test("Best intercepts: a cut-off at the 90th percentile of Au gives intercepts, each with a length, a grade and samples", () => {
  const vals = gold.rows.map((a) => valueIn(a, "Au", gold.elements.find((e) => e.symbol === "Au").unit, gold.units)).filter(Number.isFinite).sort((a, b) => a - b);
  const cutoff = vals[Math.floor(vals.length * 0.9)];
  const unit = gold.units.Au, out = computeBestIntercepts(gold.rows, "Au", unit, gold.units, { cutoff, maxInternalDilution: 2, minLength: 1 });
  assert.ok(out.length > 0, "no intercept above the P90 cut-off of a gold project");
  for (const r of out.slice(0, 5)) assert.ok(r.length > 0 && Number.isFinite(r.avgGrade) && r.avgGrade >= cutoff - 1e-9, "an intercept never averages below the cut-off");
});
test("Compositing: 2 m composites of the gold sample, many, each with a grade and its coverage", () => {
  const out = compositeDownhole(gold.rows, "Au", gold.units.Au, gold.units, { length: 2, minCoverage: 0.5 });
  assert.ok(out.length > 100, `${out.length} composites`);
  assert.ok(out.every((c) => Number.isFinite(c.grade ?? c.value ?? c.avgGrade) && c.coverage > 0));
});
test("Thresholds: the soils of the zinc-copper sample form a population with candidate thresholds and a row per sample in the export", () => {
  const soil = waSurface(read("wa_zinc_copper", "soils.csv"), "soil"), els = Object.fromEntries(soil.elements.map((e) => [e.symbol, e.unit]));
  const sym = soil.elements.find((e) => e.symbol === "Zn")?.symbol || soil.elements[0].symbol, unit = els[sym];
  const pops = populations(soil.samples, { valueOf: (s) => valueIn(s, sym, unit, els), keyOf: (s) => s.medium }).map((p) => ({ ...p, cand: candidateThresholds(p.summary) }));
  assert.ok(pops.length > 0 && pops[0].summary.n > 20, "a population");
  assert.ok(Object.values(pops[0].cand.values).filter((v) => v != null).length >= 4, "the percentile and the log rules give thresholds");
  const rows = thresholdRows(soil.samples, { symbol: sym, unit, units: els, pops, keyOf: (s) => s.medium, method: "p95", methodLabel: "95th percentile" });
  assert.ok(rows.length > 20 && rows.some((r) => r.anomalous === "yes") && rows.some((r) => r.anomalous === "no"), "the export has anomalous and background rows");
});
test("Correlation: a matrix of the zinc-copper elements has finite coefficients and an export with a row per element", () => {
  const syms = zinc.elements.slice(0, 5).map((e) => e.symbol), cols = Object.fromEntries(syms.map((s) => [s, zinc.rows.map((a) => valueIn(a, s, zinc.units[s], zinc.units))]));
  const m = correlationMatrix(cols, syms, "spearman"), mat = m.matrix || m;
  const { rows, nRows } = correlationRows(syms, mat);
  assert.equal(rows.length, syms.length); assert.equal(nRows.length, syms.length);
  assert.ok(syms.some((a) => syms.some((b) => a !== b && Number.isFinite(mat[a][b].r))), "at least one pair has a coefficient");
});
test("Isocon: two groups of the gold sample's intervals and its first immobile-looking elements give a balance table and an export", () => {
  const syms = gold.elements.map((e) => e.symbol), vOf = (a, s) => valueIn(a, s, "ppm", gold.units), half = Math.floor(gold.rows.length / 2);
  const P = groupMeans(gold.rows.slice(0, half), syms, vOf), Q = groupMeans(gold.rows.slice(half), syms, vOf);
  const imm = syms.filter((s) => P.values[s] > 0 && Q.values[s] != null).slice(0, 2);
  const r = isoconBalance(P, Q, syms, new Set(imm));
  assert.ok(!r.error && r.table.length >= 2 && Number.isFinite(r.slope) && isoconRows(r.table).length === r.table.length);
});
test("QAQC: the duplicates of Edinburgh Park pair with their originals and the export has a row per pair", () => {
  const e = assaysOf("gsq_edinburgh_park"), pairs = duplicatePairs(e.rows, "Au", e.units);
  assert.equal(pairs.length, 28);
  assert.equal(qaqcDuplicateRows(pairs, {}, () => 30).length, 28);
  assert.equal(excludeQAQC(e.rows).length, 832);
});
test("Levelling: two surveys with tie samples give a level and a written, levelled element on every survey sample", () => {
  const mk = (id, src, x, v) => ({ sample_id: id, x, y: 0, z: null, medium: "soil", attrs: { source: src }, values: { Au: v } });
  const samples = []; for (let i = 0; i < 40; i++) { samples.push(mk(`a${i}`, "A", i * 50, 10 + i)); samples.push(mk(`b${i}`, "B", i * 50 + 3, (10 + i) / 2)); }
  const o = { symbol: "Au", medium: "soil", column: "source", reference: "A", survey: "B", radiusM: 25 }, fit = fitLevelling(samples, o);
  assert.ok(fit.ties.ok && Math.abs(fit.ties.factor - 2) < 1e-9);
  const w = writeLevelled(samples, [{ symbol: "Au", unit: "ppm" }], fit, "ties", o), out = w.samples || w.rows || w;
  const lev = (Array.isArray(out) ? out : out.samples).filter((s) => s.values["Au_lev"] != null);
  assert.equal(lev.length, 80, "every sample of both surveys has its levelled value");
});
test("Calculated element: a preset index adds a column to the assays", () => {
  const els = ["K", "Mg", "Na", "Ca"].map((s) => ({ symbol: s, unit: "%" })), rows = [{ hole_id: "H", from: 0, to: 1, values: { K: 2, Mg: 1, Na: 1, Ca: 2 } }];
  const r = addCalculatedElement(rows, els, "AI", "100*(K*1.2046+Mg*1.6583)/(K*1.2046+Mg*1.6583+Na*1.3480+Ca*1.3992)", "index");
  assert.equal(r.computed, 1); assert.ok(Number.isFinite(r.assays[0].values.AI));
});
test("Grade statistics export: a row per domain with its statistics", () => {
  const stats = { n: 5, mean: 2, median: 2, stdev: 1, cv: 50, min: 1, max: 3, q1: 1.5, q3: 2.5 };
  const rows = gradeStatsRows([{ key: "all", stats }], { unit: "g/t", weighted: false });
  assert.equal(rows.length, 1); assert.equal(rows[0].n, 5);
});

// ---- Layout
test("Layout sheets: the plan sheet holds the map, its scale bar, a north arrow and a title; the others hold their picture or table; each is a page of real elements", () => {
  const collars = collarsOf("wa_gold").slice(0, 40).map((c) => ({ hole_id: c.hole_id, x: c.x, y: c.y, z: c.z || 0, azimuth: 0, dip: -60, length: c.length || 100 }));
  const plan = planSheet({ collars, presets: [] });
  assert.ok(plan && plan.elements.length >= 4, "a plan sheet");
  const types = plan.elements.map((e) => e.type);
  for (const t of ["title", "drillplan", "scale", "north"]) assert.ok(types.includes(t), `the plan sheet has its ${t}`);
  const bar = plan.elements.find((e) => e.type === "scale"); assert.ok(bar.boundTo && bar.pxPerMeter > 0, "the scale bar is tied to the plan");
  const table = interceptsSheet({ source: { type: "table", source: "static", title: "Best intercepts", w: 800, h: 300 } });
  assert.ok(table.elements.some((e) => e.type === "table"));
  assert.deepEqual(SHEET_KINDS.slice().sort(), ["intercepts", "log", "plan", "section"]);
  assert.equal(logSheet({ source: { type: "table" } }), null, "a picture that is not a hole log makes no log sheet (nothing silently invented)");
  assert.equal(sectionSheet({ source: { type: "table" } }), null);
});
// the SVG / PDF / PNG exports need the page (a DOM, Chromium's printToPDF): scripts/smoke-geochem-layout.mjs presses them in the real app and checks the files written

test("the smoke script's save hook is a development-only door: never in a packaged app, only with GEOSTRIX_AUTOSAVE_DIR, and the two save handlers use it", () => {
  const main = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  assert.match(main, /const autosaveDir = \(\) => \(!app\.isPackaged && process\.env\.GEOSTRIX_AUTOSAVE_DIR \? path\.resolve\(process\.env\.GEOSTRIX_AUTOSAVE_DIR\) : null\);/);
  assert.equal(main.split("await pickSavePath(win, {").length - 1, 2, "export-pdf and save-file");
  assert.equal(main.split("dialog.showSaveDialog(win, opts)").length - 1, 1, "the dialog stays the only other way");
});
