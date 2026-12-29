// TASKS.csv #5993 — "Reproject all data" turns grid north, and a block model's blocks stay square to the new grid: its models are marked from 0.1 degree, as the mine
// grid copy marks any turn (#5304). The mark holds the TOTAL turn since the blocks were made: turns add up, and a way back that undoes them clears it. Made-up blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { readFileSync } from "node:fs";
import { installEpsgRegistry, turnGridBearing, bearingTurn, pointTransform } from "../src/lib/reproject.js";
import { emptyFields } from "../src/lib/projectFields.js";
import { tieFromOrigin } from "../src/lib/localGridTie.js";
import { mineGridFields } from "../src/lib/mineGridCopy.js";
import { sectionTrueSize } from "../src/lib/blockModelExport.js";
import { isTurned, blocksRefused, turnedText } from "../src/lib/turnedBlocks.js";
import { blockCalc, calcModelRecord, joinRefusal } from "../src/lib/blockCalc.js";
import { buildModelExportZip } from "../src/lib/modelExport.js";
import React from "react";
import TestRenderer from "react-test-renderer";
import { buildStore, mount, wait } from "./helpers/twoTabStore.mjs";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const B = await buildStore(`export { default as NotOffered } from "./src/components/NotOfferedGrades.jsx";`);
const E9 = 26909, E10 = 26910, E11 = 26911, X = 640000, Y = 6250000; // east part of zone 9, 56.4 N
const cells = () => Array.from({ length: 48 }, (_, n) => ({ x: X + 10 + 20 * (n % 6), y: Y + 10 + 20 * (Math.floor(n / 6) % 4), z: 200 + 10 * Math.floor(n / 24), dx: 20, dy: 20, dz: 10, value: n }));
const model = (more = {}) => ({ id: "v", name: "Au blocks", source: "estimate-idw2", params: { element: "Au", unit: "g/t" }, cells: cells(), ...more });
const live = (list = [model()], epsg = E9) => ({ ...emptyFields(), project: { name: "T", epsg, crsSet: true }, voxelModels: list });
const saved = (v) => JSON.parse(JSON.stringify(v)); // as read back from its file
const go = (list, from, to, opts) => { const r = reprojectProject(live(list, from), from, to, opts); return { models: saved(r.fields.voxelModels), notes: r.report.notes.join(" ") }; };
const between = (from, to, x, y) => { const T = pointTransform(from, to); return bearingTurn(0, turnGridBearing(T, x, y, 0)); };
// a made-up grid turned by deg about the model, given as a transform
const spin = (deg) => ({ transform: (x, y) => { const r = (deg * Math.PI) / 180, u = x - X, v = y - Y; return [X + u * Math.cos(r) + v * Math.sin(r), Y - u * Math.sin(r) + v * Math.cos(r)]; } });
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);

test("the next UTM zone: the model is marked with its turn, and refused where its blocks have to fit one another", () => {
  const { models: [m], notes } = go([model()], E9, E10), want = Math.abs(between(E9, E10, X + 10, Y + 10));
  assert.ok(want > 4 && want < 6, String(want)); assert.ok(isTurned(m)); near(m.turnedDeg, want, 1e-3, "turn");
  assert.ok(blocksRefused(m)); assert.ok(notes.includes(`Block models turned ${want.toFixed(1)}°: Au blocks. Estimate, invert or import them again.`), notes);
  assert.doesNotMatch(notes, /old grid axes/, "one note, not two, about the same model");
});

test("turns add up over two moves, and the way back clears the mark", () => {
  const one = go([model()], E9, E10).models, two = go(one, E10, E11).models, c = one[0].cells[0];
  near(two[0].turnedDeg, Math.abs(between(E9, E10, X + 10, Y + 10) + between(E10, E11, c.x, c.y)), 1e-3, "the sum");
  assert.ok(two[0].turnedDeg > one[0].turnedDeg + 3);
  for (const back of [go(one, E10, E9), go(go(two, E11, E10).models, E10, E9), go(two, E11, E9)]) { assert.ok(!isTurned(back.models[0]), JSON.stringify(back.models[0].turnedDeg)); assert.doesNotMatch(back.notes, /Au blocks/); assert.equal(blocksRefused(back.models[0]), null); }
});

test("under 0.1 degree nothing is marked or said, but it is not forgotten: twice 0.06 is 0.12", () => {
  const at = (deg, list = [model()]) => go(list, E9, E9, spin(deg));
  const a = at(0.06); assert.ok(!isTurned(a.models[0])); assert.doesNotMatch(a.notes, /Au blocks/);
  assert.ok(isTurned(at(0.1).models[0]), "0.1 itself"); assert.ok(isTurned(at(-0.1).models[0]), "either way");
  const b = at(0.06, a.models); near(b.models[0].turnedDeg, 0.12, 1e-3, "twice"); assert.match(b.notes, /turned 0\.1°: Au blocks\./);
  assert.ok(!isTurned(at(-0.06, a.models).models[0])); assert.ok(!isTurned(at(-0.06, b.models).models[0]), "back under the limit");
});

const onGrid = async (list, rotationDeg, epsg = E10) => { const p = live(list, epsg), c = list[0].cells[0]; p.project.mineGrid = { name: "Mine", tie: tieFromOrigin({ lx: 5000, ly: 8000, wx: c.x, wy: c.y, rotationDeg, scale: 1, epsg }) }; const r = await mineGridFields(p); return { models: saved(r.fields.voxelModels), turned: r.turned }; };

test("the mine grid copy adds its turn to the one a model already has, and can undo it", async () => {
  const one = go([model()], E9, E10).models, had = between(E9, E10, X + 10, Y + 10);
  const more = await onGrid(one, 24.3); near(more.models[0].turnedDeg, Math.abs(had + 24.3), 2e-3, "both");
  const same = await onGrid(one, 0); near(same.models[0].turnedDeg, Math.abs(had), 2e-3, "a grid with no turn keeps it"); assert.deepEqual(same.turned, ["Au blocks"]);
  const undone = await onGrid(one, +(-had).toFixed(7)); assert.ok(!isTurned(undone.models[0]), String(undone.models[0].turnedDeg)); assert.deepEqual(undone.turned, []);
  const small = go([model()], E10, E10, spin(0.05)).models; assert.ok(!isTurned(small[0])); assert.ok(isTurned((await onGrid(small, 0)).models[0]), "the mine grid keeps its own limit: any turn");
});

test("what to do about it depends on what the model is; every place that refuses says the model's own", async () => {
  const turned = (source) => go([model({ source })], E9, E10).models[0], [est, inv, imp] = [turned("estimate-ok"), turned("simpeg"), turned("omf")];
  const SAY = { est: "Estimate again: the blocks are turned.", inv: "Invert again: the blocks are turned.", imp: "Import one made in these coordinates: the blocks are turned." };
  for (const s of ["estimate-idw2", "geoml", "calc", "gempy", "kriging-variance", "support-index-idw2"]) assert.equal(turnedText({ source: s }), SAY.est, s);
  for (const s of ["csv", "ubc", "omf", "gocad", "res3dinv", undefined]) assert.equal(turnedText({ source: s }), SAY.imp, String(s));
  for (const [m, say] of [[est, SAY.est], [inv, SAY.inv], [imp, SAY.imp]]) { assert.equal(blocksRefused(m), `Au blocks: ${say}`); assert.deepEqual(await buildModelExportZip(m, E10), { error: say }); assert.equal(joinRefusal(null, m, { firstIrregular: true }), say); }
  const text = (n) => (typeof n === "string" ? n : (n?.children || []).map(text).join("")), r = TestRenderer.create(React.createElement(B.NotOffered, { voxelModels: [est, { ...est, name: "Cu" }, imp] })).toJSON();
  assert.deepEqual([r].flat().map(text), [`"Au blocks", "Cu": ${SAY.est}`, `"Au blocks": ${SAY.imp}`]);
});

test("many models: a few are named and the rest counted; two sizes of turn are two sentences", () => {
  const many = Array.from({ length: 8 }, (_, i) => model({ id: `v${i}`, name: `M${i}` }));
  assert.match(go(many, E9, E9, spin(1.8)).notes, /Block models turned 1\.8°: M0, M1, M2, M3, M4 and 3 more\. Estimate/);
  const two = go([{ ...many[0], gridTurnDeg: 1, turnedDeg: 1 }, many[1]], E9, E9, spin(1.8)).notes; assert.match(two, /turned 2\.8°: M0\./); assert.match(two, /turned 1\.8°: M1\./);
});

test("Maps > A layer, 'its coordinates are really in': the one model is marked, the others are left, and the project's move and way back in the store", async () => {
  const v = await mount(B); v.s.setEpsg(E10); await wait();
  const a = v.s.addVoxelModel({ ...model(), id: undefined, name: "Wrong zone" }); v.s.addVoxelModel({ ...model(), id: undefined, name: "Right" }); await wait();
  const report = await v.s.reprojectObjectTo({ kind: "voxelModels", id: a }, E9); await wait();
  const at = (n) => v.s.voxelModels.find((m) => m.name === n); assert.ok(isTurned(at("Wrong zone"))); assert.ok(!isTurned(at("Right"))); assert.match(report.notes.join(" "), /Block models turned 5\.\d°: Wrong zone\./);
  await v.s.reprojectProjectTo(E11); await wait(); assert.ok(at("Wrong zone").turnedDeg > at("Right").turnedDeg + 3); assert.ok(isTurned(at("Right")));
  await v.s.reprojectProjectTo(E10); await wait(); assert.ok(isTurned(at("Wrong zone")), "still turned from zone 9"); assert.ok(!isTurned(at("Right")), "back where it was made");
});

test("a model marked before the total was kept: the same turn back clears it, another one does not", () => {
  const old = [{ ...model(), turnedDeg: 24.3 }];
  assert.ok(!isTurned(go(old, E9, E9, spin(-24.3)).models[0])); assert.ok(!isTurned(go(old, E9, E9, spin(24.3)).models[0])); assert.ok(isTurned(go(old, E9, E9, spin(-5)).models[0]));
});

test("a single DC / IP line is drawn round its turned cells: not marked, its cells their true size, in feet too", () => {
  const line = (x, y, f = 1) => { const r = (60 * Math.PI) / 180, u = [Math.sin(r), Math.cos(r)]; return { id: "l", name: "Resistivity L1", source: "simpeg", section: { line: "L1", azimuthDeg: 60, u, widthM: 25 * f }, cells: [0, 1].map((i) => ({ x: x + 10 * f * i * u[0], y: y + 10 * f * i * u[1], z: 200, dx: (u[0] * 10 + u[1] * 25) * f, dy: (u[1] * 10 + u[0] * 25) * f, dz: 5, value: 1 })) }; };
  const { models: [m], notes } = go([line(X, Y)], E9, E10), q = sectionTrueSize(m, m.cells[0]);
  assert.ok(!isTurned(m)); assert.doesNotMatch(notes, /Resistivity L1/); near(m.section.azimuthDeg, 60 + between(E9, E10, X, Y), 2e-3, "azimuth"); near(q.ds, 10, 1e-4, "along the line"); near(q.T, 25, 1e-6, "across");
  const FT = 2285, [fx, fy] = pointTransform(E10, FT)(600000, 5350000), k = 3937 / 1200, f = go([line(fx, fy, k)], FT, E10).models[0], g = sectionTrueSize(f, f.cells[0]);
  near(g.ds, 10, 0.02, "feet: along"); near(g.T, 25, 0.03, "feet: across");
});

test("a value calculated from a turned model keeps the total, so its way back clears too", async () => {
  const calc = async (m) => { const inputs = [{ var: "Au", model: m }]; return saved({ id: "c", ...calcModelRecord({ name: "Double", unit: "g/t", formula: "Au * 2", inputs, result: await blockCalc(inputs, "Au * 2") }) }); };
  const c = await calc(go([model()], E9, E10).models[0]); assert.ok(isTurned(c)); assert.ok(!isTurned(go([c], E10, E9).models[0]));
  const s = await calc(go([model()], E9, E9, spin(0.06)).models[0]); assert.ok(!isTurned(s)); assert.ok(isTurned(go([s], E9, E9, spin(0.06)).models[0]));
});
