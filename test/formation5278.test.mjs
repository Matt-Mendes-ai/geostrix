// TASKS.csv #5278 (Matt, 2026-12-19: "In StrixViewer we need a layer for formation. That would work just like lithology.") — Formation is a built-in
// coded interval layer beside Lithology: import, colours, strip log, Data QC, filters, and the modelling tools' "Model the units from"
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYER_META, CODED_INTERVAL_KEYS, colorForFormation } from "../src/lib/layers.js";
import { guessTarget, guessTargetFor, guessMapping, targetFromName, TARGET_SCHEMAS, formationCompanion } from "../src/lib/layersImport.js";
import { unitSourceLayers, applyUnitSource, unitSourceRows } from "../src/lib/unitSource.js";
import { coverageInfos } from "../src/lib/dataQcCoverage.js";
import { holeSetsOf } from "../src/lib/holeFilter.js";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";
import { FIELDS } from "../src/lib/projectFields.js";
const H = (s) => s.split(",");

test("#5278 a formation log is recognized by its columns or its file name; unit stays lithology", () => {
  for (const h of ["Formation", "Formation_Name", "Formation_Code", "Fm", "Fm_Code", "Strat", "Strat_Unit", "Strat_Code", "Stratigraphy", "Stratigraphic_Unit", "Group_Unit"]) {
    const hs = ["HoleID", "From", "To", h];
    assert.equal(guessTarget(hs), "formation", h);
    assert.equal(guessMapping("formation", hs).value, h, h);
  }
  assert.equal(guessTargetFor(H("HoleID,From,To,Code"), "formations.csv"), "formation");
  assert.equal(guessTargetFor(H("HoleID,From,To,Code"), "Stratigraphy log.csv"), "formation");
  assert.equal(guessTarget(H("HoleID,From,To,Unit")), "litho"); // unit and litho_unit stay lithology
  assert.equal(guessMapping("litho", H("HoleID,From,To,Unit")).value, "Unit");
  assert.equal(targetFromName("lithology_log.csv"), "litho");
  assert.equal(TARGET_SCHEMAS.formation.label, "Formation");
  // a geology log with a lithology column is a lithology log (its Formation column is the companion layer)
  assert.equal(guessTarget(H("HOLEID,GEOLFROM,GEOLTO,Lithology1,Formation,Colour1")), "litho");
});

test("#5278 a file with both columns offers the Formation companion; one with a single column does not", () => {
  const rows = [{ HoleID: "A", From: 0, To: 5, Lithology: "BAS", Formation: "Kleanza" }, { HoleID: "A", From: 5, To: 9, Lithology: "AND", Formation: "" }];
  const hs = ["HoleID", "From", "To", "Lithology", "Formation"];
  const mapping = guessMapping("litho", hs);
  assert.equal(mapping.value, "Lithology");
  assert.deepEqual(formationCompanion("litho", hs, rows, mapping), { column: "Formation", rows: 1, as: "formation" });
  assert.equal(formationCompanion("litho", ["HoleID", "From", "To", "Lithology"], rows, mapping), null);
  assert.equal(formationCompanion("alt", hs, rows, mapping), null);
  // the mirror: a Formation target with a lithology column offers Lithology, never the column already mapped
  const fm = guessMapping("formation", hs);
  assert.equal(fm.value, "Formation");
  assert.deepEqual(formationCompanion("formation", hs, rows, fm), { column: "Lithology", rows: 2, as: "litho" });
  assert.equal(formationCompanion("litho", hs, [{ HoleID: "A", From: 0, To: 5, Lithology: "BAS", Formation: "" }], mapping), null); // no value in the column
});

test("#5278 the layer, its colours and its place in the shared key list", () => {
  assert.equal(LAYER_META.formation.kind, "interval"); assert.equal(LAYER_META.formation.label, "Formation"); assert.equal(LAYER_META.formation.numeric, false);
  assert.ok(CODED_INTERVAL_KEYS.includes("formation") && CODED_INTERVAL_KEYS.includes("litho") && CODED_INTERVAL_KEYS.includes("weath"));
  assert.equal(colorForFormation("Kleanza"), colorForFormation("Kleanza")); // stable
  assert.notEqual(colorForFormation("Kleanza"), colorForFormation("Betty Creek"));
  assert.match(colorForFormation("Kleanza"), /^#|^hsl/);
  assert.equal(LAYER_META.formation.nameFn("KLE"), "KLE");
});

test("#5278 save and load: formation rows round-trip, an older file has none, lithology is untouched", () => {
  const f = FIELDS.find((x) => x.key === "layers");
  const layers = { litho: [{ hole_id: "A", from: 0, to: 5, value: "BAS" }], formation: [{ hole_id: "A", from: 0, to: 5, value: "Kleanza" }] };
  const back = f.load({ layers: JSON.parse(JSON.stringify(f.save(layers))) });
  assert.deepEqual(back.formation, layers.formation); assert.deepEqual(back.litho, layers.litho);
  const old = f.load({ layers: { litho: layers.litho } });
  assert.equal((old.formation || []).length, 0); assert.deepEqual(old.litho, layers.litho);
});

test("#5278 'Model the units from' offers Formation and the units become its intervals", () => {
  const layers = { litho: [{ hole_id: "A", from: 0, to: 10, value: "BAS" }], formation: [{ hole_id: "A", from: 0, to: 4, value: "Kleanza" }, { hole_id: "A", from: 4, to: 9, value: "Betty Creek" }, { hole_id: "A", from: 9, to: 10, value: "" }] };
  const src = unitSourceLayers(layers, []);
  assert.deepEqual(src.map((x) => [x.name, x.label, x.distinct]), [["@formation", "Formation", 2]]);
  assert.deepEqual(unitSourceLayers({ litho: layers.litho }, []), []);
  const u = applyUnitSource(layers, "@formation");
  assert.deepEqual(u.litho.map((r) => [r.from, r.value]), [[0, "Kleanza"], [4, "Betty Creek"]]);
  assert.equal(u.formation, layers.formation);
  assert.equal(applyUnitSource({ formation: layers.formation }, "@formation").litho.length, 2); // no Lithology rows at all
  // the "source changed" stamp reads the layer the units came from (Formation), else the Lithology log
  assert.equal(unitSourceRows(layers, "@formation"), layers.formation); assert.equal(unitSourceRows(layers, ""), layers.litho);
  assert.equal(unitSourceRows(layers, "rock2"), layers.litho); assert.equal(unitSourceRows(layers, "@custom:7"), layers.litho);
});

test("#5278 Data QC counts Formation as a log and still says a Formation-only project has no lithology log; has:formation", () => {
  const collars = ["A", "B", "C"].map((hole_id) => ({ hole_id }));
  const assays = [{ hole_id: "A", from: 0, to: 1, Au: 1 }];
  const layers = { formation: [{ hole_id: "A", from: 0, to: 5, value: "K" }, { hole_id: "B", from: 0, to: 5, value: "K" }] };
  const msgs = coverageInfos({ collars, layers, assays }).map((i) => `${i.category}: ${i.message}`);
  assert.ok(msgs.some((m) => /^Formation: 1 of 3 holes with a collar have no Formation rows/.test(m)), msgs.join("\n"));
  assert.ok(msgs.some((m) => /No lithology log/.test(m)), msgs.join("\n"));
  assert.ok(!msgs.some((m) => /No lithology, alteration, vein, structure or other log/.test(m)), "Formation is a log"); // not the no-log-at-all message
  const sets = holeSetsOf([], { formation: layers.formation });
  assert.deepEqual([...sets.formation].sort(), ["A", "B"]);
  assert.equal(holeSetsOf([], { formation: [] }).formation?.size, 0); // a known layer with no rows is still a set (no:formation lists every hole)
});

test("#5278 the strip log draws a Formation track beside the lithology", () => {
  const collars = [{ hole_id: "A", x: 0, y: 0, z: 0, length: 10 }];
  const layers = { litho: [{ hole_id: "A", from: 0, to: 10, value: "BAS" }], formation: [{ hole_id: "A", from: 0, to: 6, value: "Kleanza" }, { hole_id: "A", from: 6, to: 10, value: "Betty Creek" }] };
  const svg = buildStripLogSvgMarkup({ holeId: "A", collars, layers }).svg;
  assert.match(svg, />Fm</); assert.ok(svg.includes(colorForFormation("Kleanza")));
  assert.doesNotMatch(buildStripLogSvgMarkup({ holeId: "A", collars, layers: { litho: layers.litho } }).svg, />Fm</); // no rows, no track
  const over = buildStripLogSvgMarkup({ holeId: "A", collars, layers, legendOverride: { formation: { Kleanza: { color: "#123456", label: "Kleanza Fm" } } } }).svg;
  assert.ok(over.includes("#123456")); // the legend's colour edit is keyed by the layer
});

// The key lists that name Breccia and Weathering are the coded logs; each must carry Formation (or be a deliberate exception below).
const ROOT = fileURLToPath(new URL("../", import.meta.url));
function walk(dir, out = []) { for (const n of readdirSync(dir)) { const p = join(dir, n); const s = statSync(p); if (s.isDirectory()) walk(p, out); else if (/\.(jsx?|mjs)$/.test(n)) out.push(p); } return out; }
// a source line that lists both "breccia" and "weath" as strings is a list of the coded logs; Formation belongs in it unless the line says why not
const EXCEPT = new Set([]); // `${file}:${trimmed line start}` of lists that stay without Formation (the reason is on the line)
test("#5278 every list of the coded logs carries Formation (or the shared CODED_INTERVAL_KEYS)", () => {
  const miss = [];
  for (const f of walk(join(ROOT, "src"))) {
    const rel = f.slice(ROOT.length).replace(/\\/g, "/");
    readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (/["']breccia["']/.test(line) && /["']weath["']/.test(line) && !/formation|CODED_INTERVAL_KEYS/.test(line) && !EXCEPT.has(`${rel}:${line.trim().slice(0, 50)}`)) miss.push(`${rel}:${i + 1}`);
    });
  }
  assert.deepEqual(miss, []);
});

test("#5278 the companion layer of an import: Lithology <-> Formation, and Geotech's recovery as before", async () => {
  const { companionLayer } = await import("../src/lib/viewer/autoExtras.js");
  const hs = ["HoleID", "From", "To", "Lithology", "Formation"], rows = [{ HoleID: "A", From: 0, To: 5, Lithology: "BAS", Formation: "Kleanza" }];
  assert.deepEqual(companionLayer("litho", hs, rows, guessMapping("litho", hs)), { target: "formation", column: "Formation" });
  assert.deepEqual(companionLayer("formation", hs, rows, guessMapping("formation", hs)), { target: "litho", column: "Lithology" });
  assert.equal(companionLayer("litho", hs, [{ HoleID: "A", From: 0, To: 5, Lithology: "BAS", Formation: "" }], guessMapping("litho", hs)), null); // blank column
  assert.equal(companionLayer("alt", hs, rows, {}), null);
  assert.deepEqual(companionLayer("geotech", ["HoleID", "From", "To", "RQD", "Recovery %"]), { target: "recovery", column: "Recovery %" });
});

test("#5278 the code dictionary names a formation in the legend", async () => {
  const { setFormationMeanings } = await import("../src/lib/layers.js");
  assert.equal(LAYER_META.formation.nameFn("KLE"), "KLE");
  setFormationMeanings({ kle: { code: "KLE", desc: "Kleanza Formation, basalt flows", source: "user" } });
  assert.match(LAYER_META.formation.nameFn("KLE"), /^KLE — \S/);
  setFormationMeanings(null);
  assert.equal(LAYER_META.formation.nameFn("KLE"), "KLE");
});

test("#5278 wired: the scene draws it hidden by default, the import dialog offers the second layer, the store sets its meanings", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const scene = read("src/modules/viewer/drillholeScene.js"), vm = read("src/modules/ViewerModule.jsx");
  assert.match(scene, /buildIntervalTube\("formation"\)/); assert.match(scene, /formation: byHoleIf\("formation", layers\.formation\)/);
  assert.match(vm, /weath: false, formation: false/); // off in 3D until asked for
  assert.match(read("src/components/ImportMappingModal.jsx"), /tr\("Also \{layer\}: \{col\}"/);
  assert.match(read("src/lib/store.jsx"), /setFormationMeanings\(codeDictionary\?\.formation\)/);
  const p = read("src/modules/viewer/importPipelineImpl.js");
  assert.match(p, /target === "formation" && \(data\.companion/); // beside a lithology log it starts hidden
  assert.match(p, /companionLayers\(modalData\.target, modalData\.headers, modalData\.allRows, modalData\.mapping\)/); // the dialog's commit
  assert.match(p, /companionLayer\(target, headers, data, mapping\);/); // the queued commit
  assert.match(read("src/modules/viewer/modellingRuns.js"), /unitSourceRows\(importStateRef\.current\.layers \?\? layers, unitField\)/);
});
