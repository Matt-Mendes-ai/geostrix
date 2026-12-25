// TASKS.csv #5433 — the DC / IP panels' number boxes were about 70 px tall: a flex given in style went on the input, inside the wrapper's column.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-numflex5433-"));
const out = path.join(dir, "num.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "NumberInput.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"] }).outputFiles[0].text);
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { default: NumberInput } = await import(pathToFileURL(out).href);
const render = (style) => {
  const html = renderToStaticMarkup(React.createElement(NumberInput, { value: 25, onChange() {}, style }));
  const [, wrap, box] = html.match(/^<span style="([^"]*)"><input[^>]*?style="([^"]*)"/);
  return { wrap, box };
};

test("#5433 a flex basis is the wrapper's: the input fills the wrapper's width and keeps its own height", () => {
  const { wrap, box } = render({ width: 70, flex: "0 1 70px", minWidth: 0, padding: 3 });
  assert.match(wrap, /flex:0 1 70px/);
  assert.match(wrap, /min-width:0/);
  assert.doesNotMatch(box, /flex/);
  assert.match(box, /width:100%/);
  assert.match(box, /padding:3px/);
});

test("#5433 flex: 1 fills the row; flex: none keeps the width given; flexShrink moves too", () => {
  const fill = render({ flex: 1 });
  assert.match(fill.wrap, /flex:1/);
  assert.match(fill.box, /width:100%/);
  const fixed = render({ width: 80, flex: "none" });
  assert.match(fixed.wrap, /flex:none/);
  assert.match(fixed.box, /^width:80px$/);
  const still = render({ width: 66, flexShrink: 0 });
  assert.match(still.wrap, /flex-shrink:0/);
  assert.equal(still.box, "width:66px");
});
