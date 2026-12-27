// TASKS.csv #5880 — Find opens a tool, it never shuts one. A ribbon button is a switch, so pressing the button of a tool already open closed it: "Planned holes › Probable grade" from any other tab
// did so every time, because Targeting opens on Planned holes. The live check is in the row's note.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { allCommands, runCommand } from "../src/lib/startChecklistFind.js";

const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), ALL = allCommands();
// a ribbon with one button, a switch as the app's are: a press turns it over. sideTab: the Tool tab of the side panel's trial tabs, "true" in front, "false" behind another
async function find(name, { tab, attr = "aria-expanded", on, sideTab = null, inside = null }) {
  let clicks = 0, state = on; const tool = name.split(" › ")[0];
  const b = { textContent: tool, disabled: false, getAttribute: (a) => (a === attr ? String(state) : null), click() { clicks++; state = !state; } };
  const part = inside && { tagName: "BUTTON", textContent: inside, disabled: false, parentElement: null, focused: 0, isConnected: true, closest: () => null, getAttribute: () => null, scrollIntoView() {}, focus() { this.focused++; } };
  globalThis.window = { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
  globalThis.document = { activeElement: part, querySelectorAll: (q) => (q.startsWith(".ge-ribbon") ? [b] : part && state ? [part] : []), querySelector: (q) => (q === `[data-side-tab="tool"][aria-selected="${sideTab}"]` ? {} : null) };
  const c = ALL.find((x) => x.name === name && x.tab === tab && (x.kind === "tool" || x.kind === "inner")); assert.ok(c, `${name} is in Find`); assert.deepEqual(await runCommand(c, {}), { ok: true }); // the two stay: Find holds the focus on the part for 3 s
  return { clicks, open: state, reached: part ? part.focused > 0 : null };
}

test("a tool already open stays open, a closed one opens", async () => {
  assert.deepEqual(await find("Undrilled zones", { tab: "targeting", on: true }), { clicks: 0, open: true, reached: null });
  assert.deepEqual(await find("Undrilled zones", { tab: "targeting", on: false }), { clicks: 1, open: true, reached: null });
});

test("a part inside a tool is reached whether the tool was open or not", async () => {
  for (const on of [true, false]) assert.deepEqual(await find("Planned holes › Probable grade", { tab: "targeting", on, inside: "Probable grade" }), { clicks: on ? 0 : 1, open: true, reached: true });
});

test("a tool that waits for a click in the view (Identify, Measure) is not switched off either", async () => {
  for (const name of ["Identify", "Measure"]) assert.deepEqual(await find(name, { tab: "viewer", attr: "aria-pressed", on: true }), { clicks: 0, open: true, reached: null });
});

test("still pressed: an open tool behind the Model tab, Maps and Geophysics (their buttons only open, and do more than open), and the Layout grid, which is a setting", async () => {
  assert.equal((await find("Undrilled zones", { tab: "targeting", on: true, sideTab: "false" })).clicks, 1);
  assert.equal((await find("Undrilled zones", { tab: "targeting", on: true, sideTab: "true" })).clicks, 0);
  assert.equal((await find("GeoTIFF / GXF", { tab: "maps", attr: "aria-pressed", on: true })).clicks, 1);
  assert.equal((await find("EM", { tab: "geophysics", attr: "aria-pressed", on: true })).clicks, 1);
  assert.equal((await find("Grid + snap", { tab: "layout", attr: "aria-pressed", on: true })).clicks, 1);
  // what the exceptions rest on
  assert.match(read("modules/MapsModule.jsx"), /const btn = \(id, action\) => \(\{ active: pane === id, onClick: \(\) => \{ setPane\(id\); if \(action\) requestModuleAction\(action\); \} \}\)/);
  assert.match(read("modules/GeophysicsModule.jsx"), /const geoBtn = \(id\) => \(\{ active: geoPane === id, onClick: \(\) => setGeoPane\(id\) \}\)/);
  assert.match(read("modules/viewer/SidePanelTabs.jsx"), /data-side-tab=\{id\}[^>]*aria-selected=\{tab === id\}/);
  assert.match(read("modules/ViewerModule.jsx"), /const paneProps = \(id\) => \(\{ active: toolPane === id, expanded: toolPane === id,/);
});
