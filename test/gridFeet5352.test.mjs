// TASKS.csv #5352 — in a project in feet the grid filters took their heights and gave their depths in feet under a label in metres: upward continuation by
// 100 m went 30.5 m, and a source at 200 m read 659 m from Euler. The filters get the cell in metres now. The same made-up ground in metres and in feet
// must give the same metres; a metre grid must stay as it was to the last bit. SYNTHETIC data only.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyGridFilter, tiltDepth, radialSpectrum, fitSpectrumDepths, matchedFilter, worms } from "../src/lib/gridFilters.js";
import { eulerRequest, eulerOnMap } from "../src/lib/eulerPlace.js";
import { setUnitsProject, mapUnitMetres, across, acrossFilled, fromMetres } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { gridCellText } from "../src/lib/raster.js";
import { rasterExportNote } from "../src/lib/gridExport.js";
import { listRastersSurveys } from "../src/lib/mcpGeo.js";
import { madeInFeet, lengthsOf } from "../src/lib/feetGrids.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { f32ToB64 } from "../src/lib/inversion.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const FT = 1200 / 3937, METRE = { epsg: 26910, crsSet: true }, FEET = { epsg: 2285, crsSet: true };
test.after(() => setUnitsProject(null));

// the raster's grid as a project keeps it (cells in the project's unit), and the grid the filters get from it: RasterModule's `gm`
const kept = (g, project) => { setUnitsProject(project); const u = mapUnitMetres(); return { ...g, dx: g.dx / u, dy: g.dy / u }; };
const metres = (g) => { const k = mapUnitMetres(); return { nx: g.nx, ny: g.ny, dx: g.dx * k, dy: g.dy * k, values: g.values }; };
const inBoth = (g, fn) => [METRE, FEET].map((p) => fn(metres(kept(g, p))));
const dipole = (x, y, z) => (1e8 * (2 * z * z - x * x - y * y)) / (x * x + y * y + z * z) ** 2.5;
const N = 129, C = 25, MID = (N * N - 1) / 2;
const field = { nx: N, ny: N, dx: C, dy: C, values: Float32Array.from({ length: N * N }, (_, k) => dipole(((k % N) - 64) * C, (64 - ((k / N) | 0)) * C, 200)) };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${msg}: ${a}, not ${b}`);
const alike = (a, b, msg) => { let d = 0, s = 0; a.forEach((v, i) => { if (Number.isFinite(v)) { d = Math.max(d, Math.abs(v - b[i])); s = Math.max(s, Math.abs(v)); } else assert.ok(!Number.isFinite(b[i]), msg); }); assert.ok(d <= 1e-6 * s, `${msg}: differ by ${d} of ${s}`); };

test("continued up 100 m, the field is the field 100 m higher in both units; so are the derivatives per metre", () => {
  const [m, f] = inBoth(field, (g) => applyGridFilter(g, "upward", { height: 100 }).values);
  near(m[MID], dipole(0, 0, 300), 0.01, "metres"); near(f[MID], dipole(0, 0, 300), 0.01, "feet"); alike(m, f, "upward");
  for (const kind of ["vd1", "as", "tilt"]) { const [a, b] = inBoth(field, (g) => applyGridFilter(g, kind).values); alike(a, b, kind); }
  near(inBoth(field, (g) => applyGridFilter(g, "vd1").values)[1][MID], dipole(0, 0, 199.5) - dipole(0, 0, 200.5), 0.01, "nT/m in feet");
});

test("tilt-depth, worm heights and the spectrum's depths are the same metres in both units", () => {
  const step = { nx: 128, ny: 64, dx: 10, dy: 10, values: Float32Array.from({ length: 128 * 64 }, (_, k) => 100 * Math.atan(((k % 128) * 10 - 640) / 60)) };
  const [a, b] = inBoth(step, (g) => tiltDepth(g)); assert.equal(a.count, b.count); alike(a.values, b.values, "tilt-depth");
  const [w, v] = inBoth(field, (g) => worms(g)); assert.deepEqual(v.levels.map((l) => +l.h.toFixed(6)), w.levels.map((l) => +l.h.toFixed(6))); assert.equal(w.levels[0].h, 25);
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  const noise = { nx: 256, ny: 256, dx: 25, dy: 25, values: Float32Array.from({ length: 65536 }, rnd) };
  const up = { ...noise, values: applyGridFilter(noise, "upward", { height: 150 }).values };
  const [p, q] = inBoth(up, (g) => fitSpectrumDepths(radialSpectrum(g))); near(p.deep.h, 150, 0.1, "metres"); near(q.deep.h, p.deep.h, 1e-6, "feet");
});

test("the matched filter splits the same in both units", () => {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  const base = { nx: 256, ny: 256, dx: 20, dy: 20 }, n = (h, k) => applyGridFilter({ ...base, values: Float32Array.from({ length: 65536 }, () => k * rnd()) }, "upward", { height: h }).values;
  const deep = n(400, 40), shallow = n(40, 1), g = { ...base, values: deep.map((v, i) => v + shallow[i]) };
  const [a, b] = inBoth(g, (x) => { const fit = fitSpectrumDepths(radialSpectrum(x)); assert.ok(fit.shallow, "two layers"); return matchedFilter(x, fit); });
  alike(a.deep, b.deep, "deep"); alike(a.shallow, b.shallow, "shallow");
});

test("Euler is asked in metres and its solutions go back to the project's coordinates", () => {
  const m = { nx: 81, ny: 61, dx: 25, dy: 20, x0: 500000, yTop: 6000000, values: "AAAA" };
  setUnitsProject(METRE);
  assert.deepEqual(eulerRequest(m, mapUnitMetres(), { si: "2", windowM: "" }), { op: "euler", nx: 81, ny: 61, dx: 25, dy: 20, x0: 500000, yTop: 6000000, values: "AAAA", structural_index: 2, window: 250, observation_elevation: 0 }, "a metre grid: as before");
  setUnitsProject(FEET); const k = mapUnitMetres(), f = { ...m, dx: m.dx / FT, dy: m.dy / FT, x0: m.x0 / FT, yTop: m.yTop / FT };
  const r = eulerRequest(f, k, { si: 2, windowM: null });
  for (const key of ["dx", "dy", "x0", "yTop"]) near(r[key], m[key], 1e-12, key);
  assert.equal(r.window, 250, "10 cells, in metres"); assert.equal(eulerRequest(f, k, { si: 2, windowM: "500" }).window, 500, "a typed window is metres");
  const d = { x: [m.x0], y: [m.yTop], depth: [200], depth_sd: [3] }, back = eulerOnMap(d, k);
  near(back.x[0], f.x0, 1e-12, "x"); near(back.y[0], f.yTop, 1e-12, "y"); assert.equal(back.depth[0], 200);
  assert.equal(eulerOnMap(d, 1), d, "a metre project: untouched");
});

test("a metre project's cells reach the filters bit for bit", () => {
  setUnitsProject(METRE); const g = { nx: 3, ny: 3, dx: 33.333333333, dy: 0.1 + 0.2, values: [] };
  assert.deepEqual(metres(g), g);
  assert.equal(fromMetres(12.3456789), 12.3456789);
});

test("a cell size reads in the unit it is in, and an AI app's metres reach the pane in the project's unit", () => {
  const g = { nx: 10, ny: 10, dx: 82.02, dy: 82.02 };
  setUnitsProject(METRE);
  assert.equal(gridCellText({ dx: 25, dy: 25 }), "25 m"); assert.equal(across(25), "25 m"); assert.match(rasterExportNote({ name: "Mag 25 m", grid: { ...g, dx: 25, dy: 25, values: new Float32Array(100) } }), /"Mag 25 m": 10 × 10 values at 25 m,/);
  setUnitsProject(FEET);
  assert.equal(gridCellText(g), "82.02 ft"); assert.equal(gridCellText({ dx: 10, dy: 20 }), "10 × 20 ft"); assert.equal(across(82), "82 ft");
  assert.match(rasterExportNote({ name: "Mag 25 m", grid: { ...g, values: new Float32Array(100) } }), /"Mag 25 m": 10 × 10 values at 82\.02 ft,/, "the name keeps its own m");
  assert.equal(acrossFilled("{a} at {b} m", { a: "x m", b: 3 }), "x m at 3 ft");
  assert.equal(fromMetres(25), 82.0208);
  assert.equal(listRastersSurveys({ rasters: [{ id: "a", name: "a", grid: g }] }).rasters[0].cell_m, 25);
});

test("the module gives no filter the raster's own cell", () => {
  const src = (readFileSync(new URL("../src/modules/RasterModule.jsx", import.meta.url), "utf8") + moved("RasterModule"));
  const run = src.slice(src.indexOf("const runFilter = async"), src.indexOf("const [tern, setTern]"));
  for (const call of ["radialSpectrum", "worms", "tiltDepth", "applyGridFilterAsync"]) assert.ok(run.includes(`${call}({ ...gm, values }`), call);
  assert.ok(run.includes("matchedFilter({ nx: g.nx, ny: g.ny, dx: g.dx * k, dy: g.dy * k,")); assert.ok(run.includes("eulerOnMap(r2.data, k)"));
});

test("a grid or Euler survey made in feet before the fix is told from a new one, and stays told after a reprojection", () => {
  const old = (kind) => ({ id: kind, filter: { kind, sourceRaster: "Mag" } }), oldEuler = { method: "euler_depth", units: "m" };
  for (const kind of ["upward", "vd1", "as", "tiltdepth", "worms"]) {
    assert.equal(madeInFeet(old(kind), FEET), true, kind); assert.equal(madeInFeet(old(kind), METRE), false, `${kind} in metres`);
  }
  for (const kind of ["tilt", "rtp", "rtpa", "rte", "matched-deep"]) assert.equal(madeInFeet(old(kind), FEET), false, `${kind} does not depend on the unit`);
  assert.equal(madeInFeet(oldEuler, FEET), true); assert.equal(madeInFeet({ method: "tmi" }, FEET), false); assert.equal(madeInFeet({ id: "r" }, FEET), false);
  // a new one, and one filtered from a wrong grid
  assert.equal(lengthsOf({ id: "raw" }, FEET), "m"); assert.equal(lengthsOf(old("upward"), FEET), "ft");
  assert.equal(madeInFeet({ filter: { kind: "upward", lengthsIn: "m" } }, FEET), false); assert.equal(madeInFeet({ filter: { kind: "tilt", lengthsIn: "ft" } }, METRE), true);

  const grid = { nx: 3, ny: 3, dx: 82, dy: 82, x0: 1200000, yTop: 200000, values: f32ToB64(new Float32Array(9).fill(1)), valid: 9 };
  const live = { ...emptyFields(), project: { name: "T", ...FEET }, rasters: [{ ...old("upward"), grid }, { id: "raw", grid }, { id: "new", grid, filter: { kind: "vd1", lengthsIn: "m" } }], geophysSurveys: { "Mag — Euler": oldEuler, Mag: { method: "tmi" } } };
  const { fields } = reprojectProject(live, 2285, 26910);
  assert.deepEqual(fields.rasters.map((r) => madeInFeet(r, METRE)), [true, false, false]);
  assert.equal(madeInFeet(fields.geophysSurveys["Mag — Euler"], METRE), true); assert.deepEqual(fields.geophysSurveys.Mag, { method: "tmi" });
  assert.equal(live.rasters[0].filter.lengthsIn, undefined, "the project before the move is not changed");
  // the other way: made in metres, moved to feet, still right
  const m = { ...live, project: { name: "T", ...METRE }, rasters: [{ ...old("upward"), grid: { ...grid, dx: 25, dy: 25, x0: 500000, yTop: 5300000 } }] };
  const back = reprojectProject(m, 26910, 2285).fields;
  assert.equal(madeInFeet(back.rasters[0], FEET), false); assert.equal(madeInFeet(back.geophysSurveys["Mag — Euler"], FEET), false);
});

test("the Raster pane writes the record on every filtered grid, and both cards carry the note", () => {
  const src = (p) => readFileSync(new URL(`../src/modules/${p}`, import.meta.url), "utf8"), raster = (src("RasterModule.jsx") + moved("RasterModule"));
  assert.equal(raster.match(/filter: \{ kind:/g), null); assert.equal(raster.match(/filter: \{ lengthsIn: lengthsOf\(r, project\), kind:/g).length, 4);
  assert.match(raster, /await getProj4Def\(project\.epsg\);[^\n]*\n\s*const k = mapUnitMetres\(project\), gm =/); // the unit is known before it is used
  assert.match(raster, /method: "euler_depth", units: "m", lengthsIn: "m"/);
  assert.match(raster, /<FeetGridNote of=\{r\} project=\{project\}/); assert.match(geophysicsSource(), /<FeetGridNote of=\{meta\} project=\{project\}/);
});
