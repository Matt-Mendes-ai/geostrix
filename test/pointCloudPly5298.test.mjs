// TASKS.csv #5298 (a user's request) — point clouds from phone scanning apps: PLY (ASCII and binary little-endian, points with optional colour) read
// through the lidar path's worker and budget, placed from the scan's local frame (Y or Z up, a centre, a heading to true north) into the project, and a
// plane measured on an outcrop face by clicking 3+ points (least squares: dip / dip direction, the residual, the count), saved as an outcrop structure.
// Synthetic files and points only.
import { moved } from "./helpers/panelSource.mjs";
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { isPly, parsePlyHeader, inspectPly, readPly, placeCloud, cloudSize, PLY_SAMPLE_RECORDS } from "../src/lib/ply.js";
import { measurePlane, planeStructureRow } from "../src/lib/cloudPlane.js";
import fs from "node:fs";
import { parsePLYBoundary } from "../src/lib/geosoft.js";

const enc = new TextEncoder();
const src = (u8) => ({ size: u8.length, read: async (a, b) => u8.slice(a, Math.min(b, u8.length)) });
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

// binary little-endian records: props [[type, name]], rows [[values]]
const SIZE = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };
function records(props, rows, little = true) {
  const stride = props.reduce((s, [t]) => s + SIZE[t], 0), u = new Uint8Array(stride * rows.length), dv = new DataView(u.buffer);
  rows.forEach((r, i) => {
    let o = i * stride;
    props.forEach(([t], k) => {
      const v = r[k];
      if (t === "double" || t === "float64") dv.setFloat64(o, v, little); else if (t === "float" || t === "float32") dv.setFloat32(o, v, little);
      else if (t === "uchar" || t === "uint8") dv.setUint8(o, v); else if (t === "char" || t === "int8") dv.setInt8(o, v);
      else if (t === "ushort" || t === "uint16") dv.setUint16(o, v, little); else if (t === "short" || t === "int16") dv.setInt16(o, v, little);
      else if (t === "uint" || t === "uint32") dv.setUint32(o, v, little); else dv.setInt32(o, v, little);
      o += SIZE[t];
    });
  });
  return u;
}
const header = (format, elements, comments = []) => enc.encode(["ply", `format ${format} 1.0`, ...comments.map((c) => `comment ${c}`), ...elements.flatMap(([name, n, props]) => [`element ${name} ${n}`, ...props.map(([t, p]) => (t.startsWith("list") ? `property ${t} ${p}` : `property ${t} ${p}`))]), "end_header", ""].join("\n"));

test("#5298 an ASCII PLY: the points and their colours, comments and the faces after the vertices left out", async () => {
  const props = [["float", "x"], ["float", "y"], ["float", "z"], ["uchar", "red"], ["uchar", "green"], ["uchar", "blue"]];
  const body = enc.encode(["1.5 2 3 255 0 0", "4 5.25 6 0 128 255", "-7 8 -9.5 10 20 30", "3 0 1 2", ""].join("\n"));
  const bytes = cat(header("ascii", [["vertex", 3, props], ["face", 1, [["list uchar int", "vertex_indices"]]]], ["made by a scanning app"]), body);
  assert.ok(isPly(bytes));
  const h = parsePlyHeader(bytes);
  assert.equal(h.format, "ascii"); assert.equal(h.vertexCount, 3); assert.equal(h.hasColour, true);
  const info = await inspectPly(src(bytes));
  const r = await readPly(src(bytes), info, { target: 1000 });
  assert.equal(r.cloud.n, 3); assert.equal(r.seen, 3); assert.equal(r.keepEvery, 1);
  assert.deepEqual([...r.cloud.x], [1.5, 4, -7]); assert.deepEqual([...r.cloud.y], [2, 5.25, 8]); assert.deepEqual([...r.cloud.z], [3, 6, -9.5]);
  assert.deepEqual([...r.cloud.rgb], [0xff0000, 0x0080ff, 0x0a141e]);
  assert.deepEqual(r.box, { min: [-7, 2, -9.5], max: [4, 8, 6] });
});

test("#5298 a binary little-endian PLY: doubles, a property it does not use, a fixed-size element before the vertices; no colour -> rgb null", async () => {
  const cam = [["float", "view_px"], ["float", "view_py"]];
  const props = [["double", "x"], ["double", "y"], ["double", "z"], ["float", "nx"], ["int", "label"]];
  const rows = [[612345.125, 6201234.5, 812.25, 0.5, 7], [612346.5, 6201230.75, 811, -0.5, 8]];
  const bytes = cat(header("binary_little_endian", [["camera", 1, cam], ["vertex", 2, props]]), records(cam, [[1, 2]]), records(props, rows));
  const info = await inspectPly(src(bytes));
  assert.equal(info.header.hasColour, false);
  const r = await readPly(src(bytes), info, { target: 1000 });
  assert.equal(r.cloud.n, 2); assert.equal(r.cloud.rgb, null);
  assert.deepEqual([...r.cloud.x], [612345.125, 612346.5]); assert.deepEqual([...r.cloud.y], [6201234.5, 6201230.75]); assert.deepEqual([...r.cloud.z], [812.25, 811]);
});

test("#5298 colours given as floats 0-1 or ushorts are read as 0-255", async () => {
  const props = [["float", "x"], ["float", "y"], ["float", "z"], ["float", "r"], ["float", "g"], ["float", "b"]];
  const a = await readPly(src(cat(header("binary_little_endian", [["vertex", 1, props]]), records(props, [[0, 0, 0, 1, 0.5, 0]]))), null, { target: 10 });
  assert.equal(a.cloud.rgb[0], (255 << 16) | (128 << 8) | 0);
  const p2 = [["float", "x"], ["float", "y"], ["float", "z"], ["ushort", "red"], ["ushort", "green"], ["ushort", "blue"]];
  const b = await readPly(src(cat(header("binary_little_endian", [["vertex", 1, p2]]), records(p2, [[0, 0, 0, 65535, 0, 32896]]))), null, { target: 10 });
  assert.equal(b.cloud.rgb[0], (255 << 16) | 128);
});

test("#5298 what a PLY reader refuses, and says why: big-endian, no x / y / z, a vertex with a list property, not a PLY", () => {
  const xyz = [["float", "x"], ["float", "y"], ["float", "z"]];
  assert.throws(() => parsePlyHeader(header("binary_big_endian", [["vertex", 1, xyz]])), /big-endian/i);
  assert.throws(() => parsePlyHeader(header("ascii", [["vertex", 1, [["float", "x"], ["float", "y"]]]])), /x, y and z/);
  assert.throws(() => parsePlyHeader(header("ascii", [["vertex", 1, [...xyz, ["list uchar int", "n"]]]])), /list/i);
  assert.throws(() => parsePlyHeader(enc.encode("solid stl\n")), /not a PLY/i);
  assert.equal(isPly(enc.encode("solid x")), false);
});

test("#5298 the point budget: 1 point in keepEvery read, at most the target, and the box over every point read (not only those kept)", async () => {
  const props = [["float", "x"], ["float", "y"], ["float", "z"]];
  const rows = Array.from({ length: 10000 }, (_, i) => [i * 0.01, (i % 100) * 0.1, Math.sin(i) * 2]);
  const bytes = cat(header("binary_little_endian", [["vertex", rows.length, props]]), records(props, rows));
  const info = await inspectPly(src(bytes));
  const r = await readPly(src(bytes), info, { target: 1000 });
  assert.equal(r.keepEvery, 10); assert.equal(r.cloud.n, 1000); assert.equal(r.seen, 10000);
  assert.ok(Math.abs(r.box.max[0] - 99.99) < 1e-3, "the last point counts in the box though it is not kept");
  // the box from the inspection's sample (no full read), for the size shown before the import: the first and last records are in it
  assert.ok(info.sampled <= PLY_SAMPLE_RECORDS + 2 && info.sampled > 100);
  assert.ok(Math.abs(info.sampleBox.max[0] - 99.99) < 1e-3 && info.sampleBox.min[0] === 0);
  // an ASCII file: the same budget
  const asc = cat(header("ascii", [["vertex", 5000, props]]), enc.encode(rows.slice(0, 5000).map((r) => r.join(" ")).join("\n") + "\n"));
  const ra = await readPly(src(asc), await inspectPly(src(asc)), { target: 1000 });
  assert.equal(ra.keepEvery, 5); assert.equal(ra.cloud.n, 1000); assert.equal(ra.seen, 5000);
});

test("#5298 placement: a phone scan (Y up, north along -Z) or a Z-up one, turned by its heading and centred on a point; 'as in the file' leaves it", () => {
  // three points of a scan in its own frame: 10 m east, 5 m up, 20 m north (-Z in a Y-up frame)
  const yUp = { n: 2, x: Float64Array.from([0, 10]), y: Float64Array.from([0, 5]), z: Float64Array.from([0, -20]) };
  const box0 = { min: [0, 0, -20], max: [10, 5, 0] };
  assert.deepEqual(cloudSize(box0, "phone-y"), [10, 20, 5], "east x north x up");
  const a = placeCloud(yUp, box0, { placement: "phone-y", centre: { x: 1000, y: 5000, z: 300 }, headingDeg: 0 });
  // the box centre (5 E, 10 N, 2.5 up) goes to the centre point
  assert.deepEqual([a.x[1], a.y[1], a.z[1]], [1005, 5010, 302.5]);
  assert.deepEqual([a.x[0], a.y[0], a.z[0]], [995, 4990, 297.5]);
  // heading 90: the scan's north axis points east
  const b = placeCloud(yUp, box0, { placement: "phone-y", centre: { x: 0, y: 0, z: 0 }, headingDeg: 90 });
  assert.ok(Math.abs(b.x[1] - 10) < 1e-9 && Math.abs(b.y[1] - -5) < 1e-9, `got ${b.x[1]}, ${b.y[1]}`);
  const zUp = { n: 1, x: Float64Array.from([10]), y: Float64Array.from([20]), z: Float64Array.from([5]) };
  const c = placeCloud(zUp, { min: [0, 0, 0], max: [10, 20, 5] }, { placement: "phone-z", centre: { x: 100, y: 200, z: 50 }, headingDeg: 0 });
  assert.deepEqual([c.x[0], c.y[0], c.z[0]], [105, 210, 52.5]);
  const d = placeCloud(zUp, { min: [0, 0, 0], max: [10, 20, 5] }, { placement: "as-is", centre: { x: 1, y: 2, z: 3 }, headingDeg: 45, unitFactor: 1 });
  assert.deepEqual([d.x[0], d.y[0], d.z[0]], [10, 20, 5]);
  // a project in feet: metres scaled into its unit (0.3048 m a foot)
  const e = placeCloud(zUp, { min: [0, 0, 0], max: [10, 20, 5] }, { placement: "as-is", unitFactor: 1 / 0.3048 });
  assert.ok(Math.abs(e.x[0] - 32.8084) < 1e-3);
});

// points on a plane of dip 35 toward 120, over a 6 x 4 m face, with up to 2 cm of noise across it
function face(dip, dipDir, n = 40, noise = 0.02, at = { x: 1000, y: 5000, z: 300 }) {
  const r = (d) => (d * Math.PI) / 180, nrm = [Math.sin(r(dip)) * Math.sin(r(dipDir)), Math.sin(r(dip)) * Math.cos(r(dipDir)), Math.cos(r(dip))];
  const strike = [Math.sin(r(dipDir - 90)), Math.cos(r(dipDir - 90)), 0], down = [nrm[1] * strike[2] - nrm[2] * strike[1], nrm[2] * strike[0] - nrm[0] * strike[2], nrm[0] * strike[1] - nrm[1] * strike[0]];
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return Array.from({ length: n }, () => { const u = rnd() * 3, v = rnd() * 2, w = rnd() * noise; return { x: at.x + u * strike[0] + v * down[0] + w * nrm[0], y: at.y + u * strike[1] + v * down[1] + w * nrm[1], z: at.z + u * strike[2] + v * down[2] + w * nrm[2] }; });
}

test("#5298 a plane measured from clicked points: dip and dip direction to half a degree, the residual and the count; points on a line are refused", () => {
  const m = measurePlane(face(35, 120));
  assert.equal(m.ok, true); assert.equal(m.n, 40);
  assert.ok(Math.abs(m.dip - 35) < 0.5 && Math.abs(m.dipDir - 120) < 0.5, `${m.dip} / ${m.dipDir}`);
  assert.ok(m.rms > 0 && m.rms < 0.02);
  assert.ok(Math.abs(m.strike - 30) < 0.5);
  const three = measurePlane(face(60, 300, 3, 0));
  assert.equal(three.ok, true); assert.ok(Math.abs(three.dip - 60) < 1e-6 && Math.abs(three.dipDir - 300) < 1e-6);
  assert.equal(measurePlane([{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }, { x: 2, y: 2, z: 2 }]).ok, false);
  assert.equal(measurePlane([{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }]).ok, false);
});

test("#5298 the saved outcrop structure: at the points' centroid, source 'point cloud', and its comment says when the heading was left at 0", () => {
  const m = measurePlane(face(35, 120));
  const row = planeStructureRow(m, { file: "scan.ply", headingDeg: 0, placement: "phone-y" });
  assert.equal(row.source, "point cloud"); assert.equal(row.type, "plane");
  assert.ok(Math.abs(row.x - m.centroid.x) < 1e-9 && Math.abs(row.z - m.centroid.z) < 1e-9);
  assert.equal(row.dip, Math.round(m.dip * 10) / 10); assert.equal(row.dipDir, Math.round(m.dipDir * 10) / 10);
  assert.match(row.comment, /40 points/); assert.match(row.comment, /RMS \d/); assert.match(row.comment, /scan\.ply/);
  assert.match(row.comment, /heading left at 0/i);
  assert.doesNotMatch(planeStructureRow(m, { file: "scan.ply", headingDeg: 12, placement: "phone-y" }).comment, /heading left/i);
  assert.doesNotMatch(planeStructureRow(m, { file: "geo.ply", headingDeg: 0, placement: "as-is" }).comment, /heading left/i, "a cloud in project coordinates has no heading to set");
});

test("#5298 the planes of a cloud go in one outcrop set per file: a new set sized to the clicked patch and drawn where measured, then rows added to it", async () => {
  const { planeSetChange } = await import("../src/lib/cloudPlane.js");
  const m = measurePlane(face(35, 120));
  assert.ok(m.radius > 1 && m.radius < 4, `radius ${m.radius}`);
  const row = planeStructureRow(m, { file: "scan.ply", headingDeg: 10, placement: "phone-y" });
  const first = planeSetChange([], row, { file: "scan.ply", radius: m.radius });
  assert.equal(first.add.name, "Point cloud planes (scan.ply)"); assert.equal(first.add.snapToTerrain, false); assert.deepEqual(first.add.rows, [row]);
  assert.equal(first.add.size, Math.round(2 * m.radius * 10) / 10);
  const sets = [{ id: "s1", name: "Point cloud planes (scan.ply)", source: "point cloud", rows: [row] }, { id: "s2", name: "Bedding", rows: [] }];
  const next = planeSetChange(sets, row, { file: "scan.ply", radius: 1 });
  assert.equal(next.id, "s1"); assert.equal(next.patch.rows.length, 2);
  assert.ok(planeSetChange(sets, row, { file: "other.ply" }).add, "another cloud: its own set");
});

test("#5298 a read cloud into point-survey rows: placed, the elevation as the value, the colour kept only 'as scanned'", async () => {
  const { plyToRows } = await import("../src/lib/lidarImport.js");
  const res = { cloud: { n: 2, x: Float64Array.from([0, 10]), y: Float64Array.from([0, 5]), z: Float64Array.from([0, -20]), rgb: Uint32Array.from([0xff0000, 0x00ff00]) }, box: { min: [0, 0, -20], max: [10, 5, 0] } };
  const rows = await plyToRows(res, { placement: "phone-y", centre: { x: 1000, y: 5000, z: 300 }, colourBy: "rgb", src: "scan.ply" });
  assert.deepEqual(rows[1], { x: 1005, y: 5010, z: 302.5, value: 302.5, rgb: 0x00ff00, _src: "scan.ply" });
  const plain = await plyToRows(res, { placement: "phone-y", centre: { x: 0, y: 0, z: 0 }, colourBy: "elevation", src: "scan.ply" });
  assert.equal(plain[0].rgb, undefined);
});

// ---- the wiring (source pins: these files need a DOM / three.js to run)
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("#5298 a PLY goes through the lidar worker and the Maps > Terrain point-cloud import; a Geosoft boundary .ply still goes to the boundary import", () => {
  const w = read("src/lib/lidar.worker.js");
  assert.match(w, /opts\?\.kind === "ply"/); assert.match(w, /readPly\(src, await inspectPly\(src\)/);
  const li = read("src/lib/lidarImport.js");
  assert.match(li, /head\[0\] === 0x70 && head\[1\] === 0x6c && head\[2\] === 0x79/, "a PLY is told by its signature");
  const g = (read("src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule"));
  assert.match(g, /accept="\.las,\.laz,\.ply"/);
  assert.match(g, /info\.kind === "PLY"/); assert.match(g, /<PlyImportBox /);
  assert.match(g, /readLidarAsync\(file, \{ kind: "ply", target \}/);
  assert.match(g, /updateGeophysSurvey\(file\.name, \{ method: "lidar", units: "m", colour: colourBy === "rgb" \? "rgb" : null, cloud: \{ placement, headingDeg \} \}\)/);
  assert.match(g, /startsWith\("ply"\) \? clouds : plys/, "a dropped .ply: by its first line");
  assert.match(read("src/modules/viewer/importPipelineImpl.js"), /\.\(la\[sz\]\|ply\)\$/);
  assert.throws(() => parsePLYBoundary("ply\nformat ascii 1.0\nend_header\n"), /point cloud/);
});

test("#5298 the scan's own colours: a point that carries rgb (imported 'as scanned') is drawn in it, with no survey flag in startup code", () => {
  const s = read("src/lib/viewer/geophysPts.js");
  assert.match(s, /const q = row\.rgb >= 0 \? \[row\.rgb >> 16, \(row\.rgb >> 8\) & 255, row\.rgb & 255\] : resolve\(v\);/);
});

test("#5298 Measure's Plane: the open card puts the cloud snap and its markers on the 3D view (lazily: startup has one hook), saves into the outcrop sets; started from the cloud's menus and Find", () => {
  const v = viewerWithSidebar();
  assert.match(v, /measureTool\.fix\?\.\(group, cameraRef, camState, mountRef\)/);
  assert.match(read("src/lib/viewer/measureSnap.js"), /const t = measureTool\.snap\?\.\(hits\); if \(t\) return t;/);
  assert.match(v, /useModuleAction\(\["measure-plane"\], \(\) => toggleMeasureOnOff\(true\)\);/);
  assert.doesNotMatch(v, /cloudPointOf|planeMarkers/, "the plane tool's own code stays out of startup");
  assert.match(v, /viewCentre\.at = \(\) => \{ const t = camState\.current\?\.target, o = originRef\.current; return t && \{ x: t\.x \+ o\.x, y: o\.y - t\.z, z: t\.y \+ o\.z \}; \};/);
  assert.match((read("src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule")), /centre: viewCentre\.at\?\.\(\) \|\| plyCentre\(viewerUiState\?\.camera\?\.target, collars, terrain\)/, "the live view's centre first");
  assert.match(v, /setMeasureMode\(plane === true \? "plane" : "distance"\)/);
  assert.equal((v.match(/planeItem\(set(Layer)?ContextMenu\)/g) || []).length, 2, "the right-click on a cloud and the point-survey row's menu");
  const m = read("src/components/MeasureResults.jsx");
  assert.match(m, /Object\.assign\(measureTool, \{ snap: cloudPointOf, fix: planeMarkers \}\)/); assert.match(m, /delete measureTool\.snap; delete measureTool\.fix;/);
  assert.match(m, /onSwitchMode\("plane"\)/); assert.match(m, /planeSetChange\(surfaceStructures, row/);
  assert.match(m, /if \(ch\.add\) addSurfaceStructureSet\(ch\.add\); else updateSurfaceStructureSet\(ch\.id, ch\.patch\)/);
  assert.match(read("src/modules/viewer/ViewerParts.jsx"), /onPts=\{setMeasurePts\}/);
});

test("#5298 a click on a cloud's point lands on the point; elsewhere no snap", async () => {
  const { cloudPointOf } = await import("../src/lib/viewer/planeTool.js");
  const batch = { userData: { geophysSurvey: "scan.ply" } };
  const hit = { object: { batch, visible: true, parent: null, userData: { row: { x: 10, y: 20, z: 5, _src: "scan.ply" } } }, point: { x: 0, y: 0, z: 0 } };
  assert.deepEqual(cloudPointOf([hit]), { x: 10, y: 20, z: 5, cloud: "scan.ply" });
  assert.equal(cloudPointOf([{ object: { visible: true, parent: null, userData: {} } }]), null);
  assert.equal(cloudPointOf([]), null);
});

test("#5298 Find lists 'Measure a plane' and finds it by dip / strike words; running it asks StrixViewer to start the plane", async () => {
  const { allCommands, rank } = await import("../src/lib/startChecklistFind.js");
  const c = allCommands().find((x) => x.name === "Measure a plane");
  assert.deepEqual([c.kind, c.tab, c.action], ["action", "viewer", "measure-plane"]);
  for (const q of ["dip", "strike", "plane", "point cloud"]) assert.ok(rank(q, allCommands()).slice(0, 8).some((x) => x.name === "Measure a plane"), q);
  assert.match(read("src/lib/startChecklistFind.js"), /if \(cmd\.kind === "action"\) \{ setTimeout\(\(\) => requestModuleAction\(cmd\.action\), SETTLE_MS\)/);
});

test("#5298 a plane clicked on surfaces, not on a cloud (a three-point problem on the terrain), is saved under its own name", async () => {
  const { planeSetChange } = await import("../src/lib/cloudPlane.js");
  const row = planeStructureRow(measurePlane([{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 10, z: -5 }]), { file: "" });
  assert.match(row.comment, /^Measured in 3D: 3 points/); assert.equal(row.source, "3D view");
  const ch = planeSetChange([{ id: "a", name: "Point cloud planes (scan.ply)", source: "point cloud", rows: [] }], row, { file: "" });
  assert.equal(ch.add.name, "Planes measured in 3D");
});

test("#5298 the legend: a scan drawn as scanned has no elevation ramp (it is not coloured by elevation); by elevation it keeps its ramp", async () => {
  const { geophysLegendGroups } = await import("../src/lib/legendGroups.js");
  const rows = [{ x: 0, y: 0, z: 1, value: 1, rgb: 0xbe7846, _src: "scan.ply" }, { x: 1, y: 0, z: 2, value: 2, rgb: 0x00ff00, _src: "scan.ply" }];
  assert.deepEqual(geophysLegendGroups({ rows, surveys: { "scan.ply": { method: "lidar", units: "m", colour: "rgb" } } }), []);
  assert.equal(geophysLegendGroups({ rows, surveys: { "scan.ply": { method: "lidar", units: "m" } } }).length, 1);
});

test("#5298 Plane's markers: lines through the points go, the point markers shrink to a few pixels and draw over the cloud", async () => {
  const { planeMarkers } = await import("../src/lib/viewer/planeTool.js");
  const THREE = await import("three");
  const g = new THREE.Group(), cam = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  g.add(new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial()));
  for (let i = 0; i < 3; i++) g.add(new THREE.Mesh(new THREE.SphereGeometry(1.8), new THREE.MeshBasicMaterial()));
  planeMarkers(g, { current: cam }, { current: { radius: 20 } }, { current: { clientHeight: 800 } });
  assert.equal(g.children.length, 3); assert.ok(g.children.every((o) => o.isMesh && !o.material.depthTest && o.renderOrder === 10));
  const r = g.children[0].scale.x * 1.8; assert.ok(r > 0.01 && r < 0.5, `marker radius ${r} m at 20 m`);
});

test("#5298 a phone scan's default centre before the 3D view has been open: about the view's (the saved camera's target about the collars' mean), else the terrain's centre, else none", async () => {
  const { plyCentre } = await import("../src/lib/ply.js");
  const collars = [{ x: 1000, y: 5000, z: 300 }, { x: 1200, y: 5200, z: 340 }];
  assert.deepEqual(plyCentre({ x: 10, y: -20, z: -30 }, collars), { x: 1110, y: 5130, z: 300 });
  const terrain = { bbox: [0, 0, 100, 50], gridW: 3, gridH: 3, elevations: [1, 2, 3, 4, 750, 6, 7, 8, 9] };
  assert.deepEqual(plyCentre(null, collars, terrain), { x: 50, y: 25, z: 750 });
  assert.deepEqual(plyCentre({ x: 1, y: 2, z: 3 }, [], terrain), { x: 50, y: 25, z: 750 });
  assert.equal(plyCentre(null, [], null), null);
});

test("#5298 a PLY's float coordinates are kept to 1 mm (the tooltip and the table read 798.875, not 798.874755859375)", async () => {
  const { plyToRows } = await import("../src/lib/lidarImport.js");
  const res = { cloud: { n: 1, x: Float64Array.from([0.12345]), y: Float64Array.from([798.874755859375]), z: Float64Array.from([-0.0004]), rgb: null }, box: { min: [0, 0, 0], max: [0, 0, 0] } };
  const [r] = await plyToRows(res, { placement: "as-is" });
  assert.deepEqual([r.x, r.y, r.z, r.value], [0.123, 798.875, -0, -0]);
});
