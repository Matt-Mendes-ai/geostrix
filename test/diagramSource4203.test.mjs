// TASKS.csv #4203 (design: docs/ideas/geochem-diagram-source-switch.md; the Kendal review's #4184: 199 four-acid rock samples with Zr, Ti, Nb, Y could not be put on any diagram) — the Geochem diagrams can
// read the surface samples as a READ-ONLY view of new rows. SYNTHETIC.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { surfaceDiagramRows, rockCodeFields, surfaceCodeMap } from "../src/lib/surfaceDiagramRows.js";
import { DIAGRAMS, diagramExportRows } from "../src/lib/geochemDiagrams.js";
import { censoredSamples, isBelowDetection } from "../src/lib/assayFlags.js";
import { valueIn } from "../src/lib/geochem.js";

const deepFreeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };
const ROCKS = deepFreeze(Array.from({ length: 30 }, (_, i) => ({
  sample_id: `R${String(i + 1).padStart(3, "0")}`, x: 500000 + i * 10, y: 6000000 + i * 5, medium: "rock",
  values: { Zr: 80 + i * 3, Ti: 3000 + i * 40, Nb: 6 + (i % 7), Y: 20 + (i % 5) * 2, Cu: i * 10 },
  ...(i < 2 ? { bdl: ["Nb"] } : {}), attrs: { Lith1: i % 3 === 0 ? "Vm" : i % 3 === 1 ? "Pf" : "Sv", Lith2: i % 2 ? "Hf" : "", Cert: "A1" },
})));
const UNITS = { Zr: "ppm", Ti: "ppm", Nb: "ppm", Y: "ppm", Cu: "ppm" };
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the adapter makes new rows in the assay-row shape and never touches the samples", () => {
  const rows = surfaceDiagramRows(ROCKS);
  assert.equal(rows.length, 30);
  assert.ok(rows.every((r, i) => r !== ROCKS[i] && r._sample === ROCKS[i] && r._surface === true && r.from === null && r.to === null));
  assert.equal(rows[0].hole_id, "R001");
  assert.equal(rows[0].sample_id, "R001");
  assert.deepEqual(rows[0].values, ROCKS[0].values);
  assert.deepEqual(rows[0].bdl, ["Nb"], "the below-detection list rides along");
  assert.equal(isBelowDetection(rows[0], "Nb"), true);
  assert.equal(isBelowDetection(rows[5], "Nb"), false);
  assert.equal(censoredSamples(rows, ["Nb"]), 2, "the diagrams' half-detection sentence counts them");
  assert.equal(Object.isFrozen(ROCKS[0]), true, "frozen input: nothing was written to it");
  assert.deepEqual(surfaceDiagramRows(null), []);
  assert.equal(surfaceDiagramRows([{ sample_id: "X" }, ROCKS[3]]).length, 1, "a sample with no values is not a row");
  assert.equal(surfaceDiagramRows([{ values: { Cu: 1 } }])[0].hole_id, "S1", "no id: a numbered one");
});

test("Winchester, the thing the review could not draw, places the rocks; the units are the samples' own", () => {
  const rows = surfaceDiagramRows(ROCKS);
  const pts = rows.map((r) => DIAGRAMS.winchester.project(r, UNITS)).filter(Boolean);
  assert.equal(pts.length, 28, "the two rows with a below-detection Nb are left out of the ratio (#2501), as for the assays");
  assert.ok(pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  assert.equal(valueIn(rows[4], "Zr", "ppm", UNITS), ROCKS[4].values.Zr);
  assert.ok(DIAGRAMS.winchester.requires.every((s) => s in ROCKS[0].values), "the rocks hold every element it requires");
});

test("the rock code: the lithology-looking text columns first, per sample, empty is null", () => {
  assert.deepEqual(rockCodeFields(ROCKS).slice(0, 2), ["Lith1", "Lith2"].filter((f) => rockCodeFields(ROCKS).includes(f)));
  assert.ok(!rockCodeFields(ROCKS).includes("Cert"), "a column with one value on every sample is not a rock code");
  const rows = surfaceDiagramRows(ROCKS), m = surfaceCodeMap(rows, "Lith1");
  assert.equal(m.get(rows[0]), "Vm");
  assert.equal(m.get(rows[1]), "Pf");
  assert.equal(surfaceCodeMap(rows, "Lith2").get(rows[0]), null);
  assert.equal(surfaceCodeMap(rows, "").get(rows[0]), null);
  assert.deepEqual(rockCodeFields([]), []);
});

test("the plot's export names a surface sample's place", () => {
  const rows = surfaceDiagramRows(ROCKS.slice(0, 3));
  const out = diagramExportRows(rows, DIAGRAMS.winchester, UNITS);
  assert.deepEqual([out[0].hole_id, out[0].easting, out[0].northing], ["R001", 500000, 6000000]);
  const drill = diagramExportRows([{ hole_id: "H1", from: 0, to: 2, values: ROCKS[0].values }], DIAGRAMS.winchester, UNITS);
  assert.ok(!("easting" in drill[0]), "a drill row is as before");
});

test("scan: the view never reaches a writer, an import, the QAQC or the classifiers", () => {
  const g = read("../src/modules/GeochemModule.jsx"), lines = g.split("\n");
  const view = /\b(surfaceRows|dAssays|diagSurface|surfaceDiagramRows|diagQc)\b/;
  // no line that writes the assays, recalculates, imports, or runs a classifier mentions the view
  const writers = /\b(setAssays|setAssaysWithInverse|setAssayElements|recalculateElement|addCalculatedElement|mergeAssayRows|removeAssayFile|removeAssayElement|runMethod|runClassification)\(/;
  const bad = lines.map((l, i) => [i + 1, l]).filter(([, l]) => writers.test(l) && view.test(l)).map(([n]) => n);
  assert.deepEqual(bad, [], "lines that write the assays and mention the view");
  // recalcStale reads and writes the stored assays only
  const a = g.indexOf("  const recalcStale = () => {"), b = g.indexOf("  const headCounts = ", a);
  assert.ok(a > 0 && b > a);
  assert.ok(!view.test(g.slice(a, b)) && !/\bdEls\b/.test(g.slice(a, b)), "recalcStale");
  // the classification runs on the assays' units and rows
  const c = g.indexOf("const runMethod"), d = g.indexOf("setNotices((p) => [...p, notice(\"{n} QC insert(s)", c);
  assert.ok(c > 0 && d > c);
  assert.ok(!view.test(g.slice(c, d)) && !/\bdEls\b/.test(g.slice(c, d)) && /method\.classify\(a\.values, assayUnits, a, opts\)/.test(g.slice(c, d)), "the classifiers");
  assert.match(g, /existingUnits=\{assayUnits\}/, "the import dialog");
  // the only things the view feeds are the source rows and the lithology codes
  const users = lines.map((l, i) => [i + 1, l]).filter(([, l]) => /\bsurfaceRows\b/.test(l)).length;
  assert.ok(users <= 8, `surfaceRows is used on ${users} lines`);
});

test("the wiring: assays when both exist, the samples when only they do, the select only when both, the logs left out", () => {
  const g = read("../src/modules/GeochemModule.jsx");
  assert.match(g, /useKeptState\(keptScope, "geochem\.diagramSource", "assays"\)/);
  assert.match(g, /const diagSurface = surfaceElements\.length > 0 && surfaceSamples\.length > 0 && \(!assayElements\.length \|\| diagSourceKept === "surface"\);/);
  assert.match(g, /const dEls = diagSurface \? surfaceElements : assayElements;/);
  assert.match(g, /\(diagSurface \? surfaceRows : !hasPxrf \|\| plotSource === "both" \?/);
  assert.match(g, /const diagQc = \(a\) => \(a\._surface \? "regular" : classifyQAQCRow\(a\)\);/, "surface QC inserts are kept apart at the import");
  assert.match(g, /const colorMode = diagSurface && colorModeNow === "hole" \? "uniform" : colorModeNow;/);
  assert.match(g, /\(diagSurface \? \[\] : numericSourceChoices\(/, "a sample has no depth: no downhole logs on the axes");
  assert.match(g, /\{assayElements\.length > 0 && surfaceElements\.length > 0 && surfaceSamples\.length > 0 && \( \/\* TASKS\.csv #4203/);
  assert.match(g, /<option value="assays">\{diagramId === "xy" \? tr\("Drillholes"\) : tr\("Drillhole assays"\)\}<\/option>\s*<option value="surface">\{tr\("Surface samples"\)\}<\/option>/, "Grade stats' words (the scatter's row says Drillholes: #5706)");
  assert.match(g, /title=\{tr\("Classification layers always use the drill assays\."\)\}/);
  assert.match(g, /\{hasPxrf && !diagSurface && \(/);
  assert.match(g, /sampleLith = useMemo\(\(\) => keptMemo\(\[dAssays, layers\?\.litho, rockField\], "lith", \(\) => \(diagSurface \? surfaceCodeMap\(surfaceRows, rockField\) : lithologyBySample\(assays, layers\?\.litho\)\)\)/);
  assert.equal((g.match(/partialDigestionFor\(dEls, diagram\.requires\)/g) || []).length, 2);
});

test("the new words are in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${l}.json`));
    for (const k of ["Rock code", "Classification layers always use the drill assays.", "Data source", "Drillhole assays", "Surface samples"]) assert.ok(d[k], `${l}: ${k}`);
  }
});
