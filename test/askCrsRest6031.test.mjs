// TASKS.csv #6031 — Res3DInv .inv, OMF and .geoh5 files with no block model ask for the project's CRS too (Matt, 2026-12-29: "yes"). The real panels over the real store, made-up files.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { makeInv } from "./helpers/res3dinv.mjs";
import { writeOMF } from "../src/lib/omfWriter.js";
import { importCornersXY } from "../src/modules/viewer/importPipelineCrs.js";

const B = await buildStore(`export { default as Blocks } from "./src/components/BlockModelsPane.jsx"; export { default as Omf } from "./src/components/OmfPane.jsx"; export { askBlockModels } from "./src/lib/blockModelLinks.js";`);
const events = new EventTarget();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
globalThis.document ??= { activeElement: null, body: {}, documentElement: {}, createElement: () => ({}), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };

async function open(t, which, before = null) {
  const asked = [], v = await mount(B), on = (e) => { asked.push({ ...e.detail, had: v.s.voxelModels.length + v.s.omfObjects.length }); e.detail.resolve(null); };
  window.addEventListener("geostrix-request-project-crs", on); t.after(() => window.removeEventListener("geostrix-request-project-crs", on));
  if (before) { await before(v); await wait(); }
  v.put(() => React.createElement(B[which], { onClose() {} }));
  await until(() => v.root.findAll((n) => n.props?.["data-step-pane"])[0], "the panel"); await wait();
  return { v, asked, xy: () => asked.map((a) => a.points.map((p) => [p.x, p.y])) };
}
const inv = (xs = [500000, 500050, 500100], ys = [7000000, 7000050, 7000100]) => new File([makeInv({ xs, ys, depths: [0, 10], value: (k, i, j) => 10 + i + j, iterations: 1 })], "made_up.inv");
const ubc = () => [new File(["2 2 2\n500000 6000000 300\n10 10\n10 10\n10 10\n"], "made_up.msh"), new File(["1\n2\n3\n4\n5\n6\n7\n8\n"], "made_up.den")];
const omf = async () => new File([await writeOMF({ name: "made up", elements: [{ type: "surface", name: "Base", vertices: [498000, 6502000, 100, 498100, 6502000, 100, 498000, 6502080, 90], triangles: [0, 1, 2] }] })], "made_up.omf");
const pick = async (v, accept, file) => { const i = v.root.findAll((n) => n.type === "input" && n.props.accept === accept)[0]; assert.ok(i, accept); i.props.onChange({ target: { files: [file], value: "" } }); };

test("a Res3DInv .inv: asked once for its two models, before either is stored, with its corners", async (t) => {
  B.askBlockModels("files", [inv()]);
  const p = await open(t, "Blocks");
  await until(() => p.v.s.voxelModels.length === 2, "the two models");
  assert.deepEqual(p.xy(), [[[500000, 7000000], [500100, 7000000], [500000, 7000100], [500100, 7000100]]]);
  assert.equal(p.asked[0].had, 0); assert.match(p.asked[0].reason, /^made_up\.inv: /);
});
test("a .inv picked with a UBC mesh and its model: one question for the three files", async (t) => {
  B.askBlockModels("files", [inv(), ...ubc()]);
  const p = await open(t, "Blocks");
  await until(() => p.v.s.voxelModels.length === 3, "three models"); assert.deepEqual(p.asked.map((a) => a.had), [0]);
});
test("a .inv in distances along its lines is no map place: not asked, and it leaves the question to the mesh picked with it", async (t) => {
  B.askBlockModels("files", [inv([0, 50, 1200], [0, 400, 800])]);
  const p = await open(t, "Blocks");
  await until(() => p.v.s.voxelModels.length === 2, "the two models"); assert.equal(p.asked.length, 0);
  p.v.put(() => null); await wait(); B.askBlockModels("files", [inv([0, 50, 1200], [0, 400, 800]), ...ubc()]);
  const q = await open(t, "Blocks");
  await until(() => q.v.s.voxelModels.length === 3, "three models"); assert.deepEqual(q.asked.map((a) => a.reason.split(":")[0]), ["made_up.msh"]);
});
test("numbers that could be degrees are not asked about, as in the tables' imports", async (t) => {
  B.askBlockModels("files", [new File(["2 2 2\n10 20 300\n10 10\n10 10\n10 10\n"], "small.msh"), ubc()[1]]);
  const p = await open(t, "Blocks");
  await until(() => p.v.s.voxelModels.length === 1, "the model"); assert.equal(p.asked.length, 0);
});
test("an OMF with only a surface: asked once, before it is stored; not in a project with a CRS", async (t) => {
  const p = await open(t, "Omf"); await pick(p.v, ".omf", await omf());
  await until(() => p.v.s.omfObjects.length === 1, "the surface");
  assert.deepEqual(p.xy(), [[[498000, 6502000], [498100, 6502000], [498000, 6502080], [498100, 6502080]]]); assert.equal(p.asked[0].had, 0);
  const q = await open(t, "Omf", (v) => v.s.setEpsg(28351)); await pick(q.v, ".omf", await omf());
  await until(() => q.v.s.omfObjects.length === 1, "the surface"); assert.equal(q.asked.length, 0);
});
test("the corners of what a file holds: objects with their origin, block models, both; a file with neither (drillholes only: the collars' import asks) has none", () => {
  const o = { origin: [1000, 2000, 0], vertices: [0, 0, 5, 40, 30, 5] }, m = { cells: [{ x: 1100, y: 2100, dx: 20, dy: 20 }] };
  const xy = (r) => importCornersXY({ omfObjects: [], voxelModels: [], ...r })?.map((p) => [p.x, p.y]) ?? null;
  assert.deepEqual(xy({ omfObjects: [o] }), [[1000, 2000], [1040, 2000], [1000, 2030], [1040, 2030]]);
  assert.deepEqual(xy({ omfObjects: [o], voxelModels: [m] }), [[1000, 2000], [1110, 2000], [1000, 2110], [1110, 2110]]);
  assert.equal(xy({}), null);
});
