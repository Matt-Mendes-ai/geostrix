// TASKS.csv #5397 — the data table's unsaved edits went without a word on Escape, the X, a click outside and closing the app. The real modal.
// TASKS.csv #5399 — Ctrl+S while a number was still being typed saved the old number: a menu shortcut does not leave the box.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { registerConfirmHost } from "../src/lib/confirmDialog.js";

const keydown = [];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = { activeElement: null, addEventListener: (type, fn) => { if (type === "keydown") keydown.push(fn); }, removeEventListener: () => {}, body: {}, documentElement: {} };

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(path.join(here, "..", f), "utf8");
const cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-leave5397-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "modal.bundle.mjs");
writeFileSync(out, buildSync({ stdin: { contents: `export { default } from "./src/components/AttributeTableModal.jsx";${"\n"}export * from "./src/lib/leaveGuard.js";${"\n"}export { readyForFile } from "./src/lib/commitTyping.js";`, resolveDir: path.join(here, ".."), loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom", "lucide-react"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { default: Modal, unsavedHeld, readyForFile, leaveProjectWindows, addDraft } = await import(pathToFileURL(out).href);

const asked = [];
registerConfirmHost((req) => asked.push(req));
const tick = () => new Promise((r) => setTimeout(r, 0));

async function table(onSave = null) {
  const seen = { saved: null, closed: 0 };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Modal, { title: "t", rows: [{ hole_id: "A", x: 500 }], onSave: onSave || ((v) => { seen.saved = v; }), onClose: () => { seen.closed++; } })); });
  asked.length = 0;
  const cell = () => r.root.findAll((n) => n.type === "input" && n.props.className === "ge-attr-cell")[1];
  return {
    seen,
    type: (text) => act(async () => { cell().props.onChange({ target: { value: text } }); }),
    escape: () => act(async () => { for (const f of [...keydown]) f({ key: "Escape", stopPropagation() {}, preventDefault() {} }); await tick(); }),
    x: () => act(async () => { r.root.findAll((n) => n.props["aria-label"] === "Close" && n.props.onClick)[0].props.onClick(); await tick(); }),
    outside: () => act(async () => {
      const div = r.root.findAll((n) => n.type === "div")[0], el = { dataset: {} };
      div.props.onPointerDown?.({ target: el, currentTarget: el }); div.props.onClick?.({ target: el, currentTarget: el }); await tick();
    }),
    answer: (value) => act(async () => { asked.shift().resolve(value); await tick(); }),
    unmount: () => act(() => r.unmount()),
  };
}

test("nothing changed: Escape, the X and a click outside close without asking", async () => {
  for (const way of ["escape", "x", "outside"]) {
    const t = await table();
    await t[way]();
    assert.equal(t.seen.closed, 1, way); assert.equal(asked.length, 0, way); assert.equal(unsavedHeld(), false);
    await t.unmount();
  }
});

test("changed: Escape and the X ask once; Keep editing stays, Don't save leaves it unsaved, Save saves and leaves", async () => {
  for (const way of ["escape", "x"]) {
    let t = await table();
    await t.type("600");
    assert.equal(unsavedHeld(), true, "closing the app asks too");
    await t[way](); await t[way]();
    assert.equal(asked.length, 1, "one question"); assert.equal(t.seen.closed, 0);
    assert.deepEqual(asked[0].choices.map((c) => c.value), ["keep", "discard", "save"]);
    await t.answer(null); // Escape on the question
    assert.equal(t.seen.closed, 0); assert.equal(t.seen.saved, null);
    await t[way](); await t.answer("keep");
    assert.equal(t.seen.closed, 0);
    await t[way](); await t.answer("discard");
    assert.equal(t.seen.closed, 1); assert.equal(t.seen.saved, null);
    await t.unmount();
    assert.equal(unsavedHeld(), false);
    t = await table();
    await t.type("700");
    await t[way](); await t.answer("save");
    assert.equal(t.seen.saved[0].x, 700); assert.equal(t.seen.closed, 1);
    assert.equal(unsavedHeld(), false);
    await t.unmount();
  }
});

test("changed: a click outside does nothing", async () => {
  const t = await table();
  await t.type("600");
  await t.outside();
  assert.equal(t.seen.closed, 0); assert.equal(asked.length, 0);
  await t.unmount();
});

test("the box being typed in is left so it reads its text, and gets the focus back", async () => {
  const { commitTyping } = await import("../src/lib/commitTyping.js");
  const did = [];
  const box = (tagName) => ({ tagName, isConnected: true, blur: () => did.push("blur"), focus: () => did.push("focus") });
  const done = commitTyping({ activeElement: box("INPUT") });
  assert.deepEqual(did, ["blur"], "left at once");
  await done;
  assert.deepEqual(did, ["blur", "focus"]);
  assert.equal(commitTyping({ activeElement: box("BUTTON") }), null);
  assert.equal(commitTyping({ activeElement: null }), null);
  assert.equal(commitTyping(undefined), null);
});

test("wiring: Save, Save as and the exports take the box first; the app's close asks about a window's own edits", () => {
  const app = read("src/App.jsx");
  assert.match(app, /const ready = readyForFile\(action\); if \(ready\) ready\.then\(\(go\) => \{ if \(go\) menuRef\.current\(action\); /);
  assert.match(app, /const anyDirty = [^\n]*useUnsavedHeld\(\)|const held = useUnsavedHeld\(\);[\s\S]{0,200}const anyDirty = [^\n]*held/);
});

test("wiring: the three windows that hold points placed on a picture ask too", () => {
  for (const [name, held] of [["GeoreferencerModal", "points"], ["SectionGeorefModal", "points"], ["SectionImageVerticalModal", "picks"]]) {
    const src = read(`src/components/${name}.jsx`);
    assert.ok(src.includes(`const leave = useLeaveGuard(onClose, ${held}.length > 0, `), name);
    assert.match(src, /<StepDialog title=\{[A-Za-z]+\} onClose=\{leave\}/, name);
  }
});

// TASKS.csv #5428 — Ctrl+S with the data table open and changed saved the project without the table's edits
test("Save applies the changed table first; an export does not", async () => {
  const t = await table();
  assert.equal(readyForFile("save-project", {}), null, "nothing changed: the save goes on at once");
  await t.type("600");
  assert.equal(readyForFile("export-omf", {}), null);
  assert.equal(t.seen.saved, null, "an export leaves the table as it is");
  let go;
  await act(async () => { go = await readyForFile("save-project", {}); });
  assert.equal(go, true);
  assert.equal(t.seen.saved[0].x, 600);
  assert.equal(t.seen.closed, 0, "the table stays open");
  assert.equal(unsavedHeld(), false);
  assert.equal(readyForFile("save-project-as", {}), null, "applied once");
  await t.unmount();
});

test("a table that cannot be applied stops the save and says why", async () => {
  const t = await table(() => { throw new Error("Row 1 cannot be used."); });
  await t.type("600");
  let go;
  await act(async () => { go = await readyForFile("save-project", {}); });
  assert.equal(go, false);
  assert.equal(asked.shift().message, "Row 1 cannot be used.");
  assert.equal(unsavedHeld(), true, "the edits are still in the table");
  await t.unmount();
});

// Seen in the app: Ctrl+S with the question up saved the table and left "The table has unsaved changes." standing over it.
test("Save while the table's question is up takes the question down; the table stays open", async () => {
  const t = await table();
  await t.type("600");
  await t.escape();
  assert.equal(asked.length, 1);
  let taken = false;
  asked[0].onGone = () => { taken = true; }; // what the host does with it
  let go;
  await act(async () => { go = await readyForFile("save-project", {}); });
  assert.deepEqual([go, taken, t.seen.saved[0].x, t.seen.closed], [true, true, 600, 0]);
  await t.escape();
  assert.equal(t.seen.closed, 1, "nothing is unsaved: it closes without asking");
  await t.unmount();
});

// TASKS.csv #5436 — the table's own question first, then one for the rest; Keep editing at either leaves all of it as it was
test("leaving the project: nothing is saved, discarded or closed until both questions were answered", async () => {
  for (const [table1, rest, goes] of [["keep", null, false], ["discard", "keep", false], ["save", "keep", false], ["save", "discard", true]]) {
    const t = await table();
    await t.type("600");
    let cleared = 0;
    const off = addDraft({ current: { work: "Level plan", discard: () => { cleared++; } } });
    let left;
    await act(async () => { left = leaveProjectWindows(); await tick(); });
    assert.equal(asked.length, 1);
    await t.answer(table1);
    if (rest) {
      assert.match(asked[0].message, /^Level plan: /);
      assert.deepEqual([t.seen.saved, t.seen.closed, cleared], [null, 0, 0], `${table1}: nothing happens before the second answer`);
      await t.answer(rest);
    }
    await act(async () => { assert.equal(await left, goes, `${table1} ${rest}`); });
    assert.deepEqual([t.seen.saved?.[0].x ?? null, t.seen.closed, cleared], goes ? [600, 1, 1] : [null, 0, 0], `${table1} ${rest}`);
    off();
    await t.unmount();
  }
});
