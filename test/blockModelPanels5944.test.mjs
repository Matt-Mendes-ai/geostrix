// TASKS.csv #5944 — Block models and OMF in 3D Modelling (Geophysics opens the first too; #5956: the cell budget is a setting in it): the real panels over the real store. Made-up models and files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { asked, buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { modelBins } from "../src/lib/modelBins.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs";

const B = await buildStore(`export { default as Blocks } from "./src/components/BlockModelsPane.jsx"; export { default as One } from "./src/components/BlockModelOne.jsx"; export { default as Omf } from "./src/components/OmfPane.jsx"; export { default as Badge } from "./src/components/AssayStaleBadge.jsx";
export { askBlockModels, takeAsked } from "./src/lib/blockModelLinks.js"; export { setLanguage } from "./src/lib/i18n.js";`);
const events = new EventTarget();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
globalThis.document ??= { activeElement: null, body: {}, documentElement: {}, createElement: () => ({}), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };

const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
const cells = (n = 4) => Array.from({ length: n }, (_, i) => ({ x: 500000 + 10 * i, y: 6000000, z: 300, dx: 10, dy: 10, dz: 10, value: (i + 1) / n }));
const GOLD = { name: "Au grid", source: "estimate-idw", cells: cells(), params: { element: "Au", unit: "g/t" } };
const SHARE = { name: "P(DACT): share of 30 realizations", source: "gempy-ensemble", cells: cells() };
const ENTROPY = { name: "Entropy (bits): DACT, 30 realizations", source: "gempy-ensemble", cells: cells() };
const UBC = { name: "Conductivity", source: "ubc", property: "Conductivity (S/m)", cells: cells() };

async function pane(which, models = [], props = {}) {
  const v = await mount(B);
  for (const m of models) { v.s.addVoxelModel(m); await wait(); }
  v.put(() => React.createElement(B[which], { onClose() {}, ...props }));
  const host = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props, n));
  await until(() => host((p) => p["data-step-pane"])[0], "the panel"); await wait();
  const cards = () => host((p) => p["data-voxel-id"] != null);
  const at = (c, f) => c.findAll((n) => typeof n.type === "string" && f(n.props, n))[0];
  const card = (name) => cards().find((c) => words(at(c, (p) => p.className === "sp-row-name")).startsWith(name));
  const press = async (b) => { assert.ok(b, "the button is there"); await b.props.onClick({ preventDefault() {}, stopPropagation() {}, currentTarget: {} }); await wait(); };
  return { v, host, cards, at, card, press, isOpen: (name) => at(card(name), (p) => p.className === "sp-row-name").props["aria-expanded"], squares: (c) => c.findAll((n) => typeof n.type === "string" && n.props["data-square"]).map((n) => n.props["data-square"]), text: () => words(v.root) };
}

test("one card per model, the newest open; a name opens and closes its card, the eye shows and hides the model without opening it", async () => {
  const p = await pane("Blocks", [GOLD, UBC]);
  assert.equal(p.cards().length, 2); assert.match(p.text(), /2 models/);
  assert.deepEqual([p.isOpen("Au grid"), p.isOpen("Conductivity")], [false, true]);
  await p.press(p.at(p.card("Au grid"), (q) => q.className === "sp-row-name"));
  assert.deepEqual([p.isOpen("Au grid"), p.isOpen("Conductivity")], [true, false]);
  await p.press(p.at(p.card("Conductivity"), (q) => q["aria-label"] === "Show or hide Conductivity"));
  assert.equal(p.v.s.voxelModels.find((m) => m.name === "Conductivity").visible, false); assert.equal(p.isOpen("Conductivity"), false);
});

test("#5971 a card that was closed stays closed, the only one and the newest, also on coming back; a new model opens", async () => {
  const name = (p, m) => p.press(p.at(p.card(m), (q) => q.className === "sp-row-name")), show = async (p, on) => { p.v.put(() => (on ? React.createElement(B.Blocks, { onClose() {} }) : null)); await wait(150); };
  const p = await pane("Blocks", [GOLD]); assert.equal(p.isOpen("Au grid"), true);
  await name(p, "Au grid"); assert.equal(p.isOpen("Au grid"), false, "the only one");
  await show(p, false); await show(p, true); assert.equal(p.isOpen("Au grid"), false, "on coming back");
  p.v.s.addVoxelModel(UBC); await wait(); assert.deepEqual([p.isOpen("Au grid"), p.isOpen("Conductivity")], [false, true], "a new one opens");
  await name(p, "Conductivity"); assert.deepEqual([p.isOpen("Au grid"), p.isOpen("Conductivity")], [false, false], "the newest");
  await p.press(p.at(p.card("Conductivity"), (q) => q["aria-label"] === "Show or hide Conductivity")); assert.equal(p.isOpen("Conductivity"), false);
  p.v.s.removeVoxelModel(p.v.s.voxelModels.find((m) => m.name === "Conductivity").id); await wait(); assert.equal(p.cards().length, 1); assert.equal(p.isOpen("Au grid"), false, "a removal opens nothing");
  await show(p, false); p.v.s.addVoxelModel(SHARE); await wait(); await show(p, true); assert.deepEqual([p.isOpen("Au grid"), p.isOpen("P(DACT)")], [false, true], "one made while the panel was away");
  await name(p, "Au grid"); await show(p, false); await show(p, true); assert.equal(p.isOpen("Au grid"), true, "an open one is kept");
});

test("#5971 each project tab keeps its own: closed in one, a visit to the other does not open it", async () => {
  const p = await pane("Blocks", [GOLD, UBC]), first = p.v.tab(); await p.press(p.at(p.card("Conductivity"), (q) => q.className === "sp-row-name"));
  await p.v.newTab(); await wait(); assert.equal(p.cards().length, 0); await p.v.show(first); await until(() => p.cards().length === 2, "the models"); await wait();
  assert.deepEqual([p.isOpen("Au grid"), p.isOpen("Conductivity")], [false, false]);
});

test("nothing the old rows had is gone: zoom, legend, on holes, tonnage where a tonnage means something, the three exports, remove, terrain from an imported mesh", async () => {
  const p = await pane("Blocks", [GOLD, UBC], { onZoom() {} });
  assert.deepEqual(p.squares(p.card("Conductivity")), ["zoom", "legend", "holes", "csv", "vtk", "zip", "remove"]);
  assert.match(words(p.card("Conductivity")), /Terrain from the model's top \(offline\)/);
  await p.press(p.at(p.card("Au grid"), (q) => q.className === "sp-row-name"));
  assert.deepEqual(p.squares(p.card("Au grid")), ["zoom", "legend", "holes", "tonnage", "newer" /* #6117 */, "csv", "vtk", "zip", "remove"]);
  assert.doesNotMatch(words(p.card("Au grid")), /Terrain from the model's top/);
  for (const id of ["ubc", "csv", "sgrid"]) assert.ok(p.host((q) => q["data-square"] === id).length, `Import > ${id}`);
  const g = await pane("Blocks", [GOLD]); // Geophysics: no zoom there, as before
  assert.deepEqual(g.squares(g.card("Au grid"))[0], "legend");
});

test("a removal asks first and says Undo does not bring it back", async () => {
  const p = await pane("Blocks", [GOLD]);
  await p.press(p.at(p.card("Au grid"), (q) => q["data-square"] === "remove"));
  assert.match(asked.at(-1), /Remove "Au grid"\? Undo does not bring a block model back\./); assert.equal(p.v.s.voxelModels.length, 0);
  assert.equal(p.cards().length, 0);
});

test("a share or an entropy of realizations is GeoStrix's own: the card says so and names the unit (it said CSV, 'Not stated')", async () => {
  const p = await pane("Blocks", [SHARE, ENTROPY]);
  const first = (c) => words(p.at(c, (q, n) => n.type === "option" && q.value === ""));
  assert.match(words(p.card("Entropy")), /Realizations · 4 blocks/); assert.equal(first(p.card("Entropy")), "Entropy (bits), 0 where all agree");
  await p.press(p.at(p.card("P(DACT)"), (q) => q.className === "sp-row-name"));
  assert.match(words(p.card("P(DACT)")), /Realizations · 4 blocks/); assert.equal(first(p.card("P(DACT)")), "Share of realizations, 0 to 1");
  assert.ok(!p.v.s.voxelModels.some((m) => m.property), "nothing is written to the model, so an export keeps its column name");
});

test("a link opens that model's card and its legend, whether the panel was open or not; it is answered once", async () => {
  const p = await pane("Blocks", [GOLD, UBC]);
  const legend = (n) => p.at(p.card(n), (q) => q["data-square"] === "legend");
  const id = p.v.s.voxelModels.find((m) => m.name === "Au grid").id;
  B.askBlockModels("legend", id); await wait(200);
  assert.equal(p.isOpen("Au grid"), true); assert.equal(legend("Au grid").props["aria-expanded"], true);
  assert.equal(B.takeAsked("legend"), null, "taken");
  p.v.put(() => null); await wait(); B.askBlockModels("legend", p.v.s.voxelModels.find((m) => m.name === "Conductivity").id);
  p.v.put(() => React.createElement(B.Blocks, { onClose() {} })); await wait(200);
  assert.equal(p.isOpen("Conductivity"), true); assert.equal(legend("Conductivity").props["aria-expanded"], true);
});

test("files dropped elsewhere are read by the panel when it opens: a UBC mesh and its model become a card", async (t) => {
  const asked = [], later = (e) => { asked.push(e.detail); e.detail.resolve(null); }; // #6031 — the project has no CRS: asked once, before the model lands
  window.addEventListener("geostrix-request-project-crs", later); t.after(() => window.removeEventListener("geostrix-request-project-crs", later));
  B.askBlockModels("files", [new File(["2 2 2\n500000 6000000 300\n10 10\n10 10\n10 10\n"], "made_up.msh"), new File(["1\n2\n3\n4\n5\n6\n7\n8\n"], "made_up.den")]);
  const p = await pane("Blocks");
  await until(() => p.v.s.voxelModels.length || p.host((q) => /^(alert|status)$/.test(q.role || "") && q["data-step-pane"] == null && !/Reading/.test(p.text()))[0], "the model or what went wrong");
  const [m] = p.v.s.voxelModels; assert.ok(m, p.text()); assert.equal(m.source, "ubc"); assert.equal(m.cells.length, 8); assert.deepEqual([m.min, m.max], [1, 8]);
  await until(() => p.cards().length === 1, "its card");
  assert.deepEqual([asked.length, asked[0].points.map((q) => [q.x, q.y])], [1, [[500000, 6000000], [500020, 6000000], [500000, 6000020], [500020, 6000020]]]);
});

test("OMF: both files it reads, the crop only with holes; an object's colour, eye and removal", async () => {
  const p = await pane("Omf");
  assert.deepEqual(p.host((q) => q["data-square"]).map((n) => n.props["data-square"]), ["omf", "geoh5"]);
  assert.deepEqual(p.host((q, n) => n.type === "input" && q.type === "file").map((n) => n.props.accept), [".omf", ".geoh5"]);
  assert.equal(p.host((q) => q.type === "checkbox")[0].props.disabled, true, "no holes: nothing to crop to");
  p.v.s.addOmfObject({ name: "Pit points", kind: "points", color: "#336699", positions: [[0, 0, 0]] }); await wait();
  assert.match(p.text(), /Pit pointspoints/);
  await p.press(p.host((q) => q["aria-label"] === "Show or hide Pit points")[0]); assert.equal(p.v.s.omfObjects[0].visible, false);
  await p.press(p.host((q) => q["aria-label"] === 'Remove "Pit points"')[0]); assert.equal(p.v.s.omfObjects.length, 0);
});

test("#5956 the cell budget is a setting in Block models: there with no model, counted when it is not the default, refused outside its limits, and back to the default", async () => {
  const p = await pane("Blocks"), fold = () => p.host((q) => q["data-fine-tune"] === "block-models")[0], reset = () => p.host((q, n) => n.type === "button" && words(n) === "Reset to default");
  assert.equal(p.cards().length, 0); assert.ok(fold(), "the fold shows with no model"); assert.equal(fold().props["data-advanced-changed"], 0);
  assert.match(words(fold()), /Memory while open0\.04 GBDefault100,000/); assert.match(words(fold()), /Larger models are merged into bigger blocks on import; the message says how much\. Point surveys and rasters are not cut down\./);
  assert.doesNotMatch(words(fold()), /CSV column names/); assert.equal(reset().length, 0);
  p.v.s.setVoxelCellBudget(2000000); await wait();
  assert.match(words(fold()), /0\.80 GB/); assert.match(words(fold()), /^Fine-tune… · 1 changed: Cell budget/);
  await p.press(reset()[0]); assert.equal(p.v.s.voxelCellBudget, null); assert.equal(fold().props["data-advanced-changed"], 0);
  p.v.s.setVoxelCellBudget(100000); await wait(); assert.equal(fold().props["data-advanced-changed"], 0, "the default typed by hand is not a change");
  p.v.s.setVoxelCellBudget(null); p.v.s.addVoxelModel(GOLD); await wait(); assert.match(words(fold()), /Memory while open/); assert.match(words(fold()), /CSV column names/);
});

test("#5956 no button of its own: Find goes to the fold, the import's message names it in five languages", async () => {
  const { allCommands, rank } = await import("../src/lib/startChecklistFind.js"), { RIBBON_COMMANDS } = await import("../src/lib/commandList.js");
  assert.equal(RIBBON_COMMANDS.some(([n]) => n === "Cell budget"), false);
  const c = allCommands().filter((x) => /Cell budget/.test(x.name)); assert.equal(c.length, 1); assert.deepEqual([c[0].kind, c[0].tab, c[0].tool, c[0].label], ["inner", "modelling", "Block models", "Cell budget"]);
  const at = (q, n) => rank(q, allCommands()).findIndex((x) => x.name === n); assert.equal(at("cell budget", c[0].name), 0); assert.ok(at("kriging", "Estimation") < at("kriging", c[0].name), "a tool before a control found through its tool's other names");
  const key = geophysicsSource().match(/tr\("( Block-averaged from [^"]*)"/)[1]; assert.match(key, /raise it \(Block models > Fine-tune\) and re-import/);
  for (const l of ["es", "fr", "pt", "ar"]) { const j = JSON.parse(fs.readFileSync(`src/locales/${l}.json`, "utf8")); assert.ok(j[key]?.includes(`(${j["Block models"]} > ${j["Fine-tune…"].replace(/\s*…$/, "")})`), l); }
});

test("Geophysics keeps one button, and the panel is loaded by both tabs only when opened", () => {
  const g = geophysicsSource();
  assert.equal(g.match(/label="Block models"/g).length, 1); assert.doesNotMatch(g, /<RibbonButton [^\n]*label="(OMF|Cell budget)"/);
  assert.match(g, /const BlockModelsPane = retryLazy\(\(\) => import\("\.\.\/components\/BlockModelsPane\.jsx"\)\);/);
});

test("the bars over the range: equal steps, log steps for a log model, the ends keep what lies beyond the colours, blocks not measured left out", () => {
  const m = (values, o = {}) => ({ min: 0, max: 10, cells: values.map((value) => ({ value })), ...o });
  assert.deepEqual(modelBins(m([0, 1, 2.5, 5, 9.9, 10]), 4), [2, 1, 1, 2]);
  assert.deepEqual(modelBins(m([-3, 5, 40]), 2), [1, 2]);
  assert.deepEqual(modelBins(m([1, 5, 50, 500, 1000], { min: 1, max: 1000, logScale: true }), 3), [2, 1, 2]);
  assert.deepEqual(modelBins(m([5, 5], { min: 5, max: 5 })), []); assert.deepEqual(modelBins(m([1, 2], { valueLabels: ["A", "B"] })), []);
  const grey = m([1, 9], { unmeasured: "grey" }); grey.cells[1].unmeasured = true; assert.deepEqual(modelBins(grey, 2), [1, 0]);
});

test("BlockModelOne: a list that has only the model gets the whole card; the list's own mark, menu and zoom go through", async () => {
  const v = await mount(B); v.s.addVoxelModel(GOLD); await wait(); v.s.addVoxelModel(UBC); await wait();
  const m = v.s.voxelModels.find((x) => x.name === "Au grid"), done = [];
  v.put(() => React.createElement(B.One, { model: m, open: true, onOpen: (on) => done.push(on), onZoom: (x) => done.push(x.name), onMenu: () => done.push("menu"), extra: React.createElement("i", { "data-mark": "" }) })); await wait();
  const host = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props));
  const row = host((p) => p["data-model-row"] === m.id)[0]; assert.ok(row); assert.equal(host((p) => p["data-mark"] === "").length, 1);
  assert.deepEqual(host((p) => p["data-square"]).map((n) => n.props["data-square"]), ["zoom", "legend", "holes", "tonnage", "newer" /* #6117 */, "csv", "vtk", "zip", "remove"]);
  row.props.onContextMenu(); host((p) => p["data-square"] === "zoom")[0].props.onClick(); host((p) => p.className === "sp-row-name")[0].props.onClick();
  assert.deepEqual(done, ["menu", "Au grid", false]);
});

test("a choice under Fine-tune counts for the cards at once: the CSV button says the names it will write", async () => {
  const p = await pane("Blocks", [GOLD]), csv = () => p.host((q) => q["data-square"] === "csv" && /block-model CSV/.test(q.title))[0].props.title;
  assert.match(csv(), /XC, YC, ZC/);
  p.host((q, n) => n.type === "select" && q["aria-label"] === "Block-model CSV column names")[0].props.onChange({ target: { value: "micromine" } }); await wait();
  assert.match(csv(), /EAST, NORTH, RL/);
  p.host((q, n) => n.type === "select" && q["aria-label"] === "Block-model CSV column names")[0].props.onChange({ target: { value: "datamine" } }); await wait();
  assert.match(csv(), /XC, YC, ZC/);
});

test("a card in a list the 3D View's legend link does not lead to leaves the request for the Block models panel (3D Modelling's Model tab is there beside it)", async () => {
  const v = await mount(B); v.s.addVoxelModel(GOLD); await wait(); const m = v.s.voxelModels[0], done = [];
  const card = (linked) => { v.put(() => React.createElement(B.One, { key: String(linked), model: m, open: false, onOpen: (on) => done.push(on), linked })); return wait(); };
  await card(false); B.askBlockModels("legend", m.id); await wait(); assert.deepEqual(done, []);
  await card(true); assert.deepEqual(done, [true]); assert.equal(B.takeAsked("legend"), null, "taken");
  const tab = (await import("node:fs")).readFileSync(new URL("../src/modules/viewer/SidePanelModel.jsx", import.meta.url), "utf8");
  assert.match(tab, /<BlockModelOne key=\{m\.id\} [^\n]* says linked=\{false\} extra=\{<AssayStaleBadge params=\{m\.params\} \/>\}/);
});

// TASKS.csv #5955 — what a row of Targeting > Voxel ranges said and the card did not
test("a closed card says its range is narrowed, the ground it stood on changed, the assays changed (once, in the Model tab too), and that another model fills the same cells", async () => {
  const old = { ...GOLD, params: { ...GOLD.params, assayStamp: "9:0000beef", heightsFrom: { kind: "surface", id: "gone", name: "Fault floor", print: "x", blocksWithoutHeight: 0, blocksInReach: 4, samplesLeftOut: 0, samples: 4 } } }, twin = { ...UBC, cells: cells() };
  const p = await pane("Blocks", [old, twin, { ...UBC, name: "Far", cells: cells().map((c) => ({ ...c, x: c.x + 5000 })) }]);
  const row = (n) => words(p.at(p.card(n), (q) => /^sp-row( |$)/.test(q.className || "")));
  assert.equal(p.isOpen("Au grid"), false);
  assert.doesNotMatch(row("Au grid"), /band/); assert.match(row("Au grid"), /assays changed/); assert.match(row("Au grid"), /surface changed/);
  p.v.s.updateVoxelModel(p.v.s.voxelModels[0].id, { threshold: 0.6 }); await wait();
  assert.match(row("Au grid"), /band/); assert.doesNotMatch(row("Far"), /band|assays changed/);
  assert.match(words(p.at(p.card("Au grid"), (q, n) => n.type === "small")), /blocks band$/, "under the name, which keeps its width");
  assert.match((await import("node:fs")).readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8"), /\.bm-card \.sp-two \.sp-badge \{ display: inline-block;/, "its whole box is in the line, which hides what is outside");
  assert.match(words(p.card("Au grid")), /Drawn in the same cells as "Conductivity \(Conductivity \(S\/m\)\)": show one at a time\. Hide this one/);
  assert.doesNotMatch(words(p.card("Far")), /same cells/);
  await p.press(p.at(p.card("Au grid"), (q, n) => q.className === "sp-link" && words(n) === "Hide this one")); assert.equal(p.v.s.voxelModels[0].visible, false);
  await p.press(p.at(p.card("Conductivity"), (q) => q.className === "sp-row-name")); assert.equal(words(p.card("Conductivity")).split("Drawn in the same cells").length, 1, "the other one is hidden: nothing to say");
  const v = await mount(B); v.s.addVoxelModel(old); await wait();
  v.put(() => React.createElement(B.One, { model: v.s.voxelModels[0], open: false, onOpen() {}, extra: React.createElement(B.Badge, { params: old.params }) })); await wait(200);
  assert.equal(words(v.root).split("assays changed").length, 2, "said once where the list passes the mark itself");
});

test("Shell at this range stays in 3D Modelling, and goes to the 3D View from Geophysics, where the view has no panel for its message", async () => {
  for (const [onZoom, goes] of [[() => {}, null], [null, "viewer"]]) {
    const v = await mount(B), heard = []; v.s.addVoxelModel(GOLD); await wait(); v.s.updateVoxelModel(v.s.voxelModels[0].id, { threshold: 0.6 }); await wait();
    const on = (e) => heard.push([e.detail.action, e.detail.payload.id]); globalThis.addEventListener("geostrix-module-action", on);
    v.put((s) => React.createElement(B.One, { model: s.voxelModels[0], open: true, onOpen() {}, onZoom })); await wait(200);
    await v.root.findAll((n) => n.type === "button" && /gs-btn--primary/.test(n.props.className || "") && /Shell at this range/.test(words(n)))[0].props.onClick(); await wait();
    globalThis.removeEventListener("geostrix-module-action", on);
    assert.deepEqual(heard, [["voxel-shell", v.s.voxelModels[0].id]]); assert.equal(v.s.requestedModule, goes);
  }
});
