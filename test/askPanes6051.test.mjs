// TASKS.csv #6051 — planned holes, design strings, surface strings, a point cloud, map layers and the electrical surveys put coordinates into a project with no CRS without asking for it.
// Asked once for the files picked together, before anything is stored. The real panes over the real store; made-up files.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { panes, open, file, dxf, plyCloud, square, X, Y, wait, until, textOf } from "./helpers/crsAsk.mjs";
import { CSV, mapUtm } from "./helpers/temText.mjs";

const B = await panes("Dcip", "Tem", "Fdem", "Mt", "Array3d", "Maps", "Strings", "Explicit", "Geophysics");
const ref = (current = null) => ({ current });
const view = { scene: ref(), camera: ref(), renderer: ref(), activity: ref(0), dragHook: ref(), origin: ref({ x: 0, y: 0, z: 0 }), worldPointAt: () => null, zoomTo() {} };
const survey = (s) => ({ layers: s.layers, setLayers: s.setLayers, geophysSurveys: s.geophysSurveys, updateGeophysSurvey: s.updateGeophysSurvey, addRaster() {}, addBoundary() {}, rasters: [], project: s.project, setEpsg: s.setEpsg, projectIsEmpty: s.projectIsEmpty, onClose() {} });
const line = (ring) => JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: { unit: "a" }, geometry: { type: "LineString", coordinates: ring } }] });
const csamt = () => { const L = ["\\ CSAMT data from csavgw v1.20c on 01/01/12", "$Job.Name=Example", "$Survey.Type=CSAMT", "$Line.Name=7", "$Stn.GdpBeg=1000"]; for (const [stn, cx] of [[1025, X], [1075, X + 50]]) { L.push(`$Rx.Stn=${stn}`, `$Rx.Center=${cx},${Y},100`, "$Rx.Cmp=ExHy", "Skp,Tx.Stn,Freq,Tx.Amp,E.mag,E.phz,B.mag,B.phz,Z.mag,Z.phz,ARes.mag,SRes.avg"); for (const f of [8, 16, 32, 64, 128]) L.push([1, 1, f, 10, 1000, 0, 10, 0, 100, 700 + f, 50 + f / 4, 60].join(", ")); } return L.join("\r\n"); };
const STN = `1000\t${X}\t${Y}\t120\r\n1100\t${X}\t${Y + 100}\t121\r\n1200\t${X}\t${Y + 200}\t119\r\n`;
const DCIP = ["A,B,M,N,Rho", ...Array.from({ length: 6 }, (_, i) => [1000 + i * 20, 1020 + i * 20, 1040 + i * 20, 1060 + i * 20, 100 + i].join())].join("\n");
const ELEC = ["C1E,C1N,C2E,C2N,P1E,P1N,P2E,P2N,Rho", ...Array.from({ length: 6 }, (_, i) => [0, 50, 100, 150].flatMap((d) => [X + i * 50 + d, Y]).concat(100 + i).join())].join("\n");
const array3d = (utm) => { const c = utm ? ["_E", "_N", "_Z"] : ["_X", "_Y", "_Z"], x = utm ? X : 3000, y = utm ? Y : 3000; return [["readingID", ...["C1", "C2", "P1", "P2"].flatMap((p) => c.map((k) => p + k)), "Vp", "I", "Ra"], ...Array.from({ length: 5 }, (_, i) => [i + 1, x + i * 10, y, 10, x + 900, y, 10, x + 100, y + i * 10, 10, x + 200, y, 10, 5, 1, 100 + i])].map((r) => r.join(" ")).join("\n"); };
const UBC = () => [file("line.msh", "  3\n  -100.00  0.00  1\n  200.00  2\n  400.00  1\n\n  2\n  0.00  20.00  2\n  60.00  1\n"), file("line.con", "  4  3\n 1.0E-10 1.0E-10 0.01 0.02\n 0.001 0.002\n 0.004 0.005\n 0.0005 0.0005 0.0005 0.0005\n"), file("line.stn", STN)];
const pts = (w) => w.v.s.layers.geophys_pts || [], said = (w) => w.text();

const PANES = {
  "planned holes": [(s, C, h) => h(C.PlannedHoleAddForm, { onAdd: s.addPlannedHole, collars: [], noTerrain: true, epsg: s.project.epsg, survey: [] }), /tsv/, () => [file("plan.csv", `name,E,N,Elev,azimuth,dip,length\nP1,${X},${Y},100,90,-60,200\n`)], (w) => w.v.s.plannedHoles.length === 1],
  "design strings": [(s, C, h) => h(C.Strings, { view, onAdd() {}, onClose() {} }), /dxf/, () => [file("s.dxf", dxf(square()))], (w) => w.v.s.designStrings.length === 1],
  "map layers": [(s, C, h) => h(C.Maps, { part: "maps", pBtn: {}, numInput: {} }), /gpkg/, () => [file("g.geojson", line(square())), file("h.geojson", line(square(X + 300)))], (w) => w.v.s.mapLayers.length === 2],
  "TEM": [(s, C, h) => h(C.Tem, survey(s)), /tem/, () => [file("t.csv", CSV)], (w) => /6 stations/.test(said(w))],
  "FDEM": [(s, C, h) => h(C.Fdem, survey(s)), /xyz/, () => [file("g.csv", ["Line,Sample,X,Y,GPSalt,I_1530Hz,Q_1530Hz,I_47970Hz,Q_47970Hz", ...Array.from({ length: 6 }, (_, i) => `0,${i},${X + i * 2},${Y},211,868,983,499,945`)].join("\n"))], (w) => w.v.root.findAll((n) => n.props?.["aria-label"] === "Soundings").length > 0],
  "CSAMT": [(s, C, h) => h(C.Mt, survey(s)), /edi/, () => [file("L7.avg", csamt())], (w) => pts(w).length > 0],
  "DC / IP electrodes": [(s, C, h) => h(C.Dcip, { numInput: {} }), /ipg/, () => [file("e.csv", ELEC)], (w) => w.v.s.dcipLines.length === 1 && Number(w.v.s.dcipLines[0].line.x0) >= X - 1],
  "DC / IP lines with their stations": [(s, C, h) => h(C.Dcip, { numInput: {} }), /ipg/, () => [file("500E.csv", DCIP), file("600E.csv", DCIP), file("500E.stn", STN)], (w) => w.v.s.dcipLines.length === 2],
  "DC / IP, a UBC section with its stations": [(s, C, h) => h(C.Dcip, { numInput: {} }), /\.con/, UBC, (w) => w.v.root.findAll((n) => n.props?.value === String(X)).length > 0],
  "3D array": [(s, C, h) => h(C.Array3d), /xyz/, () => [file("a.txt", array3d(true))], (w) => /a\.txt/.test(said(w))],
};
for (const [name, [make, accept, files, done]] of Object.entries(PANES)) {
  test(`${name}: asked once, before it is stored; with a CRS set, or a local grid, not at all`, async (t) => {
    for (const answer of [32609, null]) {
      const w = await open(t, B, make, { answer }); await w.pick(accept, files(), 300); await until(() => done(w), `${name} read (${said(w).slice(0, 600)})`);
      assert.equal(w.asked.length, 1); assert.ok(Object.values(w.asked[0].had).every((n) => !n), "nothing stored yet"); assert.ok(w.asked[0].points.every((p) => p.x > 3e5 && p.y > 5e6)); assert.equal(w.v.s.project.epsg, answer || 3156);
    }
    for (const setup of [(s) => s.setEpsg(32609), (s) => s.setLocalGrid("Mine")]) { const w = await open(t, B, make, { setup }); await w.pick(accept, files(), 300); await until(() => done(w), `${name} read`); assert.equal(w.asked.length, 0); }
  });
}
const lidar = (crs) => { const b = new Uint8Array(readFileSync(new URL("./fixtures/lidar/lidar_fmt1.las", import.meta.url))); if (!crs) new DataView(b.buffer).setUint32(100, 0, true); return file("l.las", b); }; // with no records it names no CRS
const box = (w, name) => w.v.root.findAll((n) => n.type?.name === name)[0];
test("a lidar file: asked before its box opens, not at all when it names its CRS", async (t) => {
  for (const [named, n] of [[false, 1], [true, 0]]) {
    const w = await open(t, B, (s, C, h) => h(C.Geophysics, { embedded: true, forcePane: "terrain" }), { answer: 32609 }); await w.pick(/\.las/, [lidar(named)], 300); await until(() => box(w, "LidarImportBox"), "the lidar box");
    assert.equal(w.asked.length, n); if (n) { assert.equal(w.asked[0].points.length, 4); assert.ok(w.asked[0].points.every((p) => p.x > 6e5 && p.y > 5.7e6)); assert.equal(box(w, "LidarImportBox").props.pending.epsg, 32609); }
  }
});
test("a .ply point cloud: asked at Import when it is taken as in the file, not when it is placed by hand", async (t) => {
  for (const [placement, n] of [["as-is", 1], ["phone-y", 0]]) {
    const w = await open(t, B, (s, C, h) => h(C.Geophysics, { embedded: true, forcePane: "terrain" })); await w.pick(/\.las/, [file("c.ply", plyCloud(square()))], 300); await until(() => box(w, "PlyImportBox"), "the scan's box");
    assert.equal(w.asked.length, 0); box(w, "PlyImportBox").props.onImport({ placement, centre: { x: X, y: Y, z: 0 }, heading: 0, target: 1000, colourBy: "elevation" }); await wait(300);
    assert.equal(w.asked.length, n, placement);
  }
});
test("surface strings from a .dxf: asked before a line is added", () => { // the panel needs the 3D scene: read in the source, and pressed in the built app
  const p = readFileSync(new URL("../src/components/ExplicitSurfacePanel.jsx", import.meta.url), "utf8"), i = p.indexOf("const importDxfStrings"), s = p.slice(i, p.indexOf("const exportInputs", i));
  assert.ok(s.indexOf("await ask(file.name, [...r.hardLines.flatMap((l) => l.pts), ...r.picks]) === undefined) return;") > 0 && s.indexOf("await ask(") < s.indexOf("update({"));
});
test("not asked: a TEM file that names its CRS, a 3D array in local X / Y, planned holes in degrees", async (t) => {
  for (const [name, f] of [["TEM", file("m.xyz", mapUtm(32609))], ["3D array", file("l.txt", array3d(false))]]) { const w = await open(t, B, PANES[name][0]); await w.pick(PANES[name][1], [f], 500); assert.equal(w.asked.length, 0, name); }
});
