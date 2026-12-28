// TASKS.csv #5689 — 3D Modelling's side panel as three tabs (Tool, Model, Holes), a trial behind a switch that is off until it is turned on. SYNTHETIC ids.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { viewerSource } from "./helpers/viewerSource.mjs"; // TASKS.csv #5945

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { TRIAL_ACTION, SURFACE_ROW_EVENT, holesCount, keptFor, newIds, setSidePanelTrial, shortCount, sidePanelTrialOn, tabByKey } = await import("../src/lib/sidePanelTabs.js");
const { ACTION_COMMANDS, allCommands, rank } = await import("../src/lib/startChecklistFind.js");
const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5689 the switch is off at first, kept on this computer, and leaves nothing behind when off", () => {
  assert.equal(sidePanelTrialOn(), false);
  setSidePanelTrial(true); assert.equal(sidePanelTrialOn(), true);
  setSidePanelTrial(false); assert.equal(sidePanelTrialOn(), false); assert.equal(store.size, 0);
});
const ON = "New side panel (trial)", OFF = "Switch off the new side panel";
const found = (q, trialOn, ctx = {}) => rank(q, allCommands(), { tr: (s) => s, trialOn, ...ctx }).filter((c) => c.action === TRIAL_ACTION).map((c) => c.name);
test("#5689 while the trial is off, Find lists it for its full name only: nobody comes across it", () => {
  for (const q of ["", "side panel", "side", "panel", "new", "trial", "new side panel", "side panel trial", "new side panel tria", "new side panel trail", "3d modelling", "switch off", "new side panel trial now"]) assert.deepEqual(found(q, false), [], q);
  for (const q of ["new side panel trial", "New side panel (trial)", "  NEW SIDE PANEL TRIAL "]) assert.deepEqual(found(q, false), [ON], q);
  const es = JSON.parse(read("locales/es.json")), tr = (s) => es[s] ?? s;
  assert.deepEqual(found("panel lateral", false, { lang: "es", tr }), []); assert.deepEqual(found("nuevo panel lateral prueba", false, { lang: "es", tr }), [ON]);
});
test("#5689 while it is on, Find offers to switch it off: in the empty box and for any part of its name", () => {
  for (const q of ["", "side panel", "panel", "side", "trial", "new side panel trial", "switch off"]) assert.deepEqual(found(q, true), [OFF], q);
  assert.equal(rank("side panel", allCommands(), { tr: (s) => s, trialOn: true })[0].name, OFF);
  assert.ok(rank("", allCommands(), { trialOn: true })[0].kind === "task", "the empty box still starts with the tasks");
  setSidePanelTrial(true); assert.deepEqual(found("side panel"), [OFF], "read from this computer's setting"); setSidePanelTrial(false); assert.deepEqual(found("side panel"), []);
});
test("#5689 both send the action the sidebar listens to; Help and What's new say nothing of the trial", () => {
  assert.deepEqual(ACTION_COMMANDS.filter((c) => c[2] === TRIAL_ACTION).map((c) => [c[0], c[1]]), [[ON, "modelling"], [OFF, "modelling"]]);
  assert.match(read("modules/viewer/ModellingSidebar.jsx"), /useModuleAction\(\[TRIAL_ACTION\]/);
  const help = readdirSync(new URL("../src/help/", import.meta.url), { recursive: true }).map(String).filter((f) => /\.(jsx?|json|md)$/.test(f));
  assert.ok(help.length > 3); for (const f of help) assert.doesNotMatch(read(`help/${f.replaceAll("\\", "/")}`), /new side panel|side panel \(trial\)/i, f);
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
test("#5689 with the switch off the panel is the two parts as before; the tabs draw their own Model part from the same pieces", () => {
  const s = read("modules/viewer/ModellingSidebar.jsx"), m = read("modules/viewer/ModellingModelPart.jsx"), v = viewerSource();
  assert.match(s, /if \(tabs\) return <SidePanelTabs \{\.\.\.props\} \/>;\n {2}return <><ModellingToolPart \{\.\.\.props\} \/><ModellingModelPart \{\.\.\.props\} \/><\/>;/);
  assert.match(m, /<button\n\s+onClick=\{\(\) => setSurfaceQueryOpen\(true\)\}/); assert.match(m, /\n\s+<X size=\{14\}[^\n]*confirmRemoveSurface\(s\)/); assert.doesNotMatch(m, /inTabs/);
  assert.match(read("modules/viewer/SidePanelTabs.jsx"), /<SidePanelModel key=\{key\} p=\{props\}/); assert.match(read("modules/viewer/SidePanelModel.jsx"), /from "\.\/ModelCardParts\.jsx"/); assert.match(m, /from "\.\/ModelCardParts\.jsx"/);
  assert.match(m, /acts\.menu\(e, s, /); assert.match(read("modules/viewer/ModelCardParts.jsx"), /label: w\.removeIt, onClick: \(\) => acts\.remove\(s\)/, "Remove… stays in the row's menu");
  assert.match(v, /\{!ownHoles && \(sidebarTab === "home" \? [^\n]*\{holesPart\}<\/div>[^\n]* : holesPart\)\}\n\n\s+\{!ownHoles && messagesPart\}/ /* #5945: StrixViewer's has the tile look round it */); assert.match(v, /\[ownHoles, setOwnHoles\] = useState\(false\)/);
});
test("#5689 nothing of the trial is in the startup bundle, and Properties names the row", () => {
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
