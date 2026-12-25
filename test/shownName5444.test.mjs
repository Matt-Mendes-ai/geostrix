// TASKS.csv #5444 — 'Draw section' was announced as 'Draw cross-section', 'Fit' as 'Zoom to the holes': voice control could not press a button
// by the words on it. A button that shows words is named by them; a heading that says more leads the description.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-name5444-"));
const out = path.join(dir, "info.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "HoverToolInfo.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"] }).outputFiles[0].text);
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { default: HoverToolInfo } = await import(pathToFileURL(out).href);
const h = React.createElement;
const render = (title, ...inside) => renderToStaticMarkup(h(HoverToolInfo, { title, text: "Click two points." }, h("button", null, ...inside)));

test("#5444 a button that shows words keeps them as its name; the heading leads the description", () => {
  const html = render("Draw cross-section", h("span", { className: "ge-ribbon-label" }, "Draw section"));
  assert.doesNotMatch(html, /aria-label/);
  assert.match(html, /aria-describedby="([^"]+)"/);
  assert.match(html, />Draw cross-section\. Click two points\.<\/span>/);
});

test("#5444 the same words are not said twice, and an icon-only button still takes the heading as its name", () => {
  assert.match(render("Identify", h("span", { className: "ge-ribbon-label" }, "Identify")), />Click two points\.<\/span>/);
  assert.match(render("Rotate", h("svg")), /aria-label="Rotate"/);
});

test("#5444 Fit is named by what it shows", () => {
  const v = readFileSync(path.join(here, "..", "src", "modules", "ViewerModule.jsx"), "utf8");
  const line = v.split("\n").find((l) => l.includes(">{tr(\"Fit\")}</button>"));
  assert.ok(line);
  assert.doesNotMatch(line, /aria-label/);
  assert.match(line, /title=\{/);
});

// The status bar's Python chip, found by the same sweep in the running app
test("#5444 the Python chip is named by the words it shows", async () => {
  const app = (await import("node:fs")).readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /title=\{pyLabel\} aria-label=\{`\$\{pyShort\}\. \$\{pyLabel\}`\}/);
  assert.match(app, /const pyShort = `\$\{tr\("Py:"\)\} /);
});
