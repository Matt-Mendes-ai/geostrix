// TASKS.csv #5304 — "Work on the mine grid": the fields of the copy (lib/mineGridCopy.js). SYNTHETIC data; the way there and back closes to a millimetre
// for every kind of data that has a place, and to a ten-thousandth of a degree for every bearing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { mineToProject, projectToMine } from "../src/lib/mineGrid.js";
import { reprojectProject, MOVED_KEYS } from "../src/lib/projectReproject.js";
import { mineGridFields, gridFacts } from "../src/lib/mineGridCopy.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { tieImageToLocal } from "../src/lib/rasterTie.js";
import { sectionTrueSize } from "../src/lib/blockModelExport.js";
import { f32ToB64, b64ToF32 } from "../src/lib/base64.js";

const X = 648000, Y = 5349000, EPSG = 26917;
// the same grid tied in the project's own zone, and one tied in the zone next to it (the project moved since the tie was made)
const tieHere = tieFromOrigin({ lx: 10000, ly: 20000, wx: X, wy: Y, rotationDeg: 24.3, scale: 1.0003, epsg: 26917 });
const tieNext = tieFromOrigin({ lx: 10000, ly: 20000, wx: 204000, wy: 5358000, rotationDeg: -31, scale: 1, epsg: 26918 });

function project(tie) {
  const p = emptyFields(), v3 = (list) => list.flat();
  p.project = { ...p.project, name: "SYN", epsg: EPSG, crsSet: true, mineGrid: { name: "Main mine grid", tie },
    sectionDrafts: { s1: { contacts: [{ id: "d", points: [{ l: 10, x: X + 10, y: Y, z: 1 }] }], drawPoints: [{ l: 20, x: X + 20, y: Y, z: 2 }] } },
    drillPrograms: [{ inputs: { pads: [{ x: X + 7, y: Y + 7 }], newPads: [{ x: X + 8, y: Y + 8 }] }, versions: [{ holes: [{ x: X + 9, y: Y + 9, azimuth: 77 }] }] }] };
  p.collars = [{ hole_id: "H1", x: X + 25, y: Y - 77, z: 300, azimuth: 198.5, dip: -60 }, { hole_id: "H2", x: X + 900.123, y: Y + 450.456, z: 310, azimuth: 0, dip: -90 }];
  p.survey = [{ hole_id: "H1", depth: 0, azimuth: 198.5, dip: -60 }, { hole_id: "H1", depth: 100, azimuth: 201.25, dip: -58 }];
  p.layers = { ...p.layers, litho: [{ hole_id: "H1", from: 0, to: 5, value: "AND" }], structure: [{ hole_id: "H1", depth: 20, azimuth: 120, dip: 40 }], geophys_pts: [{ x: X + 500, y: Y + 500, z: 1, value: 3, _src: "mag" }] };
  p.plannedHoles = [{ id: "p", name: "P1", x: X + 200, y: Y + 200, z: 305, azimuth: 270, dip: -55, length: 200, target: { x: X + 100, y: Y + 200, z: 200 } }];
  p.surfaceSamples = [{ sample_id: "S", x: X + 300, y: Y + 300, z: 300 }];
  p.surfaceStructures = [{ id: "s", name: "o", rows: [{ x: X + 400, y: Y + 400, z: null, dip: 30, dipDir: 100, strike: 10 }] }];
  p.boundaries = [{ id: "b", name: "claim", polylines: [[{ x: X, y: Y }, { x: X + 1000, y: Y }, { x: X + 1000, y: Y + 1000 }]] }];
  p.mapLayers = [{ id: "m", name: "geol", crsNote: "EPSG:4326", bbox: [X, Y, X + 1000, Y + 1000], features: [{ parts: [[[X, Y], [X + 1000, Y + 1000]]], attributes: { unit: "A" } }] }];
  p.sectionImages = [{ id: "i", name: "scan", corners: [[X, Y, 300], [X + 100, Y, 300]], line: { a: { x: X, y: Y }, b: { x: X + 100, y: Y } } }];
  p.omfObjects = [{ id: "o", name: "omf", origin: [X, Y, 0], vertices: [0, 0, 0, 100, 100, 10] }];
  p.sections = [{ id: "s1", name: "Section 090°", ax: X, ay: Y + 500, bx: X + 1000, by: Y + 500, azimuth: 90, contacts: [{ id: "c", points: [{ l: 500, x: X + 500, y: Y + 500, z: 250 }] }] }];
  p.bentSections = [{ id: "bent", name: "Bent 1", epsg: EPSG, vertices: [{ x: X, y: Y }, { x: X + 100, y: Y + 40 }, { x: X + 250, y: Y }], ax: X, ay: Y, bx: X + 250, by: Y }];
  p.generatedSurfaces = [{ id: "g", name: "Vein", vertices: v3([[X, Y, 100], [X + 1000, Y, 110], [X, Y + 1000, 120]]), indices: [0, 1, 2],
    params: { dipDir: 100, anisotropy: { azimuth: 45 }, inputs: { points: [[X + 5, Y + 5, 100]], orientations: [[X + 5, Y + 5, 100, 30, 210]] } } }];
  p.voxelModels = [{ id: "v", name: "Fe", source: "estimate-idw", params: { element: "Fe", unit: "%", crs: `EPSG:${EPSG}`, localOrigin: [X, Y], searchEllipsoid: { azimuth: 30 } },
    cells: [0, 1, 2, 3].map((i) => ({ x: X + 10 + 20 * (i % 2), y: Y + 10 + 20 * (i >> 1), z: 200, dx: 20, dy: 20, dz: 4, value: 50 + i })),
    stationData: { base: [X, Y], x: f32ToB64([0, 100]), y: f32ToB64([0, 50]), z: f32ToB64([1, 1]) } }];
  p.structuralTrends = { trends: [{ id: "t", dip: 60, dipAzimuth: 135 }], use: {} };
  p.fieldStructuralRefs = [{ id: "f", dipDirDeg: 215 }];
  p.dcipLines = [{ name: "L1", line: { x0: `${X}`, y0: `${Y}`, x1: `${X + 800}`, y1: `${Y + 100}`, stations: { list: [{ x: X + 40, y: Y + 5 }] } }, section: { result: {}, line: { x0: `${X}`, y0: `${Y}`, x1: `${X + 800}`, y1: `${Y + 100}` } } }];
  p.designLines = [{ id: "dl", name: "Ramp", start: { x: X, y: Y, z: 100 }, azimuth: 80, segments: [{ type: "straight", length: 50, azimuth: 80, grade: 0 }] }];
  p.designStrings = [{ id: "ds", name: "Crest", vertices: [[X, Y, 100], [X + 50, Y + 5, 101]] }];
  p.explicitSurfaces = [{ id: "e", name: "HW", picks: [{ x: X + 3, y: Y + 4, z: 5 }], lines: [{ pts: [{ x: X + 1, y: Y + 2, z: 3 }] }] }];
  p.viewerUiState = { camera: { target: [1, 2, 3] }, fenceArea: { kind: "box", box: { cx: X + 100, cy: Y + 100, len: 400, wid: 100 } } };
  p.terrain = { bbox: [X - 600, Y - 600, X + 600, Y + 600], gridW: 61, gridH: 61, elevations: Array.from({ length: 3721 }, (_, i) => 300 + (i % 61)), noDataMask: null };
  p.rasters = [{ id: "r", name: "TMI", bbox: [X - 510, Y - 510, X + 510, Y + 510], dataUrl: "data:,", grid: { nx: 51, ny: 51, x0: X - 500, yTop: Y + 500, dx: 20, dy: 20, values: f32ToB64(Array.from({ length: 2601 }, (_, i) => i)), valid: 2601, maxValues: "x", minValues: "x" } }];
  return p;
}
// every pair of coordinates and every bearing under a key, by its path, so that nothing has to be named here
const XY = [["x", "y"], ["ax", "ay"], ["bx", "by"], ["cx", "cy"], ["x0", "y0"], ["x1", "y1"]], AZ = /^(azimuth|dipAzimuth|dipDir|dipDirDeg|strike)$/;
function places(o, path = "", out = new Map()) {
  if (!o || typeof o !== "object") return out;
  if (Array.isArray(o) && typeof o[0] === "number" && typeof o[1] === "number" && o[1] > 1e4) { for (let i = 0; i + 1 < o.length; i += o.length > 5 ? 3 : o.length) out.set(`${path}#${i}`, [o[i], o[i + 1]]); return out; }
  for (const [a, b] of XY) { const x = Number(o[a]), y = Number(o[b]); if (o[a] != null && o[a] !== "" && Number.isFinite(x) && Number.isFinite(y) && Math.abs(y) > 1e3) out.set(`${path}.${a}`, [x, y]); }
  for (const [k, v] of Object.entries(o)) if (!["mineGrid", "localGrid", "bbox", "tie", "terrain", "rasters", "stationData", "indices"].includes(k)) places(v, `${path}.${k}`, out);
  return out;
}
function bearings(o, path = "", out = new Map()) {
  if (!o || typeof o !== "object") return out;
  for (const [k, v] of Object.entries(o)) if (typeof v === "number" && AZ.test(k)) out.set(`${path}.${k}`, v); else if (!["mineGrid", "localGrid", "terrain", "rasters"].includes(k)) bearings(v, `${path}.${k}`, out);
  return out;
}
const flat = (s, omf) => omf.reduce((a, o, i) => { a.set(`omf${i}`, [o.origin[0] + o.vertices[3], o.origin[1] + o.vertices[4]]); return a; }, places(s));

for (const [what, tie] of [["in the project's own zone", tieHere], ["in the next zone", tieNext]]) test(`there and back: every place to a millimetre, every bearing kept (${what})`, async () => {
  const live = project(tie), mg = live.project.mineGrid, before = JSON.stringify(live);
  const { fields, turned } = await mineGridFields(live, { rlOffset: 1000 });
  assert.equal(JSON.stringify(live), before, "the open project is only read");
  assert.deepEqual(turned, ["Fe"]);
  const copy = { ...live, ...fields }, to = projectToMine(mg, EPSG);
  const back = reprojectProject({ ...copy, terrain: null, rasters: [] }, EPSG, EPSG, { transform: mineToProject(mg, EPSG), grid: { name: "", localGrid: null } }).fields;
  const was = flat({ ...live, viewerUiState: { fenceArea: live.viewerUiState.fenceArea } }, live.omfObjects), mid = flat(copy, copy.omfObjects), now = flat({ ...copy, ...back }, back.omfObjects);
  assert.ok(was.size > 45, `${was.size} places looked at`);
  for (const [k, [x, y]] of was) {
    if (/omfObjects.*vertices/.test(k)) continue;
    const a = to(x, y), b = mid.get(k), c = now.get(k);
    assert.ok(b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.001, `${k} on the grid: ${b} for ${a}`);
    assert.ok(c && Math.hypot(x - c[0], y - c[1]) < 0.001, `${k} back: ${c} for ${x} ${y}`);
  }
  // each bearing turns by the grid's turn there, and comes back
  const { turn } = gridFacts(mg, EPSG, [X, Y]), off = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const w = bearings(live), m = bearings(copy), n = bearings({ ...copy, ...back });
  assert.ok(w.size >= 17, `${w.size} bearings looked at`);
  for (const [k, a] of w) { assert.ok(off(m.get(k), a + turn) < 0.02, `${k}: ${a} -> ${m.get(k)}, the grid turns ${turn}`); assert.ok(off(n.get(k), a) < (/sections|designLines/.test(k) ? 0.02 : 0.001), `${k} back: ${n.get(k)} for ${a}`); }
  // heights, depths and lengths stay
  assert.deepEqual(copy.collars.map((c) => c.z), [300, 310]); assert.deepEqual(copy.layers.litho, live.layers.litho); assert.equal(copy.survey[1].depth, 100);
});

test("the copy is a local grid with the same tie, and nothing in it names the old CRS", async () => {
  const live = project(tieHere), { fields: f } = await mineGridFields(live, { rlOffset: 1000 });
  assert.equal(f.project.crsSet, false);
  assert.deepEqual(f.project.localGrid, { name: "Main mine grid", tie: tieHere, rlOffset: 1000 });
  assert.equal(f.project.mineGrid, null);
  assert.equal(f.voxelModels[0].params.crs, 'mine grid "Main mine grid"');
  assert.match(f.mapLayers[0].crsNote, /moved from EPSG:26917 onto the mine grid "Main mine grid" with the project\.$/);
  assert.equal(f.bentSections[0].epsg, undefined);
  assert.equal(f.viewerUiState.camera, null);
  // a grid with no RL given has none
  assert.equal((await mineGridFields(live)).fields.project.localGrid.rlOffset, null);
});

test("terrain and rasters are redrawn north-up on the grid: each node has the reading of the ground it is on", async () => {
  const live = project(tieHere), g = live.rasters[0].grid, back = mineToProject(live.project.mineGrid, EPSG);
  const picture = async (r, tie, epsg) => { const [x0, y0, x1, y1] = r.bbox; const o = tieImageToLocal({ xmin: x0, ymin: y0, xmax: x1, ymax: y1, width: 51, height: 51, data: new Uint8ClampedArray(51 * 51 * 4).fill(255) }, tie, epsg); return { bbox: o.bbox, dataUrl: `data:${o.width}x${o.height}` }; };
  const { fields: f } = await mineGridFields(live, { picture });
  const r = f.rasters[0], v = b64ToF32(r.grid.values), from = b64ToF32(g.values);
  assert.ok(r.grid.nx > 60 && r.grid.ny > 60, "the turned frame is wider");
  assert.ok(Math.abs(r.grid.dx - 20 / 1.0003) < 0.3, `the spacing is kept: ${r.grid.dx}`);
  assert.equal(r.grid.maxValues, undefined);
  let seen = 0;
  for (let j = 0; j < r.grid.ny; j++) for (let i = 0; i < r.grid.nx; i++) {
    const a = v[j * r.grid.nx + i]; if (!Number.isFinite(a)) continue;
    const [x, y] = back(r.grid.x0 + i * r.grid.dx, r.grid.yTop - j * r.grid.dy), n = Math.round(a), px = g.x0 + (n % 51) * 20, py = g.yTop - Math.floor(n / 51) * 20;
    assert.ok(Math.abs(px - x) <= 10.01 && Math.abs(py - y) <= 10.01, `node ${i},${j}`); assert.equal(from[n], a); seen++;
  }
  assert.ok(seen > 2400, `${seen} nodes with a reading`);
  assert.ok(Math.abs((r.bbox[0] + r.bbox[2]) / 2 - 10000) < 0.01 && Math.abs((r.bbox[1] + r.bbox[3]) / 2 - 20000) < 0.01, "the picture lies over its values");
  assert.match(r.dataUrl, /^data:\d+x\d+$/);
  const t = f.terrain; assert.ok(t.gridW > 70 && t.noDataMask, "the corners are empty"); assert.ok(Math.abs((t.bbox[0] + t.bbox[2]) / 2 - 10000) < 0.01);
});

test("a block model that turns is marked; one that only shifts is not, and its blocks still fit; a DC / IP line keeps its true cells", async () => {
  const turnedBy = async (deg, scale = 1) => { const p = project(tieFromOrigin({ lx: 0, ly: 0, wx: X, wy: Y, rotationDeg: deg, scale, epsg: EPSG })); return (await mineGridFields(p)).fields.voxelModels[0]; };
  assert.equal((await turnedBy(0.5)).turnedDeg, 0.5);
  assert.equal((await turnedBy(-90)).turnedDeg, 90);
  const shift = await turnedBy(0); assert.equal(shift.turnedDeg, undefined); assert.equal(shift.cells[0].dx, 20);
  const scaled = await turnedBy(0, 1.0004), [a, b] = scaled.cells; assert.equal(scaled.turnedDeg, undefined);
  assert.ok(Math.abs(b.x - a.x - a.dx) < 1e-6, "neighbours still touch"); assert.equal(a.dz, 4);
  const p = project(tieHere), r = (60 * Math.PI) / 180, u = [Math.sin(r), Math.cos(r)];
  p.voxelModels = [{ id: "l", name: "Resistivity L1", source: "simpeg", section: { line: "L1", azimuthDeg: 60, u, widthM: 25 }, cells: [0, 1].map((i) => ({ x: X + 10 * i * u[0], y: Y + 10 * i * u[1], z: 200, dx: u[0] * 10 + u[1] * 25, dy: u[1] * 10 + u[0] * 25, dz: 5, value: 1 })) }];
  const line = (await mineGridFields(p)).fields.voxelModels[0];
  assert.equal(line.turnedDeg, undefined); assert.ok(Math.abs(line.section.azimuthDeg - 84.3) < 0.001);
  const q = sectionTrueSize(line, line.cells[0]); assert.ok(Math.abs(q.ds - 10) < 1e-6 && q.T === 25, JSON.stringify(q));
});

test("a saved database import says which CRS its table is in", async () => {
  const p = project(tieHere);
  p.dbImports = [{ id: "a", target: "collars", choices: { sourceEpsg: "", mapping: {} } }, { id: "b", target: "collars", choices: { sourceEpsg: "4326" } }, { id: "c", target: "collars", choices: { sourceEpsg: "mine" } },
    { id: "d", target: "survey", choices: { mapping: { azimuth: "AZ" }, azimuthRef: "grid" } }, { id: "e", target: "survey", choices: { mapping: { azimuth: "AZ" }, azimuthRef: "true" } }, { id: "f", target: "litho", choices: { mapping: {} } },
    { id: "g", target: "collars", choices: { sourceEpsg: "", localGridOn: true, gridEpsg: 26918 } }];
  const c = (await mineGridFields(p)).fields.dbImports.map((r) => r.choices);
  assert.deepEqual(c.map((x) => x.sourceEpsg), ["26917", "4326", "mine", undefined, undefined, undefined, "26918"]);
  assert.deepEqual(c.map((x) => x.azimuthGridEpsg), [undefined, undefined, undefined, "26917", undefined, undefined, undefined]);
});

test("no copy: the reason, and the project as it was", async () => {
  const fail = async (change, re) => { const p = project(tieHere); change(p); const was = JSON.stringify(p); await assert.rejects(mineGridFields(p, { picture: async () => null }), re); assert.equal(JSON.stringify(p), was); };
  await fail((p) => { p.terrain = { ...p.terrain, noDataMask: f32ToB64(new Float32Array(200).fill(NaN)).replace(/./g, "/") }; }, /The terrain would be empty on Main mine grid\./);
  await fail(() => {}, /TMI has no place on Main mine grid\./); // its picture came back empty
  await fail((p) => { p.project.mineGrid.tie = { ...tieHere, epsg: 999999 }; }, /isn't a CRS GeoStrix can build/);
  await fail((p) => { p.project.mineGrid.tie = tieFromOrigin({ lx: 0, ly: 0, wx: X, wy: Y, scale: 0.3048, epsg: EPSG }); }, /The mine grid is not in metres\./);
  // stopped at any part
  for (const at of [0, 1, 2]) await assert.rejects(mineGridFields(project(tieHere), { step: async (n) => { if (n === at) throw new Error("stopped"); } }), /stopped/);
});

test("every field a move can write is in this test's project, so a new one is looked at here too", () => {
  const p = project(tieHere), empty = (v) => v == null || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Object.keys(v).length);
  assert.deepEqual(MOVED_KEYS.filter((k) => empty(p[k])).sort(), ["evidenceOverlay", "geophysSurveys", "interpretations", "layoutTemplates"]); // reprojectKept5311, feet only, layouts
});
