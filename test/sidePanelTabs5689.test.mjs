// TASKS.csv #5689 — 3D Modelling's side panel as three tabs (Tool, Model, Holes), a trial behind a switch that is off until it is turned on. SYNTHETIC ids.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
test("#5689 Find has the switch, and it sends the action the sidebar listens to", () => {
  assert.deepEqual(ACTION_COMMANDS.find((c) => c[2] === TRIAL_ACTION), ["New side panel (trial)", "modelling", TRIAL_ACTION]);
  assert.equal(rank("side panel", allCommands(), { tr: (s) => s })[0]?.action, TRIAL_ACTION);
  assert.match(read("modules/viewer/ModellingSidebar.jsx"), /useModuleAction\(\[TRIAL_ACTION\]/);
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
test("#5689 with the switch off the panel is the two parts as before; the tabs drop the repeated query button and the row's x", () => {
  const s = read("modules/viewer/ModellingSidebar.jsx"), m = read("modules/viewer/ModellingModelPart.jsx"), v = read("modules/ViewerModule.jsx");
  assert.match(s, /if \(tabs\) return <SidePanelTabs \{\.\.\.props\} \/>;\n {2}return <><ModellingToolPart \{\.\.\.props\} \/><ModellingModelPart \{\.\.\.props\} \/><\/>;/);
  assert.match(m, /inTabs = false,/); assert.match(m, /\{!inTabs && <button\n\s+onClick=\{\(\) => setSurfaceQueryOpen\(true\)\}/); assert.match(m, /\{!inTabs && <X size=\{14\}[^\n]*confirmRemoveSurface\(s\)/);
  assert.match(m, /label: tr\("Remove…"\), onClick: async \(\) => \{ if \(await confirmRemoveSurface\(s\)\)/, "Remove… stays in the row's menu");
  assert.match(v, /\{!ownHoles && holesPart\}\n\n\s+\{!ownHoles && messagesPart\}/); assert.match(v, /\[ownHoles, setOwnHoles\] = useState\(false\)/);
});
test("#5689 nothing of the trial is in the startup bundle, and Properties names the row", () => {
  for (const f of ["App.jsx", "main.jsx", "lib/store.jsx", "modules/ViewerModule.jsx", "modules/viewer/useMeshSelect.jsx"]) assert.doesNotMatch(read(f), /from "[^"]*(sidePanelTabs|SidePanelTabs)/, f);
  assert.match(read("modules/viewer/MeshSelect.jsx"), /new CustomEvent\(SURFACE_ROW_EVENT, \{ detail: one \}\)/); assert.equal(SURFACE_ROW_EVENT, "geostrix-surface-row");
});
