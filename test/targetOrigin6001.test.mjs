// TASKS.csv #6001 — a hole planned from an Evidence overlay place keeps where its target came from: what the overlay hands over, what stays when the form's target is changed, and that it survives
// an edit, undo, save and reopen. The real pane, form and store; made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { originToKeep } from "../src/lib/targetOrigin.js";

const B = await buildStore(`export { default as Pane } from "./src/components/EvidenceOverlayPane.jsx"; export { PlannedHoleAddForm } from "./src/components/PlannedHoleParts.jsx"; export { useDictionary } from "./src/lib/i18n.js";`);
globalThis.document ??= { activeElement: null, body: {}, documentElement: {}, createElement: () => ({}), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
const O = { kind: "overlay", modelId: "m1", name: "IP", unit: "mV/V", modelDate: "2026-12-01T10:00:00.000Z", number: 1, count: 5, date: "2026-12-29", score: 0.867, backed: "4 of 4" };
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
const evt = (value) => ({ target: { value, tagName: "OPTION" }, currentTarget: { value }, preventDefault() {}, stopPropagation() {} });
const store = async () => { const v = await mount(B), box = { text: null }; globalThis.desktop.saveFileTo = async (o) => { box.text = o.content; return { ok: true, filePath: o.filePath }; }; globalThis.desktop.saveFile = async (o) => { box.text = o.content; return { ok: true, filePath: "C:/x/a.geostrix.json" }; };
  v.host = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props, n)); v.press = async (re) => { const b = v.host((p, n) => n.type === "button" && re.test(p["aria-label"] || words(n)))[0]; assert.ok(b, `${re} in ${words(v.root).slice(0, 500)}`); b.props.onClick(evt()); await wait(200); };
  v.text = async () => { box.text = null; const r = await v.s.saveProject(); assert.ok(r.ok, JSON.stringify(r)); return box.text; }; return v; };

test("the same target keeps all of it; another elevation is a typed one, with no model; another place keeps nothing", () => {
  const at = { x: 1100, y: 2050.5, z: 319, origin: O };
  assert.equal(originToKeep(at, { x: 1100, y: 2050.5, z: 319 }), O); assert.equal(originToKeep(at, { x: "1100.0", y: "2050.5", z: "319" }), O, "typed again, the same number");
  for (const z of [250, ""]) assert.deepEqual(originToKeep(at, { x: 1100, y: 2050.5, z }), { kind: "overlay", number: 1, count: 5, date: "2026-12-29", score: 0.867, backed: "4 of 4" });
  assert.equal(originToKeep(at, { x: 1101, y: 2050.5, z: 319 }), null); assert.equal(originToKeep(at, { x: "", y: "", z: "" }), null);
  assert.equal(originToKeep({ x: 1, y: 2, z: 3 }, { x: 1, y: 2, z: 3 }), null, "a target with no origin"); assert.equal(originToKeep(null, { x: 1, y: 2, z: 3 }), null);
  const shell = { ...at, origin: { kind: "shell", modelId: "s1", cutoff: 1, distance: 40 } }; assert.equal(originToKeep(shell, { x: 1100, y: 2050.5, z: 300 }), shell.origin, "a shell's gap is that shell's at any elevation");
  assert.equal(originToKeep({ x: 1, y: 2, z: "", origin: O }, { x: 1, y: 2, z: 0 }).modelId, undefined, "0 typed where there was none");
});

const collars = Array.from({ length: 9 }, (_, i) => ({ hole_id: `H${i}`, x: 500000 + 100 * (i % 3), y: 6000000 + 100 * Math.floor(i / 3), z: 400, total_depth: 200, azimuth: 0, dip: -90 }));
const model = () => { const cells = []; for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) for (let k = 0; k < 4; k++) cells.push({ x: 499975 + 25 * i, y: 5999975 + 25 * j, z: 212.5 + 25 * k, dx: 25, dy: 25, dz: 25, value: k === 2 ? 5 + i + j : 1 }); return { name: "IP", source: "csv", cells, min: 1, max: 23, params: { unit: "mV/V", generatedAt: O.modelDate } }; };

test("what the overlay hands over: the block model by its id, its unit and date and the place's number and score", async () => {
  const v = await store(), sent = []; v.s.setCollars(collars); const id = v.s.addVoxelModel(model()); await until(() => v.s.voxelModels.length === 1, "the model");
  v.put(() => React.createElement(B.Pane, { onClose() {}, onPlanTo: (c) => sent.push(c) })); await wait(300);
  const list = () => v.host((p, n) => n.type === "select" && p["aria-label"] === "Add evidence")[0]; if (!list()) await v.press(/Add evidence/);
  list().props.onClick(evt(`vox:max:${id}`)); await wait(300); await v.press(/^Compute/); await until(() => v.host((p) => p.className === "tl-places").length, "the places");
  const plans = () => v.host((p, n) => n.type === "button" && /^Plan a hole to here: \d/.test(p["aria-label"] || "")), n = plans().length; assert.ok(n >= 1);
  plans()[0].props.onClick(evt()); const [c] = sent, o = c.origin;
  assert.deepEqual({ ...o, score: null }, { kind: "overlay", modelId: id, name: "IP", unit: "mV/V", modelDate: O.modelDate, number: 1, count: n, date: o.date, score: null, backed: "1 of 1", tied: o.tied, scoredShare: o.scoredShare });
  assert.deepEqual(o.tied, Array.from({ length: n - 1 }, (_, i) => i + 2), "the other places with the same score (#6079)"); assert.ok(o.scoredShare > 0 && o.scoredShare < 1); assert.equal("drilledM" in o, false, "a block model reaches past the holes");
  assert.match(o.date, /^\d{4}-\d\d-\d\d$/); assert.ok(o.score > 0 && o.score <= 1); assert.equal(c.z, 262.5, "the highest block's centre");
});

test("a grade: its element, unit and key, named in English in a Spanish interface", async () => {
  B.useDictionary("es", JSON.parse(readFileSync(new URL("../src/locales/es.json", import.meta.url), "utf8")));
  try {
    const v = await store(), sent = []; v.s.setCollars(collars); v.s.setAssayElements([{ symbol: "Au", unit: "g/t" }]); v.s.setAssays(collars.flatMap((c, i) => Array.from({ length: 10 }, (_, k) => ({ hole_id: c.hole_id, from: k * 20, to: k * 20 + 20, values: { Au: k === 5 ? 3 + i : 0.1 + i / 100 } })))); await until(() => v.s.assays.length === 90, "the assays");
    v.put(() => React.createElement(B.Pane, { onClose() {}, onPlanTo: (c) => sent.push(c) })); await wait(300);
    const list = () => v.host((p, n) => n.type === "select" && p["aria-label"] === "Agregar evidencia")[0]; if (!list()) await v.press(/^Agregar evidencia/);
    list().props.onClick(evt("grade:Au")); await wait(300); await v.press(/^Calcular/); await until(() => v.host((p) => p.className === "tl-places").length, "the places");
    v.host((p, n) => n.type === "button" && /: 1$/.test(p["aria-label"] || "") && p.onClick)[0].props.onClick(evt()); const o = sent[0].origin;
    assert.deepEqual([o.modelId, o.name, o.element, o.unit, o.modelDate, o.backed], ["grade:Au", "Au grade", "Au", "g/t", undefined, "1 of 1"]);
  } finally { B.useDictionary("en", null); }
});

const form = (v, at) => { v.put((s) => React.createElement(B.PlannedHoleAddForm, { onAdd: s.addPlannedHole, onStartPick() {}, collars, survey: [], epsg: 26909, presetTarget: at, resultBody: s.plannedHoles.length > 0 && "holes" })); return wait(250); };
const type = async (v, name, value) => { const shown = (n) => { for (let p = n; p; p = p.parent) if (typeof p.type === "string" && p.props.hidden) return false; return true; }, box = () => v.host((p, n) => n.type === "input" && p["aria-label"] === name && shown(n))[0]; box().props.onChange({ target: { value: String(value) } }); await wait(30); box().props.onBlur?.({ target: { value: String(value) } }); await wait(30); };

test("the hole keeps it, through an edit, undo and redo, save and reopen; a hole typed by hand says so, an older project has none", async () => {
  const v = await store(); v.s.setCollars(collars); await wait(); await form(v, { x: 500100, y: 6000100, z: 262.5, origin: O });
  await type(v, "E", 500000); await type(v, "N", 6000000); await type(v, "Collar Elev", 400); await v.press(/^Add hole/); await until(() => v.s.plannedHoles.length === 1, "the hole");
  assert.deepEqual(v.s.plannedHoles[0].origin, O); assert.deepEqual(v.s.plannedHoles[0].target, { x: 500100, y: 6000100, z: 262.5 });
  await v.press(/^New hole/); await type(v, "E", 500050); await type(v, "N", 6000000); await type(v, "Collar Elev", 400); await v.press(/^Add hole/); await until(() => v.s.plannedHoles.length === 2, "the second hole"); assert.equal(v.s.plannedHoles[1].origin.kind, "hand");
  v.s.updatePlannedHole(v.s.plannedHoles[0].id, { azimuth: 45, notes: "moved" }); await wait(900); assert.deepEqual([v.s.plannedHoles[0].azimuth, v.s.plannedHoles[0].origin], [45, O]);
  v.s.undo(); await until(() => v.s.plannedHoles[0]?.azimuth !== 45, "undone"); assert.deepEqual(v.s.plannedHoles[0].origin, O); await wait(300); v.s.redo(); await until(() => v.s.plannedHoles[0]?.azimuth === 45, "redone"); assert.deepEqual(v.s.plannedHoles[0].origin, O);
  const text = await v.text(), file = JSON.parse(text); v.put(() => null); await v.newTab();
  await v.s.openProject({ ok: true, content: text, filePath: "C:/x/b.geostrix.json", name: "b.geostrix.json" }); await until(() => v.s.plannedHoles.length === 2 && !v.s.projectLoading, "the project"); assert.deepEqual(v.s.plannedHoles.map((h) => h.origin.kind), ["overlay", "hand"]); assert.deepEqual(v.s.plannedHoles[0].origin, O);
  for (const h of file.plannedHoles) delete h.origin; await v.newTab();
  await v.s.openProject({ ok: true, content: JSON.stringify(file), filePath: "C:/x/old.geostrix.json", name: "old.geostrix.json" }); await until(() => v.s.plannedHoles.length === 2 && !v.s.projectLoading, "the older project"); assert.equal((await v.text()).includes('"origin":{"kind"'), false, "nothing written into it");
});

test("the view hands it over with the coordinates", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(read("modules/ViewerModule.jsx"), /<EvidenceOverlayPane [^\n]*setPlanTarget\(\{ x: c\.x, y: c\.y, z: c\.z, origin: c\.origin/);
});
