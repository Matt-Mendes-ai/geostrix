// TASKS.csv #5690 — a pane left on its Result step when the result goes away (the shell a run made is removed) showed an empty step. SYNTHETIC steps.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-step5690-")), out = path.join(dir, "step.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "../src/components/StepPane.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"] }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { default: StepPane } = await import(pathToFileURL(out).href);

const steps = [{ key: "element", label: "Element", body: "which element" }, { key: "shape", label: "Shape", body: "which shape" }];
let n = 0; // a new pane id each time: a pane's step is kept for the session
const shown = (result, start) => {
  const html = renderToStaticMarkup(React.createElement(StepPane, { id: `p${n++}`, label: "Pane", steps, action: { label: "Build it", onClick() {} }, result, start }));
  return { step: html.match(/data-step="([^"]*)"/)[1], build: html.includes("Build it"), open: [...html.matchAll(/<div data-step-body="([^"]*)">/g)].map((m) => m[1]) };
};

test("#5690 the result is gone: the step that builds it shows, not an empty Result", () => {
  for (const gone of [{ key: null, body: null }, { key: null, body: false }, null]) assert.deepEqual(shown(gone, 2), { step: "shape", build: true, open: ["shape"] }, JSON.stringify(gone));
});
test("#5690 a result, or a list with something to say while empty, keeps its step; the other steps are where they were", () => {
  assert.deepEqual(shown({ key: "s1", body: "volume" }, 2), { step: "result", build: false, open: ["result"] });
  assert.deepEqual(shown({ key: null, body: "No layers yet" }, 2), { step: "result", build: false, open: ["result"] });
  assert.deepEqual(shown({ key: null, body: null }, 0), { step: "element", build: false, open: ["element"] });
});
