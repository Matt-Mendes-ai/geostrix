// TASKS.csv #6060 — in a project with no CRS, a .shp / GeoPackage boundary or claim, or a DC / IP station file, that names its CRS left the project without one, where the 3D View,
// TEM, rasters and KML take it. It becomes the project's and the message says so; when data already there would then lie far from the file, it is asked first. Made-up lines.
import test from "node:test";
import assert from "node:assert/strict";
import { until, panes, open, file, square, X, Y } from "./helpers/crsAsk.mjs";
import { buildShapefileZip } from "../src/lib/shapefile.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs";
import { takeFileCrs, FAR_DATA_M } from "../src/lib/geophysFileCrs.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { tieFromOrigin, fileToLocal } from "../src/lib/localGridTie.js";

const B = await panes("Geophysics", "Dcip"), pane = (p) => (s, C, h) => h(C.Geophysics, { embedded: true, forcePane: p }), dcip = (s, C, h) => h(C.Dcip, {});
const shp = async (ring, epsg) => { const b = await buildShapefileZip({ name: "lines", geomType: "polygon", features: [{ geometry: ring, attributes: { name: "a" } }], epsg }); return new Uint8Array(b.buffer ? b : await b.arrayBuffer()); };
const gj = (ring, crs) => file("k.geojson", JSON.stringify({ type: "FeatureCollection", ...(crs ? { crs: { type: "name", properties: { name: crs } } } : {}), features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }] }));
const zip = async (name, ring = square(), epsg = 32610) => file(name, await shp(ring, epsg));
const LINE = "a,b,m,n,rho\n0,25,50,75,120\n25,50,75,100,130\n50,75,100,125,140\n";
const gps = (x = X) => `H  SOFTWARE NAME & VERSION\nM  G WGS 84\n${[0, 50, 100, 150].map((s) => `W  L1 ${s}E 10U ${x + s} ${Y} 10.0 01-JAN-20 00:00:00`).join("\n")}\n`;
const UBC = () => [file("line.msh", "  3\n  -100.00  0.00  1\n  200.00  2\n  400.00  1\n\n  2\n  0.00  20.00  2\n  60.00  1\n"), file("line.con", "  4  3\n 1.0E-10 1.0E-10 0.01 0.02\n 0.001 0.002\n 0.004 0.005\n 0.0005 0.0005 0.0005 0.0005\n")];
const collar = (x, y) => (s) => s.addBoundary({ name: "there before", polylines: [[{ x, y }, { x: x + 50, y }]], closedFlags: [false], elevation: 0 });

for (const p of ["boundaries", "claims"]) test(`${p}: the CRS the .shp names becomes the project's, unasked, and the message says so`, async (t) => {
  const w = await open(t, B, pane(p));
  await w.pick(/dxf/, [await zip("a.zip"), await zip("b.zip", square(X + 900))], 900);
  assert.deepEqual([w.v.s.project.epsg, w.v.s.project.crsSet, w.asked.length, w.had().boundaries], [32610, true, 0, 2]);
  assert.equal(w.v.s.boundaries[0].polylines[0][0].x, X); assert.match(w.text(), /Project CRS set to WGS 84 \/ UTM zone 10N \(EPSG:32610\)\./); assert.doesNotMatch(w.text(), /no coordinate system yet/);
});
test("data already there would lie far off: the CRS window asks once, the file's CRS chosen, before anything is set or stored; later keeps the numbers and the project", async (t) => {
  for (const answer of [32610, null]) {
    const w = await open(t, B, pane("boundaries"), { answer, setup: collar(X, Y - 400000) });
    await w.pick(/dxf/, [await zip("a.zip"), await zip("b.zip", square(X + 900))], 900);
    assert.equal(w.asked.length, 1); const q = w.asked[0]; assert.match(q.reason, /EPSG:32610.*a\.zip lies 400 km from your data/); assert.deepEqual([q.suggested, q.had.boundaries, q.what], [32610, 1, "points"]); assert.equal(q.points[0].y, Y - 400000, "where the project's data would land");
    assert.deepEqual([w.had().boundaries, w.v.s.project.crsSet, w.v.s.boundaries[1].polylines[0][0].x], [3, !!answer, X]);
    if (!answer) assert.match(w.text(), /no coordinate system yet/);
  }
});
test("another CRS chosen in the window is the project's data's own: the files are converted into it; so are files that name different CRSs, into the first one's", async (t) => {
  const near = (p, q) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1, `${p.x} ${p.y}`), q = reprojectXY(X, Y, 32610, 32609);
  let w = await open(t, B, pane("boundaries"), { answer: 32609, setup: collar(X, Y - 400000) }); await w.pick(/dxf/, [await zip("a.zip")], 800);
  assert.deepEqual([w.asked.length, w.v.s.project.epsg], [1, 32609]); near(w.v.s.boundaries[1].polylines[0][0], q); assert.match(w.text(), /Project CRS set to WGS 84 \/ UTM zone 9N/);
  w = await open(t, B, pane("claims")); await w.pick(/dxf/, [await zip("a.zip", square(), 32609), await zip("b.zip")], 900);
  assert.deepEqual([w.asked.length, w.v.s.project.epsg], [0, 32609]); near(w.v.s.boundaries[1].polylines[0][0], q);
  w = await open(t, B, dcip, { answer: 32609, setup: collar(X, Y - 400000) }); await w.pick(/\.con/, [...UBC(), file("stations.txt", gps())], 700);
  const v = w.v.root.findAll((n) => n.type === "input").map((n) => Number(n.props.value)); assert.ok(v.some((x) => Math.abs(x - q.x) < 1), "the section's stations too");
});
test("#6061 a UBC section's station file in another zone goes into the project's CRS, as an ordinary line's, and the section says so; a file that names none is as before", async (t) => {
  const q = reprojectXY(X, Y, 32610, 32609), xs = (w) => w.v.root.findAll((n) => n.type === "input").map((n) => Number(n.props.value));
  let w = await open(t, B, dcip, { setup: (s) => s.setEpsg(32609) }); await w.pick(/\.con/, [...UBC(), file("stations.txt", gps())], 700);
  assert.ok(xs(w).some((x) => Math.abs(x - q.x) < 1), "converted"); assert.ok(!xs(w).includes(X)); assert.match(w.text(), /Placed from 4 stations .*reprojected EPSG:32610 → EPSG:32609/); assert.doesNotMatch(w.text(), /taken as the project's CRS/);
  assert.equal(w.v.s.project.epsg, 32609);
  w = await open(t, B, dcip, { setup: (s) => s.setEpsg(32610) }); await w.pick(/\.con/, [...UBC(), file("stations.txt", gps())], 700);
  assert.ok(xs(w).includes(X)); assert.match(w.text(), /Placed from 4 stations .*taken as the project's CRS/);
  w = await open(t, B, dcip, { setup: (s) => s.setEpsg(32609) }); await w.pick(/\.con/, [...UBC(), file("l.csv", `line,station,x,y\nL1,0,${X},${Y}\nL1,150,${X + 150},${Y}\n`)], 700);
  assert.ok(xs(w).includes(X)); assert.match(w.text(), /taken as the project's CRS/);
});
test("#6061 on a mine grid: a UBC section's stations go through its tie; with no tie they are kept, and either is said", async (t) => {
  const tie = tieFromOrigin({ lx: 10000, ly: 20000, wx: X - 500, wy: Y - 500, rotationDeg: 15, scale: 1, epsg: 32610 }), at = fileToLocal(tie, X, Y, 32610), xs = (w) => w.v.root.findAll((n) => n.type === "input").map((n) => Number(n.props.value));
  let w = await open(t, B, dcip, { setup: (s) => s.setLocalGridTie(tie) }); await w.pick(/\.con/, [...UBC(), file("stations.txt", gps())], 700);
  assert.ok(xs(w).some((x) => Math.abs(x - at.x) < 1) && xs(w).some((x) => Math.abs(x - at.y) < 1), "on the grid"); assert.match(w.text(), /Placed from 4 stations .*EPSG:32610/); assert.doesNotMatch(w.text(), /taken as the project's CRS/);
  assert.deepEqual([w.asked.length, w.v.s.project.crsSet], [0, false]);
  w = await open(t, B, dcip, { setup: (s) => s.setLocalGrid("Mine") }); await w.pick(/\.con/, [...UBC(), file("stations.txt", gps())], 700);
  assert.ok(xs(w).includes(X)); assert.doesNotMatch(w.text(), /taken as the project's CRS/);
});
test("near data, a project with a CRS and a local grid: never asked; a CRS already set stays", async (t) => {
  const run = async (setup, epsg) => { const w = await open(t, B, pane("boundaries"), { setup }); await w.pick(/dxf/, [await zip("a.zip")], 700); assert.equal(w.asked.length, 0); if (epsg) assert.equal(w.v.s.project.epsg, epsg); return w; };
  await run(collar(X + 9000, Y), 32610);
  const w = await run((s) => s.setEpsg(32609), 32609), q = reprojectXY(X, Y, 32610, 32609); assert.ok(Math.abs(w.v.s.boundaries[0].polylines[0][0].x - q.x) < 1);
  const g = await run((s) => s.setLocalGrid("Mine")); assert.notEqual(g.v.s.project.epsg, 32610);
});
test("a Source CRS chosen in the pane stands for the file's own: the project keeps none", async (t) => {
  const w = await open(t, B, pane("boundaries")); (await until(() => w.v.root.findAll((n) => n.props?.setBoundarySource)[0], "the pane")).props.setBoundarySource("32611"); await new Promise((r) => setTimeout(r, 60));
  await w.pick(/dxf/, [await zip("a.zip")], 700); assert.equal(w.v.s.project.crsSet, false); assert.equal(w.had().boundaries, 1);
});
test("KML and GeoJSON are as before (no question, the CRS of their place); a GeoPackage table goes through the check", async (t) => {
  const w = await open(t, B, pane("boundaries"), { setup: collar(X, Y - 400000) }); await w.pick(/dxf/, [gj(square(), "EPSG:32610")], 700);
  assert.deepEqual([w.asked.length, w.v.s.project.epsg, w.v.s.project.crsSet], [0, 32610, true]); assert.doesNotMatch(w.text(), /Project CRS set to/);
  const g = geophysicsSource();
  assert.equal((g.match(/data: everything/g) || []).length, 1);
  assert.match(g, /const shapeTarget = \(batch, file, parsed\) => boundaryTarget\(\{[^\n]*data: everything, gone: batch\.gone \}\)/); assert.match(g, /vectorToBoundaryPolylines\(layer, await shapeTarget\(batch, file, layer\), \{/);
});

test("DC / IP: a station file that names its CRS gives it to the project, for one line and for files picked together", async (t) => {
  let w = await open(t, B, dcip);
  await w.pick(/\.ip/, [file("L1.csv", LINE), file("stations.txt", gps())], 900);
  assert.deepEqual([w.v.s.project.crsSet, w.v.s.project.epsg, w.asked.length], [true, 32610, 0]); assert.match(w.text(), /Project CRS set to/);
  w = await open(t, B, dcip); await w.pick(/\.ip/, [file("L1.csv", LINE)], 500); await w.pick(/^\.txt,\.csv,\.dat,\.gpx/, [file("stations.txt", gps())], 500);
  assert.deepEqual([w.v.s.project.epsg, w.v.s.project.crsSet, w.asked.length], [32610, true, 0]); assert.match(w.text(), /4 stations.*Project CRS set to WGS 84/);
  w = await open(t, B, dcip); await w.pick(/\.con/, [...UBC(), file("stations.txt", gps())], 600);
  assert.deepEqual([w.v.s.project.epsg, w.v.s.project.crsSet, w.asked.length], [32610, true, 0]); assert.match(w.text(), /Project CRS set to/);
  w = await open(t, B, dcip, { setup: collar(X, Y - 400000) });
  await w.pick(/\.ip/, [file("L1.csv", LINE), file("stations.txt", gps())], 900);
  assert.equal(w.asked.length, 1); assert.equal(w.v.s.project.crsSet, false); assert.equal(w.had().dcipLines, 1);
});

test("the check by itself: every kind of data counts, a stray 0, 0 collar does not hide the distance, degrees are measured in the CRS taken", async (t) => {
  const said = []; let reply = 32610; const on = (e) => { said.push(e.detail); e.detail.resolve(reply); }; window.addEventListener("geostrix-request-project-crs", on); t.after(() => window.removeEventListener("geostrix-request-project-crs", on));
  const project = { epsg: 3156, crsSet: false }, points = [{ x: X, y: Y }, { x: X + 100, y: Y + 100 }], ask = (data, more = {}) => { said.length = 0; return takeFileCrs({ project, src: 32610, points, fileName: "a", data: () => data, ...more }); };
  const far = Y - 300000, box = [X, far, X + 10, far + 10], at = { x: X, y: far };
  for (const [k, d] of Object.entries({ collars: { collars: [at, { x: 0, y: 0 }] }, samples: { surfaceSamples: [at] }, planned: { plannedHoles: [at] }, rasters: { rasters: [{ bbox: box }] }, terrain: { terrain: { bbox: box } }, maps: { mapLayers: [{ bbox: box }] }, points: { layers: { geophys_pts: [at] } }, blocks: { voxelModels: [{ cells: [at] }] }, line: { dcipLines: [{ line: { x0: String(X), y0: String(far), x1: String(X + 50), y1: String(far) } }] } })) {
    assert.equal(await ask(d), 32610, k); assert.equal(said.length, 1, k); }
  for (const d of [{}, { collars: [{ x: X, y: Y - FAR_DATA_M + 1000 }] }, { collars: [{ holeId: "a" }] }, { mapLayers: [{ bbox: [-123.1, 54, -122.9, 54.2], sourceEpsg: 4326 }] }, { collars: [at], rasters: [{ bbox: [X, Y, X + 1, Y + 1] }] }]) { assert.equal(await ask(d), 32610); assert.equal(said.length, 0); }
  const deg = [{ x: -123, y: 54 }, { x: -122.99, y: 54.01 }], m = reprojectXY(-123, 54, 4326, 32610); said.length = 0;
  const c = await takeFileCrs({ project, src: 4326, points: deg, fileName: "k", data: () => ({ collars: [m] }) }); assert.ok(c && c !== 4326); assert.equal(said.length, 0, "near, once in metres");
  reply = undefined; assert.equal(await takeFileCrs({ project, src: 32610, points, fileName: "a", data: () => ({ collars: [at] }) }), undefined, "another project is shown: nothing is done");
  assert.equal(await ask({ collars: [at] }, { project: { epsg: 32609, crsSet: true } }), null); assert.equal(said.length, 0);
});
