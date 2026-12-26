// TASKS.csv #5436 — a form that keeps what is set in it only by its primary button is named in the question once anything in it was changed; the
// next file in the same dialog starts untouched. The real StepDialog.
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

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.document = { activeElement: null, addEventListener() {}, removeEventListener() {}, body: {}, documentElement: {} };
globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {};

const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-touched5436-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "step.bundle.mjs");
writeFileSync(out, buildSync({ stdin: { contents: `export { default } from "./src/components/StepDialog.jsx";\nexport { leaveProjectWindows } from "./src/lib/leaveGuard.js";`, resolveDir: path.join(here, ".."), loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom", "lucide-react"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { default: StepDialog, leaveProjectWindows } = await import(pathToFileURL(out).href);

const asked = [];
registerConfirmHost((req) => { asked.push(req.message); req.resolve("keep"); });
const steps = [{ key: "one", label: "One", render: () => React.createElement("select", { onChange() {} }), primary: { label: "Import" } }];
const dialog = (title, asks) => React.createElement(StepDialog, { asks, title, steps, at: 0, onAt() {}, onClose() {} });

test("untouched or not asking: no question; changed: named; the next file starts untouched", async () => {
  let r;
  const change = () => act(async () => { r.root.find((n) => n.props["data-step-dialog"] !== undefined).props.onChangeCapture?.({}); });
  const leave = async () => { asked.length = 0; let ok; await act(async () => { ok = await leaveProjectWindows(); }); return [ok, asked.length]; };
  await act(async () => { r = TestRenderer.create(dialog("Import a.csv", true)); });
  assert.deepEqual(await leave(), [true, 0]);
  await change();
  assert.deepEqual(await leave(), [false, 1]);
  assert.match(asked[0], /^Import a\.csv: /);
  await act(async () => { r.update(dialog("Import b.csv", true)); });
  assert.deepEqual(await leave(), [true, 0]);
  await act(async () => { r.update(dialog("Style Au", false)); });
  await change();
  assert.deepEqual(await leave(), [true, 0]);
  await act(async () => { r.unmount(); });
});
