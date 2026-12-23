// A bent section's models: surfaces and block models cut leg by leg by the straight section's builder, and the model backdrop read along the line.
import test from "node:test";
import assert from "node:assert/strict";
import { makeSectionPayload } from "../src/modules/viewer/sectionPayload.js";
import { buildBentPayload } from "../src/modules/viewer/bentSectionPayload.js";
import { sectionGrid } from "../src/lib/modelSection.js";

// scene = world (origin 0): x = E, y = z, z = -N. A flat surface at elevation 50 from E -10..210, N -10..110
const quad = [[-10, -10], [210, -10], [210, 110], [-10, -10], [210, 110], [-10, 110]].flatMap(([e, n]) => [e, 50, -n]);
const mesh = { visible: true, geometry: { attributes: { position: { array: new Float32Array(quad) } }, index: null }, userData: { tip: "Top" } };
const cell = { x: 100, y: 50, z: 10, dx: 10, dy: 10, dz: 10, value: 1 };
const c = {
  tracesRef: { current: [] }, layers: {}, layerVisible: {}, customLayers: [], customVisible: {}, assays: [], assayElements: [], assayDisplayElements: [], plannedHoles: [], placedSurfaceSamples: [],
  implicitSurfaces: [{ id: "s", name: "Top" }], implicitMeshesRef: { current: { s: mesh } }, originRef: { current: { x: 0, y: 0, z: 0 } },
  voxelModels: [{ id: "v", name: "Blocks", cells: [cell], min: 0, max: 2 }], structurePicksWithHoleAttitude: [], project: {}, terrain: null, lastLithBlock: null,
  geophysSurveys: [], layerStyles: {}, numericClip: {}, numericSymbology: {}, visibleHoles: new Set(), layerPrimitivesFor: () => ({ intervals: [], points: [] }), effectiveColor: () => "#000", effectiveLabel: (v) => v,
  isRowVisible: () => true, pierceSurfaces: () => [], lithUnitColor: () => "#000",
};
const road = { vertices: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], corridor: 20 };

test("a surface is cut along every leg, and each leg's piece stays on its own stretch of the line", () => {
  const [top] = buildBentPayload(makeSectionPayload, c, road).surfaceTraces;
  assert.ok(top, "the surface is on the section");
  for (const [l0, z0, l1, z1] of top.segs) { assert.ok(Math.abs(z0 - 50) < 1e-6 && Math.abs(z1 - 50) < 1e-6); assert.ok(Math.min(l0, l1) >= -1e-6 && Math.max(l0, l1) <= 200 + 1e-6, `${l0}..${l1}`); }
  const covered = top.segs.map(([l0, , l1]) => Math.abs(l1 - l0)).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(covered - 200) < 1e-3, `the whole line once: ${covered}`);
});

test("a block on the second leg is drawn at its distance along the line", () => {
  const [blocks] = buildBentPayload(makeSectionPayload, c, road).voxelSlices;
  assert.equal(blocks.rects.length, 1);
  assert.deepEqual([blocks.rects[0].l0, blocks.rects[0].l1], [145, 155]);
});

test("the backdrop's points are read on the line itself", () => {
  const grid = sectionGrid({ x: 0, y: 0 }, { x: 200, y: 0 }, 0, 10, { minSpacing: 10, at: (l) => (l <= 100 ? { x: l, y: 0 } : { x: 100, y: l - 100 }) });
  const last = grid.nodes.at(-1);
  assert.deepEqual([last.x, last.y], [100, 95]);
});

test("the model's block is read along the bent line, and its picture is as long as the line", () => {
  // the canvas the picture is drawn on, enough of it for node
  let drawn;
  globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
  globalThis.document = { createElement: () => ({ getContext: () => ({ putImageData: (img) => { drawn = img; } }), toDataURL: () => "data:," }) };
  // two units side by side: west of E 90 and east of it. Only the second leg (E 100) and the first leg's end are east
  const block = { extent: [0, 180, -10, 110, 0, 20], resolution: [2, 1, 1], ids: [1, 2], labels: ["West", "East"] };
  const lastLithBlock = { block, origin: { x: 0, y: 0, z: 0 }, units: [{ name: "West" }], title: "m", when: "now" };
  const out = buildBentPayload(makeSectionPayload, { ...c, lastLithBlock, lithUnitColor: (lb, u) => (u === "East" ? "#ff0000" : "#0000ff") }, road);
  assert.equal(out.modelBackdrop.len, 200);
  const red = (x) => drawn.data[(x * 4)] === 255;
  assert.deepEqual([red(Math.floor(drawn.width * 0.2)), red(Math.floor(drawn.width * 0.95))], [false, true], "the far end of the second leg is in the eastern unit");
});

test("a one-leg bent line cuts a surface and blocks exactly as the straight section does (inside the line's length)", () => {
  const a = { x: 0, y: 0 }, b = { x: 200, y: 40 };
  const blocks = { id: "v", name: "Blocks", min: 0, max: 2, cells: [cell, { x: 2, y: 3, z: 10, dx: 10, dy: 10, dz: 10, value: 2 }, { x: 60, y: 12, z: 30, dx: 8, dy: 8, dz: 8, value: 1 }] };
  const ctx = { ...c, voxelModels: [blocks] };
  const straight = makeSectionPayload(ctx)(a, b, 60);
  const bent = buildBentPayload(makeSectionPayload, ctx, { vertices: [a, b], corridor: 60 });
  const len = Math.hypot(b.x - a.x, b.y - a.y), in01 = (l) => Math.max(0, Math.min(len, l));
  const rects = (p) => p.voxelSlices[0].rects.map((r) => [in01(r.l0), in01(r.l1), r.z0, r.z1, r.color].map((v) => (typeof v === "number" ? +v.toFixed(6) : v)));
  assert.deepEqual(rects(bent), rects(straight));
  const segs = (p) => p.surfaceTraces[0].segs.map(([l0, z0, l1, z1]) => [in01(l0), z0, in01(l1), z1].map((v) => +v.toFixed(6))).filter((s) => s[0] !== s[2]);
  assert.deepEqual(segs(bent), segs(straight));
});
