// TASKS.csv #5334 — a project whose CRS is in feet (US State Plane): depths and elevations are metres, easting and northing feet, so volumes and tonnes
// read 10.8 times too high. Every such figure is withheld, on screen and in the exports; the banner, Maps and Data QC say "in feet"; a file in a foot CRS
// gives the project the metric CRS of its place. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { installEpsgRegistry, epsgRegistryLoaded, getProj4DefSync, isGeographicCrs, isMetricProjectedEpsg } from "../src/lib/crsDefs.js";
import { pointTransform } from "../src/lib/reproject.js";
import { figuresOff, fig, inFeet, isFootCrs, mapUnit, mapUnitMetres, metresPerUnit, NOT_METRES, setUnitsProject } from "../src/lib/metreUnits.js";
import { withoutFigures } from "../src/lib/withoutFigures.js";
import { computeMeshVolume, computeTonnage } from "../src/lib/volumetrics.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { desurveyHole } from "../src/lib/desurvey.js";
import { askAdoptCrs, placeIn, unsetProjectCrs } from "../src/lib/adoptCrs.js";
import { footCentre } from "../src/lib/projectCrs.js";
import { runDataQC } from "../src/lib/dataQC.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { surfaceCompareRows } from "../src/lib/tableExports.js";
import { scaleBarLabel } from "../src/lib/scaleBarLabel.js";
import { chooseScaleBar } from "../src/lib/figureScale.js";
import { niceScaleBar } from "../src/lib/surfacePlan.js";
import { crsProblem } from "../src/lib/inversion.js";
import { blockModelCsvTextSync } from "../src/lib/blockModelExport.js";
import { groundArea } from "../src/lib/groundArea.js";
import { boundaryAreaHectares } from "../src/lib/geoprocessing.js";
import { viewportScaleText, sectionScaleText, pageScaleText, depthScaleDenom } from "../src/lib/layoutGeometry.js";

const M = 6596, FT = 2285, K = 3937 / 1200; // Washington North, metres and US survey feet: the same projection, so the grid axes are parallel
const foot = { epsg: FT, crsSet: true }, metre = { epsg: M, crsSet: true };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const at = (epsg, k) => (epsg === M ? [500000 + 100 * k, 150000] : pointTransform(M, FT)(500000 + 100 * k, 150000));
const collars = (epsg) => [0, 1].map((k) => ({ hole_id: `DH-23-00${k + 1}`, x: at(epsg, k)[0], y: at(epsg, k)[1], z: 500, azimuth: 90, dip: 45, length: 200 }));

test("whether figures are withheld is the same before the EPSG registry is read as after it, for every code: a metre project never waits, a foot one is never missed", () => {
  assert.equal(epsgRegistryLoaded(), false);
  const reg = JSON.parse(read("src/lib/epsgRegistry.json")), codes = Object.keys(reg.codes).map(Number).sort((a, b) => a - b);
  const known = new Set(codes.filter((c) => getProj4DefSync(c))), off = (c) => figuresOff({ epsg: c, crsSet: true });
  const before = new Map(codes.concat(999999).map((c) => [c, off(c)])), asText = off("2285");
  installEpsgRegistry(reg);
  const bad = codes.filter((c) => !known.has(c) && isMetricProjectedEpsg(c) === false), list = [];
  for (let i = 0, last = 0; i < bad.length;) { // the encoding NOT_METRES' comment describes, the longer run first
    let gap = 1, more = 0;
    for (const s of [1, 2]) { let j = i; while (bad[j + 1] === bad[j] + s) j++; if (j - i > more) { gap = s; more = j - i; } }
    if (gap === 2 && more < 2) more = 0;
    list.push((bad[i] - last).toString(36) + (more ? (gap === 1 ? "+" : "*") + more.toString(36) : ""));
    i += more + 1; last = bad[i - 1];
  }
  assert.ok(NOT_METRES === list.join(" "), `src/lib/epsgRegistry.json changed, so the list of codes that are not in metres is out of date. Replace NOT_METRES in src/lib/metreUnits.js with:\n${list.join(" ")}\n`);
  assert.deepEqual([26910, 27700, 2154, 3400, 2056, 24878, 999999].map((c) => before.get(c)), Array(7).fill(false), "UTM, British National Grid, Lambert-93, Alberta 10TM, Swiss LV95, PSAD56, unknown");
  assert.deepEqual([FT, 2222, 4326, 4277].map((c) => before.get(c)).concat(asText), Array(5).fill(true), "US survey feet, feet, degrees");
  assert.equal(figuresOff({ epsg: FT, crsSet: false }), false, "the placeholder is not the project's CRS");
  const differ = codes.filter((c) => before.get(c) !== off(c));
  assert.ok(!differ.length, `volumes are withheld differently before and after the registry is read for EPSG ${differ.slice(0, 20).join(", ")}: compare NOT_METRES in src/lib/metreUnits.js with src/lib/epsgRegistry.json`);
});

test("an old grid in yards or links is neither feet nor degrees: its volumes are withheld, and the banner asks for metres and finds the place", () => {
  for (const c of [27291, 24371, 30200, 3140]) {
    const p = { epsg: c, crsSet: true }, k = metresPerUnit(c);
    assert.deepEqual([figuresOff(p), inFeet(p), isGeographicCrs(c), k > 0.2 && k < 0.92], [true, false, false, true], `EPSG:${c}`);
  }
  const [x, y] = pointTransform(4326, 27291)(175.5, -39), at = footCentre({ collars: [{ x, y }] }, 27291);
  assert.ok(Math.abs(at.lon - 175.5) < 1e-4 && Math.abs(at.lat + 39) < 1e-4);
  assert.match(crsProblem(27291), /is not in metres\./); assert.match(crsProblem(FT), /is not in metres\./); assert.match(crsProblem(4326), /is geographic \(degrees\)\./);
  assert.match(read("src/components/DegreesProjectBanner.jsx"), /!degrees \? tr\("Needs a CRS in metres\."\) : tr\("Use a coordinate system in metres\. In latitude and longitude/);
});

test("the one check: feet and degrees withhold, metres and an unknown code do not", () => {
  assert.deepEqual([foot, metre, { epsg: 4326, crsSet: true }, { epsg: 999999, crsSet: true }, { epsg: FT, crsSet: false }, null].map((p) => figuresOff(p)), [true, false, true, false, false, false]);
  assert.deepEqual([FT, M, 4326, 2222].map(isFootCrs), [true, false, false, true]); // 2222: Arizona East, international feet
  assert.ok(Math.abs(metresPerUnit(FT) - 1200 / 3937) < 1e-12 && metresPerUnit(2222) === 0.3048);
  setUnitsProject(foot);
  assert.deepEqual([fig("10,763,868"), mapUnit(), inFeet()], ["—", "ft", true]);
  setUnitsProject(metre);
  assert.deepEqual([fig("1,000,000"), mapUnit(), mapUnitMetres()], ["1,000,000", "m", 1]);
});

test("what the figures would have said, and that they are withheld (the numbers of the report)", () => {
  const cube = (s) => { const g = new THREE.BoxGeometry(s, s, 100); g.deleteAttribute("uv"); g.deleteAttribute("normal"); return computeMeshVolume(mergeVertices(g)).volumeM3; };
  const cells = (s) => Array.from({ length: 125 }, (_, i) => ({ x: (i % 5) * s, y: (Math.floor(i / 5) % 5) * s, z: Math.floor(i / 25) * 20, dx: s, dy: s, dz: 20, value: 1, support: "interpolated" }));
  const mt = (s) => gradeTonnageTable(cells(s), { cutoffs: [0.5], density: 2.7, unit: "g/t" })[0].tonnes / 1e6;
  const reach = (epsg) => { const c = collars(epsg)[0], t = desurveyHole(c, []); return (t[t.length - 1].x - c.x) * metresPerUnit(epsg); };
  assert.equal(Math.round(cube(100)), 1000000); assert.equal(Math.round(cube(100 * K)), 10763868);
  assert.equal((computeTonnage(cube(100 * K), 2.7) / 1e6).toFixed(2), "29.06");
  assert.deepEqual([mt(20).toFixed(2), mt(20 * K).toFixed(2)], ["2.70", "29.06"]);
  assert.deepEqual([reach(M).toFixed(1), reach(FT).toFixed(1)], ["141.4", "43.1"]);
  setUnitsProject(foot); assert.equal(fig(Math.round(cube(100 * K)).toLocaleString("en-US")), "—");
});

test("stored settings lose their figures and keep the rest", () => {
  const p = { tool: "pit", oreTonnes: 5, wasteTonnes: 9, stripRatio: 1.8, containedMetal: 3, containedMetalUnit: "t", meanGrade: 1.2, density: 2.7, densityTPerM3: 2.7, marginM: 40, inputs: { price: 9, miningCost: 3 }, largestPit: { oreTonnes: 4, depth: 60 },
    benches: [{ bench: 1, rock_t: 5, ore_t: 2 }], volumeM3: { old: 1, new: 2 }, npv: 7, byProduct: { containedMetal: 2, price: 4 } };
  assert.deepEqual(withoutFigures(p), { tool: "pit", containedMetalUnit: "t", meanGrade: 1.2, density: 2.7, densityTPerM3: 2.7, marginM: 40, inputs: { price: 9, miningCost: 3 }, largestPit: { depth: 60 }, benches: [{ bench: 1 }], byProduct: { price: 4 } });
});

test("exports: no volume in a mesh's stamp, a version comparison or a block model of a foot project; the reason instead", () => {
  const params = { hangingwall: "HW", footwall: "FW", volumeM3: 123456, tool: "vein solid" }, extra = { epsg: FT, volumeM3: 10763868, densityTPerM3: 2.7 };
  const result = { bothClosed: true, volumeDeltaM3: 5, volumeDeltaPct: 1, a: { vertexCount: 4, triangleCount: 4, watertight: true, openEdgeCount: 0, volumeM3: 777 }, b: { vertexCount: 4, triangleCount: 4, watertight: true, openEdgeCount: 0, volumeM3: 782 } };
  const model = { name: "B", cells: [{ x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: 1, coverage: 0.5 }], params: {} };
  const all = () => [provenanceLines("Vein", params, extra).join("\n"), JSON.stringify(surfaceCompareRows({ nameA: "a", nameB: "b", exported: "", result, paramDiff: [] })), blockModelCsvTextSync(model)];
  setUnitsProject(metre);
  const [m1, m2, m3] = all(); assert.match(m1, /10763868\.0 m3/); assert.match(m1, /123,456 m3/); assert.match(m2, /777/); assert.match(m3, /VOLUME_M3/);
  setUnitsProject(foot);
  const [f1, f2, f3] = all(); assert.doesNotMatch(f1, /10763868|123,456/); assert.match(f1, /withheld: the project CRS is not in metres/);
  assert.doesNotMatch(f2, /777|782/); assert.match(f2, /withheld/); assert.doesNotMatch(f3, /VOLUME_M3/);
});

test("a file in a foot CRS gives the project the metric CRS of its place, never the feet; a question names it", async () => {
  const place = placeIn(FT, collars(FT)); // Washington, zone 10 or 11 by its longitude
  const code = unsetProjectCrs(FT, place);
  assert.ok(metresPerUnit(code) === 1); assert.equal(code, unsetProjectCrs(4326, place));
  assert.ok(metresPerUnit(unsetProjectCrs(FT)) === 1, "with no points: the middle of the CRS's own area");
  assert.equal(unsetProjectCrs(M), M, "a metric CRS is taken as before");
  let asked = ""; const got = await askAdoptCrs({ isEmpty: true, currentEpsg: 3156, declaredEpsg: FT, fileName: "a.csv", at: place }, async (m) => { asked = m; return true; });
  assert.equal(got, code); assert.match(asked, /a\.csv is in feet/);
});

test("Data QC says it once, for feet only", () => {
  const qc = (project) => { const r = runDataQC({ collars: collars(project.epsg), survey: [], layers: {}, assays: [], project }); return (r.issues || r).filter((i) => /in feet/.test(i.message)); };
  assert.equal(qc(foot).length, 1); assert.equal(qc(metre).length, 0);
});

test("the move to metres: the target contains the data, holes reach what they should, old figures are dropped", () => {
  const c = footCentre({ collars: collars(FT) }, FT), to = unsetProjectCrs(4326, c);
  const { fields } = reprojectProject({ project: foot, collars: collars(FT), generatedSurfaces: [{ id: "s", name: "S", vertices: new Float32Array(collars(FT).flatMap((k) => [k.x, k.y, k.z])), indices: [], params: { volumeM3: 10763868, oreTonnes: 9, target: "MS" } }] }, FT, to);
  assert.ok(Math.abs(Math.hypot(fields.collars[1].x - fields.collars[0].x, fields.collars[1].y - fields.collars[0].y) - 100) < 0.2);
  assert.deepEqual([fields.generatedSurfaces[0].params.volumeM3, fields.generatedSurfaces[0].params.oreTonnes, fields.generatedSurfaces[0].params.target], [undefined, undefined, "MS"]);
});

test("the move works a surface's own volume out again from the moved mesh, keeps its rounding rule, and names the runs whose figures are gone", () => {
  // a 100 m cube whose corners are in feet; its stored volume is square feet x metres
  const xs = [0, 100], v = []; for (const z of [400, 500]) for (const y of xs) for (const x of xs) { const [e, n] = pointTransform(M, FT)(500000 + x, 150000 + y); v.push(e, n, z); }
  const idx = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
  const s = (id, params, indices = idx) => ({ id, name: `Solid ${id}`, vertices: v, indices, params });
  const { fields, report } = reprojectProject({ project: foot, collars: collars(FT), generatedSurfaces: [
    s("A", { tool: "grade shell", volumeM3: 11000000 }), s("B", { tool: "pit", volumeM3: 10763868, oreTonnes: 29062000, stripRatio: 2 }), s("C", { volumeM3: 5000 }), s("D", { volumeM3: 10763868 }, idx.slice(3)), s("E", { tool: "import" })] }, FT, M);
  const p = fields.generatedSurfaces.map((q) => q.params);
  assert.ok(Math.abs(p[0].volumeM3 - 1e6) < 2000, `A: ${p[0].volumeM3}`);
  assert.ok(Math.abs(p[1].volumeM3 - 1e6) < 2000); assert.deepEqual([p[1].oreTonnes, p[1].stripRatio], [undefined, undefined]);
  assert.equal(p[2].volumeM3, undefined, "a figure that is not the mesh's own volume is not replaced by it");
  assert.equal(p[3].volumeM3, undefined, "an open mesh has none");
  const note = report.notes.filter((n) => /Solid/.test(n) && !/^Built in feet/.test(n)); // #5393 names what to run again in a note of its own
  assert.equal(note.length, 1); assert.match(note[0], /Solid B, Solid C, Solid D/); assert.doesNotMatch(note[0], /Solid A|Solid E/);
  const same = reprojectProject({ project: metre, collars: collars(M), generatedSurfaces: [s("A", { volumeM3: 7, oreTonnes: 3 })] }, M, 32610);
  assert.deepEqual([same.fields.generatedSurfaces[0].params.volumeM3, same.fields.generatedSurfaces[0].params.oreTonnes], [7, 3], "metres to metres: as before");
});

test("scale bars name the map's unit", () => {
  setUnitsProject(foot); assert.deepEqual([scaleBarLabel(5000), chooseScaleBar(10, 100).label, niceScaleBar(10, 160).label], ["5,000 ft", "1000 ft", "1000 ft"]);
  setUnitsProject(metre); assert.deepEqual([scaleBarLabel(5000), chooseScaleBar(10, 100).label, niceScaleBar(10, 160).label], ["5 km", "1 km", "1 km"]);
});

test("the tools whose results are tonnes go through the one wrapper, and no other file reads the CRS's unit for a figure", () => {
  const v = read("src/modules/ViewerModule.jsx");
  for (const p of ["PitShellPane", "DesignLinesPane", "PitDesignPane", "DesignStringsPane", "NestedPitsPane", "StopesPane", "DumpPane", "UndrilledZonesPane"]) assert.match(v, new RegExp(`import\\("\\.\\./components/${p}\\.jsx"\\), metresOnly\\)`), p);
  for (const f of ["src/components/GradeEstimationModal.jsx", "src/components/GradeTonnageLauncher.jsx", "src/modules/GeophysicsModule.jsx"]) assert.match(read(f), /GradeTonnageModal\.jsx"\), metresOnlyDialog/, f);
  assert.match(read("src/modules/viewer/panes/EstimationPane.jsx"), /GradeThicknessModal\.jsx"\), metresOnlyDialog/);
  const cart = read("src/modules/CartographyModule.jsx"), banner = read("src/components/DegreesProjectBanner.jsx");
  assert.match(cart, /projected, feet/); assert.match(banner, /inFeet\(project\)/);
});

test("a claim's area in a foot project is in real hectares", () => {
  const ring = (epsg) => [[500000, 150000], [501000, 150000], [501000, 151000], [500000, 151000]].map(([x, y]) => { const [e, n] = epsg === M ? [x, y] : pointTransform(M, FT)(x, y); return { x: e, y: n }; });
  const m = groundArea(boundaryAreaHectares([ring(M)]), [ring(M)], M), f = groundArea(boundaryAreaHectares([ring(FT)]), [ring(FT)], FT);
  assert.ok(Math.abs(m.gridHa - 100) < 1e-6);
  assert.ok(Math.abs(f.gridHa - 100) < 0.01, `it read ${f.gridHa} ha`);
  assert.ok(Math.abs(f.k - m.k) < 1e-6, `the scale factor has no unit: ${f.k} and ${m.k}`);
});

test("the conversion from feet is said once, for every importer, and stays until dismissed; a metric or geographic file says nothing", () => {
  const said = []; const had = globalThis.window; globalThis.window = { dispatchEvent: (e) => said.push(e.detail) };
  try {
    const code = unsetProjectCrs(FT, placeIn(FT, collars(FT)), "a.csv");
    assert.equal(isFootCrs(code), false); assert.equal(said.length, 1);
    assert.match(said[0].message, /^a\.csv: feet converted to .*UTM/); assert.equal(said[0].sticky, true); assert.equal(said[0].ok, true);
    unsetProjectCrs(M); unsetProjectCrs(4326, { lon: -121, lat: 48 });
    assert.equal(said.length, 1);
  } finally { if (had === undefined) delete globalThis.window; else globalThis.window = had; }
});

test("a printed scale is the ground's: 1 : 5,000 with the ground in feet is 1 : 1,524 (Layout frames, drill plans, sections); a strip log's depths are metres", () => {
  const vp = { type: "viewport", trueScale: true, fixedScale: 5000, capturedFixedScale: 5000, w: 700, h: 500 };
  const seen = { type: "viewport", trueScale: true, worldHeightAtTarget: 1000, w: 700, h: 500 }, plan = { type: "drillplan", scale: 2000 };
  const sec = { type: "image", w: 700, h: 300, worldWidthAtCaptureM: 1000 }, log = { type: "image", h: 500, depthHeightAtCaptureM: 200 };
  const n = (t) => Number(/1 : ([\d,]+)/.exec(t)[1].replace(/,/g, ""));
  setUnitsProject(metre);
  const m = [viewportScaleText(vp), pageScaleText([vp]), viewportScaleText(seen), pageScaleText([plan]), sectionScaleText(sec)].map(n), d = depthScaleDenom(log);
  assert.deepEqual([m[0], m[1], m[3]], [5000, 5000, 2000]);
  setUnitsProject(foot);
  const f = [viewportScaleText(vp), pageScaleText([vp]), viewportScaleText(seen), pageScaleText([plan]), sectionScaleText(sec)].map(n);
  assert.deepEqual([f[0], f[1], f[3]], [1524, 1524, 610]);
  f.forEach((v, i) => assert.ok(Math.abs(v - m[i] * 0.3048006) <= 1, `${i}: ${v} for ${m[i]}`));
  assert.equal(depthScaleDenom(log), d);
  assert.match(sectionScaleText({ ...sec, verticalExaggeration: 5 }), /1\.5x vertical/);
  setUnitsProject(metre);
});

test("a move out of feet: the old pictures on Layout pages keep their true scale until they are captured again", () => {
  const [x, y] = at(FT, 0), layoutPages = [{ id: "p", elements: [{ id: "v", type: "viewport", trueScale: true, fixedScale: 5000, capturedFixedScale: 5000, worldHeightAtTarget: 1000, targetWorld: { x, y, z: 0 }, w: 700, h: 500 }, { id: "s", type: "image", worldWidthAtCaptureM: 1000, verticalExaggeration: 5, w: 700, h: 300 }] }];
  const move = (project, epsg) => reprojectProject({ project, collars: collars(epsg), layoutPages }, epsg, 32610).fields.layoutPages[0].elements;
  const [v, s] = move(foot, FT);
  assert.ok(Math.abs(v.worldHeightAtTarget - 304.8) < 0.5 && v.capturedFixedScale === null && v.fixedScale === 5000, JSON.stringify(v));
  assert.ok(Math.abs(s.worldWidthAtCaptureM - 304.8) < 0.5 && Math.abs(s.verticalExaggeration - 1.524) < 0.003);
  const same = reprojectProject({ project: metre, collars: collars(M), layoutPages: [{ id: "p", elements: [{ ...layoutPages[0].elements[0], targetWorld: { x: 500000, y: 150000, z: 0 } }, layoutPages[0].elements[1]] }] }, M, 32610).fields.layoutPages[0].elements;
  assert.deepEqual([same[0].worldHeightAtTarget, same[0].capturedFixedScale, same[1].worldWidthAtCaptureM, same[1].verticalExaggeration], [1000, 5000, 1000, 5], "metres to metres: as before");
});

test("the section window takes its unit with the section (it has no project of its own), and the fence compares and prints offsets in metres", () => {
  assert.match(read("src/modules/ViewerModule.jsx"), /section: \{ \.\.\.sent\.section, unitM: mapUnitMetres\(\) \}/);
  const w = read("src/components/SectionWindow.jsx");
  assert.doesNotMatch(w, /mapUnit\(\)/);
  assert.match(w, /const unitOf = \(section\) => section\?\.unitM \|\| 1/);
  const f = read("src/components/FenceDiagramModal.jsx");
  assert.doesNotMatch(f, /h\.maxAbsOffset > offsetLimit/);
});

test("the import dialog's first page says the Options need a look when X / Y are in feet: its button imports from there", () => {
  assert.match(read("src/components/ImportMappingModal.jsx"), /const optionLooks = \[[^;]*, unitsShown && feetXY\]\.filter\(Boolean\)\.length;/s);
});
