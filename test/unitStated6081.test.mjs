// TASKS.csv #6081 (Codex's desktop campaign of v0.2.49, finding 5) — the 3D legend of an inverted line read "Resistivity (ohm·m) — ... · unit not stated". Every model and grid
// GeoStrix makes says its own unit; an imported one that gives none still says so. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { voxelLegendGroups, rasterLegendGroups, geophysLegendGroups, legendGroupsToItems } from "../src/lib/legendGroups.js";
import { resultToVoxelModel } from "../src/lib/inversion.js";
import { reciprocalModel } from "../src/lib/reciprocalModel.js";
import { SURVEY_METHODS } from "../src/lib/geophysSurveys.js";
import { isUnit, unitIn, modelUnit } from "../src/lib/unitText.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const NOT = /not stated/;
const cells = Array.from({ length: 12 }, (_, i) => ({ x: i * 10, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: 1 + i }));
const model = (o) => ({ id: "m", min: 1, max: 12, cells, ...o }), label = (o) => voxelLegendGroups([model(o)])[0].label;

test("#6081 a line or 3D model GeoStrix inverted never says its unit is not stated, on the screen or on a sheet", () => {
  // the properties the DC / IP panels write, read from their code: a new one is tested too
  const dcip = [...new Set(["DcipPanel.jsx", "DcipMergePanel.jsx", "Dcip3dPanel.jsx", "Dcip3dArrayPanel.jsx"].flatMap((f) => [...read(`../src/components/${f}`).matchAll(/"((?:Resistivity|Chargeability|IP phase)[^"]*\([^"()]+\))"/g)].map((m) => m[1])))].filter((p) => !/optional|uncertainty|error/.test(p));
  for (const p of ["Chargeability (mV/V)", "IP phase (mrad)", "Resistivity (ohm·m)"]) assert.ok(dcip.includes(p), p);
  for (const property of dcip) for (const tail of ["DC line 4", "DC line 4, extrapolated to the model depth", "DC lines merged (3)", "3D (copy)"]) {
    const m = { source: "simpeg", property, name: `${property} — ${tail}`, params: { voxel: "cells" } };
    assert.equal(label(m), m.name);
    assert.ok(!legendGroupsToItems(voxelLegendGroups([model(m), model({ ...m, id: "n" })])).some((r) => NOT.test(r[0])), "Layout's rows");
    assert.equal(label({ ...m, name: "Renamed" }), `Renamed — ${property}`, "renamed: the property says it");
  }
  const c = { value: [1, 2], x: [0, 1], y: [0, 0], z: [0, 0], dx: [1, 1], dy: [1, 1], dz: [1, 1], support: [1, 1] };
  for (const r of [{ method: "mag" }, { method: "grav" }, { method: "mag", style: "compact" }, { method: "mag", magModel: "vector" }]) {
    const m = resultToVoxelModel({ ...r, cells: c }, { surveyName: "S1" });
    assert.doesNotMatch(label({ ...m, cells }), NOT); assert.ok(isUnit(modelUnit(m)), m.property);
  }
  const back = reciprocalModel(model({ source: "gocad", name: "V — sigma (S/m)", unit: "S/m", property: "Conductivity (S/m)", propertyChosen: true })).model;
  assert.equal(modelUnit(back), "ohm·m", "1 / x has the new unit, not the file's"); assert.doesNotMatch(label({ ...back, cells }), NOT);
});

test("#6081 the shares and the entropy of a model run many times are GeoStrix's own", () => {
  for (const name of ["P(BIF): share of 50 realizations", "Entropy (bits): Pile, 50 realizations"]) assert.equal(label({ source: "gempy-ensemble", name, max: 1, min: 0 }), name);
});

test("#6081 an imported model that gives no unit still says so; brackets that hold no unit are not one", () => {
  for (const name of ["Resistivity", "Resistivity (along a surface)", "Resistivity (copy)", "Resistivity (copy 2)", "Block (chg)", "Model (value)", "Zone (A)", "Lens (S)", "Pit (10 m)", "Shell (MS)", "Run (NT)", "Model ()"])
    assert.equal(label({ source: "omf", name }), `${name} · unit not stated`);
  assert.equal(label({ source: "gocad", name: "V — Au", property: "Au" }), "V — Au · unit not stated");
  assert.equal(label({ source: "gocad", name: "V — Au (none)", property: "Au", unit: "none" }), "V — Au (none) · unit not stated");
  // the import read the property from the file's name, a guess: the file has no unit. Once the user says what the values are, there is one
  const g = { source: "ubc", name: "inv_chg_08", property: "Chargeability (mV/V)" };
  assert.match(label(g), NOT); assert.equal(label({ ...g, propertyChosen: true }), "inv_chg_08 — Chargeability (mV/V)");
  assert.match(label({ ...g, propertyChosen: true, property: "Conductor index" }), NOT, "typed with no unit");
});

test("#6081 an imported model whose file, column or property names the unit does not say it is missing", () => {
  assert.equal(label({ source: "csv", name: "blocks (Resistivity (ohm.m))", property: "Resistivity (ohm·m)" }).endsWith("not stated"), false);
  assert.equal(label({ source: "gocad", name: "V — Density (g/cm3)", property: "Density", unit: "g/cm3" }), "V — Density (g/cm3)");
  assert.equal(label({ source: "gocad", name: "Renamed", property: "Density", unit: "g/cm3" }), "Renamed — Density (g/cm3)", "the file's unit is added when the name lost it");
  assert.equal(label({ source: "res3dinv", name: "L1", property: "Resistivity (ohm·m)" }), "L1 — Resistivity (ohm·m)");
  assert.equal(label({ source: "omf", name: "IP", property: "Phase, mrad", propertyChosen: true }), "IP — Phase, mrad");
  assert.equal(label({ source: "estimate-idw", name: "Au estimate", params: { element: "Au", unit: "g/t" } }), "Au estimate (g/t)", "as before");
});

test("#6081 what is a unit: the ones GeoStrix offers and writes, and their usual spellings", () => {
  const list = /const VOXEL_PROPERTIES = \[(.*)\];/.exec(read("../src/components/BlockModelCard.jsx"))[1].match(/"[^"]+"/g).map((s) => s.slice(1, -1));
  assert.ok(list.length >= 8);
  for (const p of list) assert.ok(unitIn(p), p);
  for (const u of ["ohm·m", "ohm.m", "Ohm-m", "ohmm", "Ω·m", "\u2126m", "ohm m", "S/m", "mS/m", "mV/V", "ms", "mrad", "SI", "×10⁻³ SI", "1e-3 SI", "10^-3 SI", "SI x10-3", "g/cc", "g/cm³", "t/m³", "kg/m3", "nT", "nT/m", "mGal", "µGal", "μGal", "A/m", "g/t", "ppm", "%", "wt%", "Cu ppm", "% Fe", "log10 ohm·m", "m", "km/s"]) assert.ok(isUnit(u), u);
  for (const u of ["", "copy", "res", "chg", "A", "S", "T", "MS", "NT", "10 m", "25m", "100 %", "0-1", "m2 zone", "above 2 g/t", "ratio of g/t"]) assert.ok(!isUnit(u), u);
});

test("#6081 a grid: a unit in its name counts, another bracket does not; every survey method has its unit", () => {
  const grid = (o) => rasterLegendGroups([{ id: "r", grid: {}, colourStops: [{ value: 0, color: "#000000" }, { value: 1, color: "#ffffff" }], colourRange: [0, 1], ...o }])[0].label;
  assert.equal(grid({ name: "Block_TMI (nT).grd" }), "Block_TMI (nT)");
  assert.equal(grid({ name: "Block_TMI (copy).grd" }), "Block_TMI (copy) · unit not stated");
  assert.equal(grid({ name: "Depth slice", unit: "ohm·m" }), "Depth slice (ohm·m)");
  for (const [k, m] of Object.entries(SURVEY_METHODS)) if (k !== "other") {
    assert.ok(m.units, k); assert.doesNotMatch(grid({ name: "G", surveyMethod: k }), NOT, k);
    const pts = Array.from({ length: 4 }, (_, i) => ({ x: i, y: 0, z: 0, value: i, _src: "S" })); // MT, TEM and FDEM results are points under their stations
    assert.equal(geophysLegendGroups({ rows: pts, surveys: { S: { method: k, units: m.units } } })[0].label, `S (${m.units})`, k);
  }
});

test("#6081 the grids GeoStrix makes of a grid or a model keep the unit: a depth component, a thickness, a level slice", () => {
  const maps = read("../src/modules/RasterModule.jsx"), split = maps.slice(maps.indexOf("const splitByDepth"), maps.indexOf("const makeTernary"));
  assert.match(split, /units: rasterUnitOf\(r\) \|\| undefined/);
  assert.match(read("../src/components/ExplicitSurfacePanel.jsx"), /name: `Thickness \$\{def\.name\}[^\n]*units: "m"/);
  assert.match(read("../src/components/PlanModelsList.jsx"), /const unit = modelUnit\(m\) \|\| unitIn\(m\.property\);/);
});
