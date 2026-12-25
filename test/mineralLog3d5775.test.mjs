// TASKS.csv #5775 — a mineral log in the 3D view: over the lithology tube, only where a mineral is recorded; one colour a mineral in every view; no mineral and no
// reading told apart. The log was drawn 1.6 m in radius inside the solid 2.2 m lithology tube: the legend listed it and the hole showed only rock.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { averageReadings, UNIT, OTHER, NO_MINERAL } from "../src/lib/mineralLog/average.js";
import { isMineralLayer, logGapAt, notDrawn, LOG_RADIUS, LOG_OVER } from "../src/lib/mineralLog/names.js";
import { stackFields } from "../src/lib/mineralLog/stack.js";
import { logsShown, gapFields, tipWithLogs } from "../src/lib/mineralLog/hover.js";
import { customCodeColour, customColour, customLegendGroups } from "../src/lib/customColour.js";
import { LAYER_META } from "../src/lib/layers.js";
import { setLight } from "../src/lib/viewer/lightDrawing.js";
import { intervalProto, overProto, PROTO_CROSS, PROTO_PRISM_4 } from "../src/lib/viewer/protos.js";
import { isTubeProto, tubeUniformsFor, setTubeSizes, setTubeOver } from "../src/lib/viewer/tubeShader.js";
import { buildDrillholeScene, BUILT_ROW_KEYS } from "../src/modules/viewer/drillholeScene.js";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";

const row = (hole_id, from, value, pct) => ({ hole_id, from, to: from + 1, value, ...Object.fromEntries(["Kaolinite", "Muscovite", "Epidote", OTHER, NO_MINERAL].map((n) => [n + UNIT, pct[n] || 0])), readings: 100 });
const rows = [
  row("SYN-1", 0, "Kaolinite", { Kaolinite: 60, Epidote: 10, [NO_MINERAL]: 30 }), row("SYN-1", 1, NO_MINERAL, { [NO_MINERAL]: 97, Kaolinite: 3 }), row("SYN-1", 2, "Muscovite", { Muscovite: 50, [NO_MINERAL]: 50 }),
  row("SYN-1", 5, OTHER, { [OTHER]: 80, [NO_MINERAL]: 20 }), row("SYN-2", 0, "Muscovite", { Muscovite: 100 }),
];
const layer = { id: "m", name: "Mineral log: SYN", rows };

test("one colour a mineral: the 3D view, its legend, the strip log's bar and the atlas; no two minerals share one, No mineral's white included", () => {
  assert.ok(isMineralLayer(layer) && !isMineralLayer({ rows: [{ hole_id: "a", from: 0, to: 1, value: "x" }] }) && !isMineralLayer({ rows: [] }));
  const fields = stackFields(layer), of = Object.fromEntries(fields.map((f) => [f.name, f.color]));
  assert.deepEqual(Object.keys(of), ["Epidote", "Kaolinite", "Muscovite", OTHER, NO_MINERAL]);
  assert.equal(new Set(Object.values(of)).size, 5);
  assert.equal(of[NO_MINERAL], "#ffffff");
  for (const [n, c] of Object.entries(of)) { assert.equal(customCodeColour(layer, "value", n), c, n); assert.equal(customColour(layer, {}, { value: n }), c, n); }
  const legend = customLegendGroups([layer])[0].items;
  assert.deepEqual(new Map(legend).get("Muscovite"), of.Muscovite);
  assert.ok(!legend.some(([n]) => n === NO_MINERAL), "no such tube is drawn, so the legend does not list it");
  const svg = buildStripLogSvgMarkup({ holeId: "SYN-1", collars: [{ hole_id: "SYN-1", x: 0, y: 0, z: 0, length: 10 }], layers: { litho: [] }, customTracks: [{ layer, numeric: false }] }).svg;
  assert.ok(svg.includes(`fill="${of.Epidote}"`), "a mineral that leads nowhere has its colour too");
});

test("a sheet that shows some of the holes keys the colours they are drawn in", () => {
  const plain = { id: "p", name: "Unit", rows: [{ hole_id: "SYN-1", from: 0, to: 1, value: "A" }, { hole_id: "SYN-2", from: 0, to: 1, value: "B" }] };
  for (const l of [layer, plain]) {
    const inFrame = l.rows.filter((r) => r.hole_id === "SYN-2");
    for (const [n, c] of customLegendGroups([{ ...l, rows: inFrame, colourRows: l.rows }])[0].items) assert.equal(c, customCodeColour(l, "value", n), `${l.name}: ${n}`);
  }
});

test("drawn over the lithology at any distance, and only where a mineral is recorded", (t) => {
  t.after(() => setTubeSizes(null));
  assert.ok(LOG_RADIUS * Math.cos(Math.PI / 6) > LAYER_META.litho.radius, "a 6-sided tube clears a round one");
  assert.deepEqual(rows.map((r) => notDrawn(null, r)), [false, true, false, false, false]);
  assert.ok(rows.every((r) => !notDrawn({ colourBy: "Kaolinite" + UNIT }, r)), "coloured by a number: a measured 0 is not a gap");
  setLight(true); t.after(() => setLight(false));
  const big = intervalProto("cylinder", 63000), over = overProto(big);
  assert.equal(big, PROTO_CROSS); assert.ok(isTubeProto(over) && over.index.count / 3 === 8, "light drawing: four sides round the rock, not ribbons inside it");
  assert.equal(overProto(intervalProto("cylinder", 300)), PROTO_PRISM_4);
  setTubeOver("m", LOG_OVER);
  for (const s of [null, { mode: "atLeast", px: 6 }, { mode: "fixed", px: 3 }]) { setTubeSizes(s); assert.ok(tubeUniformsFor("m").uTubeMinPx.value > 1.1 * tubeUniformsFor("litho").uTubeMinPx.value, JSON.stringify(s)); }
  setTubeSizes({ mode: "true" }); assert.equal(tubeUniformsFor("m").uTubeMinPx.value, 0);
});

test("where nothing is drawn: no mineral and no reading are told apart, on the tooltip and in Identify", () => {
  assert.deepEqual([0.5, 1.5, 3.5, 5.5, 50].map((d) => logGapAt(layer, "SYN-1", d)?.kind ?? null), [null, "none", "gap", null, "gap"]);
  assert.equal(logGapAt(layer, "SYN-9", 1), null, "a hole with no log: nothing to say");
  const g = new THREE.Group(), litho = new THREE.Group(); g.userData.mineralLog = layer;
  const groups = { litho, m: g }, traces = [{ hole_id: "SYN-1", pts: [{ x: 0, y: 0, z: 0, md: 0 }, { x: 0, y: -100, z: 0, md: 100 }] }];
  const hit = (d, parent = litho) => ({ object: { parent, userData: { holeId: "SYN-1" } }, point: { x: 2, y: -d, z: 0 } });
  assert.equal(tipWithLogs("SYN-1", hit(1.5), groups, traces), "SYN-1\nMineral log: SYN: No mineral");
  assert.equal(tipWithLogs("SYN-1", hit(3.5), groups, traces), "SYN-1\nMineral log: SYN: no reading");
  assert.equal(tipWithLogs("SYN-1", hit(0.5), groups, traces), "SYN-1");
  assert.deepEqual(gapFields(logsShown(groups), "SYN-1", hit(1.5).point, traces), [["Mineral log: SYN", "No mineral (97 %)"]]);
  g.visible = false;
  assert.equal(tipWithLogs("SYN-1", hit(1.5), groups, traces), "SYN-1", "a hidden log says nothing");
});

test("the scene: the log outside the lithology's tubes, none where no mineral is recorded, all of them when coloured by a number, and back", async () => {
  const ctx2d = new Proxy({}, { get: (t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };
  const groups = {}, ref = () => ({ current: null }), noop = () => {};
  for (const k of [...BUILT_ROW_KEYS, "holes", "hole_labels", "assay", "geophys_pts", "surface_samples"]) groups[k] = new THREE.Group();
  const log = [], litho = [], other = [];
  for (const id of ["SYN-1", "SYN-2"]) for (let i = 0; i < 40; i++) {
    log.push(row(id, i, i % 4 === 3 ? NO_MINERAL : "Kaolinite", i % 4 === 3 ? { [NO_MINERAL]: 100 } : { Kaolinite: 80, [NO_MINERAL]: 20 }));
    litho.push({ hole_id: id, from: i, to: i + 1, value: "AND" }); other.push({ hole_id: id, from: i, to: i + 1, value: "x" });
  }
  const m = { id: "m", name: "Mineral log: SYN", rows: log, group: new THREE.Group() }, plain = { id: "p", name: "Unit", rows: other, group: new THREE.Group() };
  m.group.name = "m"; plain.group.name = "p"; Object.assign(groups, { m: m.group, p: plain.group });
  const ctx = {
    tracesRef: { current: [] }, layerGroupsRef: { current: groups }, buildDefer: { skip: () => false }, desurveyMethod: "minimumCurvature", rebuildSeq: 0,
    collars: ["SYN-1", "SYN-2"].map((hole_id, i) => ({ hole_id, x: i * 50, y: 0, z: 100, azimuth: 0, dip: -90, length: 40 })), survey: [], layers: { litho }, layerStyles: {}, customLayers: [m, plain],
    boundaries: [], mapLayers: [], rasters: [], voxelModels: [], omfObjects: [], surfaceStructures: [], placedSurfaceSamples: [],
    originRef: ref(), bgColorRef: ref(), collarMaterialRef: ref(), hasAutoFitRef: ref(), holeLabelAnchorsRef: ref(), holeLabelModeRef: { current: "off" }, lastHoleTraceCountRef: ref(), lastTracesRef: ref(),
    applyHoleVisibilityRef: { current: noop }, buildAssaySpheresRef: { current: noop }, buildGeophysPtsRef: { current: noop }, buildSurfaceSamplesRef: { current: noop },
    pointBuildersStale: () => [false, false, false], isRowVisibleForBuild: () => true, effectiveLabel: (k, v) => v, baseColorForBuild: () => "#888888", numericRange: () => null,
  };
  const build = (layerStyles) => buildDrillholeScene(new Proxy({ ...ctx, layerStyles }, { get: (t, k) => (k in t ? t[k] : noop) }));
  const drawn = (g) => { const b = g.children.find((c) => c.userData.compact), a = b.instanceMatrix.array; return { n: b.count, r: Math.hypot(a[0], a[1], a[2]), tips: b.userData.compact.rows.map((u) => u.tip) }; };
  await build({});
  assert.deepEqual([drawn(m.group).n, drawn(plain.group).n, drawn(groups.litho).n], [60, 80, 80]);
  assert.ok(drawn(m.group).r > drawn(groups.litho).r && Math.abs(drawn(plain.group).r - 1.6) < 1e-5, "other custom layers are drawn as before");
  assert.ok(!drawn(m.group).tips.some((t) => t.includes(NO_MINERAL)));
  assert.equal(m.group.userData.mineralLog, m); assert.equal(plain.group.userData.mineralLog, undefined);
  await build({ "custom:m": { colourBy: "Kaolinite" + UNIT } });
  assert.equal(drawn(m.group).n, 80, "coloured by a number: every length");
  await build({ "custom:m": { color: "#ff0000" } });
  assert.equal(drawn(m.group).n, 60, "one colour: the lengths with a mineral again");
});
