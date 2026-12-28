// TASKS.csv #5893 — a surface's details showed the project file's keys and values: 'Samples Inside {"inside":110,"of":193}', 'Volume Withheld false'
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { paramRows, comparedRows, inOneUnit } from "../src/lib/paramRows.js"; import { NAMES, WORDS, TOOLS, CAUTION } from "../src/lib/paramNames.js";
import { diffParams } from "../src/lib/surfaceVersions.js"; import { provenanceLines } from "../src/lib/meshExport.js"; import { useDictionary } from "../src/lib/i18n.js";

const locale = (c) => JSON.parse(fs.readFileSync(new URL(`../src/locales/${c}.json`, import.meta.url), "utf8"));
const text = (p) => Object.fromEntries(paramRows(p).map((r) => [r.key, r.text]));
// one record per kind of surface, with the shapes the runs store
const KINDS = {
  halo: { tool: "alteration halo from the logs", modelArea: "holes checked in the Holes list (3 of 66)", samplesInside: { inside: 110, of: 193 }, volumeWithheld: false, volumeM3: 150000, farFromLogs: { share: 0.123, beyondM: 50 }, closure: "artificial", cellSizeM: [5, 5, 14.145], intensityFloor: { field: "intensity", atLeast: 2 }, runId: "r1", supportHull: [[1, 2]] },
  stack: { tool: "implicit surface (GemPy)", relation: "erode", resolution: [50, 40, 30], engineDtype: "float32", contactsWithoutSurface: { left: 2, of: 40, byCut: 1, never: 1 }, contactFit: { points: 40, typicalMissM: 1.2, worstMissM: 5, meshCellM: 9 }, anisotropy: { trend: "T1", dip: 60, dipAzimuth: 120, ratios: [3, 2, 1] }, truncatedBy: [{ cutter: "F1", cutterId: "x" }], inputs: { points: [[1, 2, 3, 0]], orientations: [] }, faultOffsets: ["F1"] },
  grade: { tool: "numeric grade shell", method: "idw2", shellMode: "tight", searchEllipsoidM: [100, 60, 20], beyondDrilling: { share: 0.4, holeSpacingM: 80, spacingAt: "samples" }, reachLimit: { fromCompositesAtCutoffM: 75, runAtCutoffM: 4 }, clippedToTopography: { terrain: "DEM", trianglesRemoved: 3 }, bodiesRemoved: { bodies: 2, volumeM3: 10, why: "x" }, includeQAQC: true },
  geoml: { tool: "geoML enclosed body", model: "deep (fold-following)", unit: ["A", "B"], interceptsInside: { points: 5, of: 6, intercepts: 3, ofIntercepts: 4 }, blockM: { dx: 5, dy: 5, dz: 2.5 }, heldOutCheck: { rmse: 1 } },
  vein: { tool: "vein solid stitched from a hangingwall and a footwall surface", trueThicknessM: { min: 1, mean: 2.5, max: 4 }, closed: true },
  explicit: { tool: "explicit surface (thin-plate spline exactly through hand-picked contacts)", trend: { name: null, ratio: 2, alongAzimuthDeg: 40 }, dipGuide: { depthM: 5 }, keptFrom: "Top" },
  pit: { tool: "conceptual pit shell (maximum closure, exact)", wallAnglesDeg: [40, 52], containedMetal: 1200, containedMetalUnit: "t", inputs: { price: 1 }, economics: { currency: "CAD" }, caution: "conceptual: undiscounted; not a Mineral Reserve or Resource" },
  stope: { tool: "stope outlines by level", dip: { dipDeg: 70, dipDirDeg: 90 }, belowPit: { pit: "P", pillarM: 10 } },
  update: { tool: "domain update", volumeM3: { old: 100, new: 120, added: 30, removed: 10, mesh: null }, holes: [{ hole_id: "H1", status: "new" }], newHoles: 1 },
  fault: { tool: "Faults pane: order 1 surface", faultEvidence: { kinds: ["picks"], items: ["F-01"], extent: "finite", marginM: 50 } },
  design: { tool: "development opening (profile swept along a design line)", profile: { width: 5, height: 5.5, shape: "flat" }, lengthM: 1234.5678 },
};

test("no kind of surface shows a stored key, a record or true / false", () => {
  for (const [kind, p] of Object.entries(KINDS)) for (const r of paramRows(p)) assert.doesNotMatch(`${r.label} ${r.text}`, /[{}[\]]|\btrue\b|\bfalse\b|undefined|NaN|null|[a-z][A-Z0-9]\w*M\b|\bM[23]\b/, `${kind}: ${r.label} / ${r.text}`);
  const h = text(KINDS.halo); assert.equal(h.samplesInside, "110 of 193"); assert.equal(h.volumeWithheld, "no"); assert.equal(h.modelArea, "Holes list: 3 of 66"); assert.equal(h.farFromLogs, "12.3 %"); assert.equal(h.cellSizeM, "5 × 5 × 14.145"); assert.equal(h.closure, "Closed by the search wall");
  assert.ok(!("runId" in h) && !("supportHull" in h));
  const s = text(KINDS.stack); assert.equal(s.contactsWithoutSurface, "2 of 40"); assert.equal(s.anisotropy, "T1 · 60° → 120° · 3 : 2 : 1"); assert.equal(s.truncatedBy, "F1"); assert.equal(s.contactFit, "1.2"); assert.ok(!("inputs" in s));
  const g = text(KINDS.grade); assert.equal(g.reachLimit, "75"); assert.equal(g.beyondDrilling, "40 %"); assert.equal(g.clippedToTopography, "DEM"); assert.equal(g.bodiesRemoved, "2"); assert.equal(g.includeQAQC, "yes");
  assert.equal(text(KINDS.geoml).interceptsInside, "3 of 4"); assert.equal(text(KINDS.vein).trueThicknessM, "1–4"); assert.equal(text(KINDS.explicit).trend, "2 : 1"); assert.equal(text(KINDS.pit).containedMetal, "1,200 t"); assert.equal(text(KINDS.pit).caution, CAUTION);
  assert.equal(text(KINDS.stope).dip, "70° → 90°"); assert.equal(text(KINDS.update).volumeM3, "120 (whole cells)"); assert.equal(text(KINDS.fault).faultEvidence, "F-01"); assert.equal(text(KINDS.design).lengthM, "1,234.568");
});
test("in the page's language; a missing or odd value gives no row", () => {
  useDictionary("es", locale("es"));
  try { const h = text(KINDS.halo); assert.equal(h.samplesInside, "110 de 193"); assert.equal(h.volumeM3, "150.000"); assert.equal(text({ cutAtTopography: "collar surface: 12 grid node(s) capped" }).cutAtTopography, "Superficie de collares"); assert.equal(text({ sourceLayer: "Alteration" }).sourceLayer, "Alteración"); assert.equal(h.volumeWithheld, "no"); assert.equal(text(KINDS.vein).closed, "sí"); assert.equal(text(KINDS.design).lengthM, "1234,568"); } finally { useDictionary("en", null); }
  for (const k of NAMES.keys()) for (const v of [null, undefined, "", {}, [], NaN]) assert.deepEqual(paramRows({ [k]: v }), [], `${k}: ${JSON.stringify(v)}`);
});
test("two versions compared: the same names and words; a setting with no name is counted, not hidden", () => {
  const a = { tool: "x", samplesInside: { inside: 1, of: 9 }, includeQAQC: false, seed: 1 }, b = { ...a, samplesInside: { inside: 2, of: 9 }, includeQAQC: true, seed: 2 };
  const r = comparedRows(inOneUnit(a, b), diffParams(a, b));
  assert.deepEqual(r.changed.map((c) => [c.label, c.a, c.b]), [["QA/QC samples", "no", "yes"]]); assert.deepEqual(r.results.map((c) => [c.label, c.a, c.b]), [["Samples inside", "1 of 9", "2 of 9"]]); // a result, not a setting (#5779) assert.equal(r.more, 1);
});
test("the export keeps every key as it was, and the record is not changed", () => {
  const p = structuredClone(KINDS.halo), out = provenanceLines("S", p).join("\n"); paramRows(p); assert.deepEqual(p, KINDS.halo);
  assert.ok(out.includes('modelArea = holes checked in the Holes list (3 of 66) | samplesInside = {"inside":110,"of":193} | volumeM3 = 150000 | farFromLogs = {"share":0.123,"beyondM":50}'), out);
});
test("every name and word is translated", () => {
  const say = [...[...NAMES].filter(([k]) => k !== "extent").map(([, n]) => n.name), ...Object.values(WORDS), ...TOOLS.map((t) => t[1]), CAUTION, "single (float32)", "double (float64)"];
  for (const c of ["es", "pt", "fr", "ar"]) { const d = locale(c); assert.deepEqual(say.filter((k) => !(k in d)), [], c); }
});
