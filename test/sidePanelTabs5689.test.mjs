// TASKS.csv #5689 — 3D Modelling's side panel as three tabs (Tool, Model, Holes), the standard panel; Find brings the old one back for one more version. SYNTHETIC ids.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { viewerSource } from "./helpers/viewerSource.mjs"; // TASKS.csv #5945

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { PANEL_ACTION, SURFACE_ROW_EVENT, holesCount, keptFor, newIds, oldSidePanel, setOldSidePanel, shortCount, tabByKey } = await import("../src/lib/sidePanelTabs.js");
const { ACTION_COMMANDS, allCommands, rank } = await import("../src/lib/startChecklistFind.js");
const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5689 the three tabs are the standard panel: for everyone, also where the trial was switched on, or on and off again", () => {
  assert.equal(oldSidePanel(), false, "never touched");
  store.set("geostrix.sidePanelTrial", "1"); assert.equal(oldSidePanel(), false, "the trial's own setting is not read"); store.clear(); // switching the trial off had removed it: the same as never touched
  setOldSidePanel(true); assert.equal(oldSidePanel(), true, "kept on this computer");
  setOldSidePanel(false); assert.equal(oldSidePanel(), false); assert.equal(store.size, 0);
});
const OLD = "Old side panel", NEW = "New side panel";
const found = (q, oldPanel, ctx = {}) => rank(q, allCommands(), { tr: (s) => s, oldPanel, ...ctx }).filter((c) => c.action === PANEL_ACTION).map((c) => c.name);
test("#5689 Find lists the panel not in use, for any part of its name; the empty box does not", () => {
  for (const q of ["side panel", "panel", "old side", "old side panel", "sidebar"]) { assert.deepEqual(found(q, false), [OLD], q); if (!q.startsWith("old")) assert.deepEqual(found(q, true), [NEW], q); }
  assert.deepEqual(found("new side panel", true), [NEW]); assert.deepEqual(found("", false), []); assert.deepEqual(found("", true), []);
  assert.equal(rank("side panel", allCommands(), { tr: (s) => s, oldPanel: false })[0].name, OLD);
  for (const lang of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`locales/${lang}.json`)), tr = (s) => d[s] ?? s; assert.ok(d[OLD] && d[NEW]); assert.deepEqual(found(d[OLD], false, { lang, tr }), [OLD], lang); assert.deepEqual(found(d[NEW], true, { lang, tr }), [NEW], lang); }
  setOldSidePanel(true); assert.deepEqual(found("side panel"), [NEW], "read from this computer's setting"); setOldSidePanel(false); assert.deepEqual(found("side panel"), [OLD]);
});
test("#5689 both send the action the sidebar listens to, and nothing on screen says trial", () => {
  assert.deepEqual(ACTION_COMMANDS.filter((c) => c[2] === PANEL_ACTION).map((c) => [c[0], c[1]]), [[OLD, "modelling"], [NEW, "modelling"]]);
  assert.match(read("modules/viewer/ModellingSidebar.jsx"), /useModuleAction\(\[PANEL_ACTION\]/);
  for (const lang of ["es", "pt", "fr", "ar"]) assert.doesNotMatch(read(`locales/${lang}.json`), /side panel \(trial\)/i);
});
test("#5689 no text sends anyone to the old list: messages and Help name the Model tab, and the messages at the foot of the panel", async () => {
  const { PAGES } = await import("../src/help/content.js");
  assert.doesNotMatch(JSON.stringify(PAGES), /Generated surfaces|\+ Domain/);
  const keys = Object.keys(JSON.parse(read("locales/es.json"))).filter((k) => /Generated surfaces|under the sidebar/.test(k));
  assert.deepEqual(keys.sort(), ["Generated surfaces", "Generated surfaces save with the project, so a reported volume or tonnage can be reproduced."]); // the old panel's heading (also a 3D export group), and what is saved
});
test("#5689 the holes count: all, some unchecked, and tens of thousands", () => {
  const c = Array.from({ length: 66 }, (_, i) => ({ hole_id: `DH-23-${i + 1}` })), off = Object.fromEntries(c.slice(3).map((h) => [h.hole_id, false]));
  assert.deepEqual(holesCount(c, {}), { total: 66, shown: 66, some: false, text: "66" });
  assert.deepEqual(holesCount(c, off), { total: 66, shown: 3, some: true, text: "3/66" });
  assert.deepEqual(holesCount([], {}), { total: 0, shown: 0, some: false, text: "0" });
  assert.equal(shortCount(9999), "9999"); assert.equal(shortCount(30000), "30k"); assert.equal(shortCount(30999), "30k");
});
test("#5689 the arrow keys go round the tabs, the other way on a right-to-left page", () => {
  assert.equal(tabByKey("tool", "ArrowRight"), "model"); assert.equal(tabByKey("tool", "ArrowLeft"), "holes"); assert.equal(tabByKey("holes", "ArrowRight"), "tool");
  assert.equal(tabByKey("tool", "ArrowRight", true), "holes"); assert.equal(tabByKey("tool", "ArrowLeft", true), "model"); assert.equal(tabByKey("tool", "Enter"), null);
});
test("#5689 each project keeps its own tab and scroll; its first surfaces are not new, a later one is", () => {
  const a = keptFor("pA", ["s1", "s2"]); a.tab = "holes"; a.scroll.holes = 120;
  const b = keptFor("pB", []); assert.equal(b.tab, "model"); assert.deepEqual(b.scroll, {});
  const again = keptFor("pA", ["s1", "s2", "s3"]); assert.equal(again, a); assert.equal(again.scroll.holes, 120);
  assert.deepEqual(newIds(["s1", "s2", "s3"], again.seen), ["s3"]);
});
test("#5689 the old panel is the two parts as before; the tabs draw their own Model part from the same pieces", () => {
  const s = read("modules/viewer/ModellingSidebar.jsx"), m = read("modules/viewer/ModellingModelPart.jsx"), v = viewerSource();
  assert.match(s, /if \(old\) return <><ModellingToolPart \{\.\.\.props\} \/><ModellingModelPart \{\.\.\.props\} \/><\/>;\n {2}return <SidePanelTabs \{\.\.\.props\} \/>;/);
  assert.match(m, /<button\n\s+onClick=\{\(\) => setSurfaceQueryOpen\(true\)\}/); assert.match(m, /\n\s+<X size=\{14\}[^\n]*confirmRemoveSurface\(s\)/); assert.doesNotMatch(m, /inTabs/);
  assert.match(read("modules/viewer/SidePanelTabs.jsx"), /<SidePanelModel key=\{key\} p=\{props\}/); assert.match(read("modules/viewer/SidePanelModel.jsx"), /from "\.\/ModelCardParts\.jsx"/); assert.match(m, /from "\.\/ModelCardParts\.jsx"/);
  assert.match(m, /acts\.menu\(e, s, /); assert.match(read("modules/viewer/ModelCardParts.jsx"), /label: w\.removeIt, onClick: \(\) => acts\.remove\(s\)/, "Remove… stays in the row's menu");
  assert.match(v, /\{!ownHoles && \(sidebarTab === "home" \? [^\n]*\{holesPart\}<\/div>[^\n]* : holesPart\)\}\n\n\s+\{!ownHoles && messagesPart\}/ /* #5945: StrixViewer's has the tile look round it */); assert.match(v, /\[ownHoles, setOwnHoles\] = useState\(false\)/);
});
test("#5689 nothing of the panel is in the startup bundle, and Properties names the row", () => {
  for (const f of ["App.jsx", "main.jsx", "lib/store.jsx", "modules/ViewerModule.jsx", "modules/viewer/useMeshSelect.jsx"]) assert.doesNotMatch(read(f), /from "[^"]*(sidePanelTabs|SidePanelTabs)/, f);
  assert.match(read("modules/viewer/MeshSelect.jsx"), /new CustomEvent\(SURFACE_ROW_EVENT, \{ detail: one \}\)/); assert.equal(SURFACE_ROW_EVENT, "geostrix-surface-row");
});
test("#5689 the messages line opens its list at the latest message, the one pressed", () => {
  assert.match(read("modules/viewer/SidePanelTabs.jsx"), /<details onToggle=\{[^\n]*list\.scrollTop = list\.scrollHeight/);
});
test("#5853 a new language redraws the whole app in one go: the panel finds its scrolling part before React has set that part's ref", () => {
  const s = read("modules/viewer/SidePanelTabs.jsx"), v = viewerSource();
  assert.match(s, /const box = \(panelScrollRef\.current \?\?= spot\.current\.closest\("\.ge-panel"\)\);\n\s+box\.before\(bars\.top\)/);
  assert.match(s, /return <>\n\s+<span ref=\{spot\} hidden \/>/); assert.match(v, /className="ge-panel" ref=\{panelScrollRef\}/);
});
