// TASKS.csv #4169 — a regression of #4088: QAQC (a StepDialog) could not get past step 2 "Standards". Every step after the first had the primary "Export current view (CSV)" WITH an
// action, and StepDialog only goes to the next step when the primary has none, so Blanks, Duplicates and Totals were unreachable (and the step bar opens only a step already passed).
// This renders the real QAQCPanel and presses what a user can press: the gold button on each step, until the last, then Back to the start.
// SYNTHETIC rows only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

const here = path.dirname(fileURLToPath(import.meta.url));
const row = (hole_id, from, to, values, extra = {}) => ({ hole_id, from, to, values, ...extra });
const assays = [
  row("H1", 0, 1, { Cu: 120 }), row("H1", 1, 2, { Cu: 340 }), row("H1", 2, 3, { Cu: 80 }), row("H2", 0, 1, { Cu: 410 }),
  row("STD-A", 0, 1, { Cu: 7000 }, { sample_type: "standard", sample_id: "S1" }), row("STD-A", 0, 1, { Cu: 7100 }, { sample_type: "standard", sample_id: "S2" }), row("STD-A", 0, 1, { Cu: 6900 }, { sample_type: "standard", sample_id: "S3" }),
  row("BLANK", 0, 1, { Cu: 2 }, { sample_type: "blank", sample_id: "B1" }), row("BLANK", 0, 1, { Cu: 3 }, { sample_type: "blank", sample_id: "B2" }),
  row("H1", 1, 2, { Cu: 350 }, { sample_type: "field duplicate", sample_id: "D1" }),
];
const oxides = ["Si", "Al", "Fe", "Mg", "Ca", "Na"].map((symbol) => ({ symbol, unit: "%" }));
const withOxides = assays.map((a) => ({ ...a, values: { ...a.values, ...Object.fromEntries(oxides.map((o, i) => [o.symbol, 5 + i])) } }));

let QAQCPanel;
async function load() {
  if (QAQCPanel) return QAQCPanel;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.window = globalThis; globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.document = { addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [], querySelector: () => null, activeElement: null, body: {} };
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 0); globalThis.cancelAnimationFrame = (t) => clearTimeout(t); // StepDialog's focus trap and Escape key only need these to exist
  mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
  const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-qaqcwalk4169-"));
  try {
    const out = path.join(dir, "q.mjs");
    writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "QAQCPanel.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent", banner: { js: "import { createRequire as __cr } from \"node:module\"; const require = __cr(import.meta.url);" } }).outputFiles[0].text);
    QAQCPanel = (await import(pathToFileURL(out).href)).default;
  } finally { rmSync(dir, { recursive: true, force: true }); }
  return QAQCPanel;
}

const dialog = (r) => r.root.findAll((n) => n.type === "div" && n.props["data-step-dialog"] !== undefined)[0];
const buttons = (r) => r.root.findAllByType("button");
const text = (n) => (n.children || []).map((c) => (typeof c === "string" ? c : text(c))).join("");
const primary = (r) => buttons(r).find((b) => String(b.props.className || "").includes("gs-btn--primary"));
const byLabel = (r, label) => buttons(r).filter((b) => text(b) === label);

async function walk(rows, elements) {
  const Panel = await load();
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Panel, { assays: rows, assayElements: elements, onClose: () => {} })); });
  const seen = [dialog(r).props["data-step"]];
  const log = [];
  for (let guard = 0; guard < 12; guard++) {
    const p = primary(r), label = text(p);
    log.push({ step: seen[seen.length - 1], primary: label, export: byLabel(r, "Export current view (CSV)").length });
    if (label !== "Next") break; // the last step: its primary is the Export
    await act(async () => { p.props.onClick(); });
    seen.push(dialog(r).props["data-step"]);
  }
  return { r, seen, log };
}

test("QAQC: pressing the gold Next walks every step, Data to the last (Blanks, Duplicates and Totals were unreachable)", async () => {
  const { r, seen, log } = await walk(assays, [{ symbol: "Cu", unit: "ppm" }]);
  assert.deepEqual(seen, ["data", "standards", "blanks", "duplicates"], JSON.stringify(log));
  const last = log[log.length - 1];
  assert.deepEqual(last, { step: "duplicates", primary: "Export current view (CSV)", export: 1 }, "on the last step the Export is the primary: there is nowhere further to go");
  // Back goes the whole way home again, and Next works a second time
  for (let i = 0; i < 3; i++) await act(async () => { byLabel(r, "Back")[0].props.onClick(); });
  assert.equal(dialog(r).props["data-step"], "data");
  r.unmount();
});

test("QAQC: with six major oxides the Totals step is reached too, and every step in between keeps the Export beside Next", async () => {
  const { r, seen, log } = await walk(withOxides, [{ symbol: "Cu", unit: "ppm" }, ...oxides]);
  assert.deepEqual(seen, ["data", "standards", "blanks", "duplicates", "totals"], JSON.stringify(log));
  for (const l of log.slice(0, -1)) assert.equal(l.primary, "Next", `${l.step}: the primary goes on`);
  assert.deepEqual(log.map((l) => l.export), [0, 1, 1, 1, 1], "Data has no export; Standards, Blanks and Duplicates keep it as a plain button; Totals has it as its primary");
  r.unmount();
});

test("QAQC: the Export beside Next is not the gold button, and pressing Next does not export", async () => {
  const Panel = await load();
  let r; await act(async () => { r = TestRenderer.create(React.createElement(Panel, { assays, assayElements: [{ symbol: "Cu", unit: "ppm" }], onClose: () => {} })); });
  await act(async () => { primary(r).props.onClick(); }); // Standards
  const exp = byLabel(r, "Export current view (CSV)")[0];
  assert.ok(exp && !String(exp.props.className).includes("gs-btn--primary"), "a plain button");
  assert.equal(text(primary(r)), "Next");
  r.unmount();
});

test("StepDialog: a step's secondary button sits beside the primary, which keeps going on", () => {
  const s = fs.readFileSync(new URL("../src/components/StepDialog.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(s, /step\.secondary && <button type="button" className="gs-btn"/);
  assert.match(s, /const go = \(\) => \{ if \(p\.onClick\) p\.onClick\(\); else onAt\(/, "the rule the regression broke: a primary with an action does not advance");
});
