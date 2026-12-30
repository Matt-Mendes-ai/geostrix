// TASKS.csv #6051 — boundaries and claims that state no CRS (.dxf, .ply, a .shp with no .prj, a GeoJSON or GeoPackage table with none), in a project with no CRS, went in with
// at most a message. The project's CRS is asked, once for the files picked together and before any is stored. The real panes over the real store; made-up lines.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until, panes, open, file, dxf, square, plySurvey, X, Y } from "./helpers/crsAsk.mjs";
import { buildShapefileZip } from "../src/lib/shapefile.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs";
import { statesCrs } from "../src/lib/boundaryImport.js";
import { reprojectXY } from "../src/lib/reproject.js";

const B = await panes("Geophysics"), pane = (p) => (s, C, h) => h(C.Geophysics, { embedded: true, forcePane: p });
const geojson = (ring) => JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "a" }, geometry: { type: "Polygon", coordinates: [ring] } }] });
const shp = async (ring, prj) => { const b = await buildShapefileZip({ name: "lines", geomType: "polygon", features: [{ geometry: ring, attributes: { name: "a" } }], ...(prj ? { epsg: prj } : {}) }); return new Uint8Array(b.buffer ? b : await b.arrayBuffer()); };
const FILES = { ".dxf": () => file("a.dxf", dxf(square())), ".ply": () => file("a.ply", plySurvey(square())), ".geojson in metres": () => file("a.geojson", geojson(square())), ".shp with no .prj": async () => file("a.zip", await shp(square())) };

for (const p of ["boundaries", "claims"]) for (const [kind, make] of Object.entries(FILES)) test(`${p}, ${kind}: asked once, before it is stored, with where the lines are`, async (t) => {
  const w = await open(t, B, pane(p), { answer: 32609 });
  await w.pick(/dxf/, [await make()], 700);
  assert.equal(w.asked.length, 1); assert.equal(w.asked[0].had.boundaries, 0, "nothing stored yet"); assert.equal(w.asked[0].what, "points");
  assert.deepEqual([w.asked[0].points[0], w.asked[0].points[2]].map((q) => [q.x, q.y]), [[X, Y], [X + 100, Y + 100]]); assert.match(w.asked[0].reason, /^a\./);
  assert.equal(w.had().boundaries, 1); assert.deepEqual([w.v.s.boundaries[0].polylines[0][0].x, w.v.s.project.epsg], [X, 32609]); assert.doesNotMatch(w.text(), /3156/);
});
for (const p of ["boundaries", "claims"]) test(`${p}: three files picked together, one question; put off, all three keep their numbers`, async (t) => {
  for (const answer of [32609, null]) {
    const w = await open(t, B, pane(p), { answer });
    await w.pick(/dxf/, [FILES[".dxf"](), file("b.ply", plySurvey(square(X + 900))), file("c.dxf", dxf(square(X + 500)))], 900);
    assert.equal(w.asked.length, 1); assert.equal(w.had().boundaries, 3); assert.equal(w.v.s.boundaries[1].polylines[0][0].x, X + 900);
  }
});
test("not asked: degrees, a project with a CRS, a local grid, a Source CRS chosen in the pane, a file that states its CRS", async (t) => {
  const none = async (o, f) => { const w = await open(t, B, pane("boundaries"), o); await w.pick(/dxf/, [f], 700); assert.equal(w.asked.length, 0); assert.equal(w.had().boundaries, 1); return w; };
  await none({}, file("d.dxf", dxf(square(-130, 56, 0.1))));
  await none({ setup: (s) => s.setEpsg(32609) }, FILES[".dxf"]());
  await none({ setup: (s) => s.setLocalGrid("Mine") }, FILES[".dxf"]());
  await none({}, file("u.zip", await shp(square(), 32610)));
  const w = await open(t, B, pane("boundaries")); (await until(() => w.v.root.findAll((n) => n.props?.setBoundarySource)[0], "the pane")).props.setBoundarySource("32610"); await wait(); await w.pick(/dxf/, [FILES[".dxf"]()], 500);
  assert.equal(w.asked.length, 0);
});
test("a GeoPackage table: the same question, before it is read into the project's CRS (its reader needs the app)", () => {
  assert.match(geophysicsSource(), /if \(layer\.geomType !== "point" && !statesCrs\(layer\)\) await askBatchCrs\(batch, file, \(\) => partsOf\(layer\.features\)\);\n\s+const r = await vectorToBoundaryPolylines\(layer, await shapeTarget\(batch, file, layer\)/);
  assert.deepEqual([{ epsg: null }, { epsg: 32609 }, { prjWkt: "LOCAL_CS[\"x\"]" }].map(statesCrs), [false, true, false]);
});
test("a second file that names another CRS goes into the one chosen for the first", async (t) => {
  const w = await open(t, B, pane("boundaries"), { answer: 32609 });
  await w.pick(/dxf/, [FILES[".dxf"](), file("u.zip", await shp(square(), 32610))], 900);
  const q = reprojectXY(X, Y, 32610, 32609), p = w.v.s.boundaries[1].polylines[0][0];
  assert.equal(w.asked.length, 1); assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1, `${p.x} ${p.y}`);
});
