// TASKS.csv #5448 — the header of an exported surface: a geoML grade shell got the header of GeoStrix's own Grade shell ("Method: undefined | search radius:
// NaN m", "none (raw intervals)", "No anisotropy, no variogram"), as did every other surface that names an element. The own-shell header is taken by the
// tool's name only, and no header holds 'undefined', 'NaN' or 'null'. Synthetic settings, in the shape each tool stores.
import { test } from "node:test";
import assert from "node:assert/strict";
import { provenanceLines } from "../src/lib/meshExport.js";
import { localStamp } from "../src/lib/localDate.js"; // TASKS.csv #5871 — a header gives a stored time by this computer's clock

const at = "2026-12-23T00:00:00Z", trend = { trend: "T1", dip: 60, dipAzimuth: 135, pitch: 90, ratios: { max: 3, int: 2, min: 1 } };
const own = { tool: "numeric grade shell", assayStamp: "5:abc", element: "Cu", unit: "%", cutoff: 0.5, method: "idw2", searchRadiusM: 150, searchRadiusWasUnlimited: false, cellSizeM: 10, paddingM: 25, closure: "natural", composited: true, compositeLengthM: 2, minCoverage: 0.5, capValue: null, minHoles: 2, includeQAQC: false, anisotropy: null, shellMode: "tight", domain: null, samplePoints: 400, cellsEstimated: 9000, singleHoleCells: 12, meanGradeInShell: 0.8123, generatedAt: at };
const geoml = { tool: "geoML grade shell", vertices: 10, triangles: 20, element: "Cu", unit: "%", quality: "Standard", compositeLengthM: 5, blockSizeM: 10, simulations: 50, startingRangeM: 300, rangeInUseM: "420 / 390 / 160 (longest / middle / shortest axis)", blocksWithinM: 240, kernel: "gaussian", trend: "T1", sampleIntervals: 900, composites: 410, qaqcExcluded: 3, addonVersion: "0.1.9", generatedAt: at, cutoff: 0.5, shellOf: "predicted grade", volumeM3: 1000, bodies: 2, voids: 0, closingShare: 0, droppedSpecks: 1, cutAtGround: true, reachBlocks: 2, farBlocksLeftOut: 0, samplesAtOrAbove: { n: 40, inside: null, of: null } };
const vein = { tool: "vein/dyke (midplane + thickness field)", target: "V1", construction: "one midplane plus a thickness field", part: "hangingwall", attitudeSource: "fitted", dip: 70.2, dipDir: 95, shape: "planar", rmsOffReferencePlaneM: 2.1, intercepts: 9, trueThicknessMinM: 1, trueThicknessMaxM: 4, trueThicknessMeanM: 2, downholeThicknessMeanM: 3, trueThicknessFromCoreAngle: null, cellSizeM: 5, cellSizeAuto: true, searchRadiusM: 80, searchRadiusAuto: true, gridCoarsened: true, informedNodes: 300, contactResidualRmsM: 0.2, contactResidualMaxM: 0.5, midplaneLooRmsM: 3, midplaneLooMaxM: 9, incoherentSheet: false, minSeparationM: 0.1, pinchOut: true, nominalHwFwLabels: false, domain: null, interceptSet: null, generatedAt: at };
const explicit = { tool: "explicit surface (thin-plate spline exactly through hand-picked contacts)", picks: 5, sectionLines: 1, sections: ["S1"], lineSpacingM: null, points: 12, mapContacts: [], mapLines: 0, dipGuide: null, drawnLines: 0, importedLines: 0, downholeGuide: null, frame: "elevation over the map", maxMisfitM: 1e-9, marginM: 50, looRmsM: null, looObserved: null, looConstructed: null, looMaxM: null, overshootM: 0, extrapolatedPct: 10, furthestFromInputM: 90, cutAtTerrain: false, builtAt: at, trend: { name: null, ratio: 2, alongAzimuthDeg: 40 } };
const gempy = { tool: "stratigraphic stack (GemPy)", surface: "U1", sourcePoints: 9, orientations: 2, relation: "erode", resolution: [50, 50, 50], blockCellM: [10, 10, 10], surfaceDetail: 4, gempyRange: 1.7, gempyRangeDefault: null, engineDtype: "float64", gempyRangeMultiplier: null, gempyCO: null, anisotropy: null, searchEllipsoid: { enabled: true, azimuth: 45, dip: 20, major: 200, semiMajor: 100, minor: 50, minSamples: null }, domain: null, clippedToDomain: false, clippedToTopography: false, interceptSet: null, extent: [0, 100, 0, 100, -50, 50], extentOrigin: [5e5, 6e6, 1000], generatedAt: at };
const envelope = { ...own, minHoles: 2, shellMode: "envelope", shellModeChoice: "envelope", envelope: { probability: 0.5, indicatorAt: 0.5, rangesInSpacings: { major: 4, semi: 3, minor: 1 }, sampleSpacingM: 41.5, maxSamples: 32, areas: [{ dip: 61.2, dipAzimuth: 94, pitch: 90, ellipsoidM: [166, 125, 42], composites: 88, holes: 9 }],
  clean: { partsDropped: 3, voidsFilled: 1 }, coarsen: 1, trianglesBeforeCoarsening: 900, smoothing: "Taubin, 10 iterations", compositesInside: { n: 120, medianGrade: 0.7134, shareAtCutoff: 0.712 } } }; // TASKS.csv #5451
const KINDS = {
  "own grade shell": own,
  "own shell, trend": { ...own, anisotropy: trend, searchEllipsoidM: [150, 100, 50] },
  "own shell, kriged, planes, cut by a fault": { ...own, method: "ok", variogram: { nugget: 0.1, sill: 1, range: 120, model: null }, searchPlanes: [null, { dip: 60, dipAzimuth: 90, pitch: null, ratios: { max: 2, int: 2, min: 1 } }], truncatedBy: [{ cutter: "F1", cutterId: "x", at }] },
  "own shell, envelope": envelope, "own shell, envelope and tight": { ...envelope, shellMode: "envelope and tight", envelope: { ...envelope.envelope, areas: [envelope.envelope.areas[0], null] } }, "own shell, tight": { ...own, shellMode: "tight", shellModeChoice: "auto" }, // #5451
  "own shell, sculpted": { ...own, manuallyEdited: true, manualEditCount: 1, lastManualEditAt: at },
  "geoML grade shell": geoml, "geoML domain model": { tool: "geoML domain model", unit: ["A"], quality: "Standard", startingRangeM: 300, rangeInUseM: null, blocksWithinM: 200, generatedAt: at }, "geoML enclosed body": { tool: "geoML enclosed body", unit: ["A"], model: "implicit", levelPct: 50, volumeM3: 10, bodies: 1 },
  "domain update": { tool: "domain update", from: "Cu shell", element: "Cu", unit: "%", cutoff: 0.5, probability: 0.5, holesFromYear: 2023, newHoles: 3, indicatorSearch: { along: "the domain's own plane", dip: 60, dipAzimuth: 90, axesM: [90, 60, 20] }, sampleSpacingM: 2, cellSizeM: 8, holes: [{ hole_id: "DH-23-001", status: "changed", insideShare: null, outsideShare: 0.2 }], volumeM3: { old: 10, new: 12, added: 3, removed: 1, mesh: null }, seconds: 2, generatedAt: at },
  "stope": { tool: "stope outlines by level (opening by the minimum width, a dilution skin)", blockModel: "Cu IDW", gradeUnit: "%", element: "Cu", topCut: null, metalU: 3, cutoff: 0.5, levelRL: 900, density: 2.7, tonnes: 100, grade: null, dip: null, belowPit: null, economics: null, generatedAt: at },
  "pit shell": { tool: "conceptual pit shell (maximum closure, exact)", currency: "", topCut: null, inputs: { price: 4, unit: "", areaRing: null }, blockModel: "Cu IDW", element: "Cu", gradeUnit: "%", oreTonnes: 10, stripRatio: null, wallAnglesDeg: [NaN, 45], drawnWallsDeg: null, largestPit: null, generatedAt: at },
  "benched pit": { tool: "benched pit design (bottom-up dilation on a grid)", pit: "P1", element: null, benchM: 10, generatedAt: at },
  "shell of a block model": { tool: "shell of a block model at a value range (marching cubes)", model: "Cu IDW", property: null, rangeLow: 0.5, rangeHigh: null, cellsInRange: 90, latticeNodes: [9, 9, 9], bodiesInRange: 1, cellsEstimated: 90, generatedAt: at },
  "alteration halo": { tool: "alteration halo (indicator envelope)", target: "SER", isoLevel: 0.5, sourceLayer: "Alteration", method: "idw2", searchRadiusM: 90, searchRadiusAuto: true, cellSizeM: "10 x 10 x 5", cellSizeAuto: true, cellSizeCoarsened: false, paddingM: 20, closure: "artificial", holeSpacingM: 60, anisotropy: trend, domain: "D1", samplePoints: 90, alteredSamplePoints: 30, cellsEstimated: 800, generatedAt: at },
  "GemPy": gempy, "GemPy, old trend": { ...gempy, anisotropy: { azimuth: 45, dip: 30, major: 300, semiMajor: 150, minor: 50 } },
  "sensitivity spread": { tool: "sensitivity spread (GemPy realizations)", of: "U1", realisations: 20, spreadMedianM: 3, perPickSigmas: null, generatedAt: at },
  "vein": vein, "vein from a traced line": { tool: "vein/dyke from a traced line", target: "V2", generatedAt: at, intercepts: null, trueThicknessMeanM: null, trueThicknessMinM: null, trueThicknessMaxM: null, dip: 70, dipDir: 90, shape: "planar", attitudeSource: "traced line", contactResidualRmsM: null, tracedLine: { points: 4, problems: [] }, inputs: { points: [[1, 2, 3, 0]], orientations: [] } },
  "fault": { tool: "Faults pane: sheeted planes", contactFit: null, inputs: { points: [], orientations: [] }, faultEvidence: { kinds: ["log"], guess: undefined, dip: 60, dipDir: 90 } },
  "fault block of an old geoML shell": { tool: "fault block split", derivedFrom: "x", fault: "F1", block: "+", triangles: 5, components: 1, note: "Geometry only.", sourceParams: { tool: "geoML grade shell", trainedRangeM: 322.4, capValue: null }, generatedAt: at },
  "explicit surface": explicit, "triangulated points": { ...explicit, tool: "triangulated points (Delaunay in plan through the picks and line vertices: no fit, no smoothing, nothing beyond the points)" },
  "wireframe": { tool: "explicit wireframe from linked section outlines", body: "Ore", sections: ["A", "B"], pointsPerOutline: 64, volumeM3: 10, ends: null, builtAt: at },
  "vein solid": { tool: "vein solid stitched from a hangingwall and a footwall surface", hangingwall: "HW", footwall: "FW", volumeM3: 5, trueThicknessM: { min: 1, mean: 2, max: 3 }, attitude: "70 to 90", gridCellM: 3, nodesWhereWallsMeet: 0, ends: "where either wall ends", builtAt: at },
  "unit volume": { tool: "unit volume from the implicit model's lithology block", unit: "U1", model: "Run 1", builtAt: at, cells: 10, cellVolumeM3: 100, cellsVolumeM3: 1000, shellVolumeM3: 990, note: null },
  "intrusion": { tool: "intrusion body from the geological map", unit: "GRD", layer: "Geology", depthM: 200, generatedAt: at }, "clipped solid": { tool: "solid clipped by a surface", source: "A", cutter: "B", keep: "below", volumeM3: 10, closed: true }, "two solids": { tool: "boolean of two solids", operation: "union", a: "A", b: "B", volumeM3: 10 },
  "clipped to a boundary": { tool: "surface clipped to a boundary", from: "A", boundary: "B", trianglesSplit: 3 }, "offset copy": { tool: "offset copy of a surface", from: "A", distanceM: -5 }, "imported shell": { tool: "imported solid", sourceFile: "ore.dxf", format: "DXF", detail: null, vertices: 3, triangles: 1, importedAt: at },
  "undrilled zones": { tool: "undrilled zones (#1139)", unit: "U1", coverageDistanceM: 50, blockSizeM: [10, 10, 10] }, "no tool recorded": { element: "Cu", cutoff: null }, "nothing recorded": null,
};
const text = (p, extra = {}) => provenanceLines("S", p, { epsg: 26909, volumeM3: 1000, appVersion: "1", ...extra }).join("\n");
const clean = (s, what) => assert.doesNotMatch(s, /undefined|NaN|\bnull\b|\[object/, what);

test("#5448 no header of any kind of surface holds undefined, NaN or null, whole, as saved and reopened, or with any one setting missing", () => {
  for (const [kind, p] of Object.entries(KINDS)) {
    clean(text(p), kind); if (!p) continue;
    clean(text(JSON.parse(JSON.stringify(p))), `${kind}, reopened`); clean(text({ tool: p.tool }), `${kind}, the tool alone`);
    for (const k of Object.keys(p)) for (const v of [undefined, null, NaN]) clean(text({ ...p, [k]: v }), `${kind} with ${k} ${v}`);
    assert.ok(text(p).split("\n").every((l) => l.trim()), kind);
  }
});

test("#5448 only the Grade shell of GeoStrix gets its header; every other surface with an element says what it stored", () => {
  for (const [kind, p] of Object.entries(KINDS)) if (p?.tool !== "numeric grade shell") assert.doesNotMatch(text(p), /raw intervals|high-grade cap|min distinct holes/, kind);
  const g = text(geoml);
  for (const want of ["Tool: geoML grade shell", "Element: Cu (%) | cutoff: 0.5", "compositeLengthM = 5", "rangeInUseM = 420 / 390 / 160 (longest", "blocksWithinM = 240", "trend = T1", "shellOf = predicted grade", "No classification, no dilution"]) assert.ok(g.includes(want), `${want}\n${g}`);
  assert.doesNotMatch(g, /[Nn]o anisotropy|no variogram|Method:/);
  assert.match(text({ ...geoml, blocksWithinM: undefined, trainedRangeM: 240 }), /blocksWithinM = 240/, "a shell saved before");
  assert.match(text(KINDS["domain update"]), /Element: Cu \(%\) \| cutoff: 0\.5\nCell size: 8 m/); assert.match(text(KINDS.stope), /Element: Cu \(%\) \| cutoff: 0\.5/);
  assert.match(text(KINDS["pit shell"]), /Element: Cu \(%\)[\s\S]*inputs = \{"price":4\}[\s\S]*wallAnglesDeg = n\/a, 45/); assert.match(text(KINDS["vein from a traced line"]), /Dip: 70\nDip direction: 90\nAttitude from: traced line\nOf: V2/);
  assert.match(text(KINDS["triangulated points"]), /Method: triangulated in plan/); assert.match(text(KINDS["fault block of an old geoML shell"]), /"blocksWithinM":322\.4/);
});

test("#5448 the own shell's header is as it was, and does not deny a variogram, a search plane or a later cut it has", () => {
  const s = text(own);
  for (const want of ["Element: Cu (%) | cutoff: 0.5", "Method: idw2 | search radius: 150 m | cell size: 10 m | padding: 25 m", "Compositing: 2 m, min coverage 50% | high-grade cap: none | min distinct holes: 2 | QC samples: excluded", "Closure mode: natural", "Sample points: 400 | cells estimated: 9000 (12 informed by a single hole)", "Mean interpolated grade inside the shell: 0.812 % (not a resource grade)", `Generated: ${localStamp(at)}`, "No anisotropy, no variogram, no classification, no dilution"]) assert.ok(s.split("\n").some((l) => l.startsWith(want)), `${want}\n${s}`);
  const k = text(KINDS["own shell, kriged, planes, cut by a fault"]);
  assert.match(k, /Variogram: \{"nugget":0\.1,"sill":1,"range":120\}/); assert.match(k, /Cut after it was made by: F1/); assert.match(k, /\nNo classification, no dilution/); assert.match(k, /Search planes, one per drilled area: n\/a, \{"dip":60/);
  const edited = text(KINDS["own shell, sculpted"], { manualEdits: { count: 1, edits: [{ kind: "piece", at, action: "removed", piece: 1, piecesBefore: 2, facesBefore: 9, facesAfter: 5 }], volumeAsGeneratedM3: null, volumeNowM3: null } });
  assert.match(edited, /HAND-EDITED AFTER GENERATION/); assert.match(edited, /Method: idw2/); clean(edited, "edited");
});

test("#5451 an envelope's header names it and its settings, without the search radius and minimum holes it does not use", () => {
  const t = text(envelope);
  assert.match(t, /Shell: envelope: each composite counts 1 at or above 0\.5 and 0 below, and the surface is where their interpolation reaches 0\.5\./);
  assert.match(t, /Envelope search: 4 x 3 x 1 sample spacings of 41\.5 m \| up to 32 samples \| smoothing: Taubin, 10 iterations/);
  assert.match(t, /Envelope planes, by drilled area: 61\.2 deg towards 94, 166 x 125 x 42 m, 88 composites, 9 holes/);
  assert.match(t, /Small parts dropped: 3 \| voids filled: 1 \| composites inside: 120, median 0\.713 %, 71 % at or above the cutoff/);
  assert.match(t, /Method: idw2 on those 1 and 0 values \| cell size: 10 m/);
  assert.match(t, /Mean grade of the composites inside the shell: 0\.812 %/); assert.match(text(own), /Mean interpolated grade inside the shell: 0\.812 %/);
  assert.doesNotMatch(t, /search radius:|min distinct holes|[Nn]o anisotropy/);
  const round = text({ ...envelope, envelope: { ...envelope.envelope, areas: [null] } }); // too few composites for a plane: a sphere
  assert.doesNotMatch(round, /Envelope planes/); assert.match(round, /No anisotropy/);
});

test("#5451 a shell that is part envelope keeps the tight areas' settings and says whose they are; a tight one says tight; one saved before says nothing", () => {
  const both = text(KINDS["own shell, envelope and tight"]);
  assert.match(both, /Shell: envelope in some drilled areas, tight in the others\. Envelope: each/);
  assert.match(both, /Method: idw2 \| search radius: 150 m \(tight areas\)/); assert.match(both, /min distinct holes: 2 \(tight areas\)/);
  assert.match(text(KINDS["own shell, tight"]), /\nShell: tight \(follows the composites at the cutoff\)\nMethod: idw2 \| search radius: 150 m \|/);
  assert.doesNotMatch(text({ ...own, shellMode: undefined }), /Shell:|nvelope/);
});
