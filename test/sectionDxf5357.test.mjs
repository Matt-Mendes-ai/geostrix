// TASKS.csv #5357 — a cross-section as DXF. Synthetic section on an azimuth of 36.87 degrees: a known hole interval, a drawn contact vertex and a
// surface cut point come back from the DXF reader by number, flat and stood in project coordinates, in a metre project and in a feet one.
import test from "node:test";
import assert from "node:assert/strict";
import { sectionDxf as drawn, chainSegments, MAX_BLOCK_OUTLINES, sectionLine } from "../src/lib/sectionDxf.js";
import { parseDXF, buildDXF } from "../src/lib/dxf.js";

const US_FT = 1200 / 3937;
const sectionDxf = (d, o) => drawn(d, o).dxf;
// the line runs from (1000, 2000) to (1300, 2400) in map units: ux 0.6, uy 0.8, length 500
const on = (l, off = 0) => ({ x: 1000 + 0.6 * l + 0.8 * off, y: 2000 + 0.8 * l - 0.6 * off });
const data = (unitM = 1) => ({
  title: "Synthetic section",
  section: { ax: 1000, ay: 2000, bx: 1300, by: 2400, azimuth: 36.8699, corridor: 25, unitM },
    project: { epsg: unitM === 1 ? 26909 : 2285 },
  // a vertical hole 200 along the line, 5 off it: depth d is at elevation 500 - d
  holes: [{ hole_id: "SYN-1", runs: [[0, 120]], minOffset: 5, maxOffset: 5, trace: [{ ...on(200, 5), z: 500, md: 0 }, { ...on(200, 5), z: 380, md: 120 }] }],
  intervals: [{ hole_id: "SYN-1", from: 30, to: 45, layer: "litho", code: "Bàsalt / A", label: "Lithology: Bàsalt / A", color: "#ff0000" },
    { hole_id: "SYN-1", from: 45, to: 50, layer: "litho", code: "Bàsalt _ A", label: "Lithology: Bàsalt _ A", color: "#00ff00" },
    { hole_id: "SYN-1", from: 50, to: 60, layer: "geotech", code: 87, label: "RQD: 87", color: "#0000ff" }],
  points: [{ hole_id: "SYN-1", md: 35, color: "#ffaa00", assay: { sym: "Au", value: 2.5, from: 34, to: 36, u: "g/t" } },
    { hole_id: "SYN-1", md: 39, color: "#ffaa00", assay: { sym: "Au", value: 0.0025, from: 38, to: 40, u: "g/t", q: "<" } }],
  planes: [{ hole_id: "SYN-1", depth: 70, apparentDip: 30, color: "#333333" }],
  elevationProfile: [{ d: 0, z: 505 }, { d: 250, z: 500 }, { d: 500, z: 495 }],
  surfaceTraces: [{ name: "Ore shell", color: "#c8a24a", segs: [[100, 410, 150.25, 420.5], [150.25, 420.5, 210, 431.125]] }],
  plannedHoles: [{ name: "P-1", trace: [{ ...on(300), z: 498, md: 0 }, { ...on(330), z: 420, md: 83.5 }], pierces: [] }],
});
const contacts = [{ id: "c1", unit: "Basalt", kind: "contact", points: [{ ...on(120), z: 455.5, l: 120 }, { ...on(260), z: 447.25, l: 260 }] }];

const read = (dxf) => {
  const r = parseDXF(dxf);
  return { layers: r.layers, on: (name) => r.polylines.filter((_, i) => r.layers[i] === name) };
};
const texts = (dxf) => {
  const lines = dxf.split("\n"), out = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    if (lines[i] !== "0" || lines[i + 1] !== "TEXT") continue;
    const t = {};
    for (let j = i + 2; j + 1 < lines.length && lines[j] !== "0"; j += 2) t[lines[j]] = lines[j + 1];
    out.push({ layer: t[8], text: t[1], x: +t[10], y: +t[20], z: +t[30], n: t[210] != null ? [+t[210], +t[220], +t[230]] : null });
  }
  return out;
};
const near = (p, want, what) => want.forEach((v, i) => assert.ok(Math.abs([p.x, p.y, p.z || 0][i] - v) < 0.001, `${what}: ${[p.x, p.y, p.z]} not ${want}`));

for (const [name, u] of [["a metre project", 1], ["a US survey feet project", US_FT]]) {
  test(`${name}, flat: metres on both axes, 1:1`, () => {
    const dxf = sectionDxf(data(u), { contacts, date: new Date("2026-12-22") }), d = read(dxf);
    const iv = d.on("LITH_Bàsalt _ A")[0]; // depths 30 to 45 of a vertical hole 200 map units along
    near(iv[0], [200 * u, 470], "interval top");
    near(iv[1], [200 * u, 455], "interval bottom");
    near(d.on("Basalt_contact")[0][0], [120 * u, 455.5], "drawn contact vertex");
    near(d.on("SURFACE_Ore shell")[0][1], [150.25 * u, 420.5], "surface cut point");
    assert.equal(d.on("SURFACE_Ore shell").length, 1, "the two segments are one line");
    const notes = texts(dxf).filter((t) => t.layer === "NOTES").map((t) => t.text).join("\n");
    assert.match(notes, /Units: metres/);
    assert.match(notes, /no vertical exaggeration/);
    assert.ok(u === 1 ? !/feet/.test(notes) : /map units: US survey feet/.test(notes), "which foot the project is in");
    assert.match(dxf, /\$INSUNITS\r?\n\s*70\r?\n\s*6\r?\n/, "#5752: metres on both axes, and said");
    assert.ok(texts(dxf).every((t) => !t.n), "a flat drawing's text lies flat");
  });

  test(`${name}, 3D: on the section line in the project's own units`, () => {
    const dxf = sectionDxf(data(u), { mode: "3d", contacts }), d = read(dxf);
    const iv = d.on("LITH_Bàsalt _ A")[0], at = on(200);
    near(iv[0], [at.x, at.y, 470 / u], "interval top, projected onto the plane (the hole is 5 off it)");
    near(iv[1], [at.x, at.y, 455 / u], "interval bottom");
    near(d.on("Basalt_contact")[0][0], [on(120).x, on(120).y, 455.5 / u], "drawn contact vertex");
    near(d.on("SURFACE_Ore shell")[0][1], [on(150.25).x, on(150.25).y, 420.5 / u], "surface cut point");
    const all = texts(dxf), notes = all.filter((t) => t.layer === "NOTES").map((t) => t.text).join("\n");
    assert.match(notes, /PROJECTED ONTO THE SECTION PLANE: these are not true hole positions/);
    assert.match(notes, u === 1 ? /Units: metres/ : /Units: US survey feet/);
    assert.match(dxf, new RegExp(`\\$INSUNITS\\r?\\n\\s*70\\r?\\n\\s*${u === 1 ? 6 : 21}\\r?\\n`), "#5752: all three axes share one unit");
    // text stands in the section plane: its point is in the plane's axes (along, up, off the line)
    const hole = all.find((t) => t.layer === "HOLE_NAME");
    assert.deepEqual(hole.n.map((v) => +v.toFixed(3)), [0.8, -0.6, 0]);
    const world = [0.6 * hole.x + 0.8 * hole.z, 0.8 * hole.x - 0.6 * hole.z];
    assert.ok(Math.abs(world[0] - on(200).x) < 0.001 && Math.abs(world[1] - on(200).y) < 0.001, `${world}`);
    assert.ok(hole.y > 500 / u, "above the collar");
  });
}

test("below detection keeps its <, a number log is one layer, names that would merge stay apart", () => {
  const dxf = sectionDxf(data()), all = texts(dxf), d = read(dxf);
  assert.ok(all.some((t) => t.layer === "ASSAY_Au" && t.text === "<0.005 g/t"), "the limit as reported");
  assert.ok(all.some((t) => t.layer === "ASSAY_Au" && t.text === "2.5 g/t"));
  assert.ok(all.some((t) => t.layer === "RQD" && t.text === "87"));
  assert.ok(d.layers.includes("LITH_Bàsalt _ A") && d.layers.includes("LITH_Bàsalt _ A_2"), "'/' and '_' clean to one name: two layers");
  assert.equal(d.on("LITH_Bàsalt _ A").length, 1);
  assert.equal(d.on("STRUCTURE").length, 1);
  const [a, b] = d.on("STRUCTURE")[0];
  assert.ok(Math.abs(Math.atan2(a.y - b.y, b.x - a.x) * 180 / Math.PI - 30) < 0.01, "dips 30 degrees towards B");
  assert.equal(d.on("PLANNED").length, 1);
});

test("a row with no code draws nothing", () => {
  const empty = { ...data(), intervals: [{ hole_id: "SYN-1", from: 10, to: 20, layer: "litho", code: undefined, label: "Lithology: undefined", color: "#000000" },
    { hole_id: "SYN-1", from: 20, to: 30, layer: "custom:x", label: "Strat: ", color: "#000000" }], points: [], planes: [] };
  const d = read(sectionDxf(empty));
  assert.deepEqual(d.layers.filter((l) => /^(LITH|Strat)/.test(l)), []);
});

test("a long data credit runs on, and planes with nothing to draw are counted", () => {
  const dxf = sectionDxf({ ...data(), project: { epsg: 26909, dataCredit: "Synthetic credit ".repeat(40) }, planes: [{ hole_id: "SYN-1", depth: 10, apparentDip: null, color: "#000000" }] });
  const notes = texts(dxf).filter((t) => t.layer === "NOTES").map((t) => t.text);
  assert.ok(notes.every((t) => t.length <= 255));
  assert.equal(notes.join(" ").match(/Synthetic credit/g).length, 40);
  assert.ok(notes.some((t) => /not drawn: 1\./.test(t)));
});

test("grid RL, the frame and a block model too big to outline", () => {
  const rl = sectionDxf({ ...data(), rlOffset: 1000 });
  near(read(rl).on("LITH_Bàsalt _ A")[0][0], [200, 1470], "grid RL as the axis shows it");
  assert.match(rl, /Y is grid RL = elevation \+ 1000/);
  assert.ok(!sectionDxf({ ...data(), rlOffset: 1000 }, { mode: "3d" }).includes("grid RL"), "3D keeps elevation, as the other 3D exports do");
  // a surface running far past the line is cut at the frame
  const far = read(sectionDxf({ ...data(), surfaceTraces: [{ name: "S", segs: [[-400, 400, 900, 400]] }] })).on("SURFACE_S")[0];
  near(far[0], [0, 400], "cut at A");
  near(far[1], [500, 400], "cut at B");
  const rects = (n) => Array.from({ length: n }, (_, i) => ({ l0: (i % 500), l1: (i % 500) + 1, z0: Math.floor(i / 500), z1: Math.floor(i / 500) + 1, color: "#888888" }));
  const small = read(sectionDxf({ ...data(), voxelSlices: [{ name: "BM", rects: [...rects(3), ...rects(3)] }] }));
  assert.equal(small.on("BLOCKS_BM").length, 3, "cells on one rectangle are one outline");
  const big = sectionDxf({ ...data(), voxelSlices: [{ name: "BM", rects: rects(MAX_BLOCK_OUTLINES + 1) }] });
  assert.equal(read(big).on("BLOCKS_BM").length, 0);
  assert.match(big, /Block model "BM": 20001 cells on this section, left out/);
});

test("segments chain either way round; other DXF exports are written as before", () => {
  assert.deepEqual(chainSegments([[1, 1, 2, 2], [0, 0, 1, 1], [3, 3, 2, 2], [9, 9, 8, 8]]), [[[0, 0], [1, 1], [2, 2], [3, 3]], [[9, 9], [8, 8]]]);
  const line = { geometry: [[0, 0], [1, 1]], attributes: { hole_id: "h" } };
  assert.match(buildDXF({ features: [line], geomType: "line", comment: "note" }), /\$INSUNITS\n70\n6\n/, "a design DXF still says metres");
  assert.ok(!buildDXF({ features: [line], geomType: "line" }).includes("$INSUNITS"));
});

// the window's switches, its other grade label and #5356's numbers
const textsOn = (dxf, layer) => texts(dxf).filter((t) => t.layer === layer).map((t) => t.text);

test("the Labels menu: names, offsets, end depths, ticks and grades follow it", () => {
  const all = sectionDxf(data());
  assert.deepEqual(textsOn(all, "HOLE_NAME"), ["SYN-1", "+5 m off the line", "EOH 120 m"]);
  assert.deepEqual(textsOn(all, "HOLE_TRACE"), ["50", "100"]);
  const off = sectionDxf(data(), { labels: { mode: "off", show: { offsets: false, eoh: false, ticks: false, grades: false, surfaces: false, ground: false } } });
  for (const layer of ["HOLE_NAME", "HOLE_TRACE", "ASSAY_Au", "GROUND"]) assert.deepEqual(textsOn(off, layer), [], layer);
  assert.equal(read(off).on("ASSAY_Au").length, 2, "the bars stay, as on the window");
  assert.deepEqual(textsOn(sectionDxf(data(), { labels: { mode: "both" } }), "HOLE_NAME"), ["SYN-1", "+5 m off the line", "SYN-1", "EOH 120 m"]);
});

test("best intercepts in place of sample values", () => {
  const dxf = sectionDxf(data(), { gradeLabels: { mode: "intercepts", cutoffs: { Au: 1 } } });
  const said = textsOn(dxf, "ASSAY_Au");
  assert.equal(said.length, 1);
  assert.match(said[0], /2\.00 m @ 2\.5 g\/t Au/);
});

test("hole numbers: the chosen columns, only what the window shows, and the rest counted", () => {
  const d = { ...data(), numberLogs: [{ key: "rqd", head: "RQD", rows: [{ hole_id: "SYN-1", md: 20, value: 90, text: "90" }, { hole_id: "SYN-1", md: 21, value: 91, text: "91" }] },
    { key: "ucs", head: "UCS", rows: [{ hole_id: "SYN-1", md: 40, value: 7, text: "7" }] }] };
  const labels = { numbers: { left: ["ucs"], right: ["rqd"] } };
  const dxf = sectionDxf(d, { labels, numberKeep: new Set(["rqd|SYN-1|0", "ucs|SYN-1|0"]), numbersOmitted: 1 });
  const got = texts(dxf).filter((t) => t.layer === "HOLE_NUMBERS");
  assert.deepEqual(got.map((t) => t.text), ["7", "UCS", "90", "RQD"]);
  const at = 200; // the hole's distance along
  assert.ok(got[0].x < at && got[2].x > at, "UCS towards A, RQD towards B");
  assert.ok(Math.abs(got[0].y - 460) < 0.001 && Math.abs(got[2].y - 480) < 0.001, "each at its depth");
  assert.match(textsOn(dxf, "NOTES").join("\n"), /lack of room, not in this file either: 1\./);
  assert.deepEqual(textsOn(sectionDxf(d), "HOLE_NUMBERS"), [], "none chosen, none drawn");
});

test("a block model left out is named to the window; the line's mapping is one function", () => {
  const rects = Array.from({ length: MAX_BLOCK_OUTLINES + 1 }, (_, i) => ({ l0: i % 500, l1: (i % 500) + 1, z0: Math.floor(i / 500), z1: Math.floor(i / 500) + 1 }));
  assert.deepEqual(drawn({ ...data(), voxelSlices: [{ name: "BM", rects }] }).leftOut, ["BM"]);
  assert.deepEqual(drawn(data()).leftOut, []);
  const line = sectionLine(data().section), [x, y] = line.planAt(200);
  assert.ok(Math.abs(line.along(x, y) - 200) < 1e-9 && Math.abs(x - on(200).x) < 1e-9 && Math.abs(y - on(200).y) < 1e-9);
});

test("NOTES names the CRS the way the other design DXFs do", () => {
  const notes = (project) => texts(sectionDxf({ ...data(), project })).filter((t) => t.layer === "NOTES").map((t) => t.text).join("\n");
  assert.match(notes({ epsg: 26909 }), /CRS: EPSG:26909/);
  assert.match(notes({ crsSet: false, epsg: 26909 }), /CRS: not set \(the project's local grid\)/);
});
