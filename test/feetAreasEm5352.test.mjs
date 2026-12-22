// TASKS.csv #5352 (second part) — areas and electromagnetic distances of a project in feet: square feet were given as square metres (10.8 times the
// catchment, the hectares), a tied loop's radius and its receivers' offsets went to the TEM engine in feet, a 25 m break in a path was 25 ft, and a Crone
// file's metres were drawn as feet. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setUnitsProject, mapUnitMetres } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { routeTerrain } from "../src/lib/hydrology.js";
import { analyseCatchments } from "../src/lib/catchments.js";
import { streamSites } from "../src/lib/surveyPlan.js";
import { zonalStats } from "../src/lib/zonalStats.js";
import { fileSystemGuess, buildTemRequest } from "../src/lib/temInvert.js";
import { tieTemToMap, metresToMap } from "../src/lib/temGridTie.js";
import { resampleAlongPath, em1dRequest } from "../src/lib/fdem.js";
import { isCronePemSurface } from "../src/lib/cronePem.js";
import { readTemText } from "../src/lib/temLines.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const METRE = { epsg: 26910, crsSet: true }, FEET = { epsg: 2285, crsSet: true };
test.after(() => setUnitsProject(null));
const inBoth = (fn) => [METRE, FEET].map((p) => { setUnitsProject(p); return fn(mapUnitMetres()); });
const near = (a, b, msg, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg}: ${a}, not ${b}`);

// a main valley draining south along x = 500 m and a tributary joining from the east; 10 m cells
const valley = (k) => {
  const w = 101, h = 101, z = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) z[j * w + i] = 100 + Math.min(Math.abs(i - 50) + 0.2 * (h - 1 - j), i > 50 ? Math.abs(j - 60) + 0.2 * (i - 50) + 8 : Infinity);
  return { bbox: [0, 0, 1000 / k, 1000 / k], gridW: w, gridH: h, elevations: z };
};

test("catchments, productivity, the follow-up reach and stream sites have the same areas in both units", () => {
  const run = (k) => {
    const t = valley(k), route = routeTerrain(t);
    const samples = [[500, 100, 90], [500, 800, 10], [800, 400, 12]].map(([x, y, Cu], i) => ({ sample_id: `S${i}`, x: x / k, y: y / k, medium: "stream sediment", values: { Cu } }));
    const a = analyseCatchments(samples, route, t, { symbol: "Cu", snapM: 30 / k, minAreaKm2: 0.01, anomalyFrom: "percentile", percentile: 90 }, { units: { Cu: "ppm" } });
    return { a, sites: streamSites(route, t, { minAreaKm2: 0.05, maxAreaKm2: 5, orders: [1, 2], streamKm2: 0.003 }).map((s) => s.areaKm2) };
  };
  const [m, f] = inBoth(run);
  assert.equal(f.a.minCells, m.a.minCells, "the same streams");
  m.a.results.forEach((r, i) => { for (const key of ["areaKm2", "ownKm2", "productivity", "moved", "reachM"]) if (r[key] != null) near(f.a.results[i][key], r[key], `${r.sample_id} ${key}`, 1e-3); });
  assert.ok(m.a.results[0].areaKm2 > 0.5 && m.a.results[0].areaKm2 < 1.03, "of a square kilometre"); assert.ok(m.a.results[0].reachM > 0);
  assert.ok(m.sites.length > 0); assert.equal(f.sites.length, m.sites.length); m.sites.forEach((v, i) => near(f.sites[i], v, "stream site"));
});

test("a raster's area inside a boundary is in hectares in both units", () => {
  const [m, f] = inBoth((k) => zonalStats({ nx: 10, ny: 10, x0: 50 / k, yTop: 950 / k, dx: 100 / k, dy: 100 / k, values: new Float32Array(100).fill(1) }, [[[200, 300], [500, 300], [500, 800], [200, 800]].map(([x, y]) => ({ x: x / k, y: y / k }))]).areaHa);
  assert.equal(m, 15); near(f, 15, "feet");
});

const GATES = [0.05, 0.1, 0.2, 0.4, 0.8];
// a Maxwell file with a 400 x 200 m loop and stations 50 m apart along its long axis, its coordinates divided by k
const maxwell = (k, [ox, oy]) => {
  const c = (v, o) => (o / k + v / k).toFixed(4), L = [[0, 0], [400, 0], [400, 200], [0, 200]];
  return ["TEM File Created by MAXWELL", L.map(([x, y], i) => `LV${i + 1}X:${c(x, ox)} LV${i + 1}Y:${c(y, oy)}`).join(" ") + " &", "LINE:100 DATATYPE:TEM CONFIG:INLOOP BFREQ:5.000 OFFTIME:50.000 &", "ONTIME:50.000 TURNON:0.000 TURNOFF:0.250 TXTURNS:1.000 BFIELD:YES &", "PROSPECT:Example COMMENT1: ", `/TIMES(ms)=${GATES.join(",")}`,
    ["EAST", "NORTH", "LEVEL", "ELEV", "STATION", "COMPONENT", "UNITS", "CURRENT", ...GATES.map((_, i) => `CH${i + 1}`)].join("  "),
    ...[100, 150, 200, 250, 300].map((x) => [c(x, ox), c(100, oy), "0.000", "0.000", x, "Z", "pT/A", "1.000", "90", "80", "60", "40", "20"].join("  "))].join("\n");
};
const request = (d) => {
  const g = fileSystemGuess(d), z = d.groups.find((q) => q.component === "Z") || d.groups[0];
  return { g, r: buildTemRequest(d, { moments: [{ group: z, times: GATES, waveform: [[-0.05, 0], [-0.049, 1], [-0.00025, 1], [0, 0]], rampUs: 250 }], layers: { n: 10, first: 3, bottom: 200 }, unit: "pT/A", momentPerAmp: 1000, lateral: 1, system: { geom: "loop", a: g.loopR, h: 0.01 }, loopCentre: g.centre }).request };
};

test("a fixed loop's radius, the receivers' offsets and the tie's gap reach the TEM engine in metres", () => {
  const [m, f] = inBoth((k) => { const d = readTemText(maxwell(k, [500000, 6000000]), "a.tem"); assert.equal(d.localGrid, null, "map coordinates, not a local grid"); return request(d); });
  near(m.g.loopR, Math.sqrt(80000 / Math.PI), "radius"); near(f.g.loopR, m.g.loopR, "radius in feet", 1e-4);
  assert.deepEqual(m.r.rxOffset, [100, 50, 0, 50, 100]); f.r.rxOffset.forEach((v, i) => near(v, m.r.rxOffset[i], "offset", 1e-2));
  assert.equal(m.r.gapM, 150); near(f.r.gapM, 150, "gap", 1e-3); near(f.r.x[1] - f.r.x[0], 50, "stations", 1e-3);
});

test("a loop on a local grid: metres until it is tied, and still metres once tied to a map in feet", () => {
  const [m, f] = inBoth((k) => {
    const d = readTemText(maxwell(1, [52000, 3000]), "b.tem"); assert.ok(d.localGrid, "a local grid");
    const before = request(d);
    tieTemToMap(d, [[52000, 3000], [52400, 3000], [52400, 3200]].map(([x, y]) => [x, y, (x + 500000) / k, (y + 6000000) / k].join(", ")).join("\n"));
    return { before, after: request(d) };
  });
  for (const [name, o] of [["metres", m], ["feet", f]]) for (const when of ["before", "after"]) {
    near(o[when].g.loopR, Math.sqrt(80000 / Math.PI), `${name}, ${when}`, 1e-6);
    o[when].r.rxOffset.forEach((v, i) => near(v, [100, 50, 0, 50, 100][i], `${name}, ${when}: offset`, 1e-3));
  }
});

// a Crone surface file in the unit its lines name (0 metres, 1 feet): a 200 x 200 m loop, stations 50 m apart, at the given origin
const crone = (feet, [ox, oy]) => {
  const c = (v) => (feet ? v / 0.3048 : v).toFixed(4), u = feet ? 1 : 0;
  const L = [[0, 0], [200, 0], [200, 200], [0, 200]].map(([x, y], i) => `<L0${i}> ${c(ox + x)} ${c(oy + y)} ${c(300)} ${u} ~ loop coord.`);
  const P = [100, 50, 0].map((s, i) => `<P0${i}> ${c(ox + 100)} ${c(oy + s)} ${c(310)} ${u} ${s.toFixed(1)} ~ stn`);
  return ["<FMT> 210 ~ data format", "<UNI> nanoTesla/sec ~ data units", "<XYP> 0 0 0 0", "<CUR> 20.0", `<TXS> ${c(200)} ${c(200)} ${u}`, ...L, ...P, "Some Company", "Some Property", "1000E", "IQ-1", "July 16, 2013", "S-COIL Metric Crystal-Master 50.00 1000 4 48", "#137", "", "-2.000e-04 -1.000e-04  1.0e-04  2.0e-04  4.0e-04  8.0e-04", "$",
    ...[100, 50, 0].flatMap((s) => [`${s}N ZR0 0 A 1960.0 90 512 1 8`, "D7 0 0 0 0 0 0 0", " 2000  200  100  40  20", ""])].join("\n");
};

test("a Crone file lands on the coordinates it was written with, in both units, and its loop stays in metres for the engine", () => {
  assert.ok(isCronePemSurface(crone(true, [500000, 6000000])));
  const [m, f] = inBoth((k) => {
    const d = readTemText(crone(k !== 1, [500000, 6000000]), "c.pem"); assert.equal(d.xyMetres, true); assert.ok(!d.localGrid);
    metresToMap(d, k); return { x: d.x[0] * k, y: d.y[0] * k, loop: d.loop[1].x * k, ...request(d) };
  });
  near(m.x, 500100, "metres"); near(f.x, 500100, "feet", 1e-5); near(f.y, m.y, "northing", 1e-5); near(f.loop, 500200, "loop", 1e-5);
  near(f.g.loopR, m.g.loopR, "radius", 1e-4); f.r.rxOffset.forEach((v, i) => near(v, m.r.rxOffset[i], "offset", 1e-2));
  const own = { xyMetres: false, n: 1, x: [5], y: [6] }; assert.equal(metresToMap(own, 0.3048).x[0], 5, "another format's coordinates are the project's already");
});

test("an FDEM path breaks at 25 m, and its stations are sent in metres", () => {
  const [m, f] = inBoth((k) => {
    const xy = [0, 10, 20, 40, 70].map((x) => [x / k, 0]); // 20 m steps hold together, 30 m starts a new stretch
    const rs = resampleAlongPath(xy, null, null, xy.map(() => [1]), { spacing: 1 / k });
    const survey = { kind: "eca", coils: [{ use: true, geom: "HCP", sep: 1, freq: 9000 }], stations: rs.stations, data: rs.data };
    return { lines: rs.stations.line, r: em1dRequest(survey, { height: 1, errRel: 0.1, errAbs: 0.1, layers: {} }).request };
  });
  assert.deepEqual(m.lines, [0, 0, 0, 0, 1]); assert.deepEqual(f.lines, m.lines);
  assert.equal(f.r.gapM, 25); f.r.x.forEach((v, i) => near(v, m.r.x[i], "x")); assert.deepEqual(m.r.x, [0, 10, 20, 40, 70]);
});
