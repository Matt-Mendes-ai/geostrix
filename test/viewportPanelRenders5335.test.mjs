// TASKS.csv #5335 — selecting a map frame crashed Layout in v0.2.31 to v0.2.34: ViewportControls had its own `frameChanged` (a boolean, #906), and #5286 called the
// module's function of that name inside it. #5286's tests read the source; this one draws the real panel. The lint rule geostrix/no-call-of-value covers the class.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { Linter } from "eslint";
import { noCallOfValue } from "../eslint.config.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules/.cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules/.cache/viewport5335-"));
let React, renderToStaticMarkup, ViewportControls;

test.before(async () => {
  const file = path.join(root, "src/modules/LayoutModule.jsx");
  await build({
    stdin: { contents: readFileSync(file, "utf8") + "\nexport { ViewportControls };\n", resolveDir: path.dirname(file), sourcefile: file, loader: "jsx" },
    bundle: true, platform: "node", format: "esm", outfile: path.join(dir, "layout.mjs"), jsx: "automatic", logLevel: "error", define: { "import.meta.env": "{}" },
    loader: { ".js": "jsx", ".png": "empty", ".svg": "empty", ".css": "empty", ".woff2": "empty", ".wasm": "empty" }, external: ["react", "react-dom", "react/jsx-runtime", "react-dom/server"],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  });
  React = (await import("react")).default; ({ renderToStaticMarkup } = await import("react-dom/server"));
  ({ ViewportControls } = await import(pathToFileURL(path.join(dir, "layout.mjs")).href));
});
test.after(() => rmSync(dir, { recursive: true, force: true }));

const noop = () => {};
const draw = (sel) => renderToStaticMarkup(React.createElement(ViewportControls, {
  sel: { id: "v", type: "viewport", x: 0, y: 0, w: 400, h: 300, ...sel }, themes: [], updateSelected: noop, onRefresh: noop, onRebind: noop, onEnter: noop, onFit: noop, onRescale: noop, onSyncScaleBar: noop, onSyncNorth: noop,
}));

test("a map frame's settings are drawn: a new frame, a captured one, one resized since, one with its own frame", () => {
  for (const sel of [{}, { capW: 400, capH: 300, capturedAt: 1 }, { capW: 200, capH: 300, capturedAt: 1 }, { frameWidth: 3, frameStyle: "dashed", trueScale: true, planView: true, fixedScale: 5000 }]) {
    const html = draw(sel);
    assert.ok(html.length > 500, JSON.stringify(sel));
    assert.equal(html.includes("The frame was resized"), !!sel.capW && sel.capW !== 400, "only a frame resized since its capture says so (#906)");
  }
});

test("the lint rule: a call to a name that holds a value is an error; a function, an unknown or a reassigned name is not", () => {
  const run = (code) => new Linter().verify(code, [{ plugins: { g: { rules: { r: noCallOfValue } } }, rules: { "g/r": "error" }, languageOptions: { ecmaVersion: 2023, sourceType: "module" } }]).map((m) => m.messageId || m.message);
  assert.deepEqual(run("const f = (a) => a; function P(s) { const f = !!s.w; return f(s, 1); }"), ["value"]);
  assert.deepEqual(run("const a = 1; a(); const b = `x`; b(); const c = [1]; c(); const d = x ? 1 : 2; d();"), ["value", "value", "value", "value"]);
  assert.deepEqual(run("const f = (a) => a; f(1); const g = x && f; g(); const h = x ? f : null; h(); let k = 1; k = f; k(); const m = useCb(f); m(); const n = new Function('a'); n(); y();"), []);
});
