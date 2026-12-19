// TASKS.csv #5248 — a rerun of the same stack replaces its own incrop layer, matched by the stack that made it, not by the layer's name
// (a folded case's rerun built one top fewer, so the name changed and the old layer stayed beside the new one). The user's width,
// opacity, visibility, unit colours and a name they gave are kept; other stacks' layers and imported layers are untouched. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { incropLayer, incropRerun, INCROP_TOOL } from "../src/lib/incropLines.js";

const line = [[[0, 0, 5], [10, 0, 5]]];
const tops = (units, opts) => incropLayer(units.map((u, i) => ({ unit: `Top of ${u}`, color: `#00000${i}`, lines: line })), opts);
const nameOf = (units) => `Incrop lines (${units.map((u) => `Top of ${u}`).join(", ")})`;
const stack = ["SLT", "SST", "LST", "MDS", "VOL"], key = "stack:LST|MDS|SLT|SST|VOL";
// a layer as v0.2.29 saved it (no stack key), restyled by the user
const legacy = { ...tops(stack, { name: nameOf(stack) }), id: "L1", lineWidth: 5, opacity: 0.5, visible: false };
delete legacy.provenance.stack;
legacy.categories = legacy.categories.map((c) => (c.value === "Top of SST" ? { ...c, color: "#ff0000", visible: false } : c));

test("#5248 the same stack's rerun with a top fewer updates its old layer in place and keeps the user's style", () => {
  const now = tops(stack.slice(1), { name: nameOf(stack.slice(1)), stack: key });
  assert.equal(now.provenance.stack, key);
  const r = incropRerun([legacy], now, { stackKey: key, stackUnits: stack });
  assert.equal(r.add, null); assert.deepEqual(r.remove, []);
  assert.equal(r.update.id, "L1");
  const p = r.update.patch;
  for (const k of ["lineWidth", "opacity", "visible"]) assert.ok(!(k in p), `${k} is the user's`);
  assert.equal(p.name, nameOf(stack.slice(1))); assert.equal(p.provenance.stack, key);
  assert.deepEqual(p.categories.map((c) => c.value), ["Top of SST", "Top of LST", "Top of MDS", "Top of VOL"]);
  assert.equal(p.categories[0].color, "#ff0000"); assert.equal(p.categories[0].visible, false);
  assert.equal(p.categories[1].color, "#000002", "every unit keeps the colour its layer had");
});

test("#5248 other stacks' layers, imported layers and an old layer of other units are untouched", () => {
  const other = { ...tops(["SST", "LST"], { name: nameOf(stack.slice(1)), stack: "stack:LST|SST" }), id: "L2" };
  const imported = { name: nameOf(stack.slice(1)), geomType: "polyline", features: [], id: "L3" };
  const oldOther = { ...tops(["SST", "CGL"], { name: nameOf(["SST", "CGL"]) }), id: "L4" };
  const now = tops(stack.slice(1), { name: nameOf(stack.slice(1)), stack: key });
  const r = incropRerun([other, imported, oldOther], now, { stackKey: key, stackUnits: stack });
  assert.equal(r.add, now); assert.equal(r.update, null); assert.deepEqual(r.remove, []);
});

test("#5248 a keyed layer is found by its stack whatever its name; copies of it go", () => {
  const a = { ...tops(stack, { name: nameOf(stack), stack: key }), id: "A" }, b = { ...tops(stack, { name: nameOf(stack), stack: key }), id: "B", name: "Incrop, my map" };
  const now = tops(stack.slice(2), { name: nameOf(stack.slice(2)), stack: key });
  const r = incropRerun([a, b], now, { stackKey: key, stackUnits: stack });
  assert.equal(r.update.id, "B", "the newest"); assert.deepEqual(r.remove, ["A"]);
  assert.ok(!("name" in r.update.patch), "a name the user gave is kept");
});

test("#5248 a run that is not a stack replaces by name as before, never a stack's layer", () => {
  const keyed = { ...tops(["SST"], { name: nameOf(["SST"]), stack: "stack:SST|SLT" }), id: "K" }, byName = { ...tops(["SST"], { name: nameOf(["SST"]) }), id: "N" };
  const now = tops(["SST"], { name: nameOf(["SST"]) });
  assert.equal(now.provenance.stack, undefined);
  const r = incropRerun([keyed, byName], now);
  assert.equal(r.update.id, "N"); assert.deepEqual(r.remove, []);
  assert.equal(incropRerun([], now).add, now);
  assert.equal(byName.provenance.tool, INCROP_TOOL);
});

test("#5248 the stack run keys its incrop layer and the run updates in place", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(runs, /ic\.incropRerun\(mapLayers, layer, \{ stackKey: stackOpts\.incropStack\?\.key, stackUnits: stackOpts\.incropStack\?\.units \}\)/);
  assert.match(runs, /updateMapLayer\(r\.update\.id, r\.update\.patch\)/);
  const stackRun = runs.slice(runs.indexOf("const runStackModel"));
  assert.match(stackRun, /incropStack: \{ key: `stack:\$\{/);
  assert.match(readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"), /addMapLayer: store\.addMapLayer, removeMapLayer, updateMapLayer/);
});
