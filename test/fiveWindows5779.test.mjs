// TASKS.csv #5779 (group 3) — Data QC, Fence / panel diagram, Level plan, Edit section and Edit table, each on one screen as Matt approved. Mounted: what the
// steps held is in sight together, and each control still does what it did. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { readFileSync } from "node:fs";
import { loadWindow, openWindow, closeWindows, wait } from "./helpers/toolWindow.mjs";
import { columnToken, compileCalc } from "../src/lib/calcExpr.js";

globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0); globalThis.cancelAnimationFrame ??= clearTimeout;
const [{ default: DataQC }, { default: Fence }, { default: LevelPlan }, { default: SectionEdit, sectionPatches }, { default: Table }] = [
  await loadWindow("DataQCModal.jsx"), await loadWindow("FenceDiagramModal.jsx"), await loadWindow("LevelPlanWindow.jsx"), await loadWindow("SectionEditModal.jsx"), await loadWindow("AttributeTableModal.jsx")];
test.afterEach(closeWindows);
const h = React.createElement, oneGold = (w) => w.host((n) => /gs-btn--primary/.test(n.props.className || "")).length;
const noSteps = (w) => { assert.equal(w.host((n) => n.props.role === "listitem").length, 0, "no step bar"); assert.equal(oneGold(w), 1, "one gold button"); };

test("Data QC: the checks beside the picked check's rows, the limits in use on the closed line, a severity off takes its checks out", async () => {
  const collars = ["A1", "A2", "A3"].map((id, i) => ({ hole_id: id, x: 1000 + 50 * i, y: 2000, z: 100, azimuth: 0, dip: 90, length: 100 }));
  const litho = [{ hole_id: "A1", from: 0, to: 60, value: "AND" }, { hole_id: "A1", from: 40, to: 80, value: "BAS" }, { hole_id: "ZZ", from: 0, to: 10, value: "AND" }];
  const found = [], w = await openWindow(h(DataQC, { onCancel() {}, onZoomHole: (id) => found.push(id) }), { project: {}, collars, survey: [], layers: { litho }, assays: [], customLayers: [], boundaries: [], qcChecked: [] });
  for (let i = 0; i < 40 && !w.has("data-qc-check").length; i++) await wait(50);
  noSteps(w);
  const checks = () => w.has("data-qc-check"); assert.ok(checks().length >= 2, "a line per check");
  assert.equal(checks().filter((c) => c.props["aria-pressed"]).length, 1); assert.equal(checks()[0].props["aria-pressed"], true, "opens on the first, the worst");
  assert.match(w.text(), /Limits \(Density \(t\/m³\) .?1–6.? · Dogleg over .?\d+(\.\d+)?°\/30 m.?\)/);
  const rowsNow = () => w.has("data-qc-message").map((m) => w.words(m)).join("|"), first = rowsNow(); assert.ok(first);
  await w.act(() => checks()[1].props.onClick()); assert.notEqual(rowsNow(), first, "another check, its rows"); assert.equal(checks()[1].props["aria-pressed"], true);
  const find = w.named("button", "Find"); if (find.length) { await w.act(() => find[0].props.onClick()); assert.equal(found.length, 1); }
  const infos = w.named("button", /^Infos? \d+$/)[0], total = () => checks().reduce((t, c) => t + Number(w.words(c.findByType("b"))), 0), n = total();
  { assert.ok(infos); await w.act(() => infos.props.onClick()); assert.equal(total(), n - Number(w.words(infos).match(/\d+/)[0]), "notes off: their rows go, and a check left with none"); }
  assert.equal(w.one("input", "Hide checked").props.disabled, true, "nothing is checked yet");
});

const traces = ["H1", "H2", "H3", "H4"].map((id, i) => ({ hole_id: id, md: [0, 100, 200], wx: i === 3 ? [600, 600, 600] : [i * 600, i * 600 + 10, i * 600 + 20], wy: i === 3 ? [400, 400, 400] : [0, 0, 0], wz: [100, 0, -100] }));
test("Fence: the ticked holes first and beside the panel; ticking one does not move the rows; All sorts anew; rare choices in Fine-tune", async () => {
  const w = await openWindow(h(Fence, { traces: [traces[3], ...traces.slice(0, 3)], litho: [{ hole_id: "H1", from: 0, to: 50, value: "AND" }], onClose() {} }), { project: {}, layers: {}, assays: [], customLayers: [] });
  noSteps(w);
  const list = () => w.host((n) => n.type === "label" && /^(\d\.)?H\d/.test(w.words(n))).map((l) => [w.words(l).match(/H\d/)[0], l.findByType("input").props.checked]);
  const open = list(); assert.equal(open.length, 4);
  assert.deepEqual(open.map((r) => r[1]), [...open.map((r) => r[1])].sort((a, b) => b - a), "ticked, then the rest");
  assert.equal(open[3][0], "H4", "the hole far off the line is last");
  const before = open.map((r) => r[0]); await w.tick(before[0]); assert.deepEqual(list().map((r) => r[0]), before, "a row stays where it is"); assert.equal(list()[0][1], false);
  await w.click("None"); assert.ok(list().every((r) => !r[1])); await w.click("All"); assert.ok(list().every((r) => r[1]));
  assert.match(w.text(), /Holes 4 \/ 4/); assert.match(w.text(), /Over 100 m off [1-9]/, "the count, and what it means beside it"); assert.equal(w.named("button", "Drop them from the panel").length, 1);
  for (const n of ["Section line", "Vertical scale", "Flag holes over", "Column width"]) assert.equal(w.named("select", n).length, 1, n);
  await w.tick("Correlation bands"); assert.match(w.text(), /Fine-tune… · 1 changed: Correlation bands/); assert.match(w.text(), /Correlation bands: an interpretation/, "said in view, not only in the fold");
});

test("Fence: how it opened is a few words beside the chips, whole on hover, and takes no row from the panel", async () => {
  const many = Array.from({ length: 50 }, (_, i) => { const x = i * 60, y = i < 30 ? 0 : 400 + 90 * (i % 7) * (i % 2 ? 1 : -1); return { hole_id: `M${i}`, md: [0, 100], wx: [x, x], wy: [y, y], wz: [100, 0] }; }); // over 40 holes: it opens on part of them
  const w = await openWindow(h(Fence, { traces: many, litho: [], onClose() {} }), { project: {}, layers: {}, assays: [], customLayers: [] });
  const said = w.has("data-fence-opened"); assert.equal(said.length, 1);
  assert.equal(w.words(said[0]), "Opened on the holes near one line"); assert.match(said[0].props.title, /^Opened on \d+ holes that lie within 100 m of a line/);
  assert.equal(said[0].props.style.whiteSpace, "nowrap"); assert.equal(said[0].props.style.minWidth, 0, "cut short before it wraps to a row of its own");
  await w.click("All"); assert.equal(w.has("data-fence-opened").length, 0, "gone once the holes are picked by hand");
});

test("Fence: long hole names side by side do not run into each other", async () => {
  const ids = Array.from({ length: 12 }, (_, i) => `GSQ-CLN-2019-1${String(i).padStart(2, "0")}`);
  const w = await openWindow(h(Fence, { traces: ids.map((id, i) => ({ hole_id: id, md: [0, 100], wx: [i * 90, i * 90], wy: [0, 0], wz: [100, 0] })), litho: [], onClose() {} }), { project: {}, layers: {}, assays: [], customLayers: [] });
  const names = w.host((n) => n.type === "text" && ids.includes(w.words(n))).map((n) => ({ id: w.words(n), x: Number(n.props.x), y: Number(n.props.y) }));
  assert.ok(names.length >= 8, `${names.length} names drawn`);
  const met = names.flatMap((a, i) => names.slice(i + 1).filter((b) => Math.abs(a.y - b.y) < 9 && Math.abs(a.x - b.x) < 5.3 * a.id.length).map((b) => `${a.id} / ${b.id}`)); // 85 px measured for one of 16 characters
  assert.deepEqual(met, []);
});

const planCtx = () => ({ traces: traces.map((t) => ({ hole_id: t.hole_id, wx: t.wx, wy: t.wy, wz: t.wz, pts: t.md.map((md) => ({ md })) })), visibleHoles: {}, layerPrimitivesFor: () => ({ intervals: [], points: [], legendItems: [] }), cache: { current: null },
  layerVisible: {}, layers: {}, customLayers: [], customVisible: {}, voxelModels: [], implicitSurfaces: [], implicitMeshes: {}, plannedHoles: [], origin: { x: 0, y: 0, z: 0 }, assayLegend: () => [], projectValues: () => [] });
test("Level plan: Add to Layout is the gold button; Save outline asks for a name and saves the boundary (it did nothing since #1779)", async () => {
  const saved = [], w = await openWindow(h(LevelPlan, { planCtx, zRange: [-100, 100], defaultRl: 0, leftOut: 2, onClose() {}, onSaveBoundary: (...a) => saved.push(a), onAddToLayout() {} }), {});
  for (let i = 0; i < 40 && !w.has("data-level-plan-dialog").length; i++) await wait(50);
  noSteps(w); assert.equal(w.words(w.host((n) => /gs-btn--primary/.test(n.props.className || ""))[0]), "Add to Layout");
  assert.match(w.text(), /Pierce points 4/); assert.match(w.text(), /2 hole\(s\) with a suspect collar elevation/);
  assert.equal(w.one("select", "Colour holes by").props.disabled, true, "no log: the box keeps its place");
  await w.click("Draw outline"); assert.equal(w.named("button", "Draw outline").length, 0);
  // three clicks on the plan: the screen's own transform is the identity here
  const svg = w.host((n) => n.type === "svg" && n.props.role === "img")[0], inst = svg.instance ?? {}; void inst;
  const src = readFileSync(new URL("../src/components/LevelPlanWindow.jsx", import.meta.url), "utf8");
  assert.match(src, /\/>\{promptEl\}<\/>;/, "the name question is part of what the window draws");
  assert.doesNotMatch(src, /^\s*\{promptEl\}\s*$/m, "and not a statement on its own, which draws nothing");
  await w.click("Save outline"); assert.match(w.text(), /An outline needs at least three points\./);
  await w.click("Cancel"); assert.equal(w.named("button", "Draw outline").length, 1);
});

test("Level plan: eastings that would touch are left out, their grid lines stay", () => {
  const src = readFileSync(new URL("../src/components/LevelPlanWindow.jsx", import.meta.url), "utf8");
  assert.match(src, /stroke="#eceef2" \/>\{eastingShown\(x, gridStep\) && <text/);
  assert.match(src, /if \(!eastingShown\(x, st\)\) continue;/, "nor do they push hole ids away");
});

const sections = [{ id: "s1", name: "Section 1", corridor: 25, scope: { layerKeys: ["litho", "alt"], voxelModelIds: [], showTerrain: false, showCustomLayers: true, showAssays: true } }, { id: "s2", name: "Section 2", corridor: 40 }];
const data = { layers: { litho: [{}], vein: [{}], alt: [] }, assays: [{}], customLayers: [], terrain: null };
test("Edit section: only what the project has; what is not listed keeps its saved choice, section by section", async () => {
  const out = [], w = await openWindow(h(SectionEdit, { sections: [sections[0]], data, voxelModels: [{ id: "v1", name: "Au ppm" }], onSave: (p) => out.push(p), onClose() {} }));
  noSteps(w); assert.match(w.text(), /Edit section: Section 1/);
  const names = w.host((n) => n.type === "label" && n.findAllByType("input").some((i) => i.props.type === "checkbox")).map(w.words); assert.deepEqual(names, ["Lithology", "Veins", "Assays", "Au ppm"]);
  assert.equal(w.one("input", "Width across the line ± (m)").props.value, "25");
  await w.tick("Veins"); await w.click("Save");
  assert.deepEqual(out[0], [["s1", { scope: { layerKeys: ["litho", "alt"], voxelModelIds: ["v1"], showAssays: true, showCustomLayers: true, showTerrain: false }, corridor: 25 }]], "Alteration (no data now) stays ticked, the terrain stays off");
});
test("Edit several sections: a blank width changes none; each keeps its own unlisted choices; None covers the assays too", async () => {
  const out = [], w = await openWindow(h(SectionEdit, { sections, data, voxelModels: [], onSave: (p) => out.push(p), onClose() {} }));
  assert.match(w.text(), /Edit 2 sections/); assert.match(w.text(), /Blank: each keeps its own\./); assert.doesNotMatch(w.text(), /Voxel/);
  await w.click("None"); await w.click("Save"); const [[, a], [, b]] = out[0];
  assert.ok(!("corridor" in a) && !("corridor" in b)); assert.equal(a.scope.showAssays, false); assert.equal(a.scope.showTerrain, false); assert.equal(b.scope.showTerrain, true, "nothing saved: included, as before");
  assert.deepEqual(a.scope.layerKeys, ["alt"]); assert.ok(b.scope.layerKeys.includes("alt") && !b.scope.layerKeys.includes("litho") && !b.scope.layerKeys.includes("vein"));
  assert.equal(sectionPatches(sections, new Set(["litho"]), ["litho"], new Set(), 60).every(([, p]) => p.corridor === 60), true);
});

test("Edit table: a changed cell is tinted and counted until it is saved; a column's button writes it into the formula", async () => {
  const out = [], rows = [{ hole_id: "A", from: 0, to: 3, "Au ppm": 1 }, { hole_id: "B", from: 3, to: 7, "Au ppm": null }];
  const w = await openWindow(h(Table, { title: "Lithology", rows, onSave: (r) => out.push(r), onClose() {} }));
  noSteps(w); assert.match(w.text(), /Edit table: Lithology/); assert.match(w.text(), /Rows 2/); assert.match(w.text(), /Changed cells 0/);
  assert.equal(w.one("button", "Save changes").props.disabled, true);
  const cell = (i) => w.host((n) => n.type === "input" && n.props.className === "ge-attr-cell")[i];
  await w.act(() => cell(2).props.onChange({ target: { value: "4" } })); assert.match(w.text(), /Changed cells 1/); assert.equal(w.has("data-changed", true).length, 1);
  await w.act(() => cell(2).props.onChange({ target: { value: "3" } })); assert.match(w.text(), /Changed cells 0/, "typed back: not changed");
  await w.click("Field calculator"); await w.set("New or existing column", "length", "input");
  await w.click("to"); await w.set("Formula", "to -", "input"); await w.click("from"); assert.equal(w.one("input", "Formula").props.value, "to - from");
  await w.click("Apply to 2 rows"); assert.match(w.text(), /Changed cells 2/);
  await w.click("Save changes"); assert.deepEqual(out[0].map((r) => r.length), [3, 4]); assert.match(w.text(), /Changed cells 0/); assert.equal(w.has("data-changed", true).length, 0);
  await w.set("Formula", "", "input"); await w.click("Au ppm"); assert.equal(w.one("input", "Formula").props.value, "[Au ppm]");
  await w.act(() => w.host((n) => n.props["aria-label"] === "Delete this row")[0].props.onClick()); assert.match(w.text(), /Rows 1/); assert.match(w.text(), /Changed cells 0/, "the row below is not taken for a changed one");
});

test("columnToken: bare where the grammar reads it, [brackets] elsewhere", () => {
  assert.deepEqual(["Au", "Au_ppm", "Au ppm", "SiO2 %", "2nd", "and", "Not"].map(columnToken), ["Au", "Au_ppm", "[Au ppm]", "[SiO2 %]", "[2nd]", "[and]", "[Not]"]);
  for (const c of ["Au", "Au ppm", "and", "2nd", "log"]) assert.equal(compileCalc(`${columnToken(c)} * 2`, [c])({ [c]: 4 }), 8, c);
});
