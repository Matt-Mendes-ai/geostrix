// TASKS.csv #5516 — the Forward model tab's Geology card on an imported block model, over the real store with a stand-in engine. Made-up model and survey.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, words, started, ends } from "./helpers/inversionPane.mjs";
import { guessBlockModelMapping, importBlockModelAttrs } from "../src/lib/blockModelCsv.js";
import { unitLook } from "../src/lib/unitLook.js";

// a slab under the survey: ore in the middle, a block row without a unit, a stope, a grade everywhere but in the waste
const rows = [];
for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) for (let k = 0; k < 4; k++) rows.push({ X: 500000 + i * 50 + 25, Y: 6200000 + j * 50 + 25, Z: 612.5 + k * 25, AU: k ? 0.1 + rows.length * 0.013 : "", LITH: i === 0 ? "" : i > 2 && i < 5 && j > 2 && j < 5 ? (k === 3 && j === 3 ? "Stope" : "Sulphide") : "Andesite" });
const imported = (name, rs = rows) => { const [m] = importBlockModelAttrs(rs, name, guessBlockModelMapping(Object.keys(rs[0]), rs).mapping, ["AU"], 1e6); return { name, source: "csv", cells: m.cells, min: 0, max: 4, ...(m.rockUnits ? { rockUnits: m.rockUnits } : {}) }; };
const all = (p, f) => p.v.root.findAll(f), text = (p) => words(p.v.root);
const press = async (p, re, type = "button") => { const b = all(p, (n) => n.type === type && re.test(words(n)))[0]; assert.ok(b, String(re)); b.props.onClick(); await wait(); };
const box = (p, label) => all(p, (n) => n.props?.["aria-label"] === label && n.props.onChange && "value" in n.props)[0]?.props;
const pick = (p, label) => all(p, (n) => n.props?.label === label && n.props.options)[0]?.props;
const go = (p) => p.step().action;
const terrain = { bbox: [499000, 6199000, 502000, 6202000], gridW: 2, gridH: 2, elevations: [700, 700, 700, 700], noDataMask: null };
const type = async (p, label, v) => { box(p, label).onChange(v); await wait(); };

test("#5516 an imported model: its unit column, a density each, air by a click, and the blocks sent", async () => {
  const p = await pane(705);
  const id = (name) => p.v.s.voxelModels.find((m) => m.name === name).id;
  p.v.s.addTerrain(terrain); p.v.s.addVoxelModel(imported("mine (AU)")); await wait();
  await p.choose("grav.csv");
  p.all(p.body("data")).find((e) => e.type === "input" && e.props.type === "checkbox").props.onChange({ target: { checked: true } });
  p.field("Station heights", "data").onChange("sensor"); await wait();
  p.field("Core cell").onChange(25); await wait(); p.field("Model depth").onChange(400); await wait();
  await press(p, /^Forward/); await until(() => all(p, (n) => n.type === "button" && n.props["data-square"]).length === 4, "the squares");
  await press(p, /^Geology$/);
  assert.ok(pick(p, "Rock units from"), text(p));
  assert.deepEqual(pick(p, "Rock units from").options.map((o) => o[1]), ["Choose…", "LITH · text · 3 units", "AU · 192 values"]);
  assert.equal(go(p).disabled, true, "no column yet");
  pick(p, "Rock units from").onChange("AU"); await wait();
  assert.match(text(p), /192 different values/); assert.match(text(p), /AU looks like a measurement, not rock units/);
  assert.equal(go(p).disabled, true);
  pick(p, "Rock units from").onChange("LITH"); await wait();
  assert.match(text(p), /256 blocks/, "also those without a grade"); assert.match(text(p), /64 not drawn: no value/, "and it says why that is more than the 3D view's"); assert.match(text(p), /32 blocks without a unit/); assert.match(text(p), /13 %\u2069 of the volume, counted as background/);
  await type(p, "Andesite (g/cm³)", 2.7); await type(p, "Sulphide (g/cm³)", 4.1); await type(p, "Background (g/cm³)", 2.67);
  assert.match(text(p), /1 without a value/); assert.equal(go(p).disabled, true, "the stope has no value: not taken as air by itself");
  await press(p, /^Air\?$/);
  assert.equal(go(p).disabled, false);
  assert.match(text(p), /Air counts under the terrain only/);
  const n = started.length; await go(p).onClick(); await until(() => started.length > n, "the run");
  const cells = started.at(-1).model.cells, by = (c) => cells.filter((r) => Math.abs(r[6] - c) < 1e-9).length;
  assert.deepEqual([by(0.03), by(1.43), by(-2.67), cells.length], [208, 14, 2, 224]);
  // a value for the blocks without a unit
  await press(p, /^Give them a value$/); await type(p, "No unit (g/cm³)", 2.5);
  assert.doesNotMatch(text(p), /counted as background/);
  const k = started.length; await go(p).onClick(); await until(() => started.length > k, "the second run");
  assert.equal(started.at(-1).model.cells.filter((r) => Math.abs(r[6] + 0.17) < 1e-9).length, 32);
  // kept in the project, and only offered to another model
  assert.deepEqual(p.v.s.project.forwardValues[0], { id: id("mine (AU)"), model: "mine (AU)", column: "LITH", method: "grav", background: "2.67", units: { Andesite: "2.7", Sulphide: "4.1", Stope: "air" }, none: "2.5" });
  p.v.s.addVoxelModel(imported("mine two (AU)")); p.v.s.addVoxelModel(imported("old", rows.map(({ LITH, ...r }) => r))); await wait();
  pick(p, "Model").onChange(id("mine two (AU)")); await wait(); pick(p, "Rock units from").onChange("LITH"); await wait();
  assert.equal(box(p, "Sulphide (g/cm³)").value, "");
  await press(p, /^Use the values of mine \(AU\)$/);
  assert.deepEqual(["Andesite", "Sulphide", "Background", "Stope"].map((u) => box(p, `${u} (g/cm³)`).value), ["2.7", "4.1", "2.67", ""]);
  pick(p, "Model").onChange(id("mine (AU)")); await wait();
  assert.equal(box(p, "No unit (g/cm³)").value, "2.5", "its own values are there again");
  pick(p, "Model").onChange(id("old")); await wait();
  assert.match(text(p), /No rock units in this model\. Imported before v0\.2\.49\? Import its file again\./); assert.equal(go(p).disabled, true);
  assert.equal(pick(p, "Rock units from"), undefined);
  // a file with nothing but rock units: a model of units, ready at the column it draws
  const bare = rows.map(({ AU, ...r }) => r), g = guessBlockModelMapping(Object.keys(bare[0]), bare), [m] = importBlockModelAttrs(bare, "units", g.mapping, g.defaultAttributes, 1e6);
  p.v.s.addVoxelModel({ name: "units (LITH)", source: "csv", cells: m.cells, rockUnits: m.rockUnits, ...unitLook(m.units) }); await wait();
  pick(p, "Model").onChange(id("units (LITH)")); await wait();
  assert.equal(pick(p, "Rock units from").value, "LITH"); assert.match(text(p), /256 blocks/); assert.match(text(p), /32 not drawn: no value/);
  await press(p, /^Use the values of mine/); await press(p, /^Air\?$/);
  assert.equal(go(p).disabled, false);
});

test("#5516 with no terrain the result says the air was left out, not that it counted", async () => {
  const p = await pane(705);
  p.v.s.addVoxelModel(imported("mine (AU)")); await wait(); await p.choose("grav.csv");
  p.all(p.body("data")).find((e) => e.type === "input" && e.props.type === "checkbox").props.onChange({ target: { checked: true } });
  p.field("Station heights", "data").onChange("sensor"); await wait();
  p.field("Core cell").onChange(25); await wait(); p.field("Model depth").onChange(400); await wait();
  await press(p, /^Forward/); await until(() => all(p, (n) => n.type === "button" && n.props["data-square"]).length === 4, "the squares"); await press(p, /^Geology$/);
  pick(p, "Rock units from").onChange("LITH"); await wait();
  await type(p, "Andesite (g/cm³)", 2.7); await type(p, "Sulphide (g/cm³)", 4.1); await type(p, "Background (g/cm³)", 2.67); await press(p, /^Air\?$/);
  assert.match(text(p), /No terrain: air is left out/);
  const n = started.length; await go(p).onClick(); await until(() => started.length > n, "the run");
  assert.ok(started.at(-1).model.cells.every((c) => c[6] > 0), "no air in the run");
  const stations = started.at(-1).stations;
  ends.at(-1)({ kind: "forward", body: "model", method: "grav", rmsObserved: 0.2, runs: [{ predicted: stations.map(() => 0.1), baseLevel: 0, rmsResidual: 0.1, correlation: 0.5, modelCells: 40, volumeRatio: 1 }] }); await wait(200);
  assert.match(text(p), /Stope \(left out\)/); assert.match(text(p), /Sulphide 4\.1 \(contrast \+1\.43\)/); assert.doesNotMatch(text(p), /Stope 0 \(contrast/);
});

test("#5304 a model turned onto a mine grid keeps its units and is not forward-modelled: its blocks leave gaps and overlaps", async () => {
  const p = await pane(705);
  p.v.s.addTerrain(terrain); p.v.s.addVoxelModel({ ...imported("mine (AU)"), turnedDeg: 24.3 }); await wait(); await p.choose("grav.csv"); await wait();
  await press(p, /^Forward/); await until(() => all(p, (n) => n.type === "button" && n.props["data-square"]).length === 4, "the squares");
  await press(p, /^Geology$/);
  assert.match(text(p), /A rotated block model cannot be forward-modelled/);
  assert.equal(pick(p, "Rock units from"), undefined); assert.equal(go(p).disabled, true);
});
