// TASKS.csv #443 — calculator, spread-safe min/max, stereonet fabric, IDW, reprojection (run: npm test).
import test from "node:test";
import assert from "node:assert/strict";
import { compileCalc } from "../src/lib/calcExpr.js";
import { arrMin, arrMax } from "../src/lib/arrayStats.js";
import { fisherStats, fabricShape } from "../src/lib/stereonet.js";
import { idwGrid } from "../src/lib/idw.js";
import { reprojectXY } from "../src/lib/reproject.js";

test("#344 field calculator evaluates arithmetic and never runs code from column names", () => {
  const cols = ["Au_ppm", "Ag", "{x=globalThis.PWNED=1}"];
  const row = { Au_ppm: 2, Ag: "30", "{x=globalThis.PWNED=1}": 5 };
  assert.equal(compileCalc("Au_ppm + Ag*0.01", cols)(row), 2.3);
  assert.equal(compileCalc("-Au_ppm^2", cols)(row), -4);
  assert.equal(compileCalc("max(Au_ppm, Ag, 1)", cols)(row), 30);
  assert.ok(Number.isNaN(compileCalc("Au_ppm * 2", ["Au_ppm"])({})));
  for (const bad of ["alert(1)", "constructor", "__proto__", "Au_ppm;1", "Au_ppm)"]) assert.throws(() => compileCalc(bad, cols), bad);
  assert.equal(globalThis.PWNED, undefined);
});

test("#371 arrMin/arrMax match Math.min/max and survive 1M values", () => {
  assert.equal(arrMin([5, 2, 9]), Math.min(5, 2, 9));
  assert.equal(arrMax([]), -Infinity);
  assert.ok(Number.isNaN(arrMin([1, NaN])));
  const big = Float64Array.from({ length: 1e6 }, (_, i) => Math.sin(i) * i);
  assert.ok(arrMin(big) < -999000 && arrMax(big) > 999000);
});

test("#425 open folds are girdles, clusters stay clusters", () => {
  const limbs = (a) => a.map((x) => ({ dip: Math.abs(x), azimuth: x >= 0 ? 90 : 270 }));
  for (const set of [[30, -30], [40, -40], [60, -20]]) {
    const f = fisherStats(limbs([...Array(10).fill(set[0]), ...Array(10).fill(set[1])]));
    assert.equal(fabricShape(f.s1, f.s2, f.s3).shape, "girdle", set.join("/"));
  }
  const tight = fisherStats(Array.from({ length: 20 }, (_, i) => ({ dip: 45 + (i % 3), azimuth: 90 + (i % 4) })));
  assert.equal(fabricShape(tight.s1, tight.s2, tight.s3).shape, "cluster");
});

test("#370 IDW bucket search equals a brute-force nearest-k scan", () => {
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts = Array.from({ length: 400 }, () => ({ x: rnd() * 1000, y: rnd() * 1000, value: rnd() * 100 }));
  const box = { xmin: 0, ymin: 0, xmax: 1000, ymax: 1000, cellSize: 40, maxPoints: 8 };
  const { gridW, gridH, values } = idwGrid(pts, box);
  for (let row = 0; row < gridH; row += 5) for (let col = 0; col < gridW; col += 5) {
    const cx = (col + 0.5) * 40, cy = 1000 - (row + 0.5) * 40;
    const near = pts.map((p) => ({ d: Math.hypot(p.x - cx, p.y - cy), v: p.value })).sort((a, b) => a.d - b.d).slice(0, 8);
    let w = 0, s = 0; for (const n of near) { const k = 1 / n.d ** 2; w += k; s += k * n.v; }
    assert.ok(Math.abs(values[row * gridW + col] - s / w) < 1e-3, `${row},${col}`);
  }
});

test("#416 reprojection still gives the same coordinates", () => {
  // #489: the reference is PROJ 9.8's EPSG:1946 (NAD83(CSRS) to WGS 84 (2)). The old expected value
  // (432287.3539, 6262271.5643) carried the CSRS rotations-read-as-zero bug, 0.9 m off.
  const p = reprojectXY(-130.1, 56.5, 4326, 3156);
  assert.ok(Math.abs(p.x - 432286.5455) < 0.01 && Math.abs(p.y - 6262271.9940) < 0.01);
});

import proj4 from "proj4";
import { getProj4DefSync } from "../src/lib/reproject.js";
import { reprojectGrid, bilinearSample } from "../src/lib/reprojectMore.js"; // TASKS.csv #3590
test("#450 approximate grid warp matches exact per-pixel projection", () => {
  const N = 300, from = getProj4DefSync(4326), to = getProj4DefSync(32609);
  const src = { xmin: -131, ymin: 56, xmax: -130, ymax: 57, gridW: N, gridH: N, band: new Float32Array(N * N).map((_, i) => Math.sin((i % N) / 7) * 100 + ((i / N) | 0)) };
  const a = reprojectGrid(src, from, to, N, N);
  const multi = reprojectGrid({ ...src, band: undefined, bands: [src.band] }, from, to, N, N);
  const [txmin, tymin, txmax, tymax] = a.bbox, inv = proj4(to, from);
  let maxd = 0;
  for (let row = 0; row < N; row += 7) for (let col = 0; col < N; col++) {
    const [lon, lat] = inv.forward([txmin + (col / (N - 1)) * (txmax - txmin), tymax - (row / (N - 1)) * (tymax - tymin)]);
    const v = bilinearSample(src.band, N, N, src.xmin, src.ymin, src.xmax, src.ymax, lon, lat);
    const got = a.elevations[row * N + col];
    if (v !== null && !Number.isNaN(got)) maxd = Math.max(maxd, Math.abs(got - v));
    assert.ok(Object.is(multi.bandsOut[0][row * N + col], got));
  }
  assert.ok(maxd < 0.05, `max diff ${maxd}`);
});

import { azimuthToGridOffset, loadIgrf } from "../src/lib/azimuthRef.js";
test("#396 azimuth reference offsets at the Harry property", async () => {
  const x = 463333, y = 6178148;
  assert.equal(azimuthToGridOffset("grid", x, y, 3156).offset, 0);
  const t = azimuthToGridOffset("true", x, y, 3156);
  assert.ok(Math.abs(t.offset - 0.483) < 0.01, `convergence ${t.offset}`); // textbook gamma = atan(tan(dlon) sin(lat)) -> 0.483
  await loadIgrf();
  const m = azimuthToGridOffset("magnetic", x, y, 3156, "2026-09-01");
  assert.ok(m.declination > 17 && m.declination < 18, `declination ${m.declination}`);
  assert.equal(azimuthToGridOffset("magnetic", x, y, 3156, ""), null); // no date, no guess
  assert.equal(azimuthToGridOffset("magnetic", x, y, 3156, "1850-01-01"), null); // outside IGRF
});

import { orientFromAlphaBeta, alphaBetaFromPole, poleFromDipDD, holeDirection, referenceLine } from "../src/lib/coreOrientation.js";
test("#427 alpha/beta -> dip/dip direction round-trips through the forward model", () => {
  for (const [hAz, hDip, dd, dip] of [[90, 60, 270, 45], [0, 55, 120, 70], [215, 75, 30, 20], [45, 50, 225, 85]]) {
    const hd = holeDirection(hAz, hDip), rl = referenceLine(hd, false);
    const { alphaDeg, betaDeg } = alphaBetaFromPole(poleFromDipDD(dd, dip), hd, rl);
    const r = orientFromAlphaBeta({ alphaDeg, betaDeg, holeAzDeg: hAz, holeDipDeg: hDip });
    assert.ok(Math.abs(r.dipDeg - dip) < 1e-6 && Math.abs(((r.dipDirDeg - dd + 540) % 360) - 180) < 1e-6, JSON.stringify({ hAz, hDip, dd, dip, r }));
  }
  assert.ok(orientFromAlphaBeta({ alphaDeg: 40, betaDeg: 100, holeAzDeg: 0, holeDipDeg: 89.5 }).error); // near-vertical: refused
});

import { parseStructureRows } from "../src/lib/mapStructures.js"; // TASKS.csv #3590
import { isOverturnedValue } from "../src/lib/layers.js";
test("#430 outcrop numbers with units or labels parse; quadrant strikes stay skipped; overturned values", () => {
  const cols = { x: "x", y: "y", dip: "dip", dipDir: "dd" };
  const r = parseStructureRows([
    { x: "500100", y: "6200100", dip: "65 deg", dd: "120°" },
    { x: "500200", y: "6200200", dip: "dip 40", dd: "az: 300" },
    { x: "500300", y: "6200300", dip: "30", dd: "N45E" },
    { x: "5.001e5", y: "6200400", dip: "10", dd: "90" },
  ], cols);
  assert.deepEqual(r.rows.map((o) => [o.dip, o.dipDir]), [[65, 120], [40, 300], [10, 90]]);
  assert.equal(r.rows[2].x, 500100);
  assert.equal(r.skipped, 1);
  for (const v of ["Y", "overturned", "-1", "Down", " O/T "]) assert.equal(isOverturnedValue(v), true, v);
  for (const v of ["", "N", "up", "1", "normal", null, undefined]) assert.equal(isOverturnedValue(v), false, String(v));
});

import { solveUnoriented, roundAzimuth } from "../src/lib/coreOrientation.js";
test("#429 alpha-beta calculator: range checks, beta 360 = 0, dip-direction never 360", () => {
  const hd = holeDirection(90, 60), rl = referenceLine(hd, false);
  const base = { holeDir: hd, refLine: rl, knownDipDirDeg: 270, knownDipDeg: 45, refAlphaDeg: 40, refBetaDeg: 100, unkAlphaDeg: 50, unkBetaDeg: 200 };
  assert.equal(solveUnoriented(base).ok, true);
  assert.match(solveUnoriented({ ...base, unkAlphaDeg: 95 }).reason, /0–90/);
  assert.match(solveUnoriented({ ...base, refAlphaDeg: -1 }).reason, /0–90/);
  assert.match(solveUnoriented({ ...base, knownDipDeg: 120 }).reason, /dip must be 0–90/);
  assert.match(solveUnoriented({ ...base, refBetaDeg: 400 }).reason, /0–360/);
  const a = solveUnoriented({ ...base, unkBetaDeg: 0 }), b = solveUnoriented({ ...base, unkBetaDeg: 360 });
  assert.ok(Math.abs(a.dipDeg - b.dipDeg) < 1e-9 && Math.abs(a.dipDirDeg - b.dipDirDeg) < 1e-9);
  assert.equal(solveUnoriented({ ...base, knownDipDirDeg: 630 }).dipDirDeg.toFixed(6), solveUnoriented(base).dipDirDeg.toFixed(6)); // 630 = 270
  assert.equal(roundAzimuth(359.9996), 0);
  assert.equal(roundAzimuth(359.994), 359.99);
  assert.equal(roundAzimuth(12.345, 1), 12.3);
});

import { unitAt, unitVolumes, checkAgainstLogs } from "../src/lib/modelCheck.js";
test("#356 model check: block lookup (z fastest), volumes, logged-vs-modelled metres", () => {
  // 2 x 1 x 4 block over x 0..200, y 0..100, z -400..0; ids per column (z fastest): 3,2,2,1 bottom->top
  const block = { extent: [0, 200, 0, 100, -400, 0], resolution: [2, 1, 4], ids: [3, 2, 2, 1, 3, 3, 2, 1], labels: [null, "DACT", "VCL"] };
  assert.equal(unitAt(block, 50, 50, -50), null);
  assert.equal(unitAt(block, 50, 50, -150), "DACT");
  assert.equal(unitAt(block, 150, 50, -250), "VCL");
  assert.equal(unitAt(block, 250, 50, -50), undefined);
  const v = Object.fromEntries(unitVolumes(block).map((u) => [u.name, u.volume]));
  assert.equal(v.DACT, 3 * 100 * 100 * 100);
  const r = checkAgainstLogs(block, [{ hole_id: "A", x: 50, y: 50, z: -150, metres: 10, logged: "DACT" }, { hole_id: "A", x: 150, y: 50, z: -250, metres: 5, logged: "DACT" }, { hole_id: "B", x: 999, y: 0, z: 0, metres: 2, logged: "VCL" }]);
  assert.deepEqual([r.total, r.matched, r.outside], [15, 10, 2]);
  assert.equal(r.units[0].mostOftenModelledAs, "VCL");
});

import { blockToCells, modelledIntervals, ABOVE_TOPS } from "../src/lib/modelCheck.js";
test("#356 block -> world voxel cells (air left out) and modelled-unit intervals", () => {
  const block = { extent: [0, 200, 0, 100, -400, 0], resolution: [2, 1, 4], ids: [3, 2, 2, 1, 3, 3, 2, 1], labels: [null, "DACT", "VCL"] };
  const cells = blockToCells(block, { x: 1000, y: 5000, z: 500 });
  assert.equal(cells.length, 6); // 2 null (above tops) cells dropped
  const c0 = cells[0]; // ix 0, iz 0: centre x 50, z -350 -> world 1050 / 150; id 3 (VCL)
  assert.deepEqual([c0.x, c0.y, c0.z, c0.dx, c0.dz, c0.value], [1050, 5050, 150, 100, 100, 3]);
  const rows = modelledIntervals(block, [
    { hole_id: "A", from: 0, to: 10, x: 50, y: 50, z: -50, logged: "DACT" },
    { hole_id: "A", from: 10, to: 20, x: 50, y: 50, z: -150, logged: "DACT" },
    { hole_id: "A", from: 20, to: 30, x: 999, y: 50, z: -150, logged: "VCL" },
  ]);
  assert.deepEqual(rows.map((r) => r.value), [ABOVE_TOPS, "DACT"]); // outside -> no row
});

import { magColorRGB } from "../src/lib/layers.js";
test("#382 default ramp rises monotonically in lightness (CIE L*)", () => {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const Lstar = ([r, g, b]) => { const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); return Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; };
  let prev = -1;
  for (let i = 0; i <= 50; i++) { const L = Lstar(magColorRGB(i, 0, 50)); assert.ok(L >= prev - 0.5, `L* dropped at ${i}: ${prev} -> ${L}`); prev = L; }
  assert.ok(Lstar(magColorRGB(50, 0, 50)) - Lstar(magColorRGB(0, 0, 50)) > 60);
});

import { makeStretch } from "../src/lib/idw.js";
test("#372 colour stretch: percentile clip resists outliers, equalise is rank-uniform", () => {
  const vals = Array.from({ length: 1000 }, (_, i) => i % 100).concat([100000]); // one intrusive high
  const lin = makeStretch(vals, "linear"), p = makeStretch(vals, "p2-98"), eq = makeStretch(vals, "equalise");
  assert.ok(lin.t(99) < 0.001, "linear squeezes the real range into ~0");
  assert.ok(p.t(50) > 0.4 && p.t(50) < 0.6 && p.t(100000) === 1);
  assert.ok(Math.abs(eq.t(50) - 0.5) < 0.02);
  assert.equal(makeStretch([NaN, NaN]).lo, null);
});

import { rigRows, rigKML, rigGPX } from "../src/lib/rigExport.js";
test("#397 planned holes for the rig: lat/lon, true and magnetic azimuth, KML/GPX", () => {
  const hole = { name: "PH-1 <A&B>", x: 463333, y: 6178148, z: 1160, azimuth: 90, dip: 60, length: 300 };
  const trace = () => [{ x: 463333, y: 6178148, z: 1160 }, { x: 463483, y: 6178148, z: 900 }];
  const [r] = rigRows([hole], 3156, "2026-09-25", trace);
  assert.ok(r.lat > 55.5 && r.lat < 56 && r.lon > -130 && r.lon < -129.4, `${r.lat},${r.lon}`);
  // TASKS.csv #3610 — grid convergence in the usual sign, as Maps prints it: negative west of the central meridian (UTM 9 is 129 W; this is 129.7 W)
  assert.ok(r.convergence_deg < -0.4 && r.convergence_deg > -0.8, `convergence ${r.convergence_deg}`);
  // grid = true + c  and  grid = magnetic + D + c
  assert.ok(Math.abs(r.azimuth_true - r.convergence_deg - 90) < 0.02);
  assert.ok(Math.abs(r.azimuth_magnetic + r.declination_deg - r.convergence_deg - 90) < 0.02);
  assert.ok(r.declination_deg > 12 && r.declination_deg < 22, `declination ${r.declination_deg}`);
  const kml = rigKML([r], "Test");
  assert.match(kml, /<Point><coordinates>-129\.\d+,55\.\d+,0<\/coordinates>/);
  assert.match(kml, /PH-1 &lt;A&amp;B&gt;/);
  assert.match(kml, /<LineString>/);
  assert.match(rigGPX([r]), /<wpt lat="55\.\d+" lon="-129\.\d+">/);
});

import { reprojectXY as rxy419 } from "../src/lib/reproject.js";
import { guessEpsgFromPrjWkt } from "../src/lib/reprojectMore.js"; // TASKS.csv #3590
import proj4b from "proj4";
test("#419 EPSG 4617 / 3979 / 3857 and WKT AUTHORITY detection", () => {
  // 4617 -> 3156 (both NAD83(CSRS)) must be a pure projection: same as projecting on GRS80 with no datum shift.
  const a = rxy419(-129.6, 55.73, 4617, 3156);
  const [ex, ey] = proj4b("+proj=longlat +ellps=GRS80 +no_defs", "+proj=utm +zone=9 +ellps=GRS80 +units=m +no_defs", [-129.6, 55.73]);
  assert.ok(Math.abs(a.x - ex) < 0.001 && Math.abs(a.y - ey) < 0.001, `${a.x - ex}, ${a.y - ey}`);
  // 3857: x = R * lon, y = R * ln(tan(pi/4 + lat/2)) on the sphere R = 6378137
  const m = rxy419(-129.6, 55.73, 4326, 3857), R = 6378137, rad = Math.PI / 180;
  assert.ok(Math.abs(m.x - R * -129.6 * rad) < 0.01 && Math.abs(m.y - R * Math.log(Math.tan(Math.PI / 4 + (55.73 * rad) / 2))) < 0.01);
  // 3979 round trip
  const l = rxy419(-129.6, 55.73, 4617, 3979), back = rxy419(l.x, l.y, 3979, 4617);
  assert.ok(Math.abs(back.x + 129.6) < 1e-8 && Math.abs(back.y - 55.73) < 1e-8);
  assert.ok(l.x < -2000000 && l.x > -2500000, `${l.x}`); // west of the -95 central meridian
  // WKT1: the outermost AUTHORITY (last) wins; WKT2 ID[]
  assert.equal(guessEpsgFromPrjWkt('PROJCS["NAD83(CSRS) / UTM zone 9N",GEOGCS["NAD83(CSRS)",DATUM["x",AUTHORITY["EPSG","6140"]],AUTHORITY["EPSG","4617"]],AUTHORITY["EPSG","3156"]]'), 3156);
  assert.equal(guessEpsgFromPrjWkt('GEOGCRS["NAD83(CSRS)",ID["EPSG",4617]]'), 4617);
  assert.equal(guessEpsgFromPrjWkt('PROJCS["Weird",AUTHORITY["EPSG","99999"]]'), null);
});

import { sanitizeMesh } from "../src/lib/meshSanitize.js";
test("#314 NaN/null vertices from GemPy: triangles touching them dropped, indices kept, bbox stays finite", () => {
  const v = [[0, 0, 0], [1, 0, 0], [null, 0, 0], [0, 1, 0], [1, 1, NaN]];
  const f = [[0, 1, 3], [1, 2, 3], [1, 3, 4], [0, 1, 3]];
  const r = sanitizeMesh(v, f);
  assert.equal(r.badVertices, 2); assert.equal(r.droppedFaces, 2);
  assert.deepEqual(r.faces, [[0, 1, 3], [0, 1, 3]]);
  assert.equal(r.vertices.length, 5);
  assert.ok(r.vertices.flat().every(Number.isFinite));
  assert.deepEqual(sanitizeMesh([[null, 0, 0]], [[0, 0, 0]]).vertices, []);
  const good = sanitizeMesh([[0, 0, 0]], []); assert.equal(good.badVertices, 0);
});

import { quoteIdent as dbQuote, countSql, selectSql, chunkedReadPlan } from "../src/lib/dbSql.js";
test("#349 DB browser SQL per engine: MySQL backticks + snapshot/LIMIT-OFFSET pages; Postgres unchanged", () => {
  assert.equal(dbQuote("mysql", "we`ird"), "`we``ird`");
  assert.equal(dbQuote("postgres", 'we"ird'), '"we""ird"');
  assert.equal(countSql("mysql", "geo", "litho"), "SELECT COUNT(*) AS n FROM `geo`.`litho`;");
  assert.equal(countSql(undefined, "public", "Litho"), 'SELECT COUNT(*) AS n FROM "public"."Litho";');
  assert.equal(selectSql("mysql", "geo", "t", 10), "SELECT * FROM `geo`.`t` LIMIT 10;");
  const m = chunkedReadPlan("mysql", "geo", "t");
  assert.equal(m.begin, "START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;");
  assert.equal(m.open, null); assert.equal(m.page(20000, 40000), "SELECT * FROM `geo`.`t` LIMIT 20000 OFFSET 40000;");
  const p = chunkedReadPlan("postgres", "public", "t");
  assert.equal(p.open, 'DECLARE geostrix_import_cursor NO SCROLL CURSOR FOR SELECT * FROM "public"."t";');
  assert.equal(p.page(500), "FETCH FORWARD 500 FROM geostrix_import_cursor;");
  assert.equal(p.begin, "BEGIN READ ONLY;");
});

import { decodeTableBytes, parseTableText, toCsv, isIdentifierHeader } from "../src/lib/tabular.js";
test("#444 shared CSV reader/writer: Windows-1252 fallback, comma decimals, # stamp skipped, quoting", () => {
  const bytes = Uint8Array.from([...Buffer.from("x;y;dip"), 0xb0, ...Buffer.from("\n")]); // 0xB0 = "°" in Windows-1252, invalid UTF-8
  const d = decodeTableBytes(bytes);
  assert.equal(d.encoding, "windows-1252"); assert.ok(d.text.includes("dip\u00b0"));
  assert.equal(decodeTableBytes(Buffer.from("\ufeffa,b\n1,2")).text, "a,b\n1,2"); // BOM stripped, UTF-8 kept
  const t = parseTableText('# GeoStrix stamp\nx,y,value\n"412000,5","6250000,25","1,5"\n"412001,5","6250001,25","2,25"\n');
  assert.deepEqual(t.headers, ["x", "y", "value"]);
  assert.equal(t.rows.length, 2); assert.equal(t.rows[0].x, 412000.5); assert.equal(t.rows[1].value, 2.25);
  assert.ok(/comma decimals/i.test(t.note), t.note);
  assert.equal(toCsv([{ unit: 'Andesite, "upper"', hole: "A-1" }]), 'unit,hole\r\n"Andesite, ""upper""",A-1');
});

import { guessBlockModelMapping, blockModelCellsFromRows, coarsenBlockCells } from "../src/lib/blockModelCsv.js";
test("#410 block-model CSV: Micromine / Datamine / Vulcan headers map; several attributes; volume-weighted coarsening", () => {
  const mm = guessBlockModelMapping(["EAST", "NORTH", "RL", "_EAST", "AU", "CU", "ROCK"], [{ EAST: 1, NORTH: 2, RL: 3, _EAST: 5, AU: 0.5, CU: 0.1, ROCK: "AND" }]);
  assert.deepEqual([mm.mapping.x, mm.mapping.y, mm.mapping.z], ["EAST", "NORTH", "RL"]);
  assert.ok(mm.attributes.includes("AU") && mm.attributes.includes("CU") && !mm.attributes.includes("ROCK"));
  assert.deepEqual(mm.defaultAttributes, ["AU"]);
  const dm = guessBlockModelMapping(["XC", "YC", "ZC", "XINC", "YINC", "ZINC", "IJK", "AU_PPM"], [{ XC: 1, YC: 1, ZC: 1, XINC: 5, YINC: 5, ZINC: 5, IJK: 7, AU_PPM: 2 }]);
  assert.deepEqual(dm.mapping, { x: "XC", y: "YC", z: "ZC", dx: "XINC", dy: "YINC", dz: "ZINC" });
  assert.deepEqual(dm.attributes, ["AU_PPM"]); // IJK is never an attribute
  const vu = guessBlockModelMapping(["xcentre", "ycentre", "zcentre", "dim_x", "dim_y", "dim_z", "density"], [{ xcentre: 0, ycentre: 0, zcentre: 0, dim_x: 2, dim_y: 2, dim_z: 2, density: 2.7 }]);
  assert.equal(vu.mapping.dx, "dim_x"); assert.deepEqual(vu.defaultAttributes, ["density"]);
  // cells + inferred size
  const rows = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rows.push({ E: 5 + 10 * i, N: 5 + 10 * j, RL: 5, AU: i < 2 ? 1 : 3 });
  const { cells, inferred } = blockModelCellsFromRows(rows, { x: "E", y: "N", z: "RL", dx: "", dy: "", dz: "" }, "AU");
  assert.equal(cells.length, 16); assert.equal(inferred.dx.min, 10); assert.equal(inferred.dx.variable, false); // TASKS.csv #1662 — per-axis { min, max, variable }
  // coarsen 16 -> <= 4: 2x2 merges; the left half averages 1, the right half 3
  const c = coarsenBlockCells(cells, 4);
  assert.equal(c.cells.length, 4); assert.deepEqual(c.factors, { fx: 2, fy: 2, fz: 1 });
  const left = c.cells.filter((k) => k.x < 20).map((k) => k.value), right = c.cells.filter((k) => k.x > 20).map((k) => k.value);
  assert.ok(left.every((v) => Math.abs(v - 1) < 1e-9) && right.every((v) => Math.abs(v - 3) < 1e-9));
  assert.equal(c.cells[0].dx, 20);
  assert.equal(coarsenBlockCells(cells, 100).factors, null);
});

import { classifyQAQCRow, excludeQAQC, excludedQAQCIds, setKnownHoleIds, sampleTypeClass } from "../src/lib/qaqc.js";
test("#400 QAQC: sample_type decides; collar holes are never QC by name; excluded ids listed", () => {
  const rows = [
    { hole_id: "BLK-22-01", from: 0, to: 1 },           // real hole whose name looks like a blank
    { hole_id: "OREAS622", from: 0, to: 0 },            // standard by name
    { hole_id: "DD-7", from: 5, to: 6, sample_type: "STD" },       // acQuire-style: QC under the real hole id
    { hole_id: "DD-7", from: 6, to: 7, sample_type: "Field Dup" },
    { hole_id: "DD-7", from: 7, to: 8, sample_type: "Sample" },
    { hole_id: "DUP-HOLE", from: 0, to: 1, sample_type: "Core" },  // type says regular even though the name says dup
  ];
  setKnownHoleIds(null);
  assert.equal(classifyQAQCRow(rows[0]), "blank"); // old behaviour without collars: the bug
  setKnownHoleIds(new Set(["BLK-22-01", "DD-7"]));
  assert.equal(classifyQAQCRow(rows[0]), "regular");
  assert.equal(classifyQAQCRow("BLK-22-01"), "regular"); // bare-id callers too
  assert.deepEqual(rows.map((r) => classifyQAQCRow(r)), ["regular", "standard", "standard", "duplicate", "regular", "regular"]);
  assert.equal(excludeQAQC(rows).length, 3);
  const ex = excludedQAQCIds(rows);
  assert.deepEqual(ex.standard.map((e) => `${e.id}:${e.rows}:${e.why}`).sort(), ["DD-7:1:sample type", "OREAS622:1:name"]);
  assert.equal(sampleTypeClass("blank"), "blank"); assert.equal(sampleTypeClass("weird"), null); assert.equal(sampleTypeClass(""), null);
  setKnownHoleIds(null);
});

import { guessMapping, TARGET_SCHEMAS } from "../src/lib/layersImport.js"; // TASKS.csv #3590
test("#320 interval import maps a column literally named 'value'; real names still win", () => {
  const intervalTargets = Object.keys(TARGET_SCHEMAS).filter((k) => TARGET_SCHEMAS[k].fields.some((f) => f.key === "from") && TARGET_SCHEMAS[k].fields.some((f) => f.key === "value"));
  assert.ok(intervalTargets.includes("litho"));
  for (const t of intervalTargets) assert.equal(guessMapping(t, ["hole_id", "from", "to", "value"]).value, "value", t);
  assert.equal(guessMapping("litho", ["hole_id", "from", "to", "value", "litho"]).value, "litho");
});

import { localizeVertices } from "../src/lib/meshExport.js";
test("#413 glTF: vertices written relative to a whole-metre origin keep centimetres in float32", () => {
  const v = [[463123.37, 6298450.37, 1150.12], [463223.91, 6298550.83, 1101.55]];
  assert.equal(Math.fround(6298450.37), 6298450.5); // the bug: direct world coordinates
  const { offset, local } = localizeVertices(v);
  assert.deepEqual(offset, [463123, 6298450, 1101]);
  for (let i = 0; i < v.length; i++) for (let k = 0; k < 3; k++) assert.ok(Math.abs(Math.fround(local[i][k]) + offset[k] - v[i][k]) < 0.001);
});

import { noticeText, noticeLevel, errorNotice } from "../src/lib/notices.js";
test("#390 notice severity: explicit level wins; plain strings keep the wording test", () => {
  assert.equal(noticeLevel(errorNotice("Saved OK")), "error");
  assert.equal(noticeLevel({ text: "Export failed", level: "info" }), "info");
  assert.equal(noticeLevel("DXF export failed: disk full"), "error");
  assert.equal(noticeLevel("Loaded 37 holes."), "info");
  assert.equal(noticeText(errorNotice("x")), "x");
  assert.equal(noticeText("y"), "y");
  assert.equal(noticeText(null), "");
});

import { constraintSamples } from "../src/lib/drillholeConstraints.js";
test("#323 drillhole constraint samples: positions, unit conversion, background density, skips", () => {
  const collars = [{ hole_id: "V", x: 1000, y: 2000, z: 500 }];
  const survey = [{ hole_id: "V", depth: 0, azimuth: 0, dip: 90 }, { hole_id: "V", depth: 100, azimuth: 0, dip: 90 }]; // vertical, 100 m
  const mag = constraintSamples({ collars, survey, method: "mag", units: "e3", desurveyMethod: "minimumCurvature",
    rows: [{ hole_id: "V", depth: 10, value: 25 }, { hole_id: "V", from: 20, to: 30, value: 4 }, { hole_id: "X", depth: 5, value: 1 }, { hole_id: "V", depth: 150, value: 1 }, { hole_id: "V", depth: 12, value: "" }], step: 5 });
  assert.deepEqual(mag.points[0].map((v) => +v.toFixed(6)), [1000, 2000, 490, 0.025]); // 25 x10^-3 SI at 10 m down
  assert.equal(mag.points.length, 3); // point + interval sampled twice (every 5 m)
  assert.deepEqual(mag.points.slice(1).map((p) => +p[2].toFixed(3)), [477.5, 472.5]);
  assert.deepEqual(mag.skipped, { noTrace: 1, badValue: 1, beyondTrace: 1 });
  assert.equal(mag.holes, 1);
  const grav = constraintSamples({ collars, survey, method: "grav", background: 2.67, desurveyMethod: "minimumCurvature", rows: [{ hole_id: "V", from: 0, to: 2, value: 2.95 }] });
  assert.equal(+grav.points[0][3].toFixed(6), 0.28);
});

import { buildVoxelLookup, sampleModelOnHoles } from "../src/lib/voxelSample.js";
test("#323 evaluate a block model onto drillholes: one interval per cell crossed, gaps outside the model", () => {
  // a 1 x 1 x 4 column of 10 m cells, z 400..440, values 1..4 bottom to top
  const cells = [0, 1, 2, 3].map((k) => ({ x: 5, y: 5, z: 405 + 10 * k, dx: 10, dy: 10, dz: 10, value: k + 1 }));
  const { find } = buildVoxelLookup(cells);
  assert.equal(find(5, 5, 410).value, 2); // shared face -> the upper cell (half-open boxes)
  assert.equal(find(5, 5, 450), null);
  const collars = [{ hole_id: "A", x: 5, y: 5, z: 460 }, { hole_id: "MISS", x: 500, y: 5, z: 460 }];
  const survey = [{ hole_id: "A", depth: 0, azimuth: 0, dip: 90 }, { hole_id: "A", depth: 100, azimuth: 0, dip: 90 }];
  const { rows, holes } = sampleModelOnHoles({ model: { cells }, collars, survey, desurveyMethod: "minimumCurvature", step: 1 });
  assert.equal(holes, 1);
  // collar at 460: 20 m of air above the model, then cells 4,3,2,1 at depths 20-30, 30-40, 40-50, 50-60
  assert.deepEqual(rows.map((r) => [r.from, r.to, r.value]), [[20, 30, 4], [30, 40, 3], [40, 50, 2], [50, 60, 1]]);
});

import { parseUBCMesh, parseUBCModel, ubcMeshToCells } from "../src/lib/voxel.js";
// Written by discretize.TensorMesh([[10,10],[10,10,10],[5,5,5,5]], origin=[0,0,0]).write_UBC with
// value = z*1000 + x + y/100 of each cell centre, so every value says where it belongs.
const DISCRETIZE_MSH = "2 3 4\n0.000000 0.000000 20.000000\n10.000000 10.000000 \n10.000000 10.000000 10.000000 \n5.000000 5.000000 5.000000 5.000000 \n";
const DISCRETIZE_MOD = "17505.05 12505.05 7505.05 2505.05 17515.05 12515.05 7515.05 2515.05 17505.15 12505.15 7505.15 2505.15 17515.15 12515.15 7515.15 2515.15 17505.25 12505.25 7505.25 2505.25 17515.25 12515.25 7515.25 2515.25".split(" ").join("\n");
test("#480 UBC import puts every value in its own cell (file z runs top-down, as discretize writes it)", () => {
  const mesh = parseUBCMesh(DISCRETIZE_MSH);
  const cells = ubcMeshToCells(mesh, parseUBCModel(DISCRETIZE_MOD, mesh));
  assert.equal(cells.length, 24);
  for (const c of cells) assert.ok(Math.abs(c.value - (c.z * 1000 + c.x + c.y / 100)) < 1e-6, JSON.stringify(c));
  const withNoData = parseUBCModel(DISCRETIZE_MOD.replace("17505.05", "-99999"), mesh);
  assert.equal(ubcMeshToCells(mesh, withNoData).length, 23); // -99999 is no-data
});

import { tensorFromCells, ubcMeshText, ubcModelText, buildModelExportZip } from "../src/lib/modelExport.js";
test("#328 UBC export re-imports to the same cells; air cells are no-data; ragged grids refused", async () => {
  const cells = [];
  for (let ix = 0; ix < 4; ix++) for (let iy = 0; iy < 3; iy++) for (let iz = 0; iz < 5; iz++) {
    if (iz === 4 && ix === 0) continue; // "air" above the terrain in one column
    cells.push({ x: 500000 + 12.5 + 25 * ix, y: 6250000 + 12.5 + 25 * iy, z: 800 + 12.5 + 25 * iz, dx: 25, dy: 25, dz: 25, value: ix + 10 * iy + 100 * iz + 0.5, support: 0.1 });
  }
  const t = tensorFromCells(cells);
  assert.deepEqual([t.nx, t.ny, t.nz], [4, 3, 5]);
  const mesh = parseUBCMesh(ubcMeshText(t));
  assert.deepEqual([mesh.x0, mesh.y0, mesh.z0], [500000, 6250000, 925]);
  const back = ubcMeshToCells(mesh, parseUBCModel(ubcModelText(cells, t), mesh));
  assert.equal(back.length, cells.length);
  const byPos = new Map(back.map((c) => [`${c.x},${c.y},${c.z}`, c.value]));
  for (const c of cells) assert.equal(byPos.get(`${c.x},${c.y},${c.z}`), c.value);
  assert.ok(tensorFromCells([...cells, { x: 500013, y: 6250012.5, z: 812.5, dx: 25, dy: 25, dz: 25, value: 1 }]).error);
  const r = await buildModelExportZip({ name: "Test model", cells, source: "estimate" }, 3156);
  assert.ok(!r.error);
  assert.deepEqual(r.files.filter((f) => !f.startsWith("depth_slices/")), ["Test_model.msh", "Test_model.mod", "Test_model_support.mod", "Test_model.omf", "provenance.txt"]);
  assert.equal(r.files.filter((f) => f.endsWith(".tif")).length, 5);
});

import { makeValueGrid, gridToSurveyRows } from "../src/lib/raster.js";
import { f32ToB64 } from "../src/lib/inversion.js";
test("#326 grid values: block averaging keeps positions and skips no-data; grid -> survey rows", () => {
  // 3 x 2 nodes, row 0 = north (y 100), dx 10; one no-data node
  const g1 = makeValueGrid([1, 2, 3, 4, -9999, 6], 3, 2, 0, 100, 10, 10, (v) => v === -9999);
  assert.equal(g1.averagedBy, 1);
  assert.ok(Number.isNaN(g1.values[4]));
  // 1030 x 2 forces a factor 3 average: 344 kept cells of 1030 / 344 source cells each, covering the source cells exactly (#4740)
  const n = 1030, vals = new Float64Array(n * 2).map((_, k) => k % n);
  const g = makeValueGrid(vals, n, 2, 500000, 6250000, 1, 1, () => false);
  assert.equal(g.averagedBy, 3);
  assert.deepEqual([g.nx, g.ny], [344, 1]);
  assert.equal(g.yTop, 6249999.5); // centre of rows 0 and 1
  for (const i of [0, 171, 343]) assert.ok(Math.abs(g.values[i] - (g.x0 + i * g.dx - 500000)) < 0.01, `cell ${i} sits at its mean`);
  assert.ok(Math.abs(g.x0 + 343.5 * g.dx - 501029.5) < 1e-6, "the last cell ends where the data do");
  const raster = { name: "tmi.tif", grid: { nx: 3, ny: 2, x0: 0, yTop: 100, dx: 10, dy: 10, values: f32ToB64(g1.values), valid: 5 } };
  const r = gridToSurveyRows(raster);
  assert.equal(r.rows.length, 5);
  assert.deepEqual(r.rows[3], { x: 0, y: 90, value: 4, _src: "tmi.tif (grid)" });
  assert.equal(gridToSurveyRows(raster, 2).stride, 2);
});

import { applyGridFilter } from "../src/lib/gridFilters.js";
// Closed-form total-field anomaly of an induced point dipole (x east, y north, z up), used to check the
// Fourier filters against physics computed in SPACE. Grid row 0 = north, as raster.grid stores it.
function dipoleTMI({ n = 128, d = 20, depth = 150, h = 0, I, D }) {
  const r2d = Math.PI / 180, f = [Math.cos(I * r2d) * Math.sin(D * r2d), Math.cos(I * r2d) * Math.cos(D * r2d), -Math.sin(I * r2d)];
  const out = new Float64Array(n * n), c = (n / 2) * d;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = [i * d - c, (n - 1 - j) * d - c, h + depth], rr = Math.hypot(...r);
    const md = f[0] * r[0] + f[1] * r[1] + f[2] * r[2];
    const B = r.map((ri, k) => (3 * md * ri) / rr ** 5 - f[k] / rr ** 3);
    out[j * n + i] = 1e9 * (B[0] * f[0] + B[1] * f[1] + B[2] * f[2]);
  }
  return out;
}
const compareCentral = (a, b, n) => { // RMS difference relative to b's range, inner half of the grid
  let s = 0, c = 0, lo = Infinity, hi = -Infinity;
  for (let j = n / 4; j < (3 * n) / 4; j++) for (let i = n / 4; i < (3 * n) / 4; i++) { const k = j * n + i; s += (a[k] - b[k]) ** 2; c++; lo = Math.min(lo, b[k]); hi = Math.max(hi, b[k]); }
  return Math.sqrt(s / c) / (hi - lo);
};
test("#373 grid filters match a dipole's closed-form field: RTP, upward continuation, 1VD, tilt/AS sanity", () => {
  const n = 128, grid = (values) => ({ nx: n, ny: n, dx: 20, dy: 20, values });
  const t60 = dipoleTMI({ I: 60, D: 20 }), pole = dipoleTMI({ I: 90, D: 0 });
  const rtp = applyGridFilter(grid(t60), "rtp", { inclination: 60, declination: 20 });
  assert.ok(compareCentral(rtp.values, pole, n) < 0.02, `RTP error ${compareCentral(rtp.values, pole, n)}`);
  assert.equal(rtp.warning, null);
  assert.ok(applyGridFilter(grid(t60), "rtp", { inclination: 10, declination: 0 }).warning);
  const up = applyGridFilter(grid(pole), "upward", { height: 50 });
  assert.ok(compareCentral(up.values, dipoleTMI({ I: 90, D: 0, h: 50 }), n) < 0.01, "upward continuation");
  const vd = applyGridFilter(grid(pole), "vd1");
  const a = dipoleTMI({ I: 90, D: 0, h: -0.5 }), b = dipoleTMI({ I: 90, D: 0, h: 0.5 });
  const fd = a.map((v, k) => v - b[k]); // -dT/dz_up by a 1 m central difference
  assert.ok(compareCentral(vd.values, fd, n) < 0.02, `1VD error ${compareCentral(vd.values, fd, n)}`);
  const tilt = applyGridFilter(grid(pole), "tilt").values, as = applyGridFilter(grid(pole), "as").values;
  const centre = (n / 2 - 1) * n + n / 2; // the node straight above the dipole (row 0 = north, so y = c is row n/2 - 1)
  assert.ok(tilt[centre] > 80, `tilt over the pole-reduced source ~ +90°, got ${tilt[centre]}`);
  let peak = 0, at = -1; as.forEach((v, k) => { if (v > peak) { peak = v; at = k; } });
  assert.equal(at, centre, "analytic signal peaks straight over the source");
  const holes = t60.slice(); holes[5] = NaN;
  assert.ok(Number.isNaN(applyGridFilter(grid(holes), "vd1").values[5])); // no-data stays no-data
});

import { ternaryValues } from "../src/lib/raster.js";
import { suggestThinSpacing, thinStationIndices } from "../src/lib/inversion.js";
test("#375 ternary channels stretch independently and sample across different grids; thinning suggestion fits the cap", () => {
  const g = (vals, nx, dx = 10, x0 = 0) => ({ nx, ny: 1, x0, yTop: 0, dx, dy: dx, values: f32ToB64(Float32Array.from(vals)) });
  const K = g([0, 1, 2, 3, NaN], 5), Th = g([100, 300], 2, 20, 0), U = g([5, 5, 5, 5, 5], 5); // #740: flat (with [.., 9] the shared 2-98 % rule now reaches the 9)
  const t = ternaryValues(K, Th, U);
  assert.equal(t.covered, 4);                        // K node 4 is no-data
  assert.deepEqual(Array.from(t.rgba.slice(0, 4)), [0, 0, 128, 255]); // lowest K and eTh (x=0 -> 100); eU flat across its 2-98% range -> mid-level
  assert.equal(t.rgba[3 * 4], 255);                  // highest K -> full red
  assert.equal(t.rgba[2 * 4 + 1], 255);              // x=20 samples the eTh node at 20 (300 = max)
  assert.equal(t.rgba[16 + 3], 0);                   // missing node transparent
  // 30,000 stations on a 10 m grid -> a spacing that brings it under 20,000
  const xs = [], ys = [];
  for (let i = 0; i < 200; i++) for (let j = 0; j < 150; j++) { xs.push(i * 10); ys.push(j * 10); }
  const s = suggestThinSpacing(xs, ys);
  assert.ok(s.stations <= 20000 && s.stations === thinStationIndices(xs, ys, s.spacing).length, JSON.stringify(s));
  assert.equal(suggestThinSpacing(xs.slice(0, 100), ys.slice(0, 100)), null);
});

import { makeSurveyColorer } from "../src/lib/geophysSurveys.js";
import { surveyStats, aglToElevation } from "../src/lib/geophysSurveyTools.js"; // TASKS.csv #3590
test("#451 surveys: stats per survey, colours on each survey's own range, radar-altimeter heights -> elevations", () => {
  const rows = [
    { _src: "mag.csv", x: 0, y: 0, z: 100, value: 50000, line: "10" }, { _src: "mag.csv", x: 1, y: 0, z: 100, value: 50100, line: "20" },
    { _src: "grav.csv", x: 0, y: 1, z: null, value: -2 }, { _src: "grav.csv", x: 1, y: 1, z: null, value: 3 },
  ];
  const st = Object.fromEntries(surveyStats(rows).map((s) => [s.key, s]));
  assert.deepEqual([st["mag.csv"].count, st["mag.csv"].lines, st["mag.csv"].withZ, st["grav.csv"].withZ], [2, 2, 2, 0]);
  const c = makeSurveyColorer(rows);
  assert.equal(c.perSurvey, true);
  // the top of each survey's own range maps to t = 1, the bottom to 0, whatever the units
  assert.deepEqual(rows.map((r) => c.colorOf(r).t), [0, 1, 0, 1]);
  assert.equal(c.colorOf(rows[1]).color, c.colorOf(rows[3]).color);
  assert.equal(makeSurveyColorer(rows.slice(0, 2)).perSurvey, false);
  const agl = aglToElevation([{ _src: "heli", x: 5, y: 5, z: 30 }, { _src: "heli", x: 999, y: 5, z: 30 }, { _src: "other", x: 5, y: 5, z: 7 }], "heli", (x) => (x < 100 ? 1000 : NaN));
  assert.deepEqual(agl.rows.map((r) => [r.z, r.zAgl]), [[1030, 30], [null, 30], [7, undefined]]);
  assert.deepEqual([agl.done, agl.outside], [1, 1]);
  // converting again starts from the kept height, not the already-converted elevation
  assert.equal(aglToElevation(agl.rows, "heli", () => 1200).rows[0].z, 1230);
});

import { writeOMF, volumeElementFromModel } from "../src/lib/omfWriter.js";
import { parseOMF, omfVolumeToCells } from "../src/lib/omf.js";
test("#411 OMF v1 writer: a block model and a surface round-trip through GeoStrix's OMF importer", async () => {
  const cells = [];
  for (let ix = 0; ix < 3; ix++) for (let iy = 0; iy < 4; iy++) for (let iz = 0; iz < 5; iz++) {
    if (ix === 0 && iz === 4) continue;
    cells.push({ x: 500012.5 + 25 * ix, y: 6250012.5 + 25 * iy, z: 805 + 10 * iz, dx: 25, dy: 25, dz: 10, value: ix * 100 + iy * 10 + iz });
  }
  const v = volumeElementFromModel({ name: "bm", cells, property: "chi" });
  const bytes = await writeOMF({ elements: [v.element, { type: "surface", name: "top", vertices: [0, 0, 0, 10, 0, 0, 0, 10, 5], triangles: [0, 1, 2] }] });
  assert.deepEqual(Array.from(bytes.slice(0, 4)), [0x84, 0x83, 0x82, 0x81]);
  const parsed = await parseOMF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.deepEqual(parsed.elements.map((e) => e.kind), ["volume", "surface"]);
  const back = omfVolumeToCells(parsed.elements[0], "chi");
  const got = back.cells || back;
  assert.equal(got.length, cells.length); // the 4 empty (NaN) cells are not re-imported
  for (const c of got) assert.equal(c.value, Math.round((c.x - 500012.5) / 25) * 100 + Math.round((c.y - 6250012.5) / 25) * 10 + Math.round((c.z - 805) / 10));
});

import { standardSeries, duplicatePairs, duplicateSummary, standardGroups, blankRows } from "../src/lib/qaqc.js";
test("#400 certified CRM limits and bias; duplicates pair by parent id / same interval; detection-limit filter; sample_type blanks", () => {
  const units = { Au: "ppm" };
  const std = [1.05, 1.07, 1.06, 1.08].map((v, i) => ({ hole_id: "DH1", from: i, to: i + 1, sample_type: "STD", qc_code: "OREAS 239", values: { Au: v } }));
  const other = [{ hole_id: "DH1", from: 9, to: 10, sample_type: "STD", qc_code: "OREAS 250", values: { Au: 0.3 } }, { hole_id: "DH1", from: 11, to: 12, sample_type: "STD", qc_code: "OREAS 250", values: { Au: 0.31 } }];
  assert.deepEqual(standardGroups([...std, ...other]).map((g) => [g.id, g.rows.length]), [["OREAS 239", 4], ["OREAS 250", 2]]); // grouped by CRM, not the shared hole_id
  const self = standardSeries(std, "Au", units);
  assert.equal(self.limits.certified, false);
  assert.ok(self.points.every((p) => !p.outside2sd)); // tight around its OWN mean: looks in control
  const cert = standardSeries(std, "Au", units, { mean: 1.0, sd: 0.02 });
  assert.equal(cert.limits.certified, true);
  assert.ok(Math.abs(cert.biasPct - 6.5) < 1e-9); // 6.5% high against the certificate
  assert.equal(cert.points.filter((p) => p.outside3sd).length, 2); // 1.07 and 1.08 beyond 1.06
  const rows = [
    { hole_id: "DH2", from: 0, to: 1, sample_id: "S100", values: { Au: 2.0 } },
    { hole_id: "DH2", from: 1, to: 2, sample_id: "S101", values: { Au: 0.004 } },
    { hole_id: "DH2", from: 0, to: 1, sample_type: "Field Dup", parent_id: "S100", values: { Au: 2.2 } },     // by parent id
    { hole_id: "DH2", from: 1, to: 2, sample_type: "DUP", values: { Au: 0.008 } },                            // by same interval
    { hole_id: "DH2", from: 5, to: 6, sample_type: "BLK", values: { Au: 0.02 } },
  ];
  const pairs = duplicatePairs(rows, "Au", units, undefined, { minMean: 0.05 });
  assert.deepEqual(pairs.map((p) => [p.how, +p.rpd.toFixed(1), p.belowLimit]), [["parent id", 9.5, false], ["same interval", 66.7, true]]);
  assert.deepEqual(duplicateSummary(pairs), { used: 1, below: 1, within: 1, pctWithin: 100, byKind: { field: { used: 1, within: 1, limit: 20 } } }); // byKind: #534
  assert.equal(blankRows(rows, "Au", units, 0.01)[0].flagged, true); // a sample_type blank under a real hole id
});

test("#509 hole / sample id columns are read as text; numeric columns still typed", () => {
  const t = parseTableText("Hole ID,SampleID,from,to,Au,hole_depth\n0045,000123,0,1.5,0.2,300\n1.10,1E3,1.5,3,1E3,250\n01,TRUE,3,4,,200\n001,7,4,5,0.5,150\n");
  assert.deepEqual(t.rows.map((r) => r["Hole ID"]), ["0045", "1.10", "01", "001"]); // "01" and "001" stay distinct holes
  assert.deepEqual(t.rows.map((r) => r.SampleID), ["000123", "1E3", "TRUE", "7"]);
  assert.deepEqual(t.rows.map((r) => r.Au), [0.2, 1000, null, 0.5]);
  assert.deepEqual(t.rows.map((r) => r.hole_depth), [300, 250, 200, 150]);
  for (const h of ["hole_id", "HoleID", "BHID", "DHID", "Sample_No", "Collar ID"]) assert.equal(isIdentifierHeader(h), true, h);
  for (const h of ["hole_depth", "HoleLength", "sample_weight", "Sample From", "Hole_Az", "Hole Dip", "Easting", "Au_ppm"]) assert.equal(isIdentifierHeader(h), false, h);
});

test("#508 block-model CSV: a blank or NA coordinate / grade is skipped, not read as 0", async () => {
  const { blockModelCellsFromRows } = await import("../src/lib/blockModelCsv.js");
  const t = parseTableText("x,y,z,dx,dy,dz,au\n10,10,10,20,20,20,1.5\n30,10,10,20,20,20,\n50,10,,20,20,20,2\n70,10,10,20,20,20,NA\n90,10,10,20,20,20,0\n");
  const r = blockModelCellsFromRows(t.rows, { x: "x", y: "y", z: "z", dx: "dx", dy: "dy", dz: "dz" }, "au");
  assert.deepEqual(r.cells.map((c) => [c.x, c.value]), [[10, 1.5], [90, 0]]); // a real 0 stays
  assert.equal(r.badRows, 3);
});

test("#507 fit verdict says 'Reached' only for runs that reached the target", async () => {
  const { fitVerdict } = await import("../src/lib/inversion.js");
  const v = (phi_d, extra = {}) => fitVerdict({ phi_d, target: 100, iterations: 15, ...extra });
  const stopped = v(140, { reachedTarget: false }); // stopped at maxIter, 40% over
  assert.equal(stopped.level, "close");
  assert.doesNotMatch(stopped.text, /^Reached/);
  assert.match(stopped.text, /not converged/);
  assert.equal(v(101, { reachedTarget: true }).level, "ok");
  assert.match(v(101, { reachedTarget: true }).text, /^Reached the target fit \(misfit 1\.01x/);
  // older results without the flag: the sidecar's own test (phi_d <= 1.05 N)
  assert.equal(v(104).level, "ok");
  assert.equal(v(120).level, "close");
  assert.equal(v(160, { reachedTarget: false }).level, "under");
  assert.equal(v(40, { reachedTarget: true }).level, "over");
});

test("#497 non-oriented core: the answer doesn't depend on the scribed line, so vertical holes work", async () => {
  const C = await import("../src/lib/coreOrientation.js");
  const rot = (v, axis, deg) => { // Rodrigues rotation of v about unit axis
    const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), d = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
    const x = [axis[1] * v[2] - axis[2] * v[1], axis[2] * v[0] - axis[0] * v[2], axis[0] * v[1] - axis[1] * v[0]];
    return [0, 1, 2].map((i) => v[i] * c + x[i] * s + axis[i] * d * (1 - c));
  };
  const angDiff = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  let worst = 0;
  const cases = [[0, 90], [123, 90], [10, 88], [200, 89.9], [45, 60], [300, 30], [90, 75]];
  for (const [az, dip] of cases) {
    const d = C.holeDirection(az, dip);
    // the geologist's arbitrary scribe line: some perpendicular, rotated by an unknown amount
    const scribe = rot(C.calculatorReferenceLine(d), d, 137);
    const known = { dd: 75, dip: 40 }, truth = { dd: 300, dip: 65 };
    const mRef = C.alphaBetaFromPole(C.poleFromDipDD(known.dd, known.dip), d, scribe);
    const mUnk = C.alphaBetaFromPole(C.poleFromDipDD(truth.dd, truth.dip), d, scribe);
    const solve = (refLine) => C.solveUnoriented({ holeDir: d, refLine, knownDipDirDeg: known.dd, knownDipDeg: known.dip, refAlphaDeg: mRef.alphaDeg, refBetaDeg: mRef.betaDeg, unkAlphaDeg: mUnk.alphaDeg, unkBetaDeg: mUnk.betaDeg });
    const lines = [C.calculatorReferenceLine(d), C.referenceLine(d, false), C.referenceLine(d, true), rot(C.calculatorReferenceLine(d), d, 71)].filter(Boolean);
    for (const L of lines) {
      const r = solve(L);
      assert.equal(r.ok, true, `${az}/${dip}`);
      worst = Math.max(worst, Math.abs(r.dipDeg - truth.dip), angDiff(r.dipDirDeg, truth.dd));
    }
  }
  assert.ok(worst < 1e-6, `worst error ${worst}`);
  // oriented core still refuses a vertical hole (gravity's line really is undefined there)
  assert.ok(C.orientFromAlphaBeta({ alphaDeg: 40, betaDeg: 100, holeAzDeg: 0, holeDipDeg: 90 }).error);
});

test("#498/#522 legend built from the model's stops: log ramps on a log scale, discrete models as classes", async () => {
  const { legendScale, stopsAreLogSpaced } = await import("../src/lib/legendScale.js");
  const { logStops, sequentialStops } = await import("../src/lib/inversion.js");
  const dc = { stops: logStops(1, 10000), colorMode: "continuous" };
  assert.equal(stopsAreLogSpaced(dc.stops), true);
  assert.equal(stopsAreLogSpaced(sequentialStops(0, 50)), false);
  const L = legendScale(dc, 1, 10000);
  assert.equal(L.log, true);
  // the conductive half is in the key now: the first quarter of the bar is red-to-white, the middle is the white anchor
  assert.equal(L.colors[0], dc.stops[0].color);
  assert.equal(L.colors[8].toLowerCase(), "#dd6a3a"); // the white midpoint sits at the GEOMETRIC middle (100 ohm.m)
  assert.deepEqual(L.ticks.map((t) => t.label), ["10", "100", "1000"]);
  assert.ok(Math.abs(L.ticks[1].at - 0.5) < 1e-9);
  // a linear model stays linear, no ticks
  const lin = legendScale({ stops: sequentialStops(0, 50), colorMode: "continuous" }, 0, 50);
  assert.equal(lin.log, false); assert.equal(lin.ticks.length, 0);
  // the reviewer's case: 3 classes at unequal breaks over 0-1000 — every class shown with its range
  const cls = legendScale({ colorMode: "discrete", stops: [{ value: 0, color: "#fff7cc" }, { value: 10, color: "#d9601a" }, { value: 100, color: "#3d0d3a" }] }, 0, 1000);
  assert.deepEqual(cls.items, [["0 – 10", "#fff7cc"], ["10 – 100", "#d9601a"], ["≥ 100", "#3d0d3a"]]);
  // a range that cuts a class keeps only what is shown
  assert.deepEqual(legendScale({ colorMode: "discrete", stops: [{ value: 0, color: "a" }, { value: 10, color: "b" }, { value: 100, color: "c" }] }, 20, 60).items, [["20 – 60", "b"]]);
});

test("#499 section corridor: only the part of a hole inside the buffer is on the section", async () => {
  const { corridorRuns, mdInRuns, signedOffset } = await import("../src/lib/sectionCorridor.js");
  const { desurveyHole } = await import("../src/lib/desurvey.js");
  const a = { x: -500, y: 0 }, b = { x: 500, y: 0 };
  // the reviewer's case: E-W section, +-25 m, hole collared 200 m south drilling N at -45 for 400 m
  const pts = desurveyHole({ hole_id: "H", x: 0, y: -200, z: 500, length: 400 }, [{ depth: 0, azimuth: 0, dip: 45 }, { depth: 400, azimuth: 0, dip: 45 }]);
  const { runs, minOffset, maxOffset } = corridorRuns(pts.map((p) => ({ md: p.md, x: p.x, y: p.y })), a, b, 25);
  assert.equal(runs.length, 1);
  // in the buffer between y = -25 and +25: md = (200 -+ 25) / cos 45
  assert.ok(Math.abs(runs[0][0] - 175 / Math.SQRT1_2) < 2 && Math.abs(runs[0][1] - 225 / Math.SQRT1_2) < 2, JSON.stringify(runs));
  assert.equal(mdInRuns(0, runs), false); assert.equal(mdInRuns(282, runs), true); assert.equal(mdInRuns(400, runs), false);
  assert.ok(minOffset >= -25 - 1e-9 && maxOffset <= 25 + 1e-9);
  assert.ok(signedOffset(0, 10, a, b) > 0 && signedOffset(0, -10, a, b) < 0);
  // a hole that never reaches the buffer has no run; one entirely inside has one run over its whole length
  assert.equal(corridorRuns([{ md: 0, x: 0, y: 100 }, { md: 50, x: 0, y: 60 }], a, b, 25).runs.length, 0);
  assert.deepEqual(corridorRuns([{ md: 0, x: 0, y: 5 }, { md: 50, x: 10, y: -5 }], a, b, 25).runs, [[0, 50]]);
});

test("#500 a sparse estimate (gaps of whole cells) is still one tensor grid; a ragged gap is not", () => {
  const c = (x, y, z, v) => ({ x, y, z, dx: 40, dy: 40, dz: 40, value: v });
  // two drill clusters with empty columns / levels between them
  const cells = [c(20, 20, 20, 1), c(60, 20, 20, 2), c(220, 20, 20, 3), c(220, 140, 100, 4)];
  const t = tensorFromCells(cells);
  assert.equal(t.error, undefined);
  assert.deepEqual([t.nx, t.ny, t.nz], [6, 4, 3]);
  assert.deepEqual(t.x.centers, [20, 60, 100, 140, 180, 220]);
  const vals = ubcModelText(cells, t).trim().split(/\s+/).map(Number);
  assert.equal(vals.length, 72);
  assert.equal(vals.filter((v) => v !== -99999).length, 4); // the 4 estimates, everything else no-data
  assert.ok(tensorFromCells([...cells, c(250, 20, 20, 5)]).error); // 250 is not on the 40 m lattice
});

test("#600 real ARIS logging exports are recognised and mapped (headers from BC assessment reports)", async () => {
  const { guessTarget, guessMapping } = await import("../src/lib/layersImport.js");
  const { looksLikeAssay } = await import("../src/lib/viewer/importHelpers.js");
  const H = (s) => s.split("|");
  const cases = [
    ["Hole number|From|To|Length|Alt1_Code|Alt1_interp|Alt1_Int|Alt1_Style|Alt1Min1|Alt2_Code|Comments", "alt", "Alt1_Code"],
    ["Hole number|From|To|Length|Min1_Code|Min1_pct|Min1_Size_mm|Min2_Code|Comments", "mnlgy", "Min1_Code"],
    ["Hole number|From|To|Length|Vein1_Comp|Vein1_Modifiers|Vein1_Style|Vein1_Alpha|Vein1_Beta|Vein2_Comp", "vein", "Vein1_Comp"],
    ["Hole number|From|To|Length|Reading_1|Reading_2|Reading_3|Ave_Reading|UnitCode|Read_By|Comments", "magsusc", "Ave_Reading"],
    ["Hole number|From|To|Length|SampleID|Sample_Type|SG_Method|Weight_Dry_g|Weight_Wet_g|BulkDens_Calc|Lith1_GF_Code", "sg", "BulkDens_Calc"],
    ["HOLEID|PROJECTCODE|GEOLFROM|GEOLTO|MagSus1|MagSus_By|MagSus_Date", "magsusc", "MagSus1"],
    ["HOLEID|PROJECTCODE|GEOLFROM|GEOLTO|Min_Code1|Min_Host1|Min_pct1|Min_Code2", "mnlgy", "Min_Code1"],
    ["HOLEID|PROJECTCODE|GEOLFROM|GEOLTO|SG_Weight_Dry_g|SG_Weight_Wet_g|SG_D|SG_By", "sg", "SG_D"],
    ["Hole number|From|To|Length|MX Lithology.Lith1_GF_Code|Lithological_Log.Lith1_Min1|Lithological_Log.Lith1_Local_Comments", "litho", "MX Lithology.Lith1_GF_Code"],
  ];
  for (const [h, target, value] of cases) {
    assert.equal(guessTarget(H(h)), target, h);
    const m = guessMapping(target, H(h));
    assert.equal(m.value, value, h);
    assert.ok(m.from && m.to, `${h}: from ${m.from} to ${m.to}`);
  }
  // GEOLFROM / GEOLTO and SAMPFROM / SAMPTO map without the two-letter substring match
  assert.deepEqual(["from", "to"].map((k) => guessMapping("litho", H("HOLEID|GEOLFROM|GEOLTO|Lith_Code"))[k]), ["GEOLFROM", "GEOLTO"]);
  // collar header file: one-letter aliases no longer match inside words ("Hole tYpe", "Hole siZe"); actual depth wins
  const coll = guessMapping("collars", H("Project|Hole number|Hole type|Hole size|Target depth|Actual depth|Azi_Planned|Dip_Planned|coordinates.Northing|coordinates.Easting|coordinates.Elevation"));
  assert.deepEqual([coll.x, coll.y, coll.z, coll.length], ["coordinates.Easting", "coordinates.Northing", "coordinates.Elevation", "Actual depth"]);
  // assay files by their element columns; descriptive "Ag status" columns don't count
  assert.equal(looksLikeAssay(H("HOLEID|PROJECTCODE|SAMPLEID|SAMPFROM|SAMPTO|Ag_gpt_BESTEL|Al_pct_BESTEL|As_ppm_BESTEL|Au_gpt_BESTEL|Ba_ppm_BESTEL")), true);
  assert.equal(looksLikeAssay(H("SAMPLEID|HOLEID|SAMPFROM|SAMPTO|Ag_XRF_ppm|Cu_XRF_ppm|Fe_XRF_pct|Zn_XRF_ppm")), true);
  assert.equal(looksLikeAssay(H("Hole number|From|To|Ag status|Ag certificate|Au laboratory|Cu method|Zn date")), false);
  assert.equal(looksLikeAssay(H("HOLEID|GEOLFROM|GEOLTO|Alt_Assemblage|AltMin_AB_Int_D|AltMin_CA_Int_D|AltMin_KF_Int_D")), false);
});

// TASKS.csv #740 — one percentile rule (makeStretch's, #708): nearest position p*(n-1); non-finite values ignored
test("#740 percentile / percentileSorted", async () => {
  const { percentile, percentileSorted } = await import("../src/lib/arrayStats.js");
  const s = [0, 10, 20, 30, 40];
  assert.deepEqual([0, 0.25, 0.5, 0.9, 1].map((p) => percentileSorted(s, p)), [0, 10, 20, 40, 40]);
  assert.equal(percentile([30, NaN, 10, 0, 40, 20, Infinity], 0.5), 20);
  assert.ok(Number.isNaN(percentileSorted([], 0.5)));
  const { makeStretch } = await import("../src/lib/idw.js");
  const st = makeStretch(Array.from({ length: 101 }, (_, i) => i));
  assert.deepEqual([st.lo, st.hi], [2, 98]);
});
