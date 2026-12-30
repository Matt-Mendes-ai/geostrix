// TASKS.csv #5435 — the data table stayed up while another project was opened over it (Ctrl+O, Ctrl+N, a double-clicked file, a sample), with the
// first project's rows in it, and its Save wrote them into the project then shown. Through the real store and the real modal, rendered as the app
// renders (no act): a save reaches the store on the next render, as it does there.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import { effectsLife } from "./helpers/effectsLife.mjs"; // #5944
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";
import { fake, reset, collar, wait } from "./helpers/saveHarness.mjs";

globalThis.IS_REACT_ACT_ENVIRONMENT = false;
globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {};
globalThis.document = { activeElement: null, addEventListener: () => {}, removeEventListener: () => {}, body: {}, documentElement: {} };

const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-leave5435-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "all.bundle.mjs");
writeFileSync(out, buildSync({ stdin: { contents: `export * from "./src/lib/store.jsx";${"\n"}export { default as Modal } from "./src/components/AttributeTableModal.jsx";${"\n"}export * from "./src/lib/leaveGuard.js";${"\n"}export { readyForFile } from "./src/lib/commitTyping.js";${"\n"}export * from "./src/lib/confirmDialog.js";${"\n"}export { default as PromptModal } from "./src/components/PromptModal.jsx";`, resolveDir: path.join(here, ".."), loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom", "lucide-react"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { StoreProvider, useStore, Modal, unsavedHeld, readyForFile, askConfirm, askChoice, askAlert, PromptModal } = await import(pathToFileURL(out).href);

const asked = [];
globalThis.__geostrixConfirm.host = (req) => asked.push(req); // the bundle's own dialog code reads this (saveHarness answers by itself)
const file = (name) => ({ ok: true, filePath: `C:/p/${name}.geostrix.json`, name: `${name}.geostrix.json`, content: JSON.stringify({ project: { name }, collars: collar(name) }) });

async function app() {
  reset();
  const m = { s: null, open: false, setOpen: null, owner: undefined };
  function Probe() {
    const s = useStore(); m.s = s;
    const [open, setOpen] = React.useState(false); m.open = open; m.setOpen = setOpen;
    if (!open) return null;
    return React.createElement(Modal, { title: "t", rows: s.collars, onSave: (rows) => s.setCollars(rows), onClose: () => setOpen(false), owner: m.owner || { getProjectToken: s.getProjectToken, isSameProject: s.isSameProject } });
  }
  const { Life, gone } = effectsLife(), r = TestRenderer.create(React.createElement(StoreProvider, null, React.createElement(Probe), React.createElement(Life)), { unstable_isConcurrent: true });
  for (let i = 0; i < 200 && !m.s; i++) await wait(25); // until the store is up: a fixed 60 ms failed on a busy machine, and the open timers then kept the file from ending
  await wait(60);
  asked.length = 0;
  m.run = async (fn, ms = 150) => { const v = fn(); await wait(ms); return v; };
  await m.run(() => m.s.setCollars(collar("A")));
  // #5708: until the table and the question are there, up to 10 s: fixed waits failed on a busy computer
  const cells = () => r.root.findAll((n) => n.type === "input" && n.props.className === "ge-attr-cell");
  const until = async (ok) => { for (let i = 0; i < 400 && !ok(); i++) await wait(25); };
  m.table = async () => { await m.run(() => m.setOpen(true)); await until(() => cells().length > 1); };
  m.type = (text) => m.run(() => cells()[1].props.onChange({ target: { value: text } }));
  m.answer = async (value) => { await until(() => asked.length > 0); return m.run(() => asked.shift().resolve(value), 400); };
  // hole id, x, unsaved — the shown tab from the live state, the others from their stored payload
  m.tabs = () => m.s.workspaceTabs.map((t) => { const c = t.id === m.s.activeTabId ? m.s.collars[0] : t.payload?.collars?.[0]; return [c?.hole_id, c?.x, t.id === m.s.activeTabId ? m.s.activeTabDirty : !!t.dirty]; });
  m.end = async () => { r.unmount(); await gone(); };
  return m;
}

// the ways another project comes over the table
const ways = {
  "File > Open": (m) => m.s.openProject(file("B")),
  "File > New": (m) => m.s.newWorkspaceTab(),
  "a sample project": (m) => m.s.requestSampleProject("harry"),
};

for (const [way, go] of Object.entries(ways)) {
  test(`${way} over a changed table asks first; Keep editing leaves everything as it was`, { timeout: 30000 }, async () => {
    const m = await app();
    try {
      await m.table(); await m.type("600");
      await m.run(() => { go(m); }, 400);
      assert.equal(asked.length, 1, "asked");
      assert.equal(asked[0].message, "The table has unsaved changes.");
      assert.deepEqual(asked[0].choices.map((c) => c.value), ["keep", "discard", "save"]);
      assert.deepEqual(m.tabs(), [["A", 1, true]], "nothing opened yet");
      await m.answer("keep");
      assert.deepEqual(m.tabs(), [["A", 1, true]]);
      assert.equal(m.open, true); assert.equal(unsavedHeld(), true);
    } finally { await m.end(); }
  });
  for (const [answer, x] of [["discard", 1], ["save", 600]]) {
    test(`${way}, ${answer === "save" ? "Save" : "Don't save"}: the table closes, the first project keeps ${x}, the next one is untouched`, { timeout: 30000 }, async () => {
      const m = await app();
      try {
        await m.table(); await m.type("600");
        await m.run(() => { go(m); }, 400);
        await m.answer(answer);
        const t = m.tabs();
        assert.deepEqual(t[0], ["A", x, true]);
        assert.equal(t.length, 2, "the other project is there");
        assert.equal(t[1][0], way === "File > Open" ? "B" : undefined);
        if (way === "File > Open") assert.equal(t[1][1], 1);
        assert.equal(m.open, false); assert.equal(unsavedHeld(), false); assert.equal(asked.length, 0);
      } finally { await m.end(); }
    });
  }
}

test("an unchanged table is closed without a word", { timeout: 30000 }, async () => {
  const m = await app();
  try {
    await m.table();
    await m.run(() => { m.s.openProject(file("B")); }, 400); for (let i = 0; i < 400 && (m.open || m.tabs().length < 2); i++) await wait(25);
    assert.equal(asked.length, 0); assert.equal(m.open, false);
    assert.deepEqual(m.tabs(), [["A", 1, true], ["B", 1, false]]);
  } finally { await m.end(); }
});

test("switching to a tab and closing the shown one ask too, and Save there is in the project before it is left", { timeout: 30000 }, async () => {
  const m = await app();
  try {
    await m.run(() => { m.s.openProject(file("B")); }, 400);
    const [a, b] = m.s.workspaceTabs.map((t) => t.id);
    await m.table(); await m.type("700");
    await m.run(() => { m.s.switchToTab(a); });
    assert.equal(asked.length, 1);
    await m.answer("keep");
    assert.equal(m.s.activeTabId, b); assert.equal(m.open, true);
    await m.run(() => { m.s.switchToTab(a); });
    await m.answer("save");
    assert.equal(m.s.activeTabId, a); assert.equal(m.open, false);
    assert.deepEqual(m.tabs(), [["A", 1, true], ["B", 700, true]]);
    // closing the shown tab: the table's question, then the project's own (the save made it unsaved)
    await m.table(); await m.type("800");
    await m.run(() => { m.s.closeWorkspaceTab(a); });
    await m.answer("save");
    assert.equal(asked.length, 1, "the project's own question follows");
    assert.match(asked[0].message, /has unsaved changes/); // Save / Don't save / Cancel since #5429
    await m.answer("cancel");
    assert.equal(m.tabs()[0][1], 800, "kept: the tab is still there with what was saved into it");
  } finally { await m.end(); }
});

test("the table writes only into the project it was opened from", { timeout: 30000 }, async () => {
  const m = await app();
  try {
    let same = true;
    m.owner = { getProjectToken: () => "token", isSameProject: (t) => same && t === "token" };
    await m.table(); await m.type("600");
    same = false; // another project came by a way nobody thought of
    let go;
    await m.run(async () => { go = await readyForFile("save-project", {}); });
    assert.equal(go, false, "the project is not saved either");
    assert.equal(m.s.collars[0].x, 1);
    assert.match(asked.shift().message, /Another project is shown/);
    assert.equal(unsavedHeld(), true);
  } finally { await m.end(); }
});

// A question still up when another project is shown was answered about that one: 'Clear layer', then Ctrl+O, then OK emptied the NEW project's layer.
const changes = {
  "File > Open": (m) => m.s.openProject(file("B")),
  "File > New": (m) => m.s.newWorkspaceTab(),
  "switching tabs": async (m) => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.id !== m.s.activeTabId).id),
};
for (const [way, go] of Object.entries(changes)) {
  test(`a pending question is taken down, neither yes nor no, on ${way}`, { timeout: 30000 }, async () => {
    const m = await app();
    try {
      await m.run(() => { m.s.openProject(file("C")); }, 400); // a second tab to switch to
      const got = [];
      let gone = 0;
      await m.run(() => { askConfirm("Clear?", { destructive: true }).then((v) => got.push(v)); askChoice("Which?", [{ label: "a", value: "a" }]).then((v) => got.push(v)); askAlert("said"); });
      assert.equal(asked.length, 3);
      for (const q of asked) q.onGone = () => gone++; // what the host does with it
      await m.run(() => { go(m); }, 400);
      assert.deepEqual(got, [null, null]);
      assert.equal(gone, 2, "both left the screen; a notice stays");
    } finally { await m.end(); }
  });
}

test("a question asked after the change is answered as usual", { timeout: 30000 }, async () => {
  const m = await app();
  try {
    await m.run(() => { m.s.newWorkspaceTab(); }, 400);
    let got;
    await m.run(() => { askConfirm("Now?").then((v) => { got = v; }); });
    await m.answer(true);
    assert.equal(got, true);
  } finally { await m.end(); }
});

test("a prompt box still open is cancelled too (Rename hole)", { timeout: 30000 }, async () => {
  const m = await app();
  let r;
  try {
    let cancelled = 0, confirmed = 0;
    r = TestRenderer.create(React.createElement(PromptModal, { title: "New id", defaultValue: "A", onCancel: () => cancelled++, onConfirm: () => confirmed++ }), { unstable_isConcurrent: true });
    await wait(60);
    await m.run(() => { m.s.newWorkspaceTab(); }, 400);
    assert.deepEqual([cancelled, confirmed], [1, 0]);
  } finally { r?.unmount(); await m.end(); }
});

// Where Cancel is itself an action ("keep both", "read them as grid north"), a taken-down question (null) must stop, not take it.
test("the questions whose Cancel does something stop on a question taken down", () => {
  const read = (f) => readFileSync(path.join(here, "..", f), "utf8");
  for (const [f, n] of [["src/components/PlannedHoleParts.jsx", 2], ["src/modules/GeophysicsModule.jsx", 4], ["src/modules/GeochemModule.jsx", 2], ["src/modules/viewer/importPipelineImpl.js", 4],
    ["src/modules/viewer/importSolid.js", 2], ["src/modules/viewer/modellingRuns.js", 1]]) {
    const hits = [...read(f).matchAll(/[^\n]*#5435 taken down[^\n]*/g)].map((x) => x[0]);
    assert.equal(hits.length, n, `${f}: ${hits.join(" | ")}`);
  }
});
