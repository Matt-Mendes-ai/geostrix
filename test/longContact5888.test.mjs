// TASKS.csv #5888 — "Project contact to depth" did nothing on a long contact, and said nothing: the ribbon of a 42 km line (164,000 numbers) went into
// the mesh with push(...vertices), more arguments than one call can take ("Maximum call stack size exceeded" from about 120,000).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projectedContact, MAX_RIBBON_POINTS } from "../src/lib/projectedContact.js";
import { projectContact } from "../src/modules/viewer/projectContactRun.js";
import { densifyLine, projectContactRibbon, thinLine } from "../src/lib/mapLayers.js";
import { drilledBoxes } from "../src/lib/viewer/shellBoxes.js";
import { makeSectionPayload } from "../src/modules/viewer/sectionPayload.js";
import { pushAll } from "../src/lib/arrayStats.js";
import { pointFlagIntervals } from "../src/lib/pointFlagHalo.js";
import { noticeLevel, noticeText } from "../src/lib/notices.js";

const src = (p) => fs.readFileSync(new URL("../src/" + p, import.meta.url), "utf8");
const wavy = (km, x0 = 0) => Array.from({ length: Math.round(km * 40) + 1 }, (_, i) => [x0 + i * 25, 300 * Math.sin(i / 40)]);
const ground = (x, y) => 500 + x / 1000 + y / 50, orient = (x) => ({ dip: x > 400 ? 60 : 5, dipDir: 90 + x / 1000 });
// the build as it was, with a loop where it had the spread
const asBefore = (lines, depth) => {
  const V = [], I = []; let clampedDips = 0;
  for (const line of lines) {
    const trace = densifyLine(thinLine(line, 10), 10).map(([x, y]) => [x, y, ground(x, y)]);
    if (trace.length < 2) continue;
    const rb = projectContactRibbon(trace, orient, { depth, rows: Math.max(4, Math.min(30, Math.round(depth / 25))), minDip: 10 }), base = V.length / 3;
    clampedDips += rb.clampedDips;
    for (const v of rb.vertices) V.push(v);
    for (const i of rb.indices) I.push(i + base);
  }
  return { vertices: V, indices: I, clampedDips };
};
// the run with a stand-in viewer: what it lists, draws and says
const run = (lines, { depth = 300 } = {}) => {
  const said = [], listed = [], drawn = [], terrain = { bbox: [0, -500, 50000, 500], gridW: 2, gridH: 2, elevations: [600, 600, 600, 600] };
  projectContact({ settings: { depth, radius: 500, manualDip: 60, manualDipDir: 90, tolerance: 2, classes: ["bedding"] }, contact: { key: "a|b", units: ["A", "B"], lines, lengthM: 42000 }, layer: { name: "Map", styleField: "UNIT", categories: [{ value: "A", color: "#123456" }] }, measurements: [] },
    { implicitGroupRef: { current: { add: (m) => drawn.push(m) } }, implicitMeshesRef: { current: {} }, originRef: { current: { x: 100, y: 0, z: 500 } }, terrain, setImplicitSurfaces: (f) => listed.push(...f([])), setNotices: (f) => said.push(...f([])) });
  return { said, listed, drawn };
};

test("a 42 km contact is projected at 300 and at 1,000 m, and it is said", () => {
  for (const [depth, rows] of [[300, 12], [1000, 30]]) {
    const { said, listed, drawn } = run([wavy(42)], { depth });
    assert.equal(listed.length, 1); assert.equal(drawn.length, 1);
    const pos = drawn[0].geometry.attributes.position;
    assert.equal(listed[0].vertexCount, pos.count);
    assert.ok(pos.count > 4200 * (rows + 1) && pos.count * 3 > 120000, String(pos.count));
    assert.equal(listed[0].faceCount, (pos.count / (rows + 1) - 1) * rows * 2);
    let bad = 0, top = -Infinity, low = Infinity;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (![pos.getX(i), y, pos.getZ(i)].every(Number.isFinite)) bad++; if (y > top) top = y; if (y < low) low = y; }
    assert.equal(bad, 0); assert.ok(Math.abs(top - 100) < 1e-3 && Math.abs(low - (100 - depth)) < 1e-3, `${top} to ${low}`);
    assert.equal(noticeLevel(said[0]), "info"); assert.match(noticeText(said[0]), new RegExp(`projected ${depth} m below surface`));
  }
});

test("short contacts are built as before, number for number", () => {
  const lines = [wavy(1.2), [[0, 0], [3, 4]], [[5, 5]], wavy(0.4, 5000).slice(3)];
  for (const depth of [10, 300, 1000]) {
    const now = projectedContact(lines, orient, ground, { depth }), was = asBefore(lines, depth);
    assert.deepEqual([...now.vertices], was.vertices); assert.deepEqual([...now.indices], was.indices); assert.equal(now.clampedDips, was.clampedDips);
  }
});

test("a contact too long to hold in memory is refused before anything is built, with a message", () => {
  const far = [[[0, 0], [3e6, 0]]]; // 3,000 km
  assert.deepEqual(projectedContact(far, () => assert.fail("nothing is built"), ground, { depth: 1000 }), { tooLong: true });
  assert.ok(MAX_RIBBON_POINTS / 31 * 10 > 1.9e6, "1,900 km passes at the finest rows");
  const { said, listed } = run(far, { depth: 1000 });
  assert.equal(listed.length, 0); assert.deepEqual(said.map(noticeText), ["That contact is too long to project."]); assert.equal(noticeLevel(said[0]), "error");
  const short = run([[[5, 5]]]); assert.deepEqual(short.said.map(noticeText), ["That contact is too short to project."]);
  assert.match(src("modules/ViewerModule.jsx"), /projectContactRun\.js[\s\S]{0,260}catch \(err\) \{ setNotices\(.{0,30}asFailure\(notice\("Could not project that contact: \{error\}"/, "any other failure is said too");
});

test("a section with more rows than one call takes, and a grade shell's samples in one cell", () => {
  const N = 150000, len = 1500, md = Array.from({ length: len + 1 }, (_, i) => i), at = (i) => (i * len) / N;
  const trace = { hole_id: "H", pts: md.map((m) => ({ md: m })), wx: md.map(() => 50), wy: md.map(() => 0), wz: md.map((m) => -m) };
  const points = Array.from({ length: N }, (_, i) => ({ hole_id: "H", md: at(i + 0.5), color: "#888", label: "Au", layer: "assays", assay: { sym: "Au", from: at(i), to: at(i + 1), value: 1, u: "ppm" } }));
  const intervals = points.map((p) => ({ hole_id: "H", from: p.assay.from, to: p.assay.to, color: "#888", label: "x", layer: "litho" }));
  const c = {
    tracesRef: { current: [trace] }, layers: {}, layerVisible: {}, customLayers: [], customVisible: {}, assays: [], assayElements: [], assayDisplayElements: [], plannedHoles: [], placedSurfaceSamples: [],
    implicitSurfaces: [], implicitMeshesRef: { current: {} }, originRef: { current: { x: 0, y: 0, z: 0 } }, voxelModels: [], structurePicksWithHoleAttitude: [], project: {}, terrain: null, lastLithBlock: null,
    geophysSurveys: [], layerStyles: {}, numericClip: {}, numericSymbology: {}, visibleHoles: {}, layerPrimitivesFor: () => ({ intervals, points, below: points.map((p) => ({ ...p })) }),
    effectiveColor: () => "#000", effectiveLabel: (v) => v, isRowVisible: () => true, pierceSurfaces: () => [], lithUnitColor: () => "#000",
  };
  const p = makeSectionPayload(c)({ x: 0, y: 0 }, { x: 200, y: 0 }, 20, "s", {});
  assert.equal(p.points.length, N); assert.equal(p.intervals.length, N);
  const P = Array.from({ length: N }, (_, i) => ({ x: (i % 50), y: 0, z: 0 })); P.push({ x: 1e5, y: 0, z: 0 });
  const boxes = drilledBoxes(P, { bounds: { xmin: 0, xmax: 1e5, ymin: 0, ymax: 0, zmin: 0, zmax: 0 }, padM: 10, linkM: 100, maxShare: Infinity });
  assert.deepEqual(boxes.map((b) => b.idx.length).sort((a, b) => b - a), [N, 1]);
  assert.equal(pushAll([1], new Float32Array(200000)).length, 200001);
});

test("the halo reads a hole logged every centimetre", () => {
  const rows = Array.from({ length: 150000 }, (_, i) => ({ hole_id: "H", depth: i / 100, gamma: i % 2 }));
  const iv = pointFlagIntervals(rows, "gamma", 1);
  assert.equal(iv.length, 150000); assert.equal(iv.filter((r) => r.value === "gamma").length, 75000);
});

test("no mesh and no per-row list goes into push as arguments again", () => {
  const root = fileURLToPath(new URL("../src/", import.meta.url)), found = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.jsx?$/.test(e.name)) fs.readFileSync(p, "utf8").split("\n").forEach((l, i) => { if (!/^\s*\/\//.test(l) && /\.push\(\.\.\.[\w.]*\b(vertices|positions|indices|triangles|array)\)/.test(l)) found.push(`${path.relative(root, p).split(path.sep).join("/")}`); }); } };
  walk(root);
  assert.deepEqual(found, ["lib/layerCake.js" /* a fault plane's corners */, "lib/viewer/assumedSleeve.js" /* the unsurveyed end of one hole */]);
  for (const [f, re] of [["modules/viewer/sectionPayload.js", /\b(intervals|points|below|planes)\.push\(\.\.\./], ["modules/ViewerModule.jsx", /push\(\.\.\.made\./], ["components/SurfaceMappingPanel.jsx", /push\(\.\.\.cv\.failed/]]) assert.doesNotMatch(src(f), re, f);
});
