// TASKS.csv #5931 (Codex usability review) — X-Y Au against Te said "Below detection 6,740" beside n = 814: the '<' results were counted over every
// sample of the source, not over the samples the diagram draws (367 of the 814 hold one). One set of samples for the plot, the counts and the
// exported figure's sentence.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { drawnSamples, countedSamples, rockKeyCounts } from "../src/lib/drawnSamples.js";
import { axisOf, xyDiagram, xyStats, ternaryDiagram } from "../src/lib/geochemXY.js";
import { DIAGRAMS, SPIDER_DIAGRAMS } from "../src/lib/geochemDiagrams.js";
import { censoredSamples } from "../src/lib/assayFlags.js";

const UNITS = { Au: "g/t", Te: "ppm", Cu: "ppm", Si: "%", Na: "%", K: "%" };
const row = (i, values, lt = []) => ({ hole_id: "H1", from: i, to: i + 1, values, qualifiers: Object.fromEntries(lt.map((s) => [s, "<"])) });
const el = (symbol) => axisOf({ kind: "element", symbol, unit: UNITS[symbol] }, {});
// 4 pairs (2 with a '<'), then 5 samples with '<' gold and no tellurium
const ROWS = [row(0, { Au: 1, Te: 0.1 }), row(1, { Au: 0.005, Te: 0.2 }, ["Au"]), row(2, { Au: 30, Te: 0.02 }, ["Te"]), row(3, { Au: 0.4, Te: 3 }), ...[4, 5, 6, 7, 8].map((i) => row(i, { Au: 0.005 }, ["Au"]))];

test("X-Y: the '<' count is over the samples n counts", () => {
  const d = xyDiagram(el("Au"), el("Te"), ROWS, UNITS), n = xyStats(el("Au"), el("Te"), ROWS, UNITS, { logX: d.logX, logY: d.logY }).n;
  assert.equal(n, 4);
  assert.equal(drawnSamples(ROWS, d, UNITS).length, n);
  assert.equal(countedSamples(ROWS, d, UNITS).length, n);
  assert.equal(censoredSamples(countedSamples(ROWS, d, UNITS), ["Au", "Te"]), 2);
  assert.equal(censoredSamples(ROWS, ["Au", "Te"]), 7, "the old count, over every sample");
});

test("X-Y: 'Statistics where X is at least' and a log axis leave the same samples out of both counts", () => {
  const rows = [...ROWS, row(9, { Au: 0, Te: 0.5 }), row(10, { Au: 0, Te: 0.01 }, ["Te"])];
  const d = xyDiagram(el("Au"), el("Te"), rows, UNITS, { scaleX: "log" });
  const stat = (xMin) => xyStats(el("Au"), el("Te"), rows, UNITS, { xMin, logX: d.logX, logY: d.logY }).n;
  assert.equal(d.logX, true);
  assert.equal(countedSamples(rows, d, UNITS).length, stat(null));
  assert.equal(stat(null), 4, "the two zeros are not on a log axis");
  assert.equal(countedSamples(rows, d, UNITS, 0.3).length, stat(0.3));
  assert.equal(censoredSamples(countedSamples(rows, d, UNITS, 0.3), ["Au", "Te"]), 1);
  assert.equal(drawnSamples(rows, d, UNITS).length, 4, "the points under the limit stay on the plot");
});

test("ternary, a classification diagram and a spider: only the samples drawn", () => {
  const t = ternaryDiagram([el("Au"), el("Te"), el("Cu")]);
  const tern = [row(0, { Au: 1, Te: 1, Cu: 1 }, ["Te"]), row(1, { Au: 1, Te: 1 }, ["Te"]), row(2, { Cu: 5 }, ["Cu"])];
  assert.deepEqual(drawnSamples(tern, t, UNITS), [tern[0]]);
  const tas = DIAGRAMS.tas, u = Object.fromEntries(tas.requires.map((s) => [s, "%"]));
  const full = Object.fromEntries(tas.requires.map((s) => [s, s === "Si" ? 25 : 2]));
  const some = [row(0, full, ["K"]), row(1, { ...full, Si: 1 }, ["K"]) /* off the axes */, row(2, { K: 1 }, ["K"]) /* no silica */];
  assert.equal(censoredSamples(drawnSamples(some, tas, u), tas.requires), 1);
  assert.equal(censoredSamples(some, tas.requires), 3, "the old count");
  const sp = Object.values(SPIDER_DIAGRAMS)[0], e = sp.order[0];
  const lines = [row(0, { [e]: 3 }, [e]), row(1, { Au: 1 }, [e])];
  assert.deepEqual(drawnSamples(lines, sp, { [e]: "ppm" }), [lines[0]]);
});

test("the WA lode gold sample: 367 of the 814 samples with both gold and tellurium", () => {
  const [h, ...r] = fs.readFileSync(new URL("../sample_data/wa_gold/assays.csv", import.meta.url), "utf8").split(/\r?\n/).filter(Boolean).map((l) => l.split(","));
  const at = { Au: h.indexOf("Au_ppm"), Te: h.indexOf("Te_ppm") };
  const rows = r.map((c, i) => {
    const values = {}, lt = [];
    for (const s of ["Au", "Te"]) { const v = (c[at[s]] || "").trim(); if (!v) continue; if (v[0] === "<") { lt.push(s); values[s] = Number(v.slice(1)) / 2; } else values[s] = Number(v); }
    return row(i, values, lt);
  });
  const d = xyDiagram(el("Au"), el("Te"), rows, UNITS);
  assert.equal(xyStats(el("Au"), el("Te"), rows, UNITS, { logX: d.logX, logY: d.logY }).n, 814);
  assert.equal(censoredSamples(countedSamples(rows, d, UNITS), ["Au", "Te"]), 367);
  assert.equal(censoredSamples(rows, ["Au", "Te"]), 6740, "what the page said");
});

test("the page counts them there, and the exported sentence with the drawn ones", () => {
  const g = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(g, /censoredSamples\(plotted,/, "not over every sample of the source");
  assert.match(g, /const plottedCount = drawnRows\.length/);
  assert.match(g, /plotted: n, .*censored: censoredCount/);
  assert.match(g, /fmtNum\(censoredStat\)/);
});

// TASKS.csv #5933 — HAQCS 4,103 beside 814 points
test("the rock key counts the samples on the plot and adds up to n; a hidden rock keeps its place without a number", () => {
  const rock = new Map([[ROWS[0], "SED"], [ROWS[1], "BIF"], [ROWS[2], "SED"], [ROWS[3], null], ...ROWS.slice(4).map((r) => [r, "BIF"])]);
  const codes = ["BIF", "SED", "DYKE", "none"], of = (r) => rock.get(r);
  const d = xyDiagram(el("Au"), el("Te"), ROWS, UNITS), drawn = drawnSamples(ROWS, d, UNITS), sum = (k) => k.reduce((t, [, n]) => t + (n || 0), 0);
  const all = rockKeyCounts(codes, drawn, of, null, "none");
  assert.deepEqual(all, [["SED", 2], ["BIF", 1], ["DYKE", 0], ["none", 1]], "BIF is on 6 samples of the source, on 1 of the plot");
  assert.equal(sum(all), 4);
  const filter = new Set(["BIF", "DYKE", "none"]), shown = ROWS.filter((r) => filter.has(of(r) ?? "none"));
  const hid = rockKeyCounts(codes, drawn, of, filter, "none");
  assert.deepEqual(hid, [["SED", null], ["BIF", 1], ["DYKE", 0], ["none", 1]], "hidden: same place, no number");
  assert.equal(sum(hid), xyStats(el("Au"), el("Te"), shown, UNITS, { logX: d.logX, logY: d.logY }).n);
  const g = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(g.slice(g.indexOf('data-rock-key=""')).slice(0, 700), /\{rockCounts\.map\(\(\[code, n\]\) =>/);
});
