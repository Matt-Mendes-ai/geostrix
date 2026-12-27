// TASKS.csv #4229 (the remainder of #4202, itself of #4194: the #4143 Kendal review's small slips in Geochem) — fixed here: (5) the Plan map put a result on the detection floor in a
// percentile class ('50th–75th percentile (130)' for rhenium results that were all '<') and had no way to say so, and its key was cut off at Large text; (8, rest) QAQC's Data step
// counted the inserts in 'Intervals', and one blank logged as a standard made a standard's own SD 1,361 ppm; (11) the QC file's import notice ran to about 150 words in one block and
// two labels did not say what they open; (12) Grade statistics said 'of core' for composites. SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { anomalyClasses } from "../src/lib/anomalyMap.js";
import { planClassOf, BDL_COLOUR } from "../src/lib/surfacePlan.js";
import { isBelowDetection } from "../src/lib/assayFlags.js";
import { standardSeries, STRAY_FACTOR, STRAY_MIN } from "../src/lib/qaqc.js";
import { splitNoticeLines } from "../src/lib/notices.js";
import { isCompositeSymbol } from "../src/lib/compositeSources.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("(5) a result below detection takes its own class after the real ones; a sample with no value stays out of it", () => {
  const samples = [];
  for (let i = 0; i < 40; i++) samples.push({ x: i, y: 0, medium: "soil", values: { Re: i < 20 ? 0.5 : 1 + i }, ...(i < 20 ? { bdl: ["Re"] } : {}) }); // 20 on the floor (stored at half the limit)
  samples.push({ x: 99, y: 0, medium: "soil", values: { Cu: 5 } }); // no Re
  const a = anomalyClasses(samples, { mode: "element", symbol: "Re", scheme: "percentile" }, { units: { Re: "ppm", Cu: "ppm" } });
  const before = [...a.classOf].filter((k) => k === 1).length; // the old plan map: the floor results sat in a mid-range class
  const { classOf, bdlK } = planClassOf(a, samples, "Re", isBelowDetection);
  assert.equal(bdlK, a.classes.length);
  assert.equal([...classOf].filter((k) => k === bdlK).length, 20, "the twenty floor results are one class");
  assert.equal(classOf[40], -1, "no value stays no value");
  assert.ok(classOf.every((k, i) => (i < 20 ? k === bdlK : k === a.classOf[i])), "everything else keeps its class");
  assert.ok([...a.classOf].some((k, i) => i < 20 && k >= 0 && k < bdlK), "the old class of those samples was a real one: " + before);
  assert.match(BDL_COLOUR, /^#[0-9a-f]{6}$/i);
  assert.deepEqual(planClassOf(null, samples, "Re", isBelowDetection), { classOf: null, bdlK: -2 });
});

test("(5) the plan map draws the class, counts it in the key and the legend rows, and its canvas fits the dialog", () => {
  const s = read("../src/components/SurfacePlanMap.jsx");
  assert.match(s, /planClassOf\(a, surfaceSamples, symbol, isBelowDetection\)/);
  assert.match(s, /below detection \(\$\{counts\.get\(pc\.bdlK\)\.toLocaleString\("en-US"\)\}\)`, BDL_COLOUR/);
  assert.match(s, /out\.push\(\[`\$\{g\}: below detection`, BDL_COLOUR\]\)/);
  // #5779: the map is drawn at the size it has on screen, with its key beside it in the page
  assert.match(s, /new ResizeObserver\(\(\) => \{ const w = Math\.floor\(el\.clientWidth\), h = Math\.floor\(el\.clientHeight\)/, "fitted, not scrolled");
  assert.match(s, /panelStyle=\{\{ height: "90vh" \}\}/, "a definite height, so there is a rest to fill");
  assert.match(s, /keyRows\.push\(\[tr\("Below detection"\), BDL_COLOUR, counts\.get\(pc\.bdlK\)\]\)/, "and in the key beside the map");
});

test("(8) a standard's own mean and SD leave out a result more than five times off its median, which stays on the chart, flagged", () => {
  const rows = [3000, 3100, 2900, 3050, 2950, 3020, 28].map((v, i) => ({ hole_id: "STD", from: i, to: i + 1, values: { Cu: v } }));
  const s = standardSeries(rows, "Cu", { Cu: "ppm" });
  assert.equal(s.strays, 1);
  assert.equal(s.points.length, 7);
  assert.equal(s.points.filter((p) => p.stray).length, 1);
  assert.ok(s.points.find((p) => p.value === 28).outside3sd, "the stray is outside the band, so it is flagged");
  assert.ok(s.limits.sd < 100 && Math.abs(s.limits.mean - 3003) < 5, "the SD is the standard's own scatter: " + s.limits.sd);
  assert.ok(s.observed.sd > 1000, "the observed SD (all results) is still reported");
  // too few results for a median to be a reference, or a certificate, or no stray: as before
  assert.equal(standardSeries(rows.slice(0, STRAY_MIN - 1).concat(rows.slice(-1)).slice(-4), "Cu", { Cu: "ppm" }).strays, 0);
  assert.equal(standardSeries(rows, "Cu", { Cu: "ppm" }, { mean: 3000, sd: 60 }).strays, 0, "a certificate's limits are the reference");
  assert.equal(standardSeries(rows.slice(0, 6), "Cu", { Cu: "ppm" }).strays, 0);
  assert.equal(STRAY_FACTOR, 5);
});

test("(8) the window counts the intervals apart from the inserts; the chart says how many strays it left out", () => {
  const q = read("../src/components/QAQCPanel.jsx");
  assert.match(q, /const n = counts\.regular\.toLocaleString\(\)[\s\S]*tr\("\{n\} intervals · in the file: \{list\}", \{ n,/);
  assert.match(q, /series\.strays > 0 && <span[^>]*title=\{tr\("More than 5 times off the median: another sample, not scatter\."\)\}>\{tr\("\{n\} stray: not in mean or SD", \{ n: series\.strays \}\)\}/);
});

test("(11) a long import notice keeps its first lines and puts the rest behind More; a short one is whole", () => {
  const lines = ["a b c d e f g h i j", "k l m n o p q r s t", "u v w x y z a b c d", "e f g h i j k l m n", "o p q r s t u v w x", "y z a b c d e f g h", "i j k l m n o p q r"];
  const r = splitNoticeLines(lines, 60, 40);
  assert.deepEqual(r.head, lines.slice(0, 4), "up to 40 words");
  assert.deepEqual(r.tail, lines.slice(4));
  assert.deepEqual(splitNoticeLines(lines.slice(0, 5), 60, 40), { head: lines.slice(0, 5), tail: [] }, "50 words: whole");
  assert.deepEqual(splitNoticeLines(["one very long first line ".repeat(20).trim(), "x y"], 10, 5).head.length, 1, "at least the first line");
  assert.deepEqual(splitNoticeLines([], 60, 40), { head: [], tail: [] });
  const g = read("../src/modules/GeochemModule.jsx");
  assert.match(g, /splitNoticeLines\(extra, 60, 40\)/);
  assert.match(g, /extraTail\.length \? \{ \.\.\.n0, more: extraTail\.join\(" "\) \} : n0/);
});

test("(11) the two labels say what they open", () => {
  const g = read("../src/modules/GeochemModule.jsx"), q = read("../src/components/QAQCPanel.jsx");
  assert.match(g, /tr\("Imported files & elements \(remove, basis\)"\)/);
  assert.match(q, /tr\("QC ids left out of grades"\)/);
  assert.ok(!/Imported files & elements — remove|Left out: list the ids/.test(g + q));
});

test("(12) Grade statistics says composites, not core, for a kept composites element", () => {
  assert.equal(isCompositeSymbol("Au (2 m composites)"), true);
  assert.equal(isCompositeSymbol("Cu (2 m composites, 2)"), true);
  assert.equal(isCompositeSymbol("Au"), false);
  assert.equal(isCompositeSymbol("Composites of Au"), false);
  assert.equal(isCompositeSymbol(null), false);
  assert.match(read("../src/components/GradeStatistics.jsx"), /isCompositeSymbol\(symbol\)[^\n]*title=\{tr\("Each counts its whole length\."\)\}>\{tr\("Length-weighted, \{v\} of composites\."/);
});

test("the new and renamed sentences are in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${l}.json`));
    for (const k of ["{n} stray: not in mean or SD", "More than 5 times off the median: another sample, not scatter.", "Length-weighted, {v} of composites.", "Each counts its whole length.", "Imported files & elements (remove, basis)", "QC ids left out of grades"]) assert.ok(d[k], `${l}: ${k}`);
    for (const k of ["Imported files & elements — remove…", "Left out: list the ids", "{n} far from the rest: left out of the mean and SD"]) assert.ok(!(k in d), `${l}: ${k} was renamed`);
  }
});
