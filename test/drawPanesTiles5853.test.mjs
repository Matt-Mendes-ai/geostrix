// TASKS.csv #5779 / #5853, group 9 — Interpretation lines and Unit polygons in style A, mounted: a new dress on the same controls. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const load = async (f) => (await loadWindow(f)).default;
const Lines = await load("InterpretPane.jsx"), Polys = await load("UnitPolygonPane.jsx");
const h = React.createElement;
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, activeElement: null };
test.afterEach(() => closeWindows());

const project = (more = {}) => {
  const put = (f) => { const g = globalThis.__toolStore; g.s = { ...g.s, mapLayers: f(g.s.mapLayers) }; g.l.forEach((x) => x()); };
  let n = 0;
  return { mapLayers: [], surfaceStructures: [], collars: [], layers: {}, project: {}, rasters: [], ...more, addMapLayer: (l) => { const id = `m${++n}`; put((p) => [...p, { ...l, id }]); return id; },
    updateMapLayer: (id, u) => put((p) => p.map((l) => (l.id === id ? { ...l, ...(typeof u === "function" ? u(l) : u) } : l))) };
};
const pts = [[0, 0], [300, 0], [300, 400]].map(([x, y]) => ({ x: 500000 + x, y: 6000000 + y, z: 900 })), idle = { on: false, points: [], finishSeq: 0 };
const pane = async (C, store = project(), more = {}) => { let set; const said = []; const Host = () => { const [d, s] = React.useState(idle); set = s; return h(C, { drawing: d, onStart() {}, onUndo() { said.push("undo"); }, onCancel() { said.push("cancel"); }, onDone() {}, onClose() {}, ...more }); };
  const w = await openWindow(h(Host), store); w.said = said; w.draw = (on) => w.act(() => set(on ? { on: true, points: pts, finishSeq: 0 } : idle)); w.add = async () => { await w.draw(true); await w.click("Finish"); await w.draw(false); }; return w; };
const of = (w, cls) => w.host((x) => String(x.props.className || "").split(" ").includes(cls)), fine = (w) => w.words(w.host((x) => x.type === "summary")[0]);
const unitOf = (w, name) => { const box = w.host((x) => /^tl-box/.test(x.props.className || "") && x.findAll((y) => y.type === "input" && y.props["aria-label"] === name).length)[0]; return w.words(box.findAll((x) => x.type === "i")[0]); };
const isButton = (w, name) => w.named("button", name).length === 1;

test("Interpretation lines: white cards; a dip has its unit in the box and reaches the line; every line is a row with its two buttons, and a removed one comes back", async () => {
  const w = await pane(Lines, project(), { view: { current: null } });
  assert.equal(w.has("data-tiles").length, 1); assert.ok(of(w, "tl-card").length >= 1);
  assert.deepEqual([unitOf(w, "Dip"), unitOf(w, "Dip direction")], ["°", "°"]);
  await w.set("Dip", "45,5", "input"); await w.set("Dip direction", "120", "input"); await w.add();
  assert.deepEqual([w.store().mapLayers[0].features[0].attributes.dip, w.store().mapLayers[0].features[0].attributes.dip_dir], [45.5, 120]);
  await w.add(); assert.equal(of(w, "sp-row").length, 2); assert.match(w.words(of(w, "sp-row")[0]), /Fault 1\s*700 m/);
  assert.ok(isButton(w, /^Edit the vertices of "Fault 1"/) && isButton(w, 'Remove line "Fault 1"'), "real buttons: Enter and Space press them");
  await w.click('Remove line "Fault 1"'); assert.equal(of(w, "sp-row").length, 1); await w.click(/^Restore/); assert.equal(of(w, "sp-row").length, 2);
});
test("Interpretation lines: the closed line says what it holds, then what was changed; the snap switch, and a level by − and + that waits while drawing", async () => {
  const snaps = [], levels = []; const w = await pane(Lines, project({ collars: [{ hole_id: "A", x: 500000, y: 6000000, z: 1200 }] }), { onSnap: (v) => snaps.push(v), onLevel: (v) => levels.push(v) });
  assert.equal(fine(w), "Fine-tunename, note, snapping, level");
  await w.tick("Snap to holes and logged contacts"); assert.deepEqual(snaps, [false]);
  await w.set("Draw on", "level"); assert.match(fine(w), /1 changed: Draw on/); assert.equal(unitOf(w, "Elev. (m RL)"), "m RL");
  const at = levels.at(-1); await w.click("Elev. (m RL) −"); assert.ok(levels.at(-1) < at, JSON.stringify(levels));
  await w.draw(true); assert.equal(w.one("button", "Elev. (m RL) −").props.disabled, true);
  await w.click("Undo point"); await w.click("Cancel"); assert.deepEqual(w.said, ["undo", "cancel"]);
});
test("Interpretation lines: a level under zero can be stepped further down", async () => {
  const levels = []; const w = await pane(Lines, project({ collars: [{ hole_id: "A", x: 0, y: 0, z: 50 }] }), { onLevel: (v) => levels.push(v) });
  await w.set("Draw on", "level"); assert.equal(levels.at(-1), -50); await w.click("Elev. (m RL) −"); assert.equal(levels.at(-1), -55);
});
test("Unit polygons: white cards; every polygon is a row with its colour, area and a button that removes it", async () => {
  const w = await pane(Polys); assert.equal(w.has("data-tiles").length, 1); assert.equal(fine(w), "Fine-tunenote, level");
  await w.set("Unit", "Andesite", "input"); await w.add(); await w.set("Unit", "Basalt", "input"); await w.add();
  const rows = of(w, "sp-row"); assert.deepEqual(rows.map((r) => w.words(r)), ["Andesite6.00 ha", "Basalt6.00 ha"]);
  assert.equal(new Set(of(w, "sp-swatch").map((s) => s.props.style.background)).size, 2);
  await w.click("Remove polygon 1"); assert.deepEqual(of(w, "sp-row").map((r) => w.words(r)), ["Basalt6.00 ha"]);
  await w.click("Remove polygon 1"); assert.equal(of(w, "sp-row").length, 0); await w.click(/^Restore "Basalt"/); assert.deepEqual(of(w, "sp-row").map((r) => w.words(r)), ["Basalt6.00 ha"]); // the only polygon comes back
  assert.equal(w.store().mapLayers[0].features[0].attributes.area_m2, 60000); assert.equal(w.host((x) => x.type === "button" && /^Restore/.test(w.words(x))).length, 0);
});
test("a hint in an empty box is not bold: normal weight in the muted colour, wherever the box is, and readable on it; a typed value stays bold", async () => {
  const css = (await import("node:fs")).readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  const rule = (sel) => { const i = css.indexOf(`\n${sel} {`); return i < 0 ? "" : css.slice(i + 1, css.indexOf("}", i)); };
  assert.match(rule(".tl-box input"), /font-weight: 600/); assert.match(rule(".tl-box input::placeholder"), /font-weight: 400; color: var\(--color-text-muted\);/);
  assert.equal((css.match(/\.tl-box input::placeholder \{[^}]*font-weight/g) || []).length, 1, "one rule for every pane");
  const of = (name) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i"))[1]; // the app has no dark theme (app.css: its dark block holds figure colours only)
  const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (lum(of("bg")) + 0.05) / (lum(of("text-muted")) + 0.05); assert.ok(ratio >= 4.5, `contrast ${ratio.toFixed(2)}`);
});
test("Unit polygons: the Unit box's hint is short enough for the narrowest pane with a scroll bar, in every language", async () => {
  const { readFileSync } = await import("node:fs"), read = (p) => readFileSync(new URL("../src/" + p, import.meta.url), "utf8");
  const hint = read("components/UnitPolygonPane.jsx").match(/list="ge-unit-polygon-units" placeholder=\{tr\("([^"]+)"\)\}/)[1];
  // 136 px of box at 220 px wide, about 7.4 px a letter at the Larger text size (measured in the app)
  for (const l of ["en", "es", "pt", "fr", "ar"]) { const said = l === "en" ? hint : JSON.parse(read(`locales/${l}.json`))[hint]; assert.ok(said && said.length * 7.4 <= 136, `${l}: ${said}`); }
});
