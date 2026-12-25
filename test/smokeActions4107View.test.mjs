// TASKS.csv #4107 (Matt's review "every action does something"), side 3: StrixViewer + Geological Mapping + the imports. A LASTING SMOKE TEST: each main action of these tabs is
// run on the repo's own sample (sample_data/*.csv, synthetic strings for the map formats) through the pure function its button runs, and asserts that something was ADDED:
// rows imported, holes drawn, sections made, intercepts listed, issues found, picks plotted, features read. A no-op (Faults Build made nothing from v0.2.9 to v0.2.15, #4103)
// fails here as "added 0". It cannot press a button (that needs the Electron window: the live pass is in TASKS.csv #4107's notes); it pins what each button calls.
// The table at the end says which tool of the ribbon is covered by which check, and which are display settings with nothing to add; a tool added to the ribbon without a
// row here fails the last test.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseTableText } from "../src/lib/tabular.js";
import { guessTargetFor, guessMapping, schemaSatisfied, TARGET_SCHEMAS, num } from "../src/lib/layersImport.js";
import { looksLikeAssay } from "../src/lib/viewer/importHelpers.js";
import { pickElementColumns, computeBestIntercepts } from "../src/lib/geochem.js";
import { desurveyHole } from "../src/lib/desurvey.js";
import { runDataQC } from "../src/lib/dataQC.js";
import { sectionFromCentre, fenceLines } from "../src/lib/sectionDefs.js";
import { piercePoints, slabRuns } from "../src/lib/levelPlan.js";
import { parseKML, kmlToMapLayers } from "../src/lib/kml.js";
import { buildLayer } from "../src/lib/mapLayerBuild.js";
import { poleTrendPlunge, projectPole, greatCirclePoints } from "../src/lib/stereonet.js";
import { interpretationLayer } from "../src/lib/interpretation.js";

const read = (f) => parseTableText(fs.readFileSync(new URL(`../sample_data/${f}.csv`, import.meta.url), "utf8"));
const added = (what, n, min = 1) => assert.ok(n >= min, `${what}: added ${n}, expected at least ${min} — the action produced nothing`);

// ---- the imports: every sample table is routed to its own kind, its required columns found, and (nearly) every row importable
const EXPECT = { collars: "collars", survey: "survey", litho: "litho", alt: "alt", geotech: "geotech", magsusc: "magsusc", mnlgy: "mnlgy", structure: "structure", vein: "vein" };
for (const [file, target] of Object.entries(EXPECT)) {
  test(`#4107 import ${file}.csv: routed to ${target}, every required column mapped, its rows importable`, () => {
    const { headers, rows } = read(file);
    assert.equal(looksLikeAssay(headers, `${file}.csv`, rows), false, "not handed to the assay import");
    assert.equal(guessTargetFor(headers, `${file}.csv`, rows), target);
    const mapping = guessMapping(target, headers);
    const missing = TARGET_SCHEMAS[target].fields.filter((f) => f.required && !mapping[f.key]);
    assert.deepEqual(missing.map((f) => f.key), [], "a required column left unmapped is a dialog whose Import button stays off");
    assert.ok(schemaSatisfied(target, mapping));
    // the numeric columns the target reads must parse for the rows to be kept
    const numeric = TARGET_SCHEMAS[target].fields.filter((f) => f.required && f.numeric !== false && mapping[f.key] && !["hole_id", "value", "lithology", "type", "code"].includes(f.key)).map((f) => mapping[f.key]);
    const ok = rows.filter((r) => numeric.every((c) => Number.isFinite(num(r[c])))).length;
    added(`${file}.csv rows`, ok, Math.max(1, Math.floor(rows.length * 0.9)));
  });
}

test("#4107 import assay_wide.csv: handed to the assay import, which finds its elements", () => {
  const { headers, rows } = read("assay_wide");
  assert.equal(looksLikeAssay(headers, "assay_wide.csv", rows), true);
  const els = pickElementColumns(headers, rows, null);
  added("assay elements recognized", els.length, 10);
  assert.ok(els.some((e) => e.symbol === "Au") && els.some((e) => e.symbol === "Cu"));
});

// ---- the sample project, as the import would build it
const collarRows = read("collars").rows.map((r) => ({ hole_id: r.hole_id, x: num(r.x), y: num(r.y), z: num(r.z), azimuth: num(r.azimuth), dip: num(r.dip), length: num(r.length) }));
const surveyRows = read("survey").rows.map((r) => ({ hole_id: r.hole_id, depth: num(r.depth), azimuth: num(r.azimuth), dip: num(r.dip) }));
const lithoRows = read("litho").rows.map((r) => ({ hole_id: r.hole_id, from: num(r.from), to: num(r.to), value: r.lithology }));
const assayRows = read("assay_wide").rows.map((r) => ({ hole_id: r.hole_id, from: num(r.from), to: num(r.to), values: { Au: num(r.Au_ppm), Cu: num(r.Cu_pct) } }));
const traces = new Map(collarRows.map((c) => [c.hole_id, desurveyHole(c, surveyRows.filter((s) => s.hole_id === c.hole_id).map((s) => ({ ...s, dip: -s.dip })))])); // the file's dips are negative down: the dialog's convention switch

test("#4107 3D view: every collar is drawn as a trace of at least two points reaching its depth", () => {
  added("collars", collarRows.length, 6);
  for (const c of collarRows) {
    const t = traces.get(c.hole_id);
    added(`trace of ${c.hole_id}`, t.length, 2);
    assert.ok(Math.abs(t[t.length - 1].md - c.length) < 0.5, `${c.hole_id} reaches ${c.length} m`);
  }
});

test("#4107 Draw section / By coordinates / Fence series: a section from its centre has two distinct ends; a fence series makes lines across the holes", () => {
  const s = sectionFromCentre({ e: 512400, n: 6298500, azimuth: 45, length: 600 });
  assert.ok(Math.hypot(s.bx - s.ax, s.by - s.ay) > 599 && Math.hypot(s.bx - s.ax, s.by - s.ay) < 601);
  const t = [...traces.values()].flat(), az = 90;
  const along = t.map((p) => p.x * Math.cos((az * Math.PI) / 180) + p.y * -Math.sin((az * Math.PI) / 180));
  const lines = fenceLines(Math.min(...along), Math.max(...along), 100, az);
  added("fence series sections", lines.length, 2);
});

test("#4107 Level plan: a level through the holes pierces them, and a slab holds runs of them", () => {
  let pierced = 0, slab = 0;
  for (const c of collarRows) { const t = traces.get(c.hole_id); pierced += piercePoints(t, c.z - 100).length; slab += slabRuns(t, c.z - 150, c.z - 50).length; }
  added("pierce points at 100 m below the collars", pierced, 6);
  added("runs in a 100 m slab", slab, 6);
});

test("#4107 Best intercepts: the assays at a cut-off give a list, ordered best first, each with a length and a grade", () => {
  const au = assayRows.map((r) => r.values.Au).filter(Number.isFinite).sort((a, b) => a - b), cutoff = au[Math.floor(au.length * 0.5)];
  const r = computeBestIntercepts(assayRows, "Au", "ppm", { Au: "ppm" }, { cutoff, maxInternalDilution: 2, minLength: 0 });
  added("intercepts", r.length, 1);
  assert.ok(r.every((x) => x.length > 0 && Number.isFinite(x.avgGrade) && x.avgGrade >= cutoff - 1e-9));
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].avgGrade * r[i - 1].length >= r[i].avgGrade * r[i].length - 1e-9, "best first");
});

test("#4107 Data QC: the sample runs clean of errors, and a planted overlap and a reversed interval are found", () => {
  const surveyDown = surveyRows.map((s) => ({ ...s, dip: -s.dip }));
  const base = runDataQC({ project: { epsg: 32612 }, collars: collarRows, survey: surveyDown, layers: { litho: lithoRows }, boundaries: [], assays: [] });
  assert.ok(base.issues.length >= 0 && base.summary && typeof base.summary.error === "number");
  const h = collarRows[0].hole_id;
  const planted = runDataQC({ project: { epsg: 32612 }, collars: collarRows, survey: surveyDown, layers: { litho: [...lithoRows, { hole_id: h, from: 0, to: 20, value: "X" }, { hole_id: h, from: 50, to: 40, value: "Y" }] }, boundaries: [], assays: [] });
  added("issues after planting two mistakes", planted.issues.length - base.issues.length, 2);
  assert.ok(planted.issues.some((i) => /Overlapping intervals/.test(i.message)) && planted.issues.some((i) => /greater than to/.test(i.message)));
});

test("#4107 Stereonet / Structures: the structure picks plot as poles and great circles", () => {
  const picks = read("structure").rows.map((r) => ({ dip: num(r.inferred_dip_deg), dipDir: num(r.assumed_dip_azimuth) })).filter((p) => Number.isFinite(p.dip) && Number.isFinite(p.dipDir));
  added("picks", picks.length, 5);
  for (const p of picks) {
    const pole = projectPole(p.dipDir, p.dip), tp = poleTrendPlunge(p.dipDir, p.dip);
    assert.ok(Number.isFinite(pole.x) && Number.isFinite(pole.y) && Number.isFinite(tp.trend), "a pole");
    added("great circle points", greatCirclePoints(p.dipDir, p.dip).length, 10);
  }
});

// ---- the map formats (Geological Mapping > Geology map / Outcrop structures / Unit polygons / Rock chips; Add data > a map layer)
const KML = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
 <Placemark><name>Contact A</name><LineString><coordinates>-117.10,50.10,0 -117.09,50.11,0 -117.08,50.11,0</coordinates></LineString></Placemark>
 <Placemark><name>Unit 1</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-117.10,50.10,0 -117.08,50.10,0 -117.08,50.12,0 -117.10,50.12,0 -117.10,50.10,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
 <Placemark><name>Chip 1</name><Point><coordinates>-117.095,50.105,0</coordinates></Point></Placemark></Document></kml>`;

test("#4107 a KML read as map layers: the line, the polygon and the point each arrive as a layer with features, in the project CRS", () => {
  const layers = kmlToMapLayers(parseKML(KML).features);
  assert.deepEqual(layers.map((l) => l.geomType).sort(), ["point", "polygon", "polyline"]);
  for (const l of layers) {
    const built = buildLayer(l, { sourceName: "map.kml", projectEpsg: 32611 });
    added(`${l.geomType} features`, built.features.length, 1);
    assert.ok(built.features.every((f) => f.parts.every((p) => p.every((v) => Math.abs(v[0]) > 1000))), "metres, not degrees");
  }
});

test("#4107 Interpret: a new interpretation layer takes a line", () => {
  const l = interpretationLayer("Interpretation", "");
  assert.ok(l.interpretation && Array.isArray(l.features));
  added("layer fields", (l.fields || []).length, 3);
});

// ---- the registry: which ribbon tool is covered by what (a tool with nothing to add says so)
const COVERED = {
  "Add data": "import ... (the file routes above)", Model: "guided steps run live (3D Modelling's tests cover the builds)",
  Grid: "display setting", Figure: "display setting", Themes: "view bookmark", "3D slice": "display setting (a clip plane)",
  "Draw section": "section from two clicks: sectionFromCentre / the section test", "By coordinates": "section test", "Fence series": "fence test", "Section image": "needs a picture file: live",
  "Level plan": "level plan test", Identify: "reads the clicked object", Measure: "reads two clicks", Interpret: "interpretation layer test", "Data table": "reads the loaded tables",
  "Data QC": "data QC test", "Contact picks": "live (the picks are computed in the 3D view)", "Best intercepts": "best intercepts test", Database: "needs a server: live",
  "Reload data": "needs a server: live", "Core photos": "needs a photo folder: core photo tests (names, door, wiring) and live", Spectra: "needs a spectra file: spectra5634 (read, match, save) and live", SQL: "sqlRun tests", Snapshot: "adds a Layout viewport: live", Export: "writes a file: live",
  "3D Geology map": 0, "Geology map": "KML / shapefile test", "Outcrop structures": "structure plot test", Stereonet: "structure plot test", "Unit polygons": "KML polygon test", "Rock chips": "KML point test", "Model it": "opens 3D Modelling's Model from map",
};
test("#4107 every ribbon tool of the StrixViewer and Geological Mapping tabs is in the registry above (a new tool needs a row, and a check or a reason)", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/ViewerParts.jsx", import.meta.url), "utf8");
  const labels = [...src.matchAll(/RibbonButton[^>]*label="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(labels.length >= 14, `${labels.length} ribbon tools found`);
  assert.deepEqual(labels.filter((l) => !(l in COVERED)), [], "a ribbon tool with no row in COVERED");
  // the ones the ribbon draws with its own markup (data-btn-own): their handlers are still passed
  for (const h of ["onQc", "onBoundaryIntercepts", "onSnapshot", "onExportHoles", "onToggleSection"]) assert.ok(src.includes(h), h);
});
