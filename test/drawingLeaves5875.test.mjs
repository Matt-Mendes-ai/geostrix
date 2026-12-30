// TASKS.csv #5875 — a half-drawn unit outline (or interpretation line) went without a word when GeoStrix closed and when Identify was pressed, and a click on any
// other tab added a corner to it. SYNTHETIC data only: main.js's own close handler with fakes, the two drawing panes, and the drafts' list.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import TR, { act } from "react-test-renderer";
globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.window ??= globalThis;
const asked = []; let answer = "keep";
globalThis.__geostrixConfirm = { host: (q) => { asked.push(q); q.resolve(answer); }, waiting: [], started: true, expired: false };
const { useProjectDraft, useUnfinishedDrawings, unfinishedDrawings, unfinishedText, leaveProjectWindows, unsavedHeld } = await import("../src/lib/leaveGuard.js");
const { drawingState, drawingName, leaveDrawing } = await import("../src/modules/viewer/interpretLeave.js");
const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// --- closing the app: the close handler and the two set-dirty-state lines as main.js has them
const main = read("electron/main.js"), cut = (a, b, keep = "") => { const i = main.indexOf(a); assert.ok(i >= 0, a); const j = main.indexOf(b, i); assert.ok(j > i, b); return main.slice(i, j) + keep; };
function appWindow({ sections = [], saves = true } = {}) {
  const w = { questions: [], closed: 0, answers: [], saved: 0, sent: [], on: {} };
  const mainWindow = { webContents: { send: (n, p) => w.sent.push([n, p]) }, isDestroyed: () => false, on: (n, f) => { w.on[n] = f; }, close: () => w.x() };
  const code = `let rendererDirty = false, dirtyNames = [], installing = false; let unfinished = "";
${main.includes("const mayDropUnfinished") ? cut("const mayDropUnfinished", "ipcMain.handle(\"updater-install\"") : ""}
${cut("let sectionUnsavedText = ", "\n}\n", "\n}\n")}
${cut("let closeAsking = false", "  // #5328 — Windows signing out")}
${cut("ipcMain.on(\"set-dirty-state\"", "\n")}
ipcMain.handle(${cut("\"updater-install\"", "  try { stopPythonSidecar()", "return { ok: true }; });")}
return { dirty: () => rendererDirty, failed: () => { ${/installing = false;/.exec(cut("onInstallFailed: ", "\n") /* #6045: updateChecks.js calls it on the installer's error */)?.[0] ?? ""} } };`;
  const dirtyNow = new Function("mainWindow", "askRenderer", "saveForClose", "sectionTabs", "sectionUnsaved", "ipcMain", code)(mainWindow,
    async (_w, spec) => { w.questions.push(spec); return w.answers.shift(); }, async () => { w.saved++; return saves; }, new Map(sections.map((s) => [s, 1])), new Set(sections),
    { on: (n, f) => { w.ipc = f; }, handle: (n, f) => { w.install = f; } });
  w.x = () => { let held = false; w.on.close({ preventDefault: () => { held = true; } }); if (!held) w.closed++; };
  w.say = (dirty, names, drawing) => w.ipc({}, dirty, names, drawing); w.dirty = dirtyNow.dirty; w.failed = dirtyNow.failed;
  w.press = async (...answers) => { w.answers = answers; w.questions.length = 0; w.x(); await new Promise((r) => setTimeout(r, 5)); return w.closed; };
  return w;
}
const OUTLINE = "Unit polygons: not finished, and not saved.";

test("closing GeoStrix with an outline as the only unsaved thing asks: Keep editing stays, and asks again the next time; Don't save closes", async () => {
  const w = appWindow(); w.say(false, [], OUTLINE);
  assert.equal(await w.press("cancel"), 0); assert.equal(w.questions.length, 1);
  assert.deepEqual([w.questions[0].message, w.questions[0].buttons.map((b) => [b.label, b.value, !!b.primary]), w.questions[0].cancelValue], [OUTLINE, [["Keep editing", "cancel", true], ["Don't save", "discard", false]], "cancel"]);
  assert.equal(await w.press("cancel"), 0); assert.equal(w.questions.length, 1, "asked again");
  assert.equal(await w.press("discard"), 1); assert.equal(w.questions.length, 1);
});
test("nothing drawn: it closes as before; with unsaved changes too there is one question, which names both", async () => {
  const w = appWindow(); w.say(false, [], ""); assert.equal(await w.press(), 1); assert.equal(w.questions.length, 0);
  const b = appWindow(); b.say(true, [], OUTLINE);
  assert.equal(await b.press("cancel"), 0); assert.equal(b.questions.length, 1);
  assert.deepEqual([b.questions[0].message, b.questions[0].detail, b.questions[0].buttons.map((x) => x.value)], ["This project has unsaved changes.", OUTLINE, ["cancel", "quit", "save"]]);
  assert.equal(await b.press("quit"), 1); assert.equal(b.questions.length, 1, "Quit Without Saving is not asked about twice");
  const n = appWindow(); n.say(true, ["A", "B"], OUTLINE); await n.press("cancel"); assert.equal(n.questions[0].detail, `A, B\n\n${OUTLINE}`);
  const f = appWindow(); f.say(true, [], ""); await f.press("cancel"); assert.equal(f.questions[0].detail, "Autosave may not have your latest edits.", "a finished outline is the project's own unsaved change");
});
test("an update's restart asks about an outline too", async () => {
  const w = appWindow(); w.say(false, [], OUTLINE); w.answers = ["cancel"];
  assert.deepEqual(await w.install(), { ok: false, cancelled: true }); assert.equal(w.questions[0].message, OUTLINE);
  w.answers = ["discard"]; assert.deepEqual(await w.install(), { ok: true }); assert.equal(await w.press(), 1, "and the close that follows is let through");
});

test("Quit Without Saving, then Cancel on the sections' question: GeoStrix stays, still unsaved, and the next close asks both again", async () => {
  const w = appWindow({ sections: ["a"] }); w.say(true, [], OUTLINE);
  assert.equal(await w.press("quit", "cancel"), 0); assert.deepEqual(w.questions.map((q) => q.title), ["Unsaved changes", "Unsaved lines"]); assert.equal(w.dirty(), true);
  assert.equal(await w.press("cancel"), 0); assert.equal(w.questions[0].message, "This project has unsaved changes."); assert.match(w.questions[0].detail, /Unit polygons/);
  assert.equal(await w.press("quit", "close"), 1); assert.equal(w.questions.length, 2); assert.deepEqual(w.sent, [["section-contacts", { id: "a", draft: null }]]);
});
test("an update's restart asks about the sections' lines before anything is installed; Cancel leaves everything to be asked about again", async () => {
  const w = appWindow({ sections: ["a"] }); w.say(true, [], ""); w.answers = ["install", "cancel"];
  assert.deepEqual(await w.install(), { ok: false, cancelled: true }); assert.equal(w.questions.at(-1).title, "Unsaved lines");
  assert.equal(await w.press("cancel"), 0); assert.equal(w.questions[0].title, "Unsaved changes");
  w.answers = ["install", "close"]; assert.deepEqual(await w.install(), { ok: true }); assert.equal(await w.press(), 1); assert.equal(w.questions.length, 0, "the installer's close is let through");
});
test("an update that fails to install leaves the close question in place", async () => {
  const w = appWindow(); w.say(true, [], ""); w.answers = ["install"]; assert.deepEqual(await w.install(), { ok: true });
  w.failed(); assert.equal(await w.press("cancel"), 0); assert.equal(w.questions.length, 1);
});

// --- what the window tells the main process
test("only a drawing counts for the close, by its own name, and no longer once it is finished or dropped", async () => {
  let shown = null; const gone = [];
  const Draft = ({ work, atClose }) => { useProjectDraft(work, () => gone.push(work), atClose); return null; }, Says = () => { shown = useUnfinishedDrawings(); return null; };
  const page = (outline, line, form) => React.createElement(React.Fragment, null, React.createElement(Says), outline !== undefined && React.createElement(Draft, { key: "o", work: outline, atClose: true }), React.createElement(Draft, { key: "l", work: line, atClose: true }), React.createElement(Draft, { key: "f", work: form }));
  let r; await act(async () => { r = TR.create(page(null, null, "Planned hole")); });
  assert.deepEqual([shown, unfinishedDrawings(), unsavedHeld()], ["", "", false], "a form is asked about before another project, not at the close");
  await act(async () => { r.update(page(drawingName("polygon"), null, null)); }); assert.equal(shown, "Unit polygons"); assert.equal(unfinishedText(shown), OUTLINE);
  await act(async () => { r.update(page(drawingName("polygon"), drawingName(true), null)); }); assert.equal(shown, "Unit polygons · Interpretation lines");
  assert.equal(await leaveProjectWindows(), false); assert.deepEqual([asked.length, asked[0].message, gone.length], [1, "Unit polygons · Interpretation lines: not finished, and not saved.", 0], "closing a tab, Open and New: one question");
  await act(async () => { r.update(page(null, drawingName(true), null)); }); assert.equal(shown, "Interpretation lines");
  await act(async () => { r.update(page(undefined, null, null)); }); assert.equal(shown, "");
  await act(async () => { r.update(page("Unit polygons", null, null)); }); await act(async () => { r.update(page(undefined, null, null)); }); assert.equal(shown, "", "a pane that goes with its drawing leaves nothing behind");
  await act(async () => r.unmount());
});

// --- the other tabs
test("a drawing takes clicks only on its own tab, in the 3D view of that tab", () => {
  const on = { on: true, tab: "surface", points: [{ x: 1 }] }, at = (mode, more = {}, d = on, kind = "polygon") => Object.values(drawingState(kind, d, { mode, visible: true, bare: false, ...more })).map(Boolean);
  assert.deepEqual(at("surface"), [true, true], "its pane is shown and it takes the clicks");
  for (const mode of ["view", "modelling", "targeting", "minedesign"]) assert.deepEqual(at(mode), [false, false], mode);
  assert.deepEqual(at("surface", { bare: true }), [true, false], "the same view beside Geophysics");
  assert.deepEqual(at("surface", { visible: false }), [true, false], "Geochem, Layout: no 3D view");
  const off = { on: false, points: [] };
  assert.deepEqual([at("view", {}, off, true), at("surface", {}, off), at("targeting", {}, off), at("view", {}, off, false)], [[true, false], [true, false], [false, false], [false, false]], "nothing being drawn: the pane on its two tabs, as before");
});
test("ViewerModule: clicks, the first-corner mark, the crosshair and Escape follow the drawing's tab; its pane stays with what is typed in it", () => {
  const v = read("src/modules/ViewerModule.jsx");
  assert.match(v, /const \{ shown: interpretShown, armed: drawArmed \} = drawingState\(interpretOpen, interpret, \{ mode, visible, bare \}\);/);
  assert.match(v, /interpretRef\.current = \{ \.\.\.interpret, on: drawArmed \}; \}, \[interpret, drawArmed\]\);/);
  assert.match(v, /const onInterpretClick = useCallback\(async \(e\) => \{\n {4}if \(!interpretRef\.current\.on\) return;/);
  assert.match(v, /if \(interpretRef\.current\.on\) \{ stopInterpret\(\); return; \} \/\/ #1152/, "Escape on its tab drops it at once");
  assert.match(v, /if \(interpretOpen && !interpret\.on\) \{ setInterpretOpen\(false\); return; \}/, "Escape on another tab leaves it");
  assert.match(v, /cursor: drawArmed \|\| sectionMode/); assert.match(v, /points: \[\], tab: mode/);
  assert.match(v, /const interpretPane = \(interpretShown \|\| \(interpretOpen && interpret\.on\)\) && \(<div hidden=\{!interpretShown\}/);
  assert.match(v, /useProjectDraft\(interpret\.on && interpret\.points\.length \? drawingName\(interpretOpen\) : null, [^\n]*, true/);
});

// --- Identify
test("Identify asks before it drops an outline; Keep editing leaves it, Don't save goes on; a typed note alone is not asked about", async () => {
  const v = read("src/modules/ViewerModule.jsx"), line = v.split("\n").find((l) => l.startsWith("  const toggleIdentify = "));
  const st = { calls: [] }, no = () => {}, press = async (interpret, interpretOpen, on = false) => {
    st.calls = []; asked.length = 0;
    new Function("identify", "leaveDrawing", "interpretOpen", "interpret", "stopInterpret", "sectionPts", "setRectZoomMode", "setSectionMode", "setSectionPreview", "setMeasureMode", "setMeasurePts", `${line}\ntoggleIdentify();`)(
      { on, stop: () => st.calls.push("off"), setOn: () => st.calls.push("on") }, leaveDrawing, interpretOpen, interpret, () => st.calls.push("drawing dropped"), { current: [] }, no, no, no, no, no);
    await new Promise((r) => setTimeout(r, 5)); return [asked.length, ...st.calls];
  };
  const drawn = { on: true, points: [{ x: 1 }], tab: "surface" };
  for (const [kind, name] of [["polygon", "Unit polygons"], [true, "Interpretation lines"]]) {
    answer = "keep"; assert.deepEqual(await press(drawn, kind), [1]); assert.equal(asked[0].message, `${name}: not finished, and not saved.`); assert.deepEqual(asked[0].choices.map((c) => c.label), ["Keep editing", "Don't save"]);
    answer = null; assert.deepEqual(await press(drawn, kind), [1], "Escape keeps it");
    answer = "discard"; assert.deepEqual(await press(drawn, kind), [1, "on", "drawing dropped"]);
  }
  answer = "keep"; assert.deepEqual(await press({ on: false, points: [], typed: true }, true), [0, "on"], "the pane stays open with its text");
  assert.deepEqual(await press({ on: true, points: [] }, "polygon"), [0, "on", "drawing dropped"], "no corner yet"); assert.deepEqual(await press({ on: false, points: [] }, false), [0, "on"]);
  assert.deepEqual(await press({ on: false, points: [] }, false, true), [0, "off"]);
});
