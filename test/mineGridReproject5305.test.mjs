// TASKS.csv #5305 — Maps > A file's 'To' offers the mine grid: a CSV, zipped shapefile or GeoTIFF in a CRS written as a copy on the grid, through
// the tie's inverse. SYNTHETIC grid: rotated 30 degrees, scale 1.0004, tied to MGA zone 50, RL datum +1000.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { gridToCrsChoice, mineToProject, mineBearingToProject, projectToMine } from "../src/lib/mineGrid.js";
import { tableToMine, bearingColumns, layerBearingColumns } from "../src/lib/mineGridExport.js";
import { reprojectShapefileZip, reportShapefileText, reprojectGeoTiff, reportGeoTiffText, readGeoTiffInfo } from "../src/lib/fileReproject.js";
import { buildShapefileZip, parseShapefileZip, readZipEntries } from "../src/lib/shapefile.js";
import { writeGeoTiff } from "../src/lib/geotiffWrite.js";

const tie = tieFromOrigin({ lx: 10000, ly: 20000, wx: 413000, wy: 6251000, rotationDeg: 30, scale: 1.0004, epsg: 28350 });
const choice = gridToCrsChoice({ crsSet: false, localGrid: { name: "SYN" } }, tie); // a tied local grid
const mg = choice.mg, toMine = { mg, name: "SYN", rlOffset: 1000 };
const points = [[413000, 6251000], [413500.123, 6251777.456], [412100.5, 6249900.25]];
const rows = points.map(([e, n], i) => ({ id: `H${i}`, MGA_E: e, MGA_N: n, elevation: 250 + i, azimuth: [10, 200, 359][i], dip_dir: [45, "", 300][i], azimuth_mag: [1, 2, 3][i], strike_length: 40 }));
const headers = Object.keys(rows[0]);
const run = (from = 28350) => tableToMine(rows, { headers, xCol: "MGA_E", yCol: "MGA_N", zCol: "elevation", from, mg, rlOffset: 1000 });

test("bearing columns: numbers in -360..360 named as bearings, not lengths or text; magnetic ones named apart", () => {
  const b = bearingColumns(["azimuth", "DipDirection", "strike_length", "trend_class", "azimuth_mag", "azimuth_true", "depth", "plunge_dir", "az"], [{ azimuth: 10, DipDirection: 90, strike_length: 40, trend_class: "NE", azimuth_mag: 5, azimuth_true: 7, depth: 12, plunge_dir: 100, az: 400 }]);
  assert.deepEqual(b.grid, ["azimuth", "DipDirection", "plunge_dir"]);
  assert.deepEqual(b.true, ["azimuth_true"]);
  assert.deepEqual(b.magnetic, ["azimuth_mag"]);
});

test("a CSV round trip CRS -> mine grid -> CRS closes to a millimetre, with rotation, scale and the RL datum", () => {
  const out = run();
  assert.equal(out.bad, 0);
  assert.deepEqual(out.columns, ["MGA_E_mine", "MGA_N_mine", "elevation_mine", "azimuth_mine", "dip_dir_mine"]);
  assert.deepEqual(out.magnetic, ["azimuth_mag"]);
  assert.equal(out.rows[0].MGA_E_mine, 10000); assert.equal(out.rows[0].MGA_N_mine, 20000); // the tie's own origin
  const back = mineToProject(mg, 28350);
  out.rows.forEach((r, i) => {
    const [x, y] = back(r.MGA_E_mine, r.MGA_N_mine);
    assert.ok(Math.hypot(x - points[i][0], y - points[i][1]) < 0.001, `row ${i}: ${x} ${y}`);
    assert.equal(r.elevation_mine - 1000, rows[i].elevation, "the datum once");
    assert.equal(r.MGA_E, points[i][0], "the original kept");
    // a bearing back through the grid's own rotation is the one it came from
    const az = mineBearingToProject(mg, 28350, r.MGA_E_mine, r.MGA_N_mine, r.azimuth_mine);
    assert.ok(Math.abs(((az - rows[i].azimuth + 540) % 360) - 180) < 0.02, `azimuth ${i}: ${az}`);
  });
  assert.equal(out.rows[0].azimuth_mine, 40, "turned by the 30 degree rotation");
  assert.equal(out.rows[1].dip_dir_mine, "", "a blank stays blank");
  assert.equal(out.rows[2].azimuth_mine, 29, "359 wraps");
});

test("From in another CRS (WGS 84 lon / lat): placed on the same ground, bearings from true north turned by convergence too", () => {
  const ll = [{ lon: 115.9, lat: -33.9, az: 90 }];
  const out = tableToMine(ll, { headers: ["lon", "lat", "az"], xCol: "lon", yCol: "lat", from: 4326, mg, fromGeographic: true });
  assert.equal(out.bad, 0);
  const back = mineToProject(mg, 28350)(out.rows[0].lon_mine, out.rows[0].lat_mine);
  const fwd = projectToMine(mg, 4326)(115.9, -33.9);
  assert.ok(Math.hypot(out.rows[0].lon_mine - fwd[0], out.rows[0].lat_mine - fwd[1]) < 0.001);
  assert.ok(back.every(Number.isFinite));
  assert.ok(Math.abs(out.rows[0].az_mine - 120) < 1.2 && Math.abs(out.rows[0].az_mine - 120) > 0.3, `90 + 30 and the zone 50 convergence at 115.9E: ${out.rows[0].az_mine}`);
});

test("a blank or non-number coordinate is counted and left blank", () => {
  const out = tableToMine([{ x: "", y: 6251000 }, { x: "abc", y: 1 }, { x: 413000, y: 6251000 }], { headers: ["x", "y"], xCol: "x", yCol: "y", from: 28350, mg });
  assert.equal(out.bad, 2);
  assert.equal(out.rows[0].x_mine, "");
  assert.equal(out.rows[2].x_mine, 10000);
});

test("a zipped shapefile: points on the grid, Z raised by the datum, no .prj but a note; a Z-less one keeps its zeros", async () => {
  const zip = buildShapefileZip({ geomType: "point", baseName: "pts", features: [{ geometry: [[413000, 6251000, 250]], attributes: { azimuth: 12 } }, { geometry: [[413100, 6251000, 260]], attributes: { azimuth: 13 } }] });
  const { bytes, report } = await reprojectShapefileZip(zip, 28350, 28350, { toMine });
  const entries = await readZipEntries(bytes, /./);
  assert.ok(!Object.keys(entries).some((n) => /\.prj$/i.test(n)), "no .prj");
  const note = new TextDecoder().decode(entries["pts_READ_ME.txt"]);
  assert.match(note, /mine grid "SYN"[\s\S]*rotation 30\.0000[\s\S]*raised by 1000 m/);
  const back = await parseShapefileZip(bytes);
  const [a, b] = back.features.map((f) => f.geometry[0]);
  assert.ok(Math.hypot(a[0] - 10000, a[1] - 20000) < 0.001);
  assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 100 / 1.0004) < 0.001);
  assert.equal(a[2], 1250); assert.equal(b[2], 1260);
  assert.equal(back.features[0].attributes.AZIMUTH, 12, "the attribute table is as it was");
  assert.deepEqual(layerBearingColumns([{ features: back.features }]), ["AZIMUTH"]);
  assert.match(reportShapefileText(report, 28350, { toMine }), /on the mine grid "SYN", with no \.prj[\s\S]*raised by 1000 m/);

  const flat = buildShapefileZip({ geomType: "point", baseName: "flat", features: [{ geometry: [[413000, 6251000]], attributes: {} }] });
  const r2 = await reprojectShapefileZip(flat, 28350, 28350, { toMine });
  assert.equal(r2.report[0].zRaised, false);
  assert.equal((await parseShapefileZip(r2.bytes)).features[0].geometry[0][2] || 0, 0);
});

test("a polyline shapefile with Z: every vertex raised once, round trip to a millimetre", async () => {
  const zip = buildShapefileZip({ geomType: "polyline", baseName: "lines", features: [{ geometry: [[413000, 6251000, 100], [413200, 6251100, 120], [413300, 6251400, 90]], attributes: { id: 1 } }] });
  const { bytes } = await reprojectShapefileZip(zip, 28350, 28350, { toMine });
  const g = (await parseShapefileZip(bytes)).features[0].geometry;
  assert.deepEqual(g.map((p) => p[2]), [1100, 1120, 1090]);
  const back = mineToProject(mg, 28350);
  g.forEach((p, i) => { const [x, y] = back(p[0], p[1]); const want = [[413000, 6251000], [413200, 6251100], [413300, 6251400]][i]; assert.ok(Math.hypot(x - want[0], y - want[1]) < 0.001); });
});

test("a GeoTIFF: resampled onto the grid's north, nearest values, no CRS tags", async () => {
  const w = 20, h = 20, vals = new Float32Array(w * h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) vals[r * w + c] = c < 10 ? 1 : 2; // west half 1, east half 2
  const src = new Uint8Array(writeGeoTiff(vals, { width: w, height: h, ModelPixelScale: [20, 20, 0], ModelTiepoint: [0, 0, 0, 413000, 6251400, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: 28350, GDAL_NODATA: "-9999" }));
  const { bytes, report } = await reprojectGeoTiff(src, null, 28350, { toMine });
  assert.equal(report.resampling, "nearest");
  const out = await readGeoTiffInfo(bytes);
  assert.equal(out.epsg, null, "no CRS tags");
  const [x0, y0, x1, y1] = out.image.getBoundingBox();
  const data = (await out.image.readRasters())[0], nx = out.width, ny = out.height;
  const at = (mx, my) => data[Math.floor(((y1 - my) / (y1 - y0)) * ny) * nx + Math.floor(((mx - x0) / (x1 - x0)) * nx)];
  const T = projectToMine(mg, 28350);
  assert.equal(at(...T(413050, 6251200)), 1, "west stays west on the grid");
  assert.equal(at(...T(413350, 6251200)), 2);
  assert.equal(data[0], -9999, "a corner outside the turned square is nodata");
  assert.match(reportGeoTiffText(report, 28350), /in the mine grid "SYN"[\s\S]*add 1000 m/);
});

// Main's review: the message names the north each column was read from
test("columns read from the file's grid north and from true north are told apart; a lon / lat file has only true north", () => {
  const rows = [{ x: 413000, y: 6251000, azimuth: 90, true_azimuth: 90 }];
  const o = tableToMine(rows, { headers: ["x", "y", "azimuth", "true_azimuth"], xCol: "x", yCol: "y", from: 28350, mg });
  assert.deepEqual([o.turned, o.turnedTrue], [["azimuth"], ["true_azimuth"]]);
  const g = tableToMine([{ lon: 115.9, lat: -33.9, azimuth: 90, true_azimuth: 90 }], { headers: ["lon", "lat", "azimuth", "true_azimuth"], xCol: "lon", yCol: "lat", from: 4326, mg, fromGeographic: true });
  assert.deepEqual([g.turned, g.turnedTrue], [[], ["azimuth", "true_azimuth"]]);
});
