// TASKS.csv #5394 — the editable data table turned what was typed into a number at every key. "45.5" stored 455 (the point went as soon as it was typed:
// "45." reads 45), "0.05" stored 5, spaces stored 0 (Number("  ") is 0) and "-60" typed into an empty cell stayed text. The real modal, one key at a time.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { registerConfirmHost } from "../src/lib/confirmDialog.js";

registerConfirmHost((req) => req.resolve("discard")); // TASKS.csv #5397: leaving with changes asks

const keydown = [];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = { activeElement: null, addEventListener: (type, fn) => { if (type === "keydown") keydown.push(fn); }, removeEventListener: () => {}, body: {}, documentElement: {} };

const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-cell5394-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "modal.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "AttributeTableModal.jsx")], bundle: true, write: false, format: "esm", platform: "node",
  jsx: "transform", external: ["react", "react-dom", "lucide-react"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { default: Modal } = await import(pathToFileURL(out).href);

async function table(rows) {
  const seen = { saved: null, closed: 0 };
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Modal, { title: "t", rows, onSave: (v) => { seen.saved = v; }, onClose: () => { seen.closed++; } })); });
  const columns = Object.keys(rows[0]);
  const cells = () => r.root.findAll((n) => n.type === "input" && n.props.className === "ge-attr-cell");
  const cell = (row, col) => cells()[row * columns.length + columns.indexOf(col)];
  // the box is emptied, then one key after another, each on top of what the box shows by then, as a person types
  const type = async (row, col, text) => {
    await act(async () => { cell(row, col).props.onChange({ target: { value: "" } }); });
    for (const ch of text) await act(async () => { const c = cell(row, col); c.props.onChange({ target: { value: `${c.props.value}${ch}` } }); });
  };
  const leave = (row, col) => act(async () => { cell(row, col).props.onBlur?.(); });
  // Save, pressed while the cell is still being typed in unless the test left it
  const save = async () => {
    await act(async () => { r.root.findAll((n) => n.type === "button" && n.props.onClick && JSON.stringify(n.children.filter((c) => typeof c === "string")).includes("Save"))[0].props.onClick(); });
    return seen.saved;
  };
  return { r, seen, cell, type, leave, save, unmount: () => act(() => r.unmount()) };
}

// typed -> stored
const NUMBERS = [["45.5", 45.5], ["0.05", 0.05], ["-60.5", -60.5], ["1e-3", 0.001], [".5", 0.5], ["45,5", 45.5], ["-0,05", -0.05], ["100", 100], ["  ", null], ["", null]];

test("typed key by key and saved without leaving the cell: a number cell", async () => {
  for (const [text, want] of NUMBERS) {
    const t = await table([{ hole_id: "A", x: 500 }]);
    await t.type(0, "x", text);
    assert.equal(t.cell(0, "x").props.value, text, `the box shows ${JSON.stringify(text)} while it is typed in`);
    assert.strictEqual((await t.save())[0].x, want, JSON.stringify(text));
    await t.unmount();
  }
});

test("the same in an empty cell, whether or not the column holds numbers yet", async () => {
  for (const rows of [[{ dip: null }, { dip: -45 }], [{ dip: null }, { dip: null }]]) {
    for (const [text, want] of NUMBERS) {
      const t = await table(rows);
      await t.type(0, "dip", text);
      assert.strictEqual((await t.save())[0].dip, want, JSON.stringify(text));
      await t.unmount();
    }
  }
});

test("a text column keeps the text, in a filled cell and in an empty one", async () => {
  const t = await table([{ code: "BS", note: null }, { code: "VN", note: "fault" }, { code: null, note: "vein" }]);
  for (const [row, col, text] of [[0, "code", "45,5"], [0, "note", "007"], [2, "code", "a b 1."]]) {
    await t.type(row, col, text);
    assert.strictEqual((await t.save())[row][col], text);
    await t.leave(row, col);
  }
  await t.unmount();
});

test("what cannot be read is kept as typed, and typing over it gives a number again", async () => {
  const t = await table([{ depth: 3 }, { depth: 4 }]);
  await t.type(0, "depth", "1,234.5");
  assert.strictEqual((await t.save())[0].depth, "1,234.5");
  await t.leave(0, "depth");
  await t.type(0, "depth", "12.5");
  assert.strictEqual((await t.save())[0].depth, 12.5);
  await t.unmount();
});

test("leaving the cell shows the stored value", async () => {
  const t = await table([{ x: 500 }]);
  await t.type(0, "x", "7.50");
  assert.equal(t.cell(0, "x").props.value, "7.50");
  await t.leave(0, "x");
  assert.equal(t.cell(0, "x").props.value, 7.5);
  await t.unmount();
});

test("Escape, or the close button, in the middle of typing: nothing half-typed is saved", async () => {
  for (const close of [
    async () => { await act(async () => { for (const fn of keydown) fn({ key: "Escape", stopPropagation: () => {}, preventDefault: () => {} }); }); },
    async (t) => { await act(async () => { t.r.root.findAll((n) => n.props["aria-label"] === "Close" && n.props.onClick)[0].props.onClick(); }); },
  ]) {
    const rows = [{ x: 500 }];
    const t = await table(rows);
    await t.type(0, "x", "45.");
    await close(t);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    assert.equal(t.seen.closed, 1);
    assert.equal(t.seen.saved, null, "only Save saves");
    assert.deepEqual(rows, [{ x: 500 }], "the rows the table was opened with are not touched (so a window closed mid-edit leaves them too)");
    await t.unmount();
  }
});
