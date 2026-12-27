// TASKS.csv #5398 — two boxes read a number at every key. The geoML body level clamped to 5-95 as it was typed, so 20, 10 and 30 all became 50;
// the core photo "Rows" box snapped to 1 when emptied. Both are the app's NumberInput now, which reads what was typed on leaving the box or on Enter.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React, { useState } from "react";
import TestRenderer, { act } from "react-test-renderer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(here, "..", p), "utf8");
const cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-box5398-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "number.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "NumberInput.jsx")], bundle: true, write: false, format: "esm", platform: "node",
  jsx: "transform", external: ["react"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { default: NumberInput } = await import(pathToFileURL(out).href);

// the box as each pane sets it up: its limits, and the value fed back to it
async function box(props, first) {
  let value = first, r;
  function Pane() { const [v, set] = useState(first); value = v; return React.createElement(NumberInput, { ...props, value: v, onChange: set }); }
  await act(async () => { r = TestRenderer.create(React.createElement(Pane)); });
  const input = () => r.root.findByType("input");
  const type = async (text) => {
    await act(async () => { input().props.onChange({ target: { value: "" } }); });
    for (const ch of text) await act(async () => { input().props.onChange({ target: { value: `${input().props.value}${ch}` } }); });
  };
  const leave = () => act(async () => { input().props.onBlur({ target: { value: input().props.value } }); });
  return { type, leave, shown: () => input().props.value, value: () => value };
}

test("the body level takes 20, 10 and 30 typed key by key", async () => {
  const b = await box({ min: 5, max: 95, step: 5 }, 50);
  for (const n of [20, 10, 30, 75, 95, 5]) {
    await b.type(String(n)); await b.leave();
    assert.equal(b.value(), n);
  }
});

test("the rows box can be emptied and typed again", async () => {
  const b = await box({ min: 1, max: 30, step: 1 }, 5);
  await b.type(""); assert.equal(b.shown(), "");
  await b.type("3"); await b.leave();
  assert.equal(b.value(), 3);
  await b.type("12"); await b.leave();
  assert.equal(b.value(), 12);
});

test("both panes use that box, with those limits", () => {
  assert.match(read("src/components/PredictivePanel.jsx"), /<UnitBox [^\n]*allowEmpty=\{false\} min=\{5\} max=\{95\} step=\{5\} value=\{bodyPct\} onChange=\{\(v\) => setBodyPct\(v\)\}/); // #5779: UnitBox is a NumberInput with its unit inside
  assert.match(read("src/components/CorePhotoViewer.jsx"), /<NumberInput min=\{1\} max=\{30\} step=\{1\} value=\{rows\} onChange=\{setRows\}/);
});
